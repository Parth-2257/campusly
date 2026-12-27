import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Bot, ExternalLink, Send, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../context/AuthContext';
import { extractApiErrorMessage } from '../../../lib/api';
import { sendChatMessage, submitChatFeedback, type ChatMessage } from '../api';

export default function FloatingChatWidget() {
  const { user } = useAuth();
  const { t, i18n } = useTranslation('chatbot');
  const [open, setOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const lang = i18n.language?.startsWith('hi') ? 'hi' : 'en';

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    setInput('');
    try {
      const res = await sendChatMessage({ conversationId, message: text, language: lang });
      setConversationId(res.conversationId);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
    } catch (err) {
      setError(extractApiErrorMessage(err));
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  const handleFeedback = async (messageId: string, feedback: 'UP' | 'DOWN') => {
    try {
      await submitChatFeedback(messageId, feedback);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, feedback } : m)));
    } catch {
      // ignore non-fatal feedback error
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open ? (
        <div className="flex h-[460px] w-[340px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 sm:w-[380px]">
          <div className="flex items-center justify-between bg-indigo-600 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5" />
              <span className="text-sm font-semibold">{t('title')}</span>
            </div>
            <div className="flex items-center gap-1">
              <Link
                to="/chatbot"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 hover:bg-indigo-500"
                title={t('openFull')}
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 hover:bg-indigo-500"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3">
            {messages.length === 0 && (
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {t('emptyPrompt')}
              </p>
            )}
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'USER' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                    msg.role === 'USER'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                  }`}
                >
                  {msg.role === 'ASSISTANT' && (msg.isMock || msg.provider === 'faq-kb') && (
                    <span className="mb-1 inline-block rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-slate-900 dark:text-indigo-300">
                      {msg.provider === 'faq-kb' ? t('faqBadge') : t('mockBadge')}
                    </span>
                  )}
                  <div>{msg.content}</div>
                </div>
                {msg.role === 'ASSISTANT' && (
                  <div className="mt-1 flex items-center gap-1">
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
                      <ThumbsUp className="h-3 w-3" />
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
                      <ThumbsDown className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            ))}
            {sending && <p className="text-xs italic text-slate-400">{t('thinking')}</p>}
            {error && <p className="text-xs text-rose-600">{error}</p>}
          </div>

          <p className="border-t border-slate-100 px-3 py-1.5 text-[10px] text-slate-400 dark:border-slate-800">
            {t('disclaimer')}
          </p>

          <form
            onSubmit={(e) => void handleSend(e)}
            className="flex gap-2 border-t border-slate-200 p-2.5 dark:border-slate-800"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('placeholder')}
              maxLength={1500}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="rounded-xl bg-indigo-600 p-2 text-white hover:bg-indigo-700 disabled:opacity-50"
              aria-label={t('send')}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-13 w-13 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-indigo-700"
          aria-label={t('title')}
        >
          <Bot className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
