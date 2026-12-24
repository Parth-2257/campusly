import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Download,
  FileText,
  LogOut,
  MessageSquarePlus,
  Paperclip,
  Search,
  Send,
  Settings2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import { useAuth } from '../../context/AuthContext';
import { createCampuslySocket } from '../../lib/socket';
import ProtectedImage from '../../components/ui/ProtectedImage';
import {
  addGroupMembers,
  createDirectConversation,
  createGroupConversation,
  deleteMessage,
  downloadChatAttachment,
  fetchConversations,
  fetchMessages,
  leaveGroup,
  markConversationRead,
  removeGroupMember,
  renameConversation,
  searchChatUsers,
  sendAttachment,
  sendMessage,
  toggleMuteConversation,
  type ChatConversation,
  type ChatMessage,
} from './api';

function getConversationTitle(conv: ChatConversation, myId: string): string {
  if (conv.type === 'DIRECT') {
    const other = conv.members.find((m) => m.userId !== myId);
    return other?.user.name || 'Direct Message';
  }
  return conv.name || conv.course?.name || 'Group Chat';
}

function getOtherDirectMember(conv: ChatConversation, myId: string) {
  if (conv.type !== 'DIRECT') return null;
  return conv.members.find((m) => m.userId !== myId) ?? null;
}

