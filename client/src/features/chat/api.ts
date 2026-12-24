import { api, type ApiResponse } from '../../lib/api';

export type ConversationType = 'DIRECT' | 'GROUP' | 'COURSE';
export type ConversationRole = 'MEMBER' | 'ADMIN';
export type MessageType = 'TEXT' | 'FILE' | 'IMAGE';

export interface ChatUserSummary {
  id: string;
  name: string;
  role: string;
  avatarUrl: string | null;
  designation: string | null;
  department: { id: string; code: string; name: string } | null;
  online?: boolean;
}

export interface ChatMember {
  userId: string;
  role: ConversationRole;
  joinedAt: string;
  online: boolean;
  user: ChatUserSummary;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  content: string;
  attachmentUrl: string | null;
  attachmentName: string | null;
  attachmentMimeType: string | null;
  attachmentSize: number | null;
  deletedForEveryone: boolean;
  deliveredToIds: string[];
  readByIds: string[];
  createdAt: string;
  sender: {
    id: string;
    name: string;
    role: string;
    avatarUrl: string | null;
  };
}

export interface ChatConversation {
  id: string;
  type: ConversationType;
  name: string | null;
  courseId: string | null;
  course: { id: string; code: string; name: string } | null;
  isMuted: boolean;
  myRole: ConversationRole;
  lastReadAt: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  lastMessage: ChatMessage | null;
  members: ChatMember[];
}

export interface PaginatedMessages {
  items: ChatMessage[];
  nextCursor: string | null;
}

export async function searchChatUsers(search?: string): Promise<ChatUserSummary[]> {
  const { data } = await api.get<ApiResponse<ChatUserSummary[]>>('/chat/users', {
    params: { search, limit: 30 },
  });
  return data.data;
}

export async function fetchConversations(): Promise<ChatConversation[]> {
  const { data } = await api.get<ApiResponse<ChatConversation[]>>('/chat/conversations');
  return data.data;
}

export async function createDirectConversation(targetUserId: string): Promise<ChatConversation> {
  const { data } = await api.post<ApiResponse<ChatConversation>>('/chat/conversations/direct', {
    targetUserId,
  });
  return data.data;
}

export async function createGroupConversation(payload: {
  name: string;
  memberIds: string[];
}): Promise<ChatConversation> {
  const { data } = await api.post<ApiResponse<ChatConversation>>(
    '/chat/conversations/group',
    payload,
  );
  return data.data;
}

export async function renameConversation(id: string, name: string): Promise<ChatConversation> {
  const { data } = await api.patch<ApiResponse<ChatConversation>>(`/chat/conversations/${id}`, {
    name,
  });
  return data.data;
}

export async function addGroupMembers(id: string, memberIds: string[]): Promise<ChatConversation> {
  const { data } = await api.post<ApiResponse<ChatConversation>>(
    `/chat/conversations/${id}/members`,
    { memberIds },
  );
  return data.data;
}

export async function removeGroupMember(id: string, userId: string): Promise<void> {
  await api.delete(`/chat/conversations/${id}/members/${userId}`);
}

export async function leaveGroup(id: string): Promise<void> {
  await api.post(`/chat/conversations/${id}/leave`);
}

export async function toggleMuteConversation(id: string, muted: boolean): Promise<void> {
  await api.patch(`/chat/conversations/${id}/mute`, { muted });
}

export async function fetchMessages(
  conversationId: string,
  params?: { cursor?: string; limit?: number; search?: string },
): Promise<PaginatedMessages> {
  const { data } = await api.get<ApiResponse<PaginatedMessages>>(
    `/chat/conversations/${conversationId}/messages`,
    { params },
  );
  return data.data;
}

export async function sendMessage(conversationId: string, content: string): Promise<ChatMessage> {
  const { data } = await api.post<ApiResponse<ChatMessage>>(
    `/chat/conversations/${conversationId}/messages`,
    { content },
  );
  return data.data;
}

export async function sendAttachment(
  conversationId: string,
  file: File,
  content?: string,
): Promise<ChatMessage> {
  const form = new FormData();
  form.append('file', file);
  if (content) form.append('content', content);
  const { data } = await api.post<ApiResponse<ChatMessage>>(
    `/chat/conversations/${conversationId}/attachments`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  );
  return data.data;
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await api.post(`/chat/conversations/${conversationId}/read`);
}

export async function deleteMessage(messageId: string, scope: 'self' | 'everyone'): Promise<void> {
  await api.delete(`/chat/messages/${messageId}`, { params: { scope } });
}

export async function downloadChatAttachment(
  conversationId: string,
  messageId: string,
  fileName: string,
): Promise<void> {
  const response = await api.get<Blob>(
    `/chat/conversations/${conversationId}/attachments/${messageId}`,
    { responseType: 'blob' },
  );
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
