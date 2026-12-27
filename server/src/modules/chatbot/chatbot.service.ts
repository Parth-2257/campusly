import { ChatbotMessageRole } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { checkRateLimit } from '../../config/redis.js';
import { AppError } from '../../utils/AppError.js';
import type { AuthUser } from '../../types/express.js';
import { getLlmProvider } from './chatbot.provider.js';
import { evaluateMessageSafety, sanitizePromptInput } from './chatbot.safety.js';
import { gatherCampusContext } from './chatbot.tools.js';
import type {
  CreateFaqInput,
  FaqQueryInput,
  MessageFeedbackInput,
  SendMessageInput,
  UpdateFaqInput,
} from './chatbot.validation.js';

function getDailyLimit(): number {
  const raw = Number(process.env.CHATBOT_DAILY_LIMIT);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 50;
}

function getMinuteLimit(): number {
  const raw = Number(process.env.CHATBOT_RATE_LIMIT_PER_MINUTE);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 12;
}

export async function listConversations(userId: string) {
  return prisma.chatbotConversation.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    take: 50,
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
  });
}

export async function getConversation(userId: string, conversationId: string) {
  const conv = await prisma.chatbotConversation.findFirst({
    where: { id: conversationId, userId },
    include: {
      messages: {
        orderBy: { createdAt: 'asc' },
        take: 100,
      },
    },
  });

  if (!conv) {
    throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  }
  return conv;
}

export async function createConversation(userId: string, title?: string) {
  return prisma.chatbotConversation.create({
    data: {
      userId,
      title: title?.trim().slice(0, 80) || 'New Chat',
    },
  });
}

export async function deleteConversation(userId: string, conversationId: string) {
  const conv = await prisma.chatbotConversation.findFirst({
    where: { id: conversationId, userId },
    select: { id: true },
  });
  if (!conv) {
    throw new AppError('Conversation not found', 404, 'NOT_FOUND');
  }
  await prisma.chatbotConversation.delete({ where: { id: conv.id } });
  return { deleted: true, id: conv.id };
}

export async function deleteAllConversations(userId: string) {
  const result = await prisma.chatbotConversation.deleteMany({ where: { userId } });
  return { deletedCount: result.count };
}

export async function sendMessage(user: AuthUser, input: SendMessageInput) {
  // 1. Rate limiting & daily cost cap per user
  const minuteLimit = await checkRateLimit(`chatbot:min:${user.id}`, getMinuteLimit(), 60);
  if (!minuteLimit.allowed) {
    throw new AppError(
      input.language === 'hi'
        ? 'बहुत अधिक संदेश भेजे गए। कृपया एक मिनट बाद पुनः प्रयास करें।'
        : 'Too many messages. Please wait a minute and try again.',
      429,
      'RATE_LIMITED',
    );
  }

  const dayLimit = await checkRateLimit(`chatbot:day:${user.id}`, getDailyLimit(), 86_400);
  if (!dayLimit.allowed) {
    throw new AppError(
      input.language === 'hi'
        ? 'आपने आज की चैटबॉट संदेश सीमा पूरी कर ली है। कृपया कल पुनः प्रयास करें।'
        : 'You have reached your daily chatbot message limit. Please try again tomorrow.',
      429,
      'DAILY_LIMIT_EXCEEDED',
    );
  }

  const sanitized = sanitizePromptInput(input.message);

  // 2. Get or create conversation strictly scoped to user.id
  let conversationId = input.conversationId;
  let existingHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  if (conversationId) {
    const conv = await prisma.chatbotConversation.findFirst({
      where: { id: conversationId, userId: user.id },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 6,
          select: { role: true, content: true },
        },
      },
    });
    if (!conv) {
      throw new AppError('Conversation not found', 404, 'NOT_FOUND');
    }
    existingHistory = conv.messages
      .reverse()
      .filter((m) => m.role === 'USER' || m.role === 'ASSISTANT')
      .map((m) => ({
        role: m.role === 'USER' ? ('user' as const) : ('assistant' as const),
        content: m.content,
      }));
  } else {
    const created = await prisma.chatbotConversation.create({
      data: {
        userId: user.id,
        title: sanitized.slice(0, 60) || 'New Chat',
      },
    });
    conversationId = created.id;
  }

  const userMessage = await prisma.chatbotMessage.create({
    data: {
      conversationId,
      role: ChatbotMessageRole.USER,
      content: sanitized,
      language: input.language,
    },
  });

  // 3. Safety & prompt-injection check
  const safety = evaluateMessageSafety(sanitized, input.language);
  let replyContent: string;
  let providerName = 'safety-guard';
  let isMock = false;
  let sources: Array<{ type: string; label: string }> = [];

  if (safety.blocked && safety.message) {
    replyContent = safety.message;
  } else {
    // 4. Retrieval-based grounding & FAQ lookup
    const grounded = await gatherCampusContext(user, sanitized, input.language);
    sources = grounded.sources;

    if (grounded.directFaqAnswer) {
      replyContent = grounded.directFaqAnswer;
      providerName = 'faq-kb';
      isMock = false;
    } else {
      const provider = getLlmProvider();
      try {
        const result = await provider.generateReply({
          userMessage: sanitized,
          language: input.language,
          contextText: grounded.contextText,
          sources: grounded.sources,
          history: existingHistory,
        });
        replyContent = result.content;
        providerName = result.provider;
        isMock = result.isMock;
      } catch {
        replyContent =
          input.language === 'hi'
            ? 'AI सेवा अभी अस्थायी रूप से अनुपलब्ध है। कृपया थोड़ी देर बाद पुनः प्रयास करें।'
            : 'The AI assistant is temporarily unavailable or timed out. Please try again in a moment.';
        providerName = 'fallback-error';
        isMock = true;
      }
    }
  }

  const assistantMessage = await prisma.chatbotMessage.create({
    data: {
      conversationId,
      role: ChatbotMessageRole.ASSISTANT,
      content: replyContent,
      language: input.language,
      sources,
      provider: providerName,
      isMock,
    },
  });

  await prisma.chatbotConversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() },
  });

  return {
    conversationId,
    userMessage,
    assistantMessage,
    remainingDaily: dayLimit.remaining,
  };
}

