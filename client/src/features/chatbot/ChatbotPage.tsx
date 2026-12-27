import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, BookOpen, MessageSquarePlus, Send, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  clearAllConversations,
  createFaq,
  deleteConversation,
  deleteFaq,
  fetchConversation,
  fetchConversations,
  fetchFaqs,
  sendChatMessage,
  submitChatFeedback,
} from './api';

export default function ChatbotPage() {
  const { user } = useAuth();
  const { t, i18n } = useTranslation('chatbot');
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'chat' | 'faq'>('chat');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState('');
  const [remainingDaily, setRemainingDaily] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // FAQ form state (Admin)
  const [faqCategory, setFaqCategory] = useState('Academics');
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');
  const [faqQHi, setFaqQHi] = useState('');
  const [faqAHi, setFaqAHi] = useState('');
  const [faqKeywords, setFaqKeywords] = useState('');

  const lang = i18n.language?.startsWith('hi') ? 'hi' : 'en';

  const convsQuery = useQuery({
    queryKey: ['chatbot', 'conversations'],
    queryFn: fetchConversations,
    enabled: Boolean(user),
  });

  const activeConvQuery = useQuery({
    queryKey: ['chatbot', 'conversation', activeConvId],
    queryFn: () => fetchConversation(activeConvId!),
    enabled: Boolean(user && activeConvId),
  });

  const faqsQuery = useQuery({
    queryKey: ['chatbot', 'faqs', user?.role === 'ADMIN'],
    queryFn: () => fetchFaqs(user?.role === 'ADMIN'),
    enabled: Boolean(user && tab === 'faq'),
  });

  const sendMutation = useMutation({
    mutationFn: (text: string) =>
      sendChatMessage({
        conversationId: activeConvId ?? undefined,
        message: text,
        language: lang,
      }),
    onSuccess: (res) => {
      setActiveConvId(res.conversationId);
      setRemainingDaily(res.remainingDaily);
      setMessageInput('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['chatbot', 'conversations'] });
      void queryClient.invalidateQueries({
        queryKey: ['chatbot', 'conversation', res.conversationId],
      });
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const text = messageInput.trim();
    if (!text || sendMutation.isPending) return;
    sendMutation.mutate(text);
  };

  const handleDeleteConv = async (id: string) => {
    await deleteConversation(id);
    if (activeConvId === id) setActiveConvId(null);
    void queryClient.invalidateQueries({ queryKey: ['chatbot', 'conversations'] });
  };

  const handleClearAll = async () => {
    await clearAllConversations();
    setActiveConvId(null);
    void queryClient.invalidateQueries({ queryKey: ['chatbot', 'conversations'] });
  };

  const handleFeedback = async (messageId: string, feedback: 'UP' | 'DOWN') => {
    await submitChatFeedback(messageId, feedback);
    if (activeConvId) {
      void queryClient.invalidateQueries({ queryKey: ['chatbot', 'conversation', activeConvId] });
    }
  };

  const handleAddFaq = async (e: FormEvent) => {
    e.preventDefault();
    if (!faqQ.trim() || !faqA.trim()) return;
    await createFaq({
      category: faqCategory.trim() || 'General',
      question: faqQ.trim(),
      answer: faqA.trim(),
      questionHi: faqQHi.trim() || undefined,
      answerHi: faqAHi.trim() || undefined,
      keywords: faqKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
    });
    setFaqQ('');
    setFaqA('');
    setFaqQHi('');
    setFaqAHi('');
    setFaqKeywords('');
    void queryClient.invalidateQueries({ queryKey: ['chatbot', 'faqs'] });
  };

  const messages = activeConvQuery.data?.messages ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <Bot className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            {t('title')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium ${
              tab === 'chat'
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            {t('title')}
          </button>
          <button
            type="button"
            onClick={() => setTab('faq')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium ${
              tab === 'faq'
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            {t('faqTitle')}
          </button>
        </div>
      </div>

      {tab === 'chat' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
          {/* History sidebar */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setActiveConvId(null)}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <MessageSquarePlus className="h-4 w-4" />
              {t('newChat')}
            </button>
            <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {t('history')}
            </p>
            <div className="max-h-[420px] flex-1 space-y-1 overflow-y-auto">
              {(convsQuery.data ?? []).length === 0 && (
                <p className="px-2 py-3 text-xs text-slate-400">{t('noConversations')}</p>
              )}
              {(convsQuery.data ?? []).map((conv) => (
                <div
                  key={conv.id}
                  className={`flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-xs ${
                    activeConvId === conv.id
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className="flex-1 truncate text-left font-medium"
                  >
                    {conv.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteConv(conv.id)}
                    className="rounded p-1 text-slate-400 hover:text-rose-600"
                    title={t('deleteChat')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            {(convsQuery.data ?? []).length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearAll()}
                className="mt-3 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('clearHistory')}
              </button>
            )}
          </div>

          {/* Chat window */}
          <div className="flex h-[580px] flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {messages.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
                  {t('emptyPrompt')}
                </div>
              )}
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'USER' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'USER'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {msg.role === 'ASSISTANT' && (msg.isMock || msg.provider === 'faq-kb') && (
                      <div className="mb-1.5">
                        <span className="rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-slate-900 dark:text-indigo-300">
                          {msg.provider === 'faq-kb' ? t('faqBadge') : t('mockBadge')}
                        </span>
                      </div>
                    )}
                    {msg.content}
                    {msg.role === 'ASSISTANT' &&
                      Array.isArray(msg.sources) &&
                      msg.sources.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {msg.sources.map((s, idx) => (
                            <span
                              key={`${msg.id}-src-${idx}`}
                              className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-slate-900/70 dark:text-slate-300"
                            >
                              {s.label}
                            </span>
                          ))}
                        </div>
                      )}
                  </div>
                  {msg.role === 'ASSISTANT' && (
                    <div className="mt-1 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleFeedback(msg.id, 'UP')}
                        className={`rounded p-1 ${
                          msg.feedback === 'UP'
                            ? 'text-emerald-600'
                            : 'text-slate-400 hover:text-slate-600'
                        }`}
                        title={t('helpful')}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleFeedback(msg.id, 'DOWN')}
                        className={`rounded p-1 ${
                          msg.feedback === 'DOWN'
                            ? 'text-rose-600'
                            : 'text-slate-400 hover:text-slate-600'
                        }`}
                        title={t('notHelpful')}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {sendMutation.isPending && (
                <p className="text-sm italic text-slate-400">{t('thinking')}</p>
              )}
              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
                  {error}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-1.5 text-[11px] text-slate-400 dark:border-slate-800">
              <span>{t('disclaimer')}</span>
              {remainingDaily !== null && (
                <span>{t('dailyRemaining', { count: remainingDaily })}</span>
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="flex gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
            >
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder={t('placeholder')}
                maxLength={1500}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={sendMutation.isPending || !messageInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {t('send')}
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {user?.role === 'ADMIN' && (
            <form
              onSubmit={(e) => void handleAddFaq(e)}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-white sm:col-span-2">
                {t('addFaq')}
              </h2>
              <input
                value={faqCategory}
                onChange={(e) => setFaqCategory(e.target.value)}
                placeholder={t('category')}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                value={faqKeywords}
                onChange={(e) => setFaqKeywords(e.target.value)}
                placeholder={t('keywords')}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                value={faqQ}
                onChange={(e) => setFaqQ(e.target.value)}
                placeholder={t('questionEn')}
                required
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                value={faqQHi}
                onChange={(e) => setFaqQHi(e.target.value)}
                placeholder={t('questionHi')}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <textarea
                value={faqA}
                onChange={(e) => setFaqA(e.target.value)}
                placeholder={t('answerEn')}
                required
                rows={2}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <textarea
                value={faqAHi}
                onChange={(e) => setFaqAHi(e.target.value)}
                placeholder={t('answerHi')}
                rows={2}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  {t('addFaq')}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {(faqsQuery.data ?? []).map((faq) => (
              <div
                key={faq.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      {faq.category}
                    </span>
                    <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                      {lang === 'hi' && faq.questionHi ? faq.questionHi : faq.question}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {lang === 'hi' && faq.answerHi ? faq.answerHi : faq.answer}
                    </p>
                  </div>
                  {user?.role === 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() =>
                        void deleteFaq(faq.id).then(() =>
                          queryClient.invalidateQueries({ queryKey: ['chatbot', 'faqs'] }),
                        )
                      }
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
