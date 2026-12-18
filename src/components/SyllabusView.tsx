import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  GripVertical,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { SUBJECT_COLOR_OPTIONS } from '../data/sampleWorkspace';
import type {
  Priority,
  Subject,
  SyllabusChapter,
  SyllabusTopic,
  TopicStatus,
} from '../types/study';
import {
  collectImportantTopics,
  computeSubjectProgress,
  formatOrdinalShort,
  formatStudySequenceRank,
  resolveSubjectDisplayColor,
  sortSyllabusItems,
} from '../utils/studyLogic';
import { ProgressDonut } from './ProgressDonut';

interface SyllabusViewProps {
  subjects: Subject[];
  selectedSubjectId: string | null;
  onSelectSubject: (subjectId: string | null) => void;
  focusChapterRequest?: { chapterId: string; nonce: number } | null;
  onAddSubject: (input: { name: string; code?: string; color: string }) => void;
  onUpdateSubject: (
    subjectId: string,
    updates: { name: string; code?: string; color: string }
  ) => void;
  onReorderSubject: (fromId: string, toId: string) => void;
  onMoveSubjectStep: (subjectId: string, direction: 'up' | 'down') => void;
  onRequestDeleteSubject: (subject: Subject) => void;
  onAddChapter: (subjectId: string, input: { title: string; priority: Priority }) => void;
  onUpdateChapter: (
    subjectId: string,
    chapterId: string,
    updates: Partial<Pick<SyllabusChapter, 'title' | 'priority'>>
  ) => void;
  onReorderChapter: (subjectId: string, fromId: string, toId: string) => void;
  onMoveChapterStep: (
    subjectId: string,
    chapterId: string,
    direction: 'up' | 'down'
  ) => void;
  onRequestDeleteChapter: (subjectId: string, chapter: SyllabusChapter) => void;
  onAddTopic: (
    subjectId: string,
    chapterId: string,
    input: {
      title: string;
      priority: Priority;
      targetPeriod?: string;
      isImportant: boolean;
    }
  ) => void;
  onUpdateTopic: (
    subjectId: string,
    chapterId: string,
    topicId: string,
    updates: Partial<SyllabusTopic>
  ) => void;
  onReorderTopic: (
    subjectId: string,
    chapterId: string,
    fromId: string,
    toId: string
  ) => void;
  onMoveTopicStep: (
    subjectId: string,
    chapterId: string,
    topicId: string,
    direction: 'up' | 'down'
  ) => void;
  onRequestDeleteTopic: (
    subjectId: string,
    chapterId: string,
    topic: SyllabusTopic
  ) => void;
}

const TARGET_PERIOD_SUGGESTIONS = [
  'Sep · Q1',
  'Oct · Q1',
  'Nov · Q2',
  'Dec · Q2',
  'Jan · Q3',
  'Feb · Q3',
  'Mar · Q4',
  'Apr · Q4',
];

const PRIORITY_BADGE_CLASS: Record<Priority, string> = {
  High: 'border-[var(--priority-high-border)] bg-[var(--priority-high-bg)] text-[var(--priority-high-text)]',
  Medium:
    'border-[var(--priority-medium-border)] bg-[var(--priority-medium-bg)] text-[var(--priority-medium-text)]',
  Low: 'border-[var(--priority-low-border)] bg-[var(--priority-low-bg)] text-[var(--priority-low-text)]',
};

