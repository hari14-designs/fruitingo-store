'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSite } from '@/context/SiteContext';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

const SUGGESTIONS = [
  'What is Fruitingo banana powder made of?',
  'How much does the 250g pack cost?',
  'How do I use it in porridge?',
  'Is it good for babies?',
];

const SUGGESTIONS_TA = 'பொடி பற்றி மேலும் சொல்லுங்கள்';

const PRIVACY_NOTICE =
  'Your conversations are saved to your Fruitingo account so Fruity AI can remember previous chats. You can delete your conversations at any time.';
const PRIVACY_KEY = 'fruity_ai_privacy_seen';

function welcomeMessage(customerName?: string): ChatMessage {
  const greet = customerName ? `Hi ${customerName}! Welcome back to Fruitingo.` : 'Hi there! Welcome to Fruitingo.';
  return {
    role: 'assistant',
    content: `${greet} I'm Fruity AI — your guide to organic Nendran banana powder. Ask me about our products, ingredients, nutrition, or how to use it. I can chat in English or Tamil.`,
  };
}

export default function ChatWidget() {
  const { currentCustomer } = useSite();
  const customerName = currentCustomer?.firstName || currentCustomer?.displayName || undefined;

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [welcomeMessage()]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const greetedFor = useRef<string | null>(null);

  const isLoggedIn = !!currentCustomer;

  // Personalized greeting: refresh once per login identity.
  useEffect(() => {
    const key = currentCustomer?.customerId ?? 'guest';
    if (greetedFor.current === key) return;
    greetedFor.current = key;
    setConversationId(null);
    setMessages([welcomeMessage(customerName)]);
    setError(null);
  }, [currentCustomer?.customerId, customerName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Privacy notice on first open for logged-in users.
  useEffect(() => {
    if (open && isLoggedIn && typeof window !== 'undefined' && !localStorage.getItem(PRIVACY_KEY)) {
      setShowPrivacy(true);
    }
  }, [open, isLoggedIn]);

  const dismissPrivacy = () => {
    setShowPrivacy(false);
    try { localStorage.setItem(PRIVACY_KEY, '1'); } catch { /* ignore */ }
  };

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading, open, historyOpen]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const fetchConversations = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch('/api/chat/conversations');
      const json = await res.json();
      if (res.ok && json.success) setConversations(json.conversations || []);
      else setConversations([]);
    } catch {
      setConversations([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (historyOpen && isLoggedIn) fetchConversations();
  }, [historyOpen, isLoggedIn, fetchConversations]);

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    setInput('');
    setError(null);
    setHistoryOpen(false);

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(nextMessages);
    setLoading(true);

    // send only recent history (last 10) to keep payload small
    const history = nextMessages.slice(-11, -1).map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // omit conversationId entirely when null — the API rejects explicit null
        body: JSON.stringify({ message: content, history, ...(conversationId ? { conversationId } : {}) }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.reply) {
        throw new Error(json.error || 'Request failed');
      }
      if (json.conversationId) setConversationId(json.conversationId);
      // Server truth: 'saved' persisted, 'guest' ephemeral by design,
      // 'unavailable' means nothing was saved — tell the customer.
      if (json.memory === 'unavailable') {
        setSaveNotice('Chat saving is temporarily unavailable — this conversation will not appear in your history.');
      } else if (json.memory === 'saved') {
        setSaveNotice(null);
      }
      setMessages((prev) => [...prev, { role: 'assistant', content: String(json.reply) }]);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setMessages([welcomeMessage(customerName)]);
    setConversationId(null);
    setHistoryOpen(false);
    setError(null);
    setInput('');
  };

  const openConversation = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/chat/conversations/${id}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not load conversation');
      setConversationId(id);
      const loaded: ChatMessage[] = (json.messages || []).map((m: { role: string; content: string }) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      }));
      setMessages(loaded.length ? loaded : [welcomeMessage(customerName)]);
      setHistoryOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load conversation');
    }
  };

  const deleteConversation = async (id: string) => {
    if (!window.confirm('Delete this conversation? This cannot be undone.')) return;
    try {
      const res = await fetch(`/api/chat/conversations/${id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      // Only clear UI after the database confirms deletion.
      if (!res.ok || !json.success) throw new Error(json.error || 'Delete failed');
      if (conversationId === id) reset();
      fetchConversations();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not delete the conversation.');
    }
  };

  const deleteAll = async () => {
    if (!window.confirm('Delete ALL your chat history? This cannot be undone.')) return;
    try {
      const res = await fetch('/api/chat/conversations', { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || 'Delete failed');
      reset();
      fetchConversations();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not delete chat history.');
    }
  };

  const fmtDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    } catch {
      return '';
    }
  };

  return (
    <>
      {/* Floating action button */}
      <button
        className="fruity-ai-fab"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close Fruity AI chat' : 'Open Fruity AI chat'}
        aria-expanded={open}
      >
        {open ? (
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
          </svg>
        )}
        {!open && <span className="fruity-ai-dot" aria-hidden="true" />}
      </button>

      {/* Chat panel */}
      {open && (
        <div className="fruity-ai-panel" role="dialog" aria-label="Fruity AI assistant">
          <div className="fruity-ai-header">
            <div className="fruity-ai-header-info">
              <span className="fruity-ai-avatar" aria-hidden="true">FI</span>
              <div>
                <strong>Fruity AI</strong>
                <span className="fruity-ai-status">Online · English &amp; தமிழ்</span>
              </div>
            </div>
            <div className="fruity-ai-header-actions">
              {isLoggedIn && (
                <button
                  onClick={() => setHistoryOpen((v) => !v)}
                  title={historyOpen ? 'Back to chat' : 'Chat history'}
                  aria-label="Chat history"
                  className={historyOpen ? 'fruity-ai-active' : ''}
                >
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v5h5" /><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8" /><path d="M12 7v5l4 2" /></svg>
                </button>
              )}
              <button onClick={reset} title="Start a new conversation" aria-label="Reset conversation">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></svg>
              </button>
              <button onClick={() => setOpen(false)} title="Close" aria-label="Close chat">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
          </div>

          {showPrivacy && (
            <div className="fruity-ai-privacy" role="note">
              <p>{PRIVACY_NOTICE}</p>
              <button onClick={dismissPrivacy}>Got it</button>
            </div>
          )}
          {saveNotice && !historyOpen && (
            <div className="fruity-ai-savenotice" role="status">
              {saveNotice}
              <button onClick={() => setSaveNotice(null)} aria-label="Dismiss">×</button>
            </div>
          )}

          {historyOpen && isLoggedIn ? (
            <div className="fruity-ai-history">
              <div className="fruity-ai-history-head">
                <strong>Chat history</strong>
                {conversations.length > 0 && (
                  <button className="fruity-ai-delete-all" onClick={deleteAll}>Delete all</button>
                )}
              </div>
              {historyLoading ? (
                <p className="fruity-ai-history-empty">Loading…</p>
              ) : conversations.length === 0 ? (
                <p className="fruity-ai-history-empty">No saved conversations yet.</p>
              ) : (
                <ul>
                  {conversations.map((c) => (
                    <li key={c.id} className={c.id === conversationId ? 'fruity-ai-history-active' : ''}>
                      <button className="fruity-ai-history-item" onClick={() => openConversation(c.id)}>
                        <span className="fruity-ai-history-title">{c.title}</span>
                        <span className="fruity-ai-history-date">{fmtDate(c.updatedAt)}</span>
                      </button>
                      <button
                        className="fruity-ai-history-delete"
                        onClick={() => deleteConversation(c.id)}
                        aria-label={`Delete conversation ${c.title}`}
                        title="Delete"
                      >
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /></svg>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <>
              <div className="fruity-ai-messages" ref={listRef}>
                {messages.map((m, i) => (
                  <div key={i} className={`fruity-ai-msg fruity-ai-msg-${m.role}`}>
                    {m.content}
                  </div>
                ))}
                {loading && (
                  <div className="fruity-ai-msg fruity-ai-msg-assistant fruity-ai-typing" aria-label="Fruity AI is typing">
                    <span /><span /><span />
                  </div>
                )}
                {error && (
                  <div className="fruity-ai-error" role="alert">
                    {error}
                    <button onClick={() => setError(null)}>Dismiss</button>
                  </div>
                )}
              </div>

              {messages.length === 1 && !loading && (
                <div className="fruity-ai-suggestions">
                  {SUGGESTIONS.slice(0, 4).map((s, i) => (
                    <button key={i} onClick={() => send(s)}>{s}</button>
                  ))}
                  <button onClick={() => send('பொடி பற்றி தமிழில் சொல்லுங்கள்')}>{SUGGESTIONS_TA}</button>
                </div>
              )}

              <form
                className="fruity-ai-input"
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about Fruitingo… (English or தமிழ்)"
                  maxLength={2000}
                  disabled={loading}
                />
                <button type="submit" disabled={loading || !input.trim()} aria-label="Send message">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2L11 13" /><path d="M22 2l-7 20-4-9-9-4 20-7z" /></svg>
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </>
  );
}