export async function submitMessageFeedback(
  userId: string,
  messageId: string,
  input: MessageFeedbackInput,
) {
  const message = await prisma.chatbotMessage.findFirst({
    where: {
      id: messageId,
      role: ChatbotMessageRole.ASSISTANT,
      conversation: { userId },
    },
    select: { id: true },
  });

  if (!message) {
    throw new AppError('Message not found', 404, 'NOT_FOUND');
  }

  return prisma.chatbotMessage.update({
    where: { id: message.id },
    data: { feedback: input.feedback },
    select: { id: true, feedback: true },
  });
}

export async function listFaqs(query: FaqQueryInput, isAdmin: boolean) {
  return prisma.chatbotFaq.findMany({
    where: {
      ...(isAdmin && query.includeInactive ? {} : { isActive: true }),
      ...(query.category ? { category: query.category } : {}),
      ...(query.search
        ? {
            OR: [
              { question: { contains: query.search, mode: 'insensitive' } },
              { answer: { contains: query.search, mode: 'insensitive' } },
              { questionHi: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: [{ category: 'asc' }, { updatedAt: 'desc' }],
  });
}

export async function createFaq(adminId: string, input: CreateFaqInput) {
  return prisma.chatbotFaq.create({
    data: {
      category: input.category,
      question: input.question,
      answer: input.answer,
      questionHi: input.questionHi ?? null,
      answerHi: input.answerHi ?? null,
      keywords: input.keywords.map((k) => k.toLowerCase()),
      isActive: input.isActive,
      updatedById: adminId,
    },
  });
}

export async function updateFaq(adminId: string, id: string, input: UpdateFaqInput) {
  const existing = await prisma.chatbotFaq.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new AppError('FAQ entry not found', 404, 'NOT_FOUND');
  }

  return prisma.chatbotFaq.update({
    where: { id },
    data: {
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.question !== undefined ? { question: input.question } : {}),
      ...(input.answer !== undefined ? { answer: input.answer } : {}),
      ...(input.questionHi !== undefined ? { questionHi: input.questionHi } : {}),
      ...(input.answerHi !== undefined ? { answerHi: input.answerHi } : {}),
      ...(input.keywords !== undefined
        ? { keywords: input.keywords.map((k) => k.toLowerCase()) }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      updatedById: adminId,
    },
  });
}

export async function deleteFaq(id: string) {
  const existing = await prisma.chatbotFaq.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new AppError('FAQ entry not found', 404, 'NOT_FOUND');
  }
  await prisma.chatbotFaq.delete({ where: { id } });
  return { deleted: true, id };
}