export function SyllabusView({
  subjects,
  selectedSubjectId,
  onSelectSubject,
  focusChapterRequest = null,
  onAddSubject,
  onUpdateSubject,
  onReorderSubject,
  onMoveSubjectStep,
  onRequestDeleteSubject,
  onAddChapter,
  onUpdateChapter,
  onReorderChapter,
  onMoveChapterStep,
  onRequestDeleteChapter,
  onAddTopic,
  onUpdateTopic,
  onReorderTopic,
  onMoveTopicStep,
  onRequestDeleteTopic,
}: SyllabusViewProps) {
  const orderedSubjects = [...subjects].sort((a, b) => a.order - b.order);

  // Gracefully fall back to first subject if selectedSubjectId is null or legacy 'important-all'
  const activeSubject =
    orderedSubjects.find((s) => s.id === selectedSubjectId) ?? orderedSubjects[0] ?? null;

  const [viewMode, setViewMode] = useState<'all' | 'important'>('all');
  const [chapterSortMode, setChapterSortMode] = useState<
    'custom' | 'priority-desc' | 'priority-asc'
  >('custom');
  const [topicSortMode, setTopicSortMode] = useState<
    'custom' | 'priority-desc' | 'priority-asc'
  >('custom');
  // Collapsible chapter accordion state — honors incoming drawer jump or expands first chapter
  const initialFocusMatches = Boolean(
    focusChapterRequest &&
      activeSubject?.chapters.some((c) => c.id === focusChapterRequest.chapterId)
  );
  const [expandedChapterIds, setExpandedChapterIds] = useState<Set<string>>(() => {
    if (!activeSubject) return new Set();
    if (initialFocusMatches && focusChapterRequest) {
      return new Set([focusChapterRequest.chapterId]);
    }
    const firstChap = [...activeSubject.chapters].sort((a, b) => a.order - b.order)[0];
    return firstChap ? new Set([firstChap.id]) : new Set();
  });

  const prevSubjectIdRef = useRef<string | null>(activeSubject?.id ?? null);
  const prevChapterIdsRef = useRef<string[]>(
    activeSubject ? activeSubject.chapters.map((c) => c.id) : []
  );
  const lastHandledFocusNonceRef = useRef<number>(
    initialFocusMatches && focusChapterRequest ? focusChapterRequest.nonce : 0
  );

  useEffect(() => {
    const currSubjectId = activeSubject?.id ?? null;
    const currChapterIds = activeSubject ? activeSubject.chapters.map((c) => c.id) : [];
    const hasPendingFocus = Boolean(
      focusChapterRequest &&
        focusChapterRequest.nonce !== lastHandledFocusNonceRef.current &&
        activeSubject?.chapters.some((c) => c.id === focusChapterRequest.chapterId)
    );

    if (currSubjectId !== prevSubjectIdRef.current) {
      if (hasPendingFocus && focusChapterRequest) {
        setExpandedChapterIds(new Set([focusChapterRequest.chapterId]));
        lastHandledFocusNonceRef.current = focusChapterRequest.nonce;
      } else {
        const firstChap = activeSubject
          ? [...activeSubject.chapters].sort((a, b) => a.order - b.order)[0]
          : undefined;
        setExpandedChapterIds(firstChap ? new Set([firstChap.id]) : new Set());
      }
      setViewMode('all');
      prevSubjectIdRef.current = currSubjectId;
      prevChapterIdsRef.current = currChapterIds;
      return;
    }

    if (hasPendingFocus && focusChapterRequest) {
      setExpandedChapterIds(new Set([focusChapterRequest.chapterId]));
      setViewMode('all');
      lastHandledFocusNonceRef.current = focusChapterRequest.nonce;
      prevChapterIdsRef.current = currChapterIds;
      return;
    }

    // Auto-expand a newly added chapter so the student can immediately add topics
    if (currChapterIds.length > prevChapterIdsRef.current.length) {
      const prevSet = new Set(prevChapterIdsRef.current);
      const added = currChapterIds.filter((id) => !prevSet.has(id));
      if (added.length > 0) {
        setExpandedChapterIds((prev) => {
          const next = new Set(prev);
          for (const id of added) next.add(id);
          return next;
        });
      }
    }
    prevChapterIdsRef.current = currChapterIds;
  }, [activeSubject, focusChapterRequest]);

  // Subject modal state
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectColor, setSubjectColor] = useState(SUBJECT_COLOR_OPTIONS[0].value);
  const [subjectError, setSubjectError] = useState('');

  // Chapter modal state
  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<SyllabusChapter | null>(null);
  const [chapterTitle, setChapterTitle] = useState('');
  const [chapterPriority, setChapterPriority] = useState<Priority>('High');
  const [chapterError, setChapterError] = useState('');

  // Topic modal state
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [topicTargetChapterId, setTopicTargetChapterId] = useState('');
  const [editingTopic, setEditingTopic] = useState<SyllabusTopic | null>(null);
  const [topicTitle, setTopicTitle] = useState('');
  const [topicPriority, setTopicPriority] = useState<Priority>('Medium');
  const [topicTargetPeriod, setTopicTargetPeriod] = useState('');
  const [topicImportant, setTopicImportant] = useState(false);
  const [topicError, setTopicError] = useState('');

  // Dragging state
  const [dragSubjectId, setDragSubjectId] = useState<string | null>(null);
  const [dragChapterId, setDragChapterId] = useState<string | null>(null);
  const [dragTopicInfo, setDragTopicInfo] = useState<{
    chapterId: string;
    topicId: string;
  } | null>(null);

  useEffect(() => {
    const anyOpen = subjectModalOpen || chapterModalOpen || topicModalOpen;
    if (!anyOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (topicModalOpen) setTopicModalOpen(false);
        else if (chapterModalOpen) setChapterModalOpen(false);
        else if (subjectModalOpen) setSubjectModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [subjectModalOpen, chapterModalOpen, topicModalOpen]);

  const toggleChapterExpanded = (chapterId: string) => {
    setExpandedChapterIds((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  };

  const openCreateSubject = () => {
    setEditingSubjectId(null);
    setSubjectName('');
    setSubjectCode('');
    setSubjectColor(
      SUBJECT_COLOR_OPTIONS[orderedSubjects.length % SUBJECT_COLOR_OPTIONS.length].value
    );
    setSubjectError('');
    setSubjectModalOpen(true);
  };

  const openEditSubject = (subject: Subject) => {
    setEditingSubjectId(subject.id);
    setSubjectName(subject.name);
    setSubjectCode(subject.code || '');
    setSubjectColor(subject.color);
    setSubjectError('');
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = subjectName.trim();
    if (!trimmed) {
      setSubjectError('Please enter a subject name.');
      return;
    }
    const payload = {
      name: trimmed,
      code: subjectCode.trim() || undefined,
      color: subjectColor,
    };
    if (editingSubjectId) {
      onUpdateSubject(editingSubjectId, payload);
    } else {
      onAddSubject(payload);
    }
    setSubjectModalOpen(false);
  };

  const openCreateChapter = () => {
    setEditingChapter(null);
    setChapterTitle('');
    setChapterPriority('High');
    setChapterError('');
    setChapterModalOpen(true);
  };

  const openEditChapter = (chapter: SyllabusChapter) => {
    setEditingChapter(chapter);
    setChapterTitle(chapter.title);
    setChapterPriority(chapter.priority);
    setChapterError('');
    setChapterModalOpen(true);
  };

  const handleSaveChapter = (e: FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    const trimmed = chapterTitle.trim();
    if (!trimmed) {
      setChapterError('Please enter a chapter title.');
      return;
    }
    if (editingChapter) {
      onUpdateChapter(activeSubject.id, editingChapter.id, {
        title: trimmed,
        priority: chapterPriority,
      });
    } else {
      onAddChapter(activeSubject.id, {
        title: trimmed,
        priority: chapterPriority,
      });
    }
    setChapterModalOpen(false);
  };

  const openCreateTopic = (chapterId: string) => {
    setTopicTargetChapterId(chapterId);
    setEditingTopic(null);
    setTopicTitle('');
    setTopicPriority('Medium');
    setTopicTargetPeriod('');
    setTopicImportant(false);
    setTopicError('');
    setTopicModalOpen(true);
  };

  const openEditTopic = (chapterId: string, topic: SyllabusTopic) => {
    setTopicTargetChapterId(chapterId);
    setEditingTopic(topic);
    setTopicTitle(topic.title);
    setTopicPriority(topic.priority);
    setTopicTargetPeriod(topic.targetPeriod || '');
    setTopicImportant(topic.isImportant);
    setTopicError('');
    setTopicModalOpen(true);
  };

  const handleSaveTopic = (e: FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !topicTargetChapterId) return;
    const trimmed = topicTitle.trim();
    if (!trimmed) {
      setTopicError('Please enter a topic name.');
      return;
    }
    if (editingTopic) {
      onUpdateTopic(activeSubject.id, topicTargetChapterId, editingTopic.id, {
        title: trimmed,
        priority: topicPriority,
        targetPeriod: topicTargetPeriod.trim() || undefined,
        isImportant: topicImportant,
      });
    } else {
      onAddTopic(activeSubject.id, topicTargetChapterId, {
        title: trimmed,
        priority: topicPriority,
        targetPeriod: topicTargetPeriod.trim() || undefined,
        isImportant: topicImportant,
      });
    }
    setTopicModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Horizontal Draggable / Reorderable Custom Subject Study Sequence Bar */}
      <section className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-main)]">
              Custom Subject Study Sequence
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Drag or shift subjects left/right to set your 1st, 2nd, 3rd study order.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateSubject}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[10px] bg-[var(--primary-action)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-contrast)] transition-colors hover:bg-[var(--primary-hover)]"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Add Subject</span>
            </button>
          </div>
        </div>

        {orderedSubjects.length === 0 ? (
          <div className="mt-4 rounded-[10px] border border-dashed border-[var(--border-strong)] p-8 text-center">
            <BookOpen className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
            <p className="mt-2 font-display text-sm font-semibold text-[var(--text-main)]">
              No subjects in your syllabus yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Add your subjects to organize chapters, topics, target periods, and important highlights.
            </p>
            <button
              type="button"
              onClick={openCreateSubject}
              className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-xs font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add First Subject</span>
            </button>
          </div>
        ) : (
          <div
            className="mt-4 flex gap-2.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="tablist"
            aria-label="Subject sections ordered by study sequence"
          >
            {orderedSubjects.map((subj, idx) => {
              const prog = computeSubjectProgress(subj);
              const isActive = activeSubject?.id === subj.id;
              const chipColor = resolveSubjectDisplayColor(subj.color);
              return (
                <div
                  key={subj.id}
                  draggable
                  onDragStart={() => setDragSubjectId(subj.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragSubjectId && dragSubjectId !== subj.id) {
                      onReorderSubject(dragSubjectId, subj.id);
                    }
                    setDragSubjectId(null);
                  }}
                  onDragEnd={() => setDragSubjectId(null)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-[10px] border px-2.5 py-2 transition-colors ${
                    isActive
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                      : 'border-[var(--border-light)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)]'
                  } ${dragSubjectId === subj.id ? 'opacity-50' : ''}`}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectSubject(subj.id)}
                    className="flex min-w-0 items-center gap-2 text-left"
                  >
                    <GripVertical
                      className="hidden h-3.5 w-3.5 shrink-0 cursor-grab text-[var(--text-muted)] sm:block"
                      aria-hidden="true"
                    />
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: chipColor }}
                      aria-hidden="true"
                    />
                    <span className="whitespace-nowrap text-xs font-semibold text-[var(--text-main)]">
                      <span className="font-mono text-[var(--text-muted)]">
                        {formatOrdinalShort(idx)}:
                      </span>{' '}
                      {subj.name}
                    </span>
                    <span className="font-mono whitespace-nowrap text-[11px] font-medium text-[var(--primary-text)]">
                      {prog.completedPercent}%
                    </span>
                  </button>

                  <div className="ml-1 flex shrink-0 items-center border-l border-[var(--border-light)] pl-1">
                    <button
                      type="button"
                      onClick={() => onMoveSubjectStep(subj.id, 'up')}
                      disabled={idx === 0}
                      aria-label={`Move ${subj.name} earlier in study order`}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-main)] disabled:opacity-30"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveSubjectStep(subj.id, 'down')}
                      disabled={idx === orderedSubjects.length - 1}
                      aria-label={`Move ${subj.name} later in study order`}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-main)] disabled:opacity-30"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Subject Workspace */}
      {activeSubject && (() => {
        const stats = computeSubjectProgress(activeSubject);
        const subjectIndex = orderedSubjects.findIndex((s) => s.id === activeSubject.id);
        const subjectColorVar = resolveSubjectDisplayColor(activeSubject.color);
        const subjectImportantTopics = collectImportantTopics(subjects, activeSubject.id);
        const sortedChapters = sortSyllabusItems(activeSubject.chapters, chapterSortMode);

        return (
          <div className="space-y-5">
            {/* Subject Overview Card */}
            <section className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full"
                      style={{ backgroundColor: subjectColorVar }}
                      aria-hidden="true"
                    />
                    <h3 className="font-display truncate text-xl font-bold text-[var(--text-main)]">
                      {activeSubject.name}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {formatStudySequenceRank(subjectIndex)}
                    {activeSubject.code ? ` · ${activeSubject.code}` : ''} ·{' '}
                    {stats.totalChapters} {stats.totalChapters === 1 ? 'chapter' : 'chapters'} ·{' '}
                    {stats.totalTopics} {stats.totalTopics === 1 ? 'topic' : 'topics'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditSubject(activeSubject)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteSubject(activeSubject)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--danger-text)] hover:bg-[var(--danger-soft)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={openCreateChapter}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--primary-action)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Chapter</span>
                  </button>
                </div>
              </div>

              {/* Clean Progress Row with SVG Donut & Linear Bar */}
              <div className="mt-5 grid grid-cols-1 gap-5 border-t border-[var(--border-light)] pt-5 md:grid-cols-2 md:items-center">
                <div className="flex items-center gap-4">
                  <ProgressDonut
                    percent={stats.completedPercent}
                    size={76}
                    strokeWidth={8}
                    color={subjectColorVar}
                    label={`${activeSubject.name} syllabus progress`}
                  />
                  <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                    <div>
                      <span className="block text-xs font-medium text-[var(--text-muted)]">
                        Completed
                      </span>
                      <span className="font-mono text-2xl font-bold text-[var(--text-main)]">
                        {stats.completedPercent}%
                      </span>
                      <span className="ml-2 text-xs text-[var(--primary-text)]">
                        {stats.completedTopics}{' '}
                        {stats.completedTopics === 1 ? 'topic' : 'topics'} ·{' '}
                        {stats.completedChapters}{' '}
                        {stats.completedChapters === 1 ? 'chapter' : 'chapters'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-[var(--text-muted)]">
                        Remaining
                      </span>
                      <span className="font-mono text-2xl font-bold text-[var(--text-main)]">
                        {stats.remainingPercent}%
                      </span>
                      <span className="ml-2 text-xs text-[var(--text-secondary)]">
                        {stats.remainingTopics}{' '}
                        {stats.remainingTopics === 1 ? 'topic' : 'topics'} ·{' '}
                        {stats.remainingChapters}{' '}
                        {stats.remainingChapters === 1 ? 'chapter' : 'chapters'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-center">
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                    <span>Topic Completion</span>
                    <span className="font-mono font-medium text-[var(--text-secondary)]">
                      {stats.completedTopics} / {stats.totalTopics}
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${stats.completedPercent}%`,
                        backgroundColor: subjectColorVar,
                      }}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* View Toggle (All Chapters vs Important Topics Only) & Sort Bar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div
                className="inline-flex self-start rounded-[10px] bg-[var(--bg-subtle)] p-1"
                role="tablist"
                aria-label="Syllabus chapter view mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'all'}
                  onClick={() => setViewMode('all')}
                  className={`whitespace-nowrap shrink-0 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                    viewMode === 'all'
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                  }`}
                >
                  All Chapters{' '}
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    ({activeSubject.chapters.length})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'important'}
                  onClick={() => setViewMode('important')}
                  className={`whitespace-nowrap shrink-0 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                    viewMode === 'important'
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--accent-gold-text)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                  }`}
                >
                  ⭐ Important Topics Only{' '}
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    ({subjectImportantTopics.length})
                  </span>
                </button>
              </div>

              {viewMode === 'all' && (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="chapter-sort-select"
                      className="whitespace-nowrap text-xs text-[var(--text-muted)]"
                    >
                      Chapters
                    </label>
                    <select
                      id="chapter-sort-select"
                      value={chapterSortMode}
                      onChange={(e) =>
                        setChapterSortMode(
                          e.target.value as 'custom' | 'priority-desc' | 'priority-asc'
                        )
                      }
                      className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-main)]"
                    >
                      <option value="custom">Custom Order</option>
                      <option value="priority-desc">Priority: High → Low</option>
                      <option value="priority-asc">Priority: Low → High</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="topic-sort-select"
                      className="whitespace-nowrap text-xs text-[var(--text-muted)]"
                    >
                      Topics
                    </label>
                    <select
                      id="topic-sort-select"
                      value={topicSortMode}
                      onChange={(e) =>
                        setTopicSortMode(
                          e.target.value as 'custom' | 'priority-desc' | 'priority-asc'
                        )
                      }
                      className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-main)]"
                    >
                      <option value="custom">Custom Order</option>
                      <option value="priority-desc">Priority: High → Low</option>
                      <option value="priority-asc">Priority: Low → High</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Mode A: Important Topics Only for Selected Subject */}
            {viewMode === 'important' ? (
              <section className="overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)]">
                {subjectImportantTopics.length === 0 ? (
                  <div className="p-10 text-center">
                    <Star
                      className="mx-auto h-7 w-7 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <p className="mt-2 font-display text-sm font-semibold text-[var(--text-main)]">
                      No important topics starred in {activeSubject.name}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Star high-weightage topics inside any chapter to collect them here.
                    </p>
                    <button
                      type="button"
                      onClick={() => setViewMode('all')}
                      className="mt-4 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--bg-subtle)]"
                    >
                      Browse All Chapters
                    </button>
                  </div>
                ) : (
                  <ul
                    className="divide-y divide-[var(--border-light)]"
                    aria-label={`Important topics in ${activeSubject.name}`}
                  >
                    {subjectImportantTopics.map((item) => (
                      <li
                        key={item.topicId}
                        className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[var(--bg-row-hover)] sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              const nextCompleted = !item.topicCompleted;
                              onUpdateTopic(item.subjectId, item.chapterId, item.topicId, {
                                completed: nextCompleted,
                                status: nextCompleted ? 'Completed' : 'Not Started',
                              });
                            }}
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
                            <p
                              className={`text-sm font-medium ${
                                item.topicCompleted
                                  ? 'text-[var(--text-muted)] line-through'
                                  : 'text-[var(--text-main)]'
                              }`}
                            >
                              {item.topicTitle} — Chapter: {item.chapterTitle}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                  PRIORITY_BADGE_CLASS[item.topicPriority]
                                }`}
                              >
                                {item.topicPriority}
                              </span>
                              <span className="font-medium text-[var(--text-secondary)]">
                                {item.topicStatus}
                              </span>
                              {item.targetPeriod && (
                                <span className="font-mono text-[11px]">
                                  · {item.targetPeriod}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTopic(item.subjectId, item.chapterId, item.topicId, {
                              isImportant: false,
                            })
                          }
                          aria-label={`Remove "${item.topicTitle}" from important topics`}
                          className="inline-flex items-center gap-1 self-end rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--accent-gold-text)] hover:bg-[var(--accent-gold-soft)] sm:self-center"
                        >
                          <Star
                            className="h-3.5 w-3.5 fill-[var(--accent-gold)] text-[var(--accent-gold)]"
                            aria-hidden="true"
                          />
                          <span>Unstar</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : sortedChapters.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center">
                <p className="font-display text-sm font-semibold text-[var(--text-main)]">
                  No chapters added to {activeSubject.name}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Start building this subject&apos;s yearly syllabus by adding your first chapter.
                </p>
                <button
                  type="button"
                  onClick={openCreateChapter}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-xs font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Chapter</span>
                </button>
              </div>
            ) : (
              /* Mode B: 3-Tier Collapsible Chapter Accordions */
              <div className="space-y-3">
                {sortedChapters.map((chapter, chapIdx) => {
                  const isExpanded = expandedChapterIds.has(chapter.id);
                  const sortedTopics = sortSyllabusItems(chapter.topics, topicSortMode);
                  const completedInChapter = chapter.topics.filter((t) => t.completed).length;

                  return (
                    <article
                      key={chapter.id}
                      draggable={chapterSortMode === 'custom'}
                      onDragStart={() => setDragChapterId(chapter.id)}
                      onDragOver={(e) => {
                        if (chapterSortMode === 'custom') e.preventDefault();
                      }}
                      onDrop={() => {
                        if (
                          chapterSortMode === 'custom' &&
                          dragChapterId &&
                          dragChapterId !== chapter.id
                        ) {
                          onReorderChapter(activeSubject.id, dragChapterId, chapter.id);
                        }
                        setDragChapterId(null);
                      }}
                      onDragEnd={() => setDragChapterId(null)}
                      className={`overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] ${
                        dragChapterId === chapter.id ? 'opacity-50' : ''
                      }`}
                    >
                      {/* Chapter Accordion Header */}
                      <div
                        className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                          isExpanded ? 'border-b border-[var(--border-light)]' : ''
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          {chapterSortMode === 'custom' && (
                            <GripVertical
                              className="hidden h-4 w-4 shrink-0 cursor-grab text-[var(--text-muted)] sm:block"
                              aria-hidden="true"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => toggleChapterExpanded(chapter.id)}
                            aria-expanded={isExpanded}
                            aria-controls={`chapter-panel-${chapter.id}`}
                            className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                          >
                            <span className="mt-0.5 shrink-0 text-[var(--text-muted)]">
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <h4 className="font-display text-base font-semibold text-[var(--text-main)]">
                                {chapter.title}
                              </h4>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                    PRIORITY_BADGE_CLASS[chapter.priority]
                                  }`}
                                >
                                  {chapter.priority}
                                </span>
                                <span className="font-mono">
                                  {completedInChapter}/{chapter.topics.length} topics done
                                </span>
                              </div>
                            </div>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1 self-end sm:self-center">
                          {chapterSortMode === 'custom' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onMoveChapterStep(activeSubject.id, chapter.id, 'up')
                                }
                                disabled={chapIdx === 0}
                                aria-label={`Move chapter "${chapter.title}" up`}
                                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-30"
                              >
                                <ArrowUp className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onMoveChapterStep(activeSubject.id, chapter.id, 'down')
                                }
                                disabled={chapIdx === sortedChapters.length - 1}
                                aria-label={`Move chapter "${chapter.title}" down`}
                                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-30"
                              >
                                <ArrowDown className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditChapter(chapter)}
                            aria-label={`Edit chapter "${chapter.title}"`}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRequestDeleteChapter(activeSubject.id, chapter)
                            }
                            aria-label={`Delete chapter "${chapter.title}"`}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedChapterIds((prev) => new Set(prev).add(chapter.id));
                              openCreateTopic(chapter.id);
                            }}
                            className="ml-1 inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--bg-subtle)]"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Add Topic</span>
                          </button>
                        </div>
                      </div>

                      {/* Expanded Topics Checklist */}
                      {isExpanded && (
                        <div id={`chapter-panel-${chapter.id}`}>
                          {sortedTopics.length === 0 ? (
                            <div className="px-5 py-6 text-center text-xs text-[var(--text-muted)]">
                              No topics in this chapter yet. Click &ldquo;Add Topic&rdquo; to plan this unit.
                            </div>
                          ) : (
                            <ul className="divide-y divide-[var(--border-light)]">
                              {sortedTopics.map((topic, topIdx) => (
                                <li
                                  key={topic.id}
                                  draggable={topicSortMode === 'custom'}
                                  onDragStart={() =>
                                    setDragTopicInfo({
                                      chapterId: chapter.id,
                                      topicId: topic.id,
                                    })
                                  }
                                  onDragOver={(e) => {
                                    if (topicSortMode === 'custom') e.preventDefault();
                                  }}
                                  onDrop={() => {
                                    if (
                                      topicSortMode === 'custom' &&
                                      dragTopicInfo &&
                                      dragTopicInfo.chapterId === chapter.id &&
                                      dragTopicInfo.topicId !== topic.id
                                    ) {
                                      onReorderTopic(
                                        activeSubject.id,
                                        chapter.id,
                                        dragTopicInfo.topicId,
                                        topic.id
                                      );
                                    }
                                    setDragTopicInfo(null);
                                  }}
                                  onDragEnd={() => setDragTopicInfo(null)}
                                  className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--bg-row-hover)] lg:flex-row lg:items-center lg:justify-between"
                                >
                                  <div className="flex min-w-0 flex-1 items-start gap-3">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextCompleted = !topic.completed;
                                        onUpdateTopic(
                                          activeSubject.id,
                                          chapter.id,
                                          topic.id,
                                          {
                                            completed: nextCompleted,
                                            status: nextCompleted
                                              ? 'Completed'
                                              : 'Not Started',
                                          }
                                        );
                                      }}
                                      aria-label={
                                        topic.completed
                                          ? `Uncheck topic "${topic.title}"`
                                          : `Mark topic "${topic.title}" complete`
                                      }
                                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                        topic.completed
                                          ? 'border-[var(--primary-action)] bg-[var(--primary-action)] text-[var(--primary-contrast)]'
                                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent hover:border-[var(--primary)]'
                                      }`}
                                    >
                                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>

                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={`text-sm font-medium ${
                                          topic.completed
                                            ? 'text-[var(--text-muted)] line-through'
                                            : 'text-[var(--text-main)]'
                                        }`}
                                      >
                                        {topic.title}
                                      </p>
                                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                                        {topic.targetPeriod && (
                                          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                            {topic.targetPeriod}
                                          </span>
                                        )}
                                        <span
                                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                            PRIORITY_BADGE_CLASS[topic.priority]
                                          }`}
                                        >
                                          {topic.priority}
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 pl-8 lg:pl-0">
                                    <select
                                      aria-label={`Status for topic "${topic.title}"`}
                                      value={topic.status}
                                      onChange={(e) => {
                                        const nextStatus = e.target.value as TopicStatus;
                                        onUpdateTopic(
                                          activeSubject.id,
                                          chapter.id,
                                          topic.id,
                                          {
                                            status: nextStatus,
                                            completed: nextStatus === 'Completed',
                                          }
                                        );
                                      }}
                                      className="rounded-lg border border-[var(--border-light)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-[var(--text-main)]"
                                    >
                                      <option value="Not Started">Not Started</option>
                                      <option value="In Progress">In Progress</option>
                                      <option value="Completed">Completed</option>
                                    </select>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateTopic(
                                          activeSubject.id,
                                          chapter.id,
                                          topic.id,
                                          { isImportant: !topic.isImportant }
                                        )
                                      }
                                      aria-pressed={topic.isImportant}
                                      aria-label={
                                        topic.isImportant
                                          ? `Unstar "${topic.title}"`
                                          : `Mark "${topic.title}" as important`
                                      }
                                      className={`rounded-lg p-1.5 transition-colors ${
                                        topic.isImportant
                                          ? 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-gold)]'
                                      }`}
                                    >
                                      <Star
                                        className={`h-4 w-4 ${
                                          topic.isImportant ? 'fill-[var(--accent-gold)]' : ''
                                        }`}
                                      />
                                    </button>

                                    {topicSortMode === 'custom' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onMoveTopicStep(
                                              activeSubject.id,
                                              chapter.id,
                                              topic.id,
                                              'up'
                                            )
                                          }
                                          disabled={topIdx === 0}
                                          aria-label={`Move topic "${topic.title}" up`}
                                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-30"
                                        >
                                          <ArrowUp className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onMoveTopicStep(
                                              activeSubject.id,
                                              chapter.id,
                                              topic.id,
                                              'down'
                                            )
                                          }
                                          disabled={topIdx === sortedTopics.length - 1}
                                          aria-label={`Move topic "${topic.title}" down`}
                                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-30"
                                        >
                                          <ArrowDown className="h-3.5 w-3.5" />
                                        </button>
                                      </>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => openEditTopic(chapter.id, topic)}
                                      aria-label={`Edit topic "${topic.title}"`}
                                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onRequestDeleteTopic(
                                          activeSubject.id,
                                          chapter.id,
                                          topic
                                        )
                                      }
                                      aria-label={`Delete topic "${topic.title}"`}
                                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Subject Add / Edit Modal */}
      {subjectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#13111C]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subject-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="subject-modal-title"
                className="font-display text-lg font-semibold text-[var(--text-main)]"
              >
                {editingSubjectId ? 'Edit Subject' : 'Add Subject'}
              </h2>
              <button
                type="button"
                onClick={() => setSubjectModalOpen(false)}
                aria-label="Close subject dialog"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubject} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="subject-name-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Subject Name *
                </label>
                <input
                  id="subject-name-input"
                  type="text"
                  value={subjectName}
                  onChange={(e) => {
                    setSubjectName(e.target.value);
                    if (subjectError) setSubjectError('');
                  }}
                  placeholder="e.g., Organic Chemistry"
                  className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                />
                {subjectError && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger-text)]">
                    {subjectError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="subject-code-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Course Code (Optional)
                </label>
                <input
                  id="subject-code-input"
                  type="text"
                  value={subjectCode}
                  onChange={(e) => setSubjectCode(e.target.value)}
                  placeholder="e.g., CHEM-204"
                  className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Progress Marker Color
                </span>
                <div className="mt-2 flex flex-wrap items-center gap-2.5">
                  {SUBJECT_COLOR_OPTIONS.map((opt) => {
                    const selected =
                      subjectColor.toLowerCase() === opt.value.toLowerCase();
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSubjectColor(opt.value)}
                        aria-label={`Select color ${opt.label}`}
                        aria-pressed={selected}
                        className={`flex h-8 w-8 items-center justify-center rounded-full border transition-transform ${
                          selected
                            ? 'scale-105 border-[var(--text-main)] ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                            : 'border-[var(--border-light)] hover:scale-105'
                        }`}
                        style={{ backgroundColor: resolveSubjectDisplayColor(opt.value) }}
                      >
                        {selected && (
                          <Check className="h-4 w-4 text-white drop-shadow-xs" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSubjectModalOpen(false)}
                  className="rounded-[10px] border border-[var(--border-light)] px-4 py-2 text-sm font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
                >
                  {editingSubjectId ? 'Save Subject' : 'Add Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Chapter Add / Edit Modal */}
      {chapterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#13111C]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chapter-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="chapter-modal-title"
                className="font-display text-lg font-semibold text-[var(--text-main)]"
              >
                {editingChapter ? 'Edit Chapter' : 'Add Chapter'}
              </h2>
              <button
                type="button"
                onClick={() => setChapterModalOpen(false)}
                aria-label="Close chapter dialog"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveChapter} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="chapter-title-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Chapter Title *
                </label>
                <input
                  id="chapter-title-input"
                  type="text"
                  value={chapterTitle}
                  onChange={(e) => {
                    setChapterTitle(e.target.value);
                    if (chapterError) setChapterError('');
                  }}
                  placeholder="e.g., Chapter 3: Electromagnetic Induction"
                  className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                />
                {chapterError && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger-text)]">
                    {chapterError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="chapter-priority-select"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Chapter Priority
                </label>
                <select
                  id="chapter-priority-select"
                  value={chapterPriority}
                  onChange={(e) => setChapterPriority(e.target.value as Priority)}
                  className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setChapterModalOpen(false)}
                  className="rounded-[10px] border border-[var(--border-light)] px-4 py-2 text-sm font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
                >
                  {editingChapter ? 'Save Chapter' : 'Add Chapter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Topic Add / Edit Modal */}
      {topicModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#13111C]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="topic-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="topic-modal-title"
                className="font-display text-lg font-semibold text-[var(--text-main)]"
              >
                {editingTopic ? 'Edit Topic' : 'Add Topic'}
              </h2>
              <button
                type="button"
                onClick={() => setTopicModalOpen(false)}
                aria-label="Close topic dialog"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTopic} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="topic-title-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Topic Name *
                </label>
                <input
                  id="topic-title-input"
                  type="text"
                  value={topicTitle}
                  onChange={(e) => {
                    setTopicTitle(e.target.value);
                    if (topicError) setTopicError('');
                  }}
                  placeholder="e.g., Faraday's Law & Lenz's Law"
                  className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                />
                {topicError && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger-text)]">
                    {topicError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="topic-priority-select"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Priority
                  </label>
                  <select
                    id="topic-priority-select"
                    value={topicPriority}
                    onChange={(e) => setTopicPriority(e.target.value as Priority)}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="topic-period-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Target Period (Optional)
                  </label>
                  <input
                    id="topic-period-input"
                    type="text"
                    list="target-period-list"
                    value={topicTargetPeriod}
                    onChange={(e) => setTopicTargetPeriod(e.target.value)}
                    placeholder="e.g., Jan · Q3"
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                  <datalist id="target-period-list">
                    {TARGET_PERIOD_SUGGESTIONS.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text-main)]">
                <input
                  type="checkbox"
                  checked={topicImportant}
                  onChange={(e) => setTopicImportant(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-gold)]"
                />
                <span>Mark as Important Topic (⭐)</span>
              </label>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setTopicModalOpen(false)}
                  className="rounded-[10px] border border-[var(--border-light)] px-4 py-2 text-sm font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
                >
                  {editingTopic ? 'Save Topic' : 'Add Topic'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
