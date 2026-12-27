import { api, type ApiResponse } from '../../lib/api';

export interface ChatSource {
  type: string;
  label: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM';
  content: string;
  language: string;
  sources?: ChatSource[] | null;
  provider?: string | null;
  isMock: boolean;
  feedback?: 'UP' | 'DOWN' | null;
  createdAt: string;
}

export interface ChatConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  _count: { messages: number };
}

export interface ChatConversationDetail {
  id: string;
  title: string;
  messages: ChatMessage[];
}

export interface ChatbotFaq {
  id: string;
  category: string;
  question: string;
  answer: string;
  questionHi?: string | null;
  answerHi?: string | null;
  keywords: string[];
  isActive: boolean;
  updatedAt: string;
}

export async function fetchConversations(): Promise<ChatConversationSummary[]> {
  const { data } = await api.get<ApiResponse<ChatConversationSummary[]>>('/chatbot/conversations');
  return data.data;
}

export async function fetchConversation(id: string): Promise<ChatConversationDetail> {
  const { data } = await api.get<ApiResponse<ChatConversationDetail>>(
    `/chatbot/conversations/${id}`,
  );
  return data.data;
}

export async function deleteConversation(id: string): Promise<void> {
  await api.delete(`/chatbot/conversations/${id}`);
}

export async function clearAllConversations(): Promise<void> {
  await api.delete('/chatbot/conversations');
}

export async function sendChatMessage(payload: {
  conversationId?: string;
  message: string;
  language: 'en' | 'hi';
}): Promise<{
  conversationId: string;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  remainingDaily: number;
}> {
  const { data } = await api.post<
    ApiResponse<{
      conversationId: string;
      userMessage: ChatMessage;
      assistantMessage: ChatMessage;
      remainingDaily: number;
    }>
  >('/chatbot/messages', payload);
  return data.data;
}

export async function submitChatFeedback(
  messageId: string,
  feedback: 'UP' | 'DOWN',
): Promise<void> {
  await api.post(`/chatbot/messages/${messageId}/feedback`, { feedback });
}

export async function fetchFaqs(includeInactive = false): Promise<ChatbotFaq[]> {
  const { data } = await api.get<ApiResponse<ChatbotFaq[]>>('/chatbot/faqs', {
    params: { includeInactive },
  });
  return data.data;
}

export async function createFaq(payload: {
  category: string;
  question: string;
  answer: string;
  questionHi?: string;
  answerHi?: string;
  keywords: string[];
}): Promise<ChatbotFaq> {
  const { data } = await api.post<ApiResponse<ChatbotFaq>>('/chatbot/faqs', payload);
  return data.data;
}

export async function deleteFaq(id: string): Promise<void> {
  await api.delete(`/chatbot/faqs/${id}`);
}