export default function ChatPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('conversationId');

  const [convSearch, setConvSearch] = useState('');
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const [newDmOpen, setNewDmOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [groupSettingsOpen, setGroupSettingsOpen] = useState(false);
  const [userSearchText, setUserSearchText] = useState('');
  const [groupNameInput, setGroupNameInput] = useState('');
  const [selectedGroupUsers, setSelectedGroupUsers] = useState<string[]>([]);
  const [renameInput, setRenameInput] = useState('');

  const socketRef = useRef<Socket | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: conversations = [], isLoading: loadingConvs } = useQuery({
    queryKey: ['chat', 'conversations'],
    queryFn: fetchConversations,
    enabled: Boolean(user),
  });

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const {
    data: messagesPages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: loadingMessages,
  } = useInfiniteQuery({
    queryKey: ['chat', 'messages', selectedId, msgSearch],
    queryFn: ({ pageParam }) =>
      fetchMessages(selectedId!, {
        cursor: pageParam as string | undefined,
        limit: 30,
        search: msgSearch.trim() || undefined,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(user && selectedId),
  });

  const messages = useMemo(() => {
    if (!messagesPages) return [];
    // Older pages come from fetchNextPage; reverse page order so oldest is top, newest is bottom
    const orderedPages = [...messagesPages.pages].reverse();
    return orderedPages.flatMap((p) => p.items);
  }, [messagesPages]);

  const { data: searchedUsers = [] } = useQuery({
    queryKey: ['chat', 'users', userSearchText],
    queryFn: () => searchChatUsers(userSearchText.trim() || undefined),
    enabled: Boolean(user && (newDmOpen || newGroupOpen || groupSettingsOpen)),
  });

  const markReadRef = useRef<(id: string) => void>(() => {});
  const markReadMutation = useMutation({
    mutationFn: markConversationRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    },
  });
  markReadRef.current = markReadMutation.mutate;

  // Socket.IO connection for chat events
  useEffect(() => {
    if (!user) return;
    const socket = createCampuslySocket();
    socketRef.current = socket;

    socket.on('chat:message:new', (msg: ChatMessage) => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      if (msg.conversationId === selectedId) {
        void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', selectedId] });
        if (msg.senderId !== user.id) {
          markReadRef.current(msg.conversationId);
        }
      }
    });

    socket.on('chat:message:deleted', () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      if (selectedId) {
        void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', selectedId] });
      }
    });

    socket.on('chat:read', () => {
      if (selectedId) {
        void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', selectedId] });
      }
    });

    socket.on('chat:conversation:activity', () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    });

    socket.on('chat:conversation:added', () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    });

    socket.on('chat:conversation:updated', () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    });

    socket.on('presence:changed', () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    });

    socket.on('chat:typing', (payload: { conversationId: string; userId: string }) => {
      if (payload.conversationId === selectedId && payload.userId !== user.id) {
        setTypingUsers((prev) => ({ ...prev, [payload.userId]: true }));
      }
    });

    socket.on('chat:stop-typing', (payload: { conversationId: string; userId: string }) => {
      if (payload.conversationId === selectedId) {
        setTypingUsers((prev) => {
          const next = { ...prev };
          delete next[payload.userId];
          return next;
        });
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, selectedId, queryClient]);

  // Join active chat room & mark read
  useEffect(() => {
    const socket = socketRef.current;
    if (!selectedId || !user) return;
    setTypingUsers({});
    socket?.emit('chat:join', selectedId);
    markReadRef.current(selectedId);
    return () => {
      socket?.emit('chat:leave', selectedId);
    };
  }, [selectedId, user]);

  // Scroll to bottom when new messages arrive on the latest page
  useEffect(() => {
    if (!msgSearch && messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, selectedId, msgSearch]);

  const sendMutation = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) => sendMessage(id, content),
    onSuccess: () => {
      setDraft('');
      setErrorBanner(null);
      if (selectedId) {
        socketRef.current?.emit('chat:stop-typing', { conversationId: selectedId });
        void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', selectedId] });
      }
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to send message';
      setErrorBanner(msg);
    },
  });

  const attachmentMutation = useMutation({
    mutationFn: ({ id, file, caption }: { id: string; file: File; caption?: string }) =>
      sendAttachment(id, file, caption),
    onSuccess: () => {
      setDraft('');
      setErrorBanner(null);
      if (selectedId) {
        void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', selectedId] });
      }
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to upload attachment';
      setErrorBanner(msg);
    },
  });

  const deleteMsgMutation = useMutation({
    mutationFn: ({ messageId, scope }: { messageId: string; scope: 'self' | 'everyone' }) =>
      deleteMessage(messageId, scope),
    onSuccess: () => {
      if (selectedId) {
        void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', selectedId] });
      }
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    },
  });

  const muteMutation = useMutation({
    mutationFn: ({ id, muted }: { id: string; muted: boolean }) =>
      toggleMuteConversation(id, muted),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] }),
  });

  const createDmMutation = useMutation({
    mutationFn: createDirectConversation,
    onSuccess: (conv) => {
      setNewDmOpen(false);
      setUserSearchText('');
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      setSearchParams({ conversationId: conv.id });
    },
  });

  const createGroupMutation = useMutation({
    mutationFn: createGroupConversation,
    onSuccess: (conv) => {
      setNewGroupOpen(false);
      setGroupNameInput('');
      setSelectedGroupUsers([]);
      setUserSearchText('');
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      setSearchParams({ conversationId: conv.id });
    },
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => renameConversation(id, name),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    },
  });

  const addMembersMutation = useMutation({
    mutationFn: ({ id, memberIds }: { id: string; memberIds: string[] }) =>
      addGroupMembers(id, memberIds),
    onSuccess: () => {
      setSelectedGroupUsers([]);
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: ({ id, userId }: { id: string; userId: string }) => removeGroupMember(id, userId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] }),
  });

  const leaveGroupMutation = useMutation({
    mutationFn: leaveGroup,
    onSuccess: () => {
      setGroupSettingsOpen(false);
      setSearchParams({});
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    },
  });

  function handleDraftChange(val: string) {
    setDraft(val);
    if (!selectedId) return;
    socketRef.current?.emit('chat:typing', { conversationId: selectedId });
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      socketRef.current?.emit('chat:stop-typing', { conversationId: selectedId });
    }, 1800);
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !draft.trim()) return;
    sendMutation.mutate({ id: selectedId, content: draft.trim() });
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Please sign in from the Profile page to use Campusly Chat.
        </p>
      </div>
    );
  }

  const filteredConversations = conversations.filter((c) => {
    const title = getConversationTitle(c, user.id).toLowerCase();
    return title.includes(convSearch.trim().toLowerCase());
  });

  const activeTypingNames = activeConv
    ? Object.keys(typingUsers)
        .map((uid) => activeConv.members.find((m) => m.userId === uid)?.user.name)
        .filter(Boolean)
    : [];

  return (
    <div className="mx-auto flex h-[calc(100vh-8.5rem)] max-w-6xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      {/* Left Sidebar: Conversations */}
      <aside
        className={`flex w-full flex-col border-r border-slate-200 dark:border-slate-800 md:w-80 lg:w-96 ${
          selectedId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-800">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">Messages</h1>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNewDmOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title="New direct message"
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setNewGroupOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title="New group chat"
            >
              <Users className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              placeholder="Search conversations..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {loadingConvs ? (
            <p className="p-6 text-center text-sm text-slate-500">Loading chats...</p>
          ) : filteredConversations.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">
              No conversations yet. Start a DM or group chat!
            </p>
          ) : (
            filteredConversations.map((conv) => {
              const title = getConversationTitle(conv, user.id);
              const dmPartner = getOtherDirectMember(conv, user.id);
              const isSelected = conv.id === selectedId;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSearchParams({ conversationId: conv.id })}
                  className={`flex w-full items-start gap-3 p-3.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    {title.slice(0, 2).toUpperCase()}
                    {dmPartner?.online && (
                      <span
                        className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900"
                        title="Online"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {title}
                      </p>
                      <div className="flex items-center gap-1">
                        {conv.isMuted && <BellOff className="h-3.5 w-3.5 text-slate-400" />}
                        {conv.unreadCount > 0 && (
                          <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {conv.lastMessage
                        ? conv.lastMessage.deletedForEveryone
                          ? 'Message deleted'
                          : `${conv.lastMessage.sender.name}: ${conv.lastMessage.content}`
                        : conv.type === 'COURSE'
                          ? 'Course group chat'
                          : 'No messages yet'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Pane: Active Chat Window */}
      <section className={`flex flex-1 flex-col ${selectedId ? 'flex' : 'hidden md:flex'}`}>
        {!activeConv ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <Users className="h-10 w-10 text-slate-300 dark:text-slate-700" />
            <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">
              Select a conversation or start a new chat
            </p>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSearchParams({})}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {getConversationTitle(activeConv, user.id)}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeTypingNames.length > 0
                      ? `${activeTypingNames.join(', ')} typing...`
                      : activeConv.type === 'DIRECT'
                        ? getOtherDirectMember(activeConv, user.id)?.online
                          ? 'Online'
                          : 'Offline'
                        : `${activeConv.members.length} members`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMsgSearchOpen((v) => !v)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Search messages"
                >
                  <Search className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    muteMutation.mutate({ id: activeConv.id, muted: !activeConv.isMuted })
                  }
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title={activeConv.isMuted ? 'Unmute conversation' : 'Mute conversation'}
                >
                  {activeConv.isMuted ? (
                    <BellOff className="h-4 w-4 text-amber-500" />
                  ) : (
                    <Bell className="h-4 w-4" />
                  )}
                </button>
                {activeConv.type !== 'DIRECT' && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenameInput(activeConv.name ?? '');
                      setGroupSettingsOpen(true);
                    }}
                    className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Group info & members"
                  >
                    <Settings2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </header>

            {msgSearchOpen && (
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-800 dark:bg-slate-800/50">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={msgSearch}
                  onChange={(e) => setMsgSearch(e.target.value)}
                  placeholder="Search within this conversation..."
                  className="flex-1 bg-transparent text-sm text-slate-900 focus:outline-none dark:text-white"
                />
                {msgSearch && (
                  <button
                    type="button"
                    onClick={() => setMsgSearch('')}
                    className="text-xs text-slate-500 hover:text-slate-700"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {/* Messages List */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {hasNextPage && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => void fetchNextPage()}
                    disabled={isFetchingNextPage}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {isFetchingNextPage ? 'Loading older...' : 'Load older messages'}
                  </button>
                </div>
              )}

              {loadingMessages ? (
                <p className="text-center text-sm text-slate-500">Loading messages...</p>
              ) : messages.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">
                  No messages yet. Say hello!
                </p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderId === user.id;
                  const isReadByOther = msg.readByIds.some((id) => id !== msg.senderId);
                  const isDelivered = msg.deliveredToIds.some((id) => id !== msg.senderId);
                  const attachmentEndpoint = `/api/v1/chat/conversations/${activeConv.id}/attachments/${msg.id}`;

                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      {!isMine && activeConv.type !== 'DIRECT' && (
                        <span className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {msg.sender.name}
                        </span>
                      )}

                      <div className="flex max-w-[80%] items-end gap-2">
                        {isMine && !msg.deletedForEveryone && (
                          <div className="hidden items-center gap-1 group-hover:flex">
                            <button
                              type="button"
                              onClick={() =>
                                deleteMsgMutation.mutate({ messageId: msg.id, scope: 'everyone' })
                              }
                              className="rounded p-1 text-slate-400 hover:text-rose-600"
                              title="Delete for everyone"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        <div
                          className={`rounded-2xl px-3.5 py-2 text-sm ${
                            msg.deletedForEveryone
                              ? 'border border-slate-200 bg-slate-50 italic text-slate-400 dark:border-slate-800 dark:bg-slate-800/40'
                              : isMine
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {!msg.deletedForEveryone && msg.type === 'IMAGE' && (
                            <div className="mb-2 overflow-hidden rounded-xl">
                              <ProtectedImage
                                apiPath={attachmentEndpoint}
                                alt={msg.attachmentName || 'Attachment'}
                                className="max-h-64 w-auto rounded-xl object-cover"
                              />
                            </div>
                          )}

                          {!msg.deletedForEveryone && msg.type === 'FILE' && (
                            <button
                              type="button"
                              onClick={() =>
                                void downloadChatAttachment(
                                  activeConv.id,
                                  msg.id,
                                  msg.attachmentName || 'attachment',
                                )
                              }
                              className={`mb-1.5 flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium ${
                                isMine
                                  ? 'bg-indigo-700/70 text-white hover:bg-indigo-700'
                                  : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-700 dark:text-slate-100'
                              }`}
                            >
                              <FileText className="h-4 w-4 shrink-0" />
                              <span className="max-w-44 truncate">{msg.attachmentName}</span>
                              <Download className="h-3.5 w-3.5 shrink-0" />
                            </button>
                          )}

                          {msg.content && (
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                          )}

                          <div
                            className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                              isMine ? 'text-indigo-200' : 'text-slate-400'
                            }`}
                          >
                            <span>
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isMine &&
                              !msg.deletedForEveryone &&
                              (isReadByOther ? (
                                <CheckCheck className="h-3.5 w-3.5 text-sky-300" />
                              ) : isDelivered ? (
                                <CheckCheck className="h-3.5 w-3.5" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              ))}
                          </div>
                        </div>

                        {!isMine && !msg.deletedForEveryone && (
                          <button
                            type="button"
                            onClick={() =>
                              deleteMsgMutation.mutate({ messageId: msg.id, scope: 'self' })
                            }
                            className="hidden rounded p-1 text-slate-400 hover:text-rose-600 group-hover:block"
                            title="Delete for me"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {errorBanner && (
              <div className="flex items-center justify-between bg-rose-50 px-4 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                <span>{errorBanner}</span>
                <button type="button" onClick={() => setErrorBanner(null)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Message Composer */}
            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
            >
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && activeConv) {
                    attachmentMutation.mutate({
                      id: activeConv.id,
                      file,
                      caption: draft.trim() || undefined,
                    });
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={attachmentMutation.isPending}
                className="rounded-xl p-2.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Attach file or image"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                placeholder="Type a message..."
                maxLength={2000}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={!draft.trim() || sendMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        )}
      </section>

      {/* New DM Modal */}
      {newDmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Start Direct Message
              </h3>
              <button type="button" onClick={() => setNewDmOpen(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <input
              type="text"
              value={userSearchText}
              onChange={(e) => setUserSearchText(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {searchedUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => createDmMutation.mutate(u.id)}
                  className="flex w-full items-center justify-between px-2 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{u.name}</p>
                    <p className="text-xs text-slate-500">
                      {u.role} {u.department ? `• ${u.department.code}` : ''}
                    </p>
                  </div>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      u.online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* New Group Modal */}
      {newGroupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Create Group Chat
              </h3>
              <button type="button" onClick={() => setNewGroupOpen(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                value={groupNameInput}
                onChange={(e) => setGroupNameInput(e.target.value)}
                placeholder="Group name (e.g. Hackathon Team)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="text"
                value={userSearchText}
                onChange={(e) => setUserSearchText(e.target.value)}
                placeholder="Search members to add..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {searchedUsers.map((u) => {
                  const checked = selectedGroupUsers.includes(u.id);
                  return (
                    <label
                      key={u.id}
                      className="flex cursor-pointer items-center justify-between px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {u.name}
                        </p>
                        <p className="text-xs text-slate-500">{u.role}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedGroupUsers((prev) =>
                            checked ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                          )
                        }
                      />
                    </label>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={!groupNameInput.trim() || selectedGroupUsers.length === 0}
                onClick={() =>
                  createGroupMutation.mutate({
                    name: groupNameInput.trim(),
                    memberIds: selectedGroupUsers,
                  })
                }
                className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                Create Group ({selectedGroupUsers.length} selected)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Group Info & Settings Modal */}
      {groupSettingsOpen && activeConv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Group Settings</h3>
              <button type="button" onClick={() => setGroupSettingsOpen(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>

            {activeConv.myRole === 'ADMIN' && (
              <div className="mb-4 flex gap-2">
                <input
                  type="text"
                  value={renameInput}
                  onChange={(e) => setRenameInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    renameMutation.mutate({ id: activeConv.id, name: renameInput.trim() })
                  }
                  className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Rename
                </button>
              </div>
            )}

            <p className="mb-2 text-xs font-semibold uppercase text-slate-500">
              Members ({activeConv.members.length})
            </p>
            <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {activeConv.members.map((m) => (
                <div key={m.userId} className="flex items-center justify-between py-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {m.user.name} {m.role === 'ADMIN' && '(Admin)'}
                    </p>
                    <p className="text-xs text-slate-500">{m.user.role}</p>
                  </div>
                  {activeConv.type === 'GROUP' &&
                    activeConv.myRole === 'ADMIN' &&
                    m.userId !== user.id && (
                      <button
                        type="button"
                        onClick={() =>
                          removeMemberMutation.mutate({ id: activeConv.id, userId: m.userId })
                        }
                        className="text-xs text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                </div>
              ))}
            </div>

            {activeConv.type === 'GROUP' && activeConv.myRole === 'ADMIN' && (
              <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <UserPlus className="h-3.5 w-3.5" /> Add Member
                </p>
                <div className="max-h-32 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {searchedUsers
                    .filter((u) => !activeConv.members.some((m) => m.userId === u.id))
                    .slice(0, 10)
                    .map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          addMembersMutation.mutate({ id: activeConv.id, memberIds: [u.id] })
                        }
                        className="flex w-full items-center justify-between py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <span className="text-slate-800 dark:text-slate-200">{u.name}</span>
                        <span className="text-indigo-600">+ Add</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {activeConv.type === 'GROUP' && (
              <button
                type="button"
                onClick={() => leaveGroupMutation.mutate(activeConv.id)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
              >
                <LogOut className="h-3.5 w-3.5" /> Leave Group
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
