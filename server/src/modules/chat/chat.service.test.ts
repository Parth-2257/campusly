import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversationRole, ConversationType } from '@prisma/client';

const mockPrisma = {
  conversationMember: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  course: {
    findMany: vi.fn(),
  },
  enrollment: {
    findMany: vi.fn(),
  },
  message: {
    count: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../../config/socket.js', () => ({
  emitChatEvent: vi.fn(),
  emitUserNotification: vi.fn(),
}));
vi.mock('../../config/redis.js', () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 19 }),
  getOnlineUserIds: vi.fn().mockResolvedValue(new Set()),
}));

const {
  assertConversationMember,
  buildDirectKey,
  deleteMessage,
  listConversations,
  sanitizeMessageContent,
} = await import('./chat.service.js');
const { AppError } = await import('../../utils/AppError.js');

describe('chat.service permissions & helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('escapes HTML characters in message content to prevent XSS', () => {
    expect(sanitizeMessageContent('  <script>alert("xss")</script> & hi  ')).toBe(
      '&lt;script&gt;alert("xss")&lt;/script&gt; &amp; hi',
    );
  });

  it('generates deterministic directKey regardless of user order', () => {
    expect(buildDirectKey('user-b', 'user-a')).toBe('user-a:user-b');
    expect(buildDirectKey('user-a', 'user-b')).toBe('user-a:user-b');
  });

  it('blocks non-members (including admins) from accessing a private conversation', async () => {
    mockPrisma.conversationMember.findUnique.mockResolvedValue(null);

    await expect(assertConversationMember('conv-1', 'admin-1')).rejects.toThrow(AppError);
    await expect(assertConversationMember('conv-1', 'admin-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'CHAT_ACCESS_DENIED',
    });
  });

  it('computes unread counts per conversation excluding own messages', async () => {
    mockPrisma.course.findMany.mockResolvedValue([]);
    mockPrisma.enrollment.findMany.mockResolvedValue([]);
    mockPrisma.conversationMember.findMany.mockResolvedValue([
      {
        conversationId: 'conv-1',
        userId: 'stu-1',
        role: ConversationRole.MEMBER,
        isMuted: false,
        lastReadAt: new Date('2026-12-24T10:00:00Z'),
        joinedAt: new Date('2026-12-24T09:00:00Z'),
        conversation: {
          id: 'conv-1',
          type: ConversationType.DIRECT,
          name: null,
          courseId: null,
          course: null,
          lastMessageAt: new Date('2026-12-24T11:00:00Z'),
          members: [],
          messages: [],
        },
      },
    ]);
    mockPrisma.message.count.mockResolvedValue(3);

    const conversations = await listConversations('stu-1');

    expect(conversations).toHaveLength(1);
    expect(conversations[0]?.unreadCount).toBe(3);
    expect(mockPrisma.message.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        conversationId: 'conv-1',
        senderId: { not: 'stu-1' },
        deletedForEveryone: false,
      }),
    });
  });

  it('prevents non-senders from deleting a message for everyone', async () => {
    mockPrisma.message.findUnique.mockResolvedValue({
      id: 'msg-1',
      conversationId: 'conv-1',
      senderId: 'user-owner',
      deletedForUserIds: [],
      attachmentUrl: null,
    });
    mockPrisma.conversationMember.findUnique.mockResolvedValue({
      id: 'mem-1',
      conversationId: 'conv-1',
      userId: 'user-other',
      conversation: { id: 'conv-1', type: ConversationType.GROUP },
    });

    await expect(deleteMessage('user-other', 'msg-1', 'everyone')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });
});
