import { useEffect } from 'react';
import { ArrowUpRight, Check, Star, X } from 'lucide-react';
import type { ImportantTopicEntry } from '../utils/studyLogic';
import { resolveSubjectDisplayColor } from '../utils/studyLogic';

interface ImportantTopicsDrawerProps {
  open: boolean;
  items: ImportantTopicEntry[];
  onClose: () => void;
  onToggleComplete: (item: ImportantTopicEntry) => void;
  onUnstar: (item: ImportantTopicEntry) => void;
  onJumpToTopic: (subjectId: string, chapterId: string) => void;
}

/**
 * Global slide-over drawer displaying every starred important topic mapped to
 * its exact parent chapter across all subjects.
 */
export function ImportantTopicsDrawer({
  open,
  items,
  onClose,
  onToggleComplete,
  onUnstar,
  onJumpToTopic,
}: ImportantTopicsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#13111C]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="important-drawer-title"
    >
      <button
        type="button"
        aria-label="Close important topics drawer"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <aside className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-light)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-light)] px-6 py-4">
          <div className="min-w-0">
            <h2
              id="important-drawer-title"
              className="font-display flex items-center gap-2 text-base font-semibold text-[var(--text-main)]"
            >
              <Star
                className="h-4 w-4 shrink-0 fill-[var(--accent-gold)] text-[var(--accent-gold)]"
                aria-hidden="true"
              />
              <span className="truncate">All Important Topics ({items.length})</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Starred high-weightage topics across every subject
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {items.length === 0 ? (
            <div className="py-12 text-center">
              <Star
                className="mx-auto h-7 w-7 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <p className="mt-2 font-display text-sm font-semibold text-[var(--text-main)]">
                No important topics highlighted yet
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Star any topic in your chapters with ⭐ to pin it here for quick revision.
              </p>
            </div>
          ) : (
            <ul
              className="divide-y divide-[var(--border-light)]"
              aria-label="All starred important topics"
            >
              {items.map((item) => (
                <li
                  key={item.topicId}
                  className="flex items-start gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <button
                    type="button"
                    onClick={() => onToggleComplete(item)}
                    aria-label={
                      item.topicCompleted
                        ? `Uncheck topic "${item.topicTitle}"`
                        : `Mark topic "${item.topicTitle}" complete`
                    }
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      item.topicCompleted
                        ? 'border-[var(--primary-action)] bg-[var(--primary-action)] text-[var(--primary-contrast)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent hover:border-[var(--primary)]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onJumpToTopic(item.subjectId, item.chapterId)}
                      className="group block w-full text-left"
                    >
                      <p
                        className={`text-sm font-medium transition-colors group-hover:text-[var(--primary-text)] ${
                          item.topicCompleted
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-main)]'
                        }`}
                      >
                        {item.topicTitle} — Chapter: {item.chapterTitle}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: resolveSubjectDisplayColor(item.subjectColor),
                          }}
                          aria-hidden="true"
                        />
                        <span className="font-medium text-[var(--text-secondary)]">
                          {item.subjectName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            item.topicCompleted
                              ? 'font-medium text-[var(--primary-text)]'
                              : ''
                          }
                        >
                          {item.topicStatus}
                        </span>
                        <ArrowUpRight
                          className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </p>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onUnstar(item)}
                    aria-label={`Remove "${item.topicTitle}" from important topics`}
                    title="Unstar topic"
                    className="shrink-0 rounded-lg p-1.5 text-[var(--accent-gold)] transition-colors hover:bg-[var(--accent-gold-soft)]"
                  >
                    <Star
                      className="h-3.5 w-3.5 fill-[var(--accent-gold)]"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
