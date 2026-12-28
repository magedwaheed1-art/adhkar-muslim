import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  MessageCircleQuestion,
  RefreshCw,
  SendHorizontal,
  Sparkles,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

interface StoredStep {
  type: string;
  [key: string]: unknown;
}

interface InstantQAViewProps {
  resetSignal: number;
}

const SESSION_KEY = 'majed_instant_qa_session_v1';
const CLIENT_TIMEOUT_MS = 40000;

const QUICK_PROMPTS = [
  'فسر لي آية',
  'إيه حكم التجويد ده',
  'اعمل لي خطة حفظ',
  'اسألني في اللي حفظته',
];

function createId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadSession(): { messages: ChatMessage[]; history: StoredStep[] } {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return { messages: [], history: [] };
    const parsed = JSON.parse(raw) as {
      messages?: unknown;
      history?: unknown;
    };
    const messages = Array.isArray(parsed.messages)
      ? (parsed.messages as ChatMessage[]).filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.text === 'string' &&
            typeof m.id === 'string'
        )
      : [];
    const history = Array.isArray(parsed.history)
      ? (parsed.history as StoredStep[]).filter(
          (s) => s && typeof s === 'object' && typeof s.type === 'string'
        )
      : [];
    return { messages, history };
  } catch {
    return { messages: [], history: [] };
  }
}

function saveSession(messages: ChatMessage[], history: StoredStep[]) {
  try {
    window.sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ messages, history: history.slice(-40) })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function clearSession() {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#0E3B2E] dark:text-[#DFCFA9]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const FormattedMessageText: React.FC<{ text: string; isUser: boolean }> = ({
  text,
  isUser,
}) => {
  if (isUser) {
    return (
      <p className="whitespace-pre-wrap break-words text-[15px] leading-[1.75]">
        {text}
      </p>
    );
  }

  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let keyCounter = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={`list-${keyCounter++}`}
        className="space-y-1.5 pr-4 my-2 list-disc marker:text-[#B89348]"
      >
        {listItems.map((item, idx) => (
          <li key={idx} className="text-[15px] leading-[1.8] break-words">
            {renderInlineBold(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-•*]|\d+[.)])\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      continue;
    }

    flushList();
    blocks.push(
      <p
        key={`p-${keyCounter++}`}
        className="text-[15px] leading-[1.85] break-words my-1 first:mt-0 last:mb-0"
      >
        {renderInlineBold(trimmed)}
      </p>
    );
  }
  flushList();

  return <div className="space-y-1">{blocks}</div>;
};

