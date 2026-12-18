import { useState } from 'react';
import { BookOpen, CheckSquare, Star } from 'lucide-react';
import type {
  PlannerTab,
  Priority,
  StudyTask,
  Subject,
  SyllabusChapter,
  SyllabusTopic,
  TaskLevel,
} from '../types/study';
import { collectImportantTopics } from '../utils/studyLogic';
import { ImportantTopicsDrawer } from './ImportantTopicsDrawer';
import { SyllabusView } from './SyllabusView';
import { TaskManagerView } from './TaskManagerView';

interface StudyPlannerViewProps {
  activeTab: PlannerTab;
  onChangeTab: (tab: PlannerTab) => void;
  tasks: StudyTask[];
  subjects: Subject[];
  selectedSubjectId: string | null;
  onSelectSubject: (subjectId: string | null) => void;
  onAddTask: (input: {
    title: string;
    notes?: string;
    subjectId?: string;
    priority: Priority;
    level: TaskLevel;
    dueDate?: string;
  }) => void;
  onUpdateTask: (
    taskId: string,
    updates: Partial<Omit<StudyTask, 'id' | 'createdAt'>>
  ) => void;
  onToggleTask: (taskId: string) => void;
  onReorderTask: (fromId: string, toId: string) => void;
  onMoveTaskStep: (taskId: string, direction: 'up' | 'down') => void;
  onRequestDeleteTask: (task: StudyTask) => void;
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

export function StudyPlannerView({
  activeTab,
  onChangeTab,
  tasks,
  subjects,
  selectedSubjectId,
  onSelectSubject,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onReorderTask,
  onMoveTaskStep,
  onRequestDeleteTask,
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
}: StudyPlannerViewProps) {
  const [importantDrawerOpen, setImportantDrawerOpen] = useState(false);
  const [focusChapterRequest, setFocusChapterRequest] = useState<{
    chapterId: string;
    nonce: number;
  } | null>(null);

  const pendingTaskCount = tasks.filter((t) => !t.completed).length;
  const allImportantTopics = collectImportantTopics(subjects);

  const handleJumpToImportantTopic = (subjectId: string, chapterId: string) => {
    setImportantDrawerOpen(false);
    onChangeTab('syllabus');
    onSelectSubject(subjectId);
    setFocusChapterRequest((prev) => ({
      chapterId,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      {/* Clean Top Segmented Switch & Global Important Topics Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Study Planner sections"
          className="inline-flex rounded-[12px] border border-[var(--border-light)] bg-[var(--bg-subtle)] p-1"
        >
          <button
            type="button"
            role="tab"
            id="planner-tab-tasks"
            aria-selected={activeTab === 'tasks'}
            aria-controls="planner-panel-tasks"
            onClick={() => {
              setFocusChapterRequest(null);
              onChangeTab('tasks');
            }}
            className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-[9px] px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'tasks'
                ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
            }`}
          >
            <CheckSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Tasks</span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {pendingTaskCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="planner-tab-syllabus"
            aria-selected={activeTab === 'syllabus'}
            aria-controls="planner-panel-syllabus"
            onClick={() => {
              setFocusChapterRequest(null);
              onChangeTab('syllabus');
            }}
            className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-[9px] px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'syllabus'
                ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
            }`}
          >
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Syllabus &amp; Subjects</span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {subjects.length}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setImportantDrawerOpen(true)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-[10px] border border-[var(--accent-gold-border)] bg-[var(--accent-gold-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-gold-text)] transition-colors hover:opacity-90"
        >
          <Star
            className="h-3.5 w-3.5 shrink-0 fill-[var(--accent-gold)] text-[var(--accent-gold)]"
            aria-hidden="true"
          />
          <span>All Important ({allImportantTopics.length})</span>
        </button>
      </div>

      {activeTab === 'tasks' ? (
        <div id="planner-panel-tasks" role="tabpanel" aria-labelledby="planner-tab-tasks">
          <TaskManagerView
            tasks={tasks}
            subjects={subjects}
            onAddTask={onAddTask}
            onUpdateTask={onUpdateTask}
            onToggleTask={onToggleTask}
            onReorderTask={onReorderTask}
            onMoveTaskStep={onMoveTaskStep}
            onRequestDeleteTask={onRequestDeleteTask}
          />
        </div>
      ) : (
        <div
          id="planner-panel-syllabus"
          role="tabpanel"
          aria-labelledby="planner-tab-syllabus"
        >
          <SyllabusView
            subjects={subjects}
            selectedSubjectId={selectedSubjectId}
            onSelectSubject={(id) => {
              setFocusChapterRequest(null);
              onSelectSubject(id);
            }}
            focusChapterRequest={focusChapterRequest}
            onAddSubject={onAddSubject}
            onUpdateSubject={onUpdateSubject}
            onReorderSubject={onReorderSubject}
            onMoveSubjectStep={onMoveSubjectStep}
            onRequestDeleteSubject={onRequestDeleteSubject}
            onAddChapter={onAddChapter}
            onUpdateChapter={onUpdateChapter}
            onReorderChapter={onReorderChapter}
            onMoveChapterStep={onMoveChapterStep}
            onRequestDeleteChapter={onRequestDeleteChapter}
            onAddTopic={onAddTopic}
            onUpdateTopic={onUpdateTopic}
            onReorderTopic={onReorderTopic}
            onMoveTopicStep={onMoveTopicStep}
            onRequestDeleteTopic={onRequestDeleteTopic}
          />
        </div>
      )}

      <ImportantTopicsDrawer
        open={importantDrawerOpen}
        items={allImportantTopics}
        onClose={() => setImportantDrawerOpen(false)}
        onToggleComplete={(item) => {
          const nextCompleted = !item.topicCompleted;
          onUpdateTopic(item.subjectId, item.chapterId, item.topicId, {
            completed: nextCompleted,
            status: nextCompleted ? 'Completed' : 'Not Started',
          });
        }}
        onUnstar={(item) => {
          onUpdateTopic(item.subjectId, item.chapterId, item.topicId, {
            isImportant: false,
          });
        }}
        onJumpToTopic={handleJumpToImportantTopic}
      />
    </div>
  );
}
