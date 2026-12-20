import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import {
  AVATARS,
  QUICK_REACTIONS,
  type ChatMessage,
  type QuickReaction,
  type QuickReactionEmoji,
} from '@/core';
import { BrutalButton, cn } from '@/shared/ui';

export const MAX_CHAT_LENGTH = 200;
export const MAX_CHAT_MESSAGES = 50;
export const CHAT_RATE_LIMIT_MS = 1_000;

export interface RoomChatProps {
  messages: ChatMessage[];
  reactions?: QuickReaction[];
  mySeatId: string;
  onSendMessage: (text: string) => void | Promise<void>;
  onSendReaction: (emoji: QuickReactionEmoji) => void | Promise<void>;
  className?: string;
  disabled?: boolean;
}

function getAvatarEmoji(avatarId: string): string {
  return AVATARS.find((item) => item.id === avatarId)?.emoji ?? '🎮';
}

export function RoomChat({
  messages,
  reactions = [],
  mySeatId,
  onSendMessage,
  onSendReaction,
  className,
  disabled = false,
}: RoomChatProps) {
  const [draft, setDraft] = useState('');
  const [rateLimitHint, setRateLimitHint] = useState<string | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listEndRef = useRef<HTMLDivElement>(null);

  const visibleMessages = messages.slice(-MAX_CHAT_MESSAGES);
  const recentReactions = reactions.slice(-4);

  useEffect(() => {
    const target = listEndRef.current;
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [visibleMessages.length]);

  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) {
        clearTimeout(hintTimerRef.current);
      }
    };
  }, []);

  function showRateLimitMessage() {
    setRateLimitHint('Bạn gửi hơi nhanh, vui lòng chờ 1 giây.');
    if (hintTimerRef.current !== null) {
      clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = setTimeout(() => {
      setRateLimitHint(null);
      hintTimerRef.current = null;
    }, CHAT_RATE_LIMIT_MS);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;

    const trimmed = draft.trim().slice(0, MAX_CHAT_LENGTH);
    if (trimmed.length === 0) return;

    const now = Date.now();
    if (
      lastSentAtRef.current > 0 &&
      now - lastSentAtRef.current < CHAT_RATE_LIMIT_MS
    ) {
      showRateLimitMessage();
      return;
    }

    lastSentAtRef.current = now;
    setRateLimitHint(null);
    setDraft('');
    void onSendMessage(trimmed);
  }

  return (
    <section
      aria-label="Trò chuyện phòng"
      className={cn(
        'flex flex-col rounded-lg border-2 border-border bg-surface text-ink shadow-brutal overflow-hidden',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b-2 border-border bg-surface-alt px-3 py-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-ink" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-ink">
            Trò chuyện nhanh
          </h3>
        </div>
        <span className="font-mono text-xs font-bold text-ink-muted">
          {visibleMessages.length}/{MAX_CHAT_MESSAGES}
        </span>
      </div>

      {recentReactions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b-2 border-border bg-bg px-3 py-1.5">
          {recentReactions.map((item) => (
            <span
              key={item.id}
              className="inline-flex items-center gap-1 rounded-full border-2 border-border bg-surface px-2 py-0.5 text-xs font-bold shadow-brutal-sm"
            >
              <span aria-hidden="true">{item.emoji}</span>
              <span className="max-w-[96px] truncate text-ink">
                {item.displayName}
              </span>
            </span>
          ))}
        </div>
      ) : null}

      <div className="flex-1 min-h-[160px] max-h-[280px] overflow-y-auto p-3 flex flex-col gap-2 bg-bg">
        {visibleMessages.length === 0 ? (
          <p className="my-auto text-center text-xs font-medium text-ink-muted">
            Chưa có tin nhắn nào. Hãy gửi lời chào hoặc biểu cảm!
          </p>
        ) : (
          visibleMessages.map((message) => {
            const isMine = message.seatId === mySeatId;
            return (
              <div
                key={message.id}
                className={cn(
                  'flex flex-col gap-0.5 max-w-[90%]',
                  isMine ? 'self-end items-end' : 'self-start items-start'
                )}
              >
                <span className="flex items-center gap-1 text-[11px] font-bold text-ink-muted">
                  <span aria-hidden="true">{getAvatarEmoji(message.avatarId)}</span>
                  <span>{isMine ? 'Bạn' : message.displayName}</span>
                </span>
                <div
                  className={cn(
                    'rounded-md border-2 border-border px-2.5 py-1.5 text-sm leading-snug break-words shadow-brutal-sm',
                    isMine
                      ? 'bg-primary text-primary-ink'
                      : 'bg-surface text-ink'
                  )}
                >
                  {message.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      <div className="border-t-2 border-border bg-surface p-2.5 flex flex-col gap-2">
        <div
          className="grid grid-cols-6 gap-1"
          role="group"
          aria-label="Biểu cảm nhanh"
        >
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              disabled={disabled}
              aria-label={`Biểu cảm ${emoji}`}
              onClick={() => void onSendReaction(emoji)}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border-2 border-border bg-surface-alt text-lg shadow-brutal-sm cursor-pointer transition-transform duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-55 disabled:cursor-not-allowed"
            >
              {emoji}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            disabled={disabled}
            maxLength={MAX_CHAT_LENGTH}
            placeholder="Nhập tin nhắn..."
            aria-label="Nội dung tin nhắn"
            onChange={(event) => {
              setDraft(event.target.value.slice(0, MAX_CHAT_LENGTH));
            }}
            className="min-h-[44px] flex-1 min-w-0 rounded-md border-2 border-border bg-surface px-3 py-2 text-sm font-medium text-ink placeholder:text-ink-muted shadow-brutal-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:opacity-55"
          />
          <BrutalButton
            type="submit"
            variant="primary"
            size="md"
            disabled={disabled || draft.trim().length === 0}
            aria-label="Gửi tin nhắn"
            className="shrink-0 px-3"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Gửi</span>
          </BrutalButton>
        </form>

        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
          <span className="text-danger">{rateLimitHint ?? ''}</span>
          <span className="font-mono text-ink-muted">
            {draft.length}/{MAX_CHAT_LENGTH}
          </span>
        </div>
      </div>
    </section>
  );
}