export const InstantQAView: React.FC<InstantQAViewProps> = ({ resetSignal }) => {
  const initialSession = useRef(loadSession());
  const [messages, setMessages] = useState<ChatMessage[]>(initialSession.current.messages);
  const [apiHistory, setApiHistory] = useState<StoredStep[]>(initialSession.current.history);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<{
    text: string;
    historySnapshot: StoredStep[];
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const prevResetSignalRef = useRef(resetSignal);

  useEffect(() => {
    saveSession(messages, apiHistory);
  }, [messages, apiHistory]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, errorMsg]);

  useEffect(() => {
    if (prevResetSignalRef.current === resetSignal) return;
    prevResetSignalRef.current = resetSignal;

    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setApiHistory([]);
    setInput('');
    setIsLoading(false);
    setErrorMsg(null);
    setFailedMessage(null);
    clearSession();
    window.setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.focus();
      }
    }, 50);
  }, [resetSignal]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const adjustTextareaHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  };

  const sendMessage = async (
    rawText: string,
    options?: { isRetry?: boolean; historySnapshot?: StoredStep[] }
  ) => {
    const text = rawText.trim();
    if (!text || isLoading) return;

    const historyToSend = options?.historySnapshot ?? apiHistory;
    setErrorMsg(null);
    setFailedMessage(null);

    if (!options?.isRetry) {
      const userMsg: ChatMessage = {
        id: createId(),
        role: 'user',
        text,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg('الإنترنت مقطوع عندك حالياً. اتأكد من الاتصال بالنت وجرب تاني.');
      setFailedMessage({ text, historySnapshot: historyToSend });
      return;
    }

    setIsLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

    try {
      const res = await fetch('/api/qa-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyToSend,
        }),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        steps?: StoredStep[];
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(
          data.error || 'حصلت مشكلة في الاتصال بالخدمة. جرب تبعت سؤالك تاني.'
        );
        setFailedMessage({ text, historySnapshot: historyToSend });
        return;
      }

      const replyText = typeof data.reply === 'string' ? data.reply.trim() : '';
      if (!replyText) {
        setErrorMsg('ما وصلش رد واضح المرة دي. جرب تاني لو سمحت.');
        setFailedMessage({ text, historySnapshot: historyToSend });
        return;
      }

      const assistantMsg: ChatMessage = {
        id: createId(),
        role: 'assistant',
        text: replyText,
        createdAt: Date.now(),
      };

      const userStep: StoredStep = {
        type: 'user_input',
        content: [{ type: 'text', text }],
      };
      const returnedSteps =
        Array.isArray(data.steps) && data.steps.length > 0
          ? data.steps
          : [{ type: 'model_output', content: [{ type: 'text', text: replyText }] }];

      setMessages((prev) => [...prev, assistantMsg]);
      setApiHistory([...historyToSend, userStep, ...returnedSteps].slice(-40));
    } catch (err) {
      const isAbort =
        err instanceof DOMException && err.name === 'AbortError';
      if (isAbort) {
        setErrorMsg('الرد أخد وقت أطول من المعتاد. تأكد من الإنترنت وجرب تاني.');
      } else {
        setErrorMsg('تعذر الاتصال بالإنترنت أو بالخادم. تأكد من اتصالك وجرب تاني.');
      }
      setFailedMessage({ text, historySnapshot: historyToSend });
    } finally {
      window.clearTimeout(timeoutId);
      abortRef.current = null;
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="h-[calc(100dvh-3.5rem-4rem)] lg:h-[calc(100dvh-3.5rem)] flex flex-col max-w-3xl mx-auto w-full">
      {/* Scrollable Chat Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && !isLoading && (
          <div className="min-h-full flex flex-col items-center justify-center text-center py-6 px-2">
            <div className="w-16 h-16 rounded-2xl bg-[#0E3B2E] text-[#DFCFA9] flex items-center justify-center shadow-sm mb-4 ring-1 ring-[#B89348]/40">
              <MessageCircleQuestion className="w-8 h-8" />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0E3B2E] dark:text-[#F7F2E7]">
              سؤال وجواب فوري
            </h2>
            <p className="text-sm text-[#5C6B63] dark:text-[#A9BDB4] mt-2 max-w-md leading-relaxed">
              اسألني في أي موضوع تحبه وهرد عليك بعربي بسيط وواضح. ولو سؤالك عن آية أو حديث هذكرلك المصدر بالظبط.
            </p>

            <div className="w-full max-w-md mt-6">
              <div className="text-xs font-semibold text-[#93702C] dark:text-[#DFCFA9] mb-2.5 flex items-center justify-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>ابدأ بسرعة بأحد الأسئلة دي</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="px-4 py-3 rounded-2xl bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] hover:border-[#B89348] active:scale-[0.98] text-sm font-bold text-[#0E3B2E] dark:text-[#F7F2E7] transition-all cursor-pointer text-right shadow-xs"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-3 shadow-xs ${
                  isUser
                    ? 'bg-[#0E3B2E] text-[#FFFCF5] dark:bg-[#175943] rounded-tr-sm'
                    : 'bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-[#1B2B25] dark:text-[#EDE5D2] rounded-tl-sm'
                }`}
              >
                <FormattedMessageText text={msg.text} isUser={isUser} />
                {!isUser && (
                  <div className="mt-2 pt-2 border-t border-[#E5DCC6]/70 dark:border-[#1E4739] flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => void handleCopy(msg.id, msg.text)}
                      aria-label="نسخ الرد"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#5C6B63] dark:text-[#A9BDB4] hover:bg-[#0E3B2E]/6 dark:hover:bg-white/5 cursor-pointer transition-colors"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex flex-col items-end">
            <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl rounded-tl-sm bg-[#FFFCF5] dark:bg-[#102820] border border-[#E5DCC6] dark:border-[#1E4739] text-sm text-[#5C6B63] dark:text-[#A9BDB4] shadow-xs">
              <div className="flex items-center gap-1" aria-hidden="true">
                <span className="w-2 h-2 rounded-full bg-[#B89348] animate-bounce [animation-delay:0ms]" />
                <span className="w-2 h-2 rounded-full bg-[#B89348] animate-bounce [animation-delay:150ms]" />
                <span className="w-2 h-2 rounded-full bg-[#B89348] animate-bounce [animation-delay:300ms]" />
              </div>
              <span className="font-medium">بيكتب الرد...</span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <p className="text-sm font-medium text-red-800 dark:text-red-200 leading-relaxed">
                {errorMsg}
              </p>
            </div>
            {failedMessage && (
              <button
                type="button"
                onClick={() =>
                  void sendMessage(failedMessage.text, {
                    isRetry: true,
                    historySnapshot: failedMessage.historySnapshot,
                  })
                }
                disabled={isLoading}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>إعادة المحاولة</span>
              </button>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Bottom Sticky Chat Input */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-[#E5DCC6] dark:border-[#1B3D31] bg-[#FFFCF5] dark:bg-[#0D211A] px-3 py-2.5 sm:px-4 sm:py-3"
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              adjustTextareaHeight();
            }}
            onKeyDown={handleKeyDown}
            placeholder="اكتب سؤالك هنا..."
            disabled={isLoading}
            className="flex-1 resize-none rounded-2xl border border-[#E5DCC6] dark:border-[#1E4739] bg-[#F7F2E7] dark:bg-[#091914] px-4 py-2.5 text-[15px] leading-relaxed text-[#1B2B25] dark:text-[#F7F2E7] placeholder:text-[#7A8982] focus:outline-none focus:border-[#B89348] max-h-32 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            aria-label="إرسال"
            className="shrink-0 inline-flex items-center justify-center gap-1.5 h-[46px] px-4 rounded-2xl bg-[#0E3B2E] hover:bg-[#175943] dark:bg-[#B89348] dark:hover:bg-[#C9A458] text-[#FFFCF5] dark:text-[#08271E] font-bold text-sm transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <SendHorizontal className="w-4 h-4 rotate-180" />
            <span>إرسال</span>
          </button>
        </div>
      </form>
    </div>
  );
};
