import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  GripVertical,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Priority, StudyTask, Subject, TaskLevel } from '../types/study';
import {
  TASK_LEVEL_LABELS,
  TASK_LEVEL_PILL,
  filterAndSortTasks,
  type TaskSortBy,
} from '../utils/studyLogic';

interface TaskManagerViewProps {
  tasks: StudyTask[];
  subjects: Subject[];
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
}

const PRIORITY_BADGE_CLASS: Record<Priority, string> = {
  High: 'border-[var(--priority-high-border)] bg-[var(--priority-high-bg)] text-[var(--priority-high-text)]',
  Medium:
    'border-[var(--priority-medium-border)] bg-[var(--priority-medium-bg)] text-[var(--priority-medium-text)]',
  Low: 'border-[var(--priority-low-border)] bg-[var(--priority-low-bg)] text-[var(--priority-low-text)]',
};

export function TaskManagerView({
  tasks,
  subjects,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onReorderTask,
  onMoveTaskStep,
  onRequestDeleteTask,
}: TaskManagerViewProps) {
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'All'>('All');
  const [levelFilter, setLevelFilter] = useState<TaskLevel | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Completed'>('All');
  const [sortBy, setSortBy] = useState<TaskSortBy>('custom');
  const [search, setSearch] = useState('');

  // Modal Form State
  const [formOpen, setFormOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [priority, setPriority] = useState<Priority>('High');
  const [level, setLevel] = useState<TaskLevel>(2);
  const [dueDate, setDueDate] = useState('');
  const [formError, setFormError] = useState('');

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (!formOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFormOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [formOpen]);

  const visibleTasks = filterAndSortTasks(tasks, {
    priority: priorityFilter,
    level: levelFilter,
    status: statusFilter,
    search,
    sortBy,
  });

  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const orderedSubjects = [...subjects].sort((a, b) => a.order - b.order);

  const openCreateForm = () => {
    setEditingTaskId(null);
    setTitle('');
    setNotes('');
    setSubjectId('');
    setPriority('High');
    setLevel(2);
    setDueDate('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditForm = (task: StudyTask) => {
    setEditingTaskId(task.id);
    setTitle(task.title);
    setNotes(task.notes || '');
    setSubjectId(task.subjectId || '');
    setPriority(task.priority);
    setLevel(task.level);
    setDueDate(task.dueDate || '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError('Please enter a study task title.');
      return;
    }

    const payload = {
      title: trimmed,
      notes: notes.trim() || undefined,
      subjectId: subjectId || undefined,
      priority,
      level,
      dueDate: dueDate || undefined,
    };

    if (editingTaskId) {
      onUpdateTask(editingTaskId, payload);
    } else {
      onAddTask(payload);
    }
    setFormOpen(false);
  };

  const resetFilters = () => {
    setPriorityFilter('All');
    setLevelFilter('All');
    setStatusFilter('All');
    setSearch('');
    setSortBy('custom');
  };

  const pendingCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.length - pendingCount;
  const canCustomReorder =
    sortBy === 'custom' &&
    priorityFilter === 'All' &&
    levelFilter === 'All' &&
    statusFilter === 'All' &&
    !search.trim();

  return (
    <div className="space-y-5">
      {/* Compact Toolbar */}
      <section className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex rounded-[10px] bg-[var(--bg-subtle)] p-1"
              role="group"
              aria-label="Task completion status filter"
            >
              {(['All', 'Pending', 'Completed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={statusFilter === status}
                  onClick={() => setStatusFilter(status)}
                  className={`whitespace-nowrap shrink-0 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
                    statusFilter === status
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--primary-text)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {status}{' '}
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {status === 'All'
                      ? tasks.length
                      : status === 'Pending'
                        ? pendingCount
                        : completedCount}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative min-w-[210px] flex-1 sm:w-64 sm:flex-initial">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                aria-label="Search study tasks"
                className="w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] py-2 pr-3 pl-9 text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-[10px] bg-[var(--primary-action)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-contrast)] transition-colors hover:bg-[var(--primary-hover)]"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Task</span>
          </button>
        </div>

        {/* Inline Filter & Sort Selects */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--border-light)] pt-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="filter-priority"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Priority
            </label>
            <select
              id="filter-priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as Priority | 'All')}
              className="mt-1 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
            >
              <option value="All">All Priorities</option>
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Low">Low Priority</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-level"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Task Level
            </label>
            <select
              id="filter-level"
              value={levelFilter}
              onChange={(e) =>
                setLevelFilter(
                  e.target.value === 'All' ? 'All' : (Number(e.target.value) as TaskLevel)
                )
              }
              className="mt-1 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
            >
              <option value="All">All Levels</option>
              <option value="1">Level 1: Quick Revision</option>
              <option value="2">Level 2: Practice / Assignment</option>
              <option value="3">Level 3: Deep Study / Hard Topic</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="sort-tasks"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Sort Order
            </label>
            <select
              id="sort-tasks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as TaskSortBy)}
              className="mt-1 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
            >
              <option value="custom">Custom Order (Drag / Arrows)</option>
              <option value="priority">Priority (High to Low)</option>
              <option value="level">Task Level (Deep Study First)</option>
              <option value="dueDate">Due Date (Earliest First)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Task List Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-light)] px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-[var(--text-main)]">
            Study Tasks{' '}
            <span className="font-mono text-xs font-medium text-[var(--text-muted)]">
              ({visibleTasks.length})
            </span>
          </h2>
          {!canCustomReorder && (
            <button
              type="button"
              onClick={resetFilters}
              className="whitespace-nowrap text-xs font-semibold text-[var(--primary-text)] hover:underline"
            >
              Reset to Custom Order
            </button>
          )}
        </div>

        {visibleTasks.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-display text-base font-semibold text-[var(--text-main)]">
              {tasks.length === 0 ? 'No study tasks yet' : 'No tasks match your filters'}
            </p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {tasks.length === 0
                ? 'Create your first task and assign a priority level and study depth.'
                : 'Try adjusting your status, priority, level, or search term.'}
            </p>
            {tasks.length === 0 ? (
              <button
                type="button"
                onClick={openCreateForm}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add First Task</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-light)]" aria-label="Study task items">
            {visibleTasks.map((task, idx) => {
              const subj = task.subjectId ? subjectById.get(task.subjectId) : undefined;
              return (
                <li
                  key={task.id}
                  draggable={canCustomReorder}
                  onDragStart={() => setDraggedTaskId(task.id)}
                  onDragOver={(e) => {
                    if (canCustomReorder) e.preventDefault();
                  }}
                  onDrop={() => {
                    if (canCustomReorder && draggedTaskId && draggedTaskId !== task.id) {
                      onReorderTask(draggedTaskId, task.id);
                    }
                    setDraggedTaskId(null);
                  }}
                  onDragEnd={() => setDraggedTaskId(null)}
                  className={`flex flex-col gap-3 px-5 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    draggedTaskId === task.id ? 'opacity-50' : 'hover:bg-[var(--bg-row-hover)]'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {canCustomReorder && (
                      <span
                        className="mt-1 hidden cursor-grab text-[var(--text-muted)] sm:inline-flex"
                        aria-hidden="true"
                        title="Drag to reorder"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-label={
                        task.completed
                          ? `Mark "${task.title}" as pending`
                          : `Mark "${task.title}" as completed`
                      }
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        task.completed
                          ? 'border-[var(--primary-action)] bg-[var(--primary-action)] text-[var(--primary-contrast)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent hover:border-[var(--primary)]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium ${
                          task.completed
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-main)]'
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.notes && (
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {task.notes}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[var(--text-muted)]">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            PRIORITY_BADGE_CLASS[task.priority]
                          }`}
                        >
                          {task.priority} Priority
                        </span>
                        <span className="inline-flex items-center rounded-full border border-[var(--primary-border)] bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--primary-text)]">
                          {TASK_LEVEL_PILL[task.level]}
                        </span>
                        {subj && (
                          <span className="text-xs text-[var(--text-secondary)]">
                            {subj.name}
                          </span>
                        )}
                        {task.dueDate && (
                          <span className="font-mono text-xs text-[var(--text-muted)]">
                            Due {task.dueDate}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
                    {canCustomReorder && (
                      <>
                        <button
                          type="button"
                          onClick={() => onMoveTaskStep(task.id, 'up')}
                          disabled={idx === 0}
                          aria-label={`Move "${task.title}" up`}
                          className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-30"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveTaskStep(task.id, 'down')}
                          disabled={idx === visibleTasks.length - 1}
                          aria-label={`Move "${task.title}" down`}
                          className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)] disabled:opacity-30"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditForm(task)}
                      aria-label={`Edit "${task.title}"`}
                      className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeleteTask(task)}
                      aria-label={`Delete "${task.title}"`}
                      className="rounded-lg p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Add / Edit Task Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#13111C]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-light)] bg-[var(--bg-surface)] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="task-modal-title"
                className="font-display text-lg font-semibold text-[var(--text-main)]"
              >
                {editingTaskId ? 'Edit Study Task' : 'New Study Task'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close task form"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-main)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="task-title-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Task Title *
                </label>
                <input
                  id="task-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="e.g., Solve Chapter 4 Calculus integration set"
                  className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                />
                {formError && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--danger-text)]">
                    {formError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="task-priority-select"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Priority
                  </label>
                  <select
                    id="task-priority-select"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as Priority)}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="task-level-select"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Task Level
                  </label>
                  <select
                    id="task-level-select"
                    value={level}
                    onChange={(e) => setLevel(Number(e.target.value) as TaskLevel)}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  >
                    <option value={1}>{TASK_LEVEL_LABELS[1]}</option>
                    <option value={2}>{TASK_LEVEL_LABELS[2]}</option>
                    <option value={3}>{TASK_LEVEL_LABELS[3]}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="task-subject-select"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Subject (Optional)
                  </label>
                  <select
                    id="task-subject-select"
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  >
                    <option value="">General Study</option>
                    {orderedSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="task-due-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Target Date (Optional)
                  </label>
                  <input
                    id="task-due-input"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="task-notes-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Study Notes (Optional)
                </label>
                <textarea
                  id="task-notes-input"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Key formulas, page numbers, or practice targets..."
                  className="mt-1.5 w-full rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-main)]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-[10px] border border-[var(--border-light)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-main)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[10px] bg-[var(--primary-action)] px-4 py-2 text-sm font-semibold text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]"
                >
                  {editingTaskId ? 'Save Changes' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
