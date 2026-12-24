/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DashboardView } from './components/DashboardView';
import { ExamDatesheetView } from './components/ExamDatesheetView';
import type { ScannedImportPayload } from './components/DatesheetScannerTab';
import { MarksAnalyticsView } from './components/MarksAnalyticsView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Sidebar } from './components/Sidebar';
import { StudyPlannerView } from './components/StudyPlannerView';
import { TopBar } from './components/TopBar';
import { createEmptyWorkspace, createSampleWorkspace } from './data/sampleWorkspace';
import type {
  ExamEntry,
  ExamScoreEntry,
  NavSection,
  PlannerTab,
  Priority,
  StudyLabsWorkspace,
  StudyTask,
  Subject,
  SyllabusChapter,
  SyllabusTopic,
  TaskLevel,
} from './types/study';
import {
  computeScorePercentage,
  computeStreakStats,
  recordStudyActivity,
  toggleManualStudyCheckIn,
} from './utils/marksAndStreakLogic';
import {
  getTodayDateString,
  parseWorkspaceBackup,
  reorderByIndex,
} from './utils/studyLogic';
import { generateId, loadWorkspace, saveWorkspace } from './utils/storage';

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'neutral';
  onConfirm: () => void;
}

export default function App() {
  const [workspace, setWorkspace] = useState<StudyLabsWorkspace>(() => loadWorkspace());
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [plannerTab, setPlannerTab] = useState<PlannerTab>('tasks');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(() => {
    const first = [...workspace.subjects].sort((a, b) => a.order - b.order)[0];
    return first?.id ?? null;
  });
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Persist workspace to localStorage whenever state changes
  useEffect(() => {
    saveWorkspace(workspace);
  }, [workspace]);

  // Apply light/dark class to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', workspace.preferences.theme === 'dark');
    root.removeAttribute('data-accent');
  }, [workspace.preferences.theme]);

  // Auto-dismiss transient feedback banner
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleNavigate = (
    section: NavSection,
    options?: { plannerTab?: PlannerTab; subjectId?: string }
  ) => {
    setActiveSection(section);
    if (options?.plannerTab) {
      setPlannerTab(options.plannerTab);
    }
    if (options?.subjectId) {
      setSelectedSubjectId(options.subjectId);
    } else if (
      section === 'planner' &&
      (options?.plannerTab === 'syllabus' || plannerTab === 'syllabus') &&
      !selectedSubjectId
    ) {
      const first = [...workspace.subjects].sort((a, b) => a.order - b.order)[0];
      setSelectedSubjectId(first?.id ?? null);
    }
  };

  // Theme & Preferences
  const toggleTheme = () => {
    setWorkspace((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        theme: prev.preferences.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  };

  const toggleSidebarCollapse = () => {
    setWorkspace((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        sidebarCollapsed: !prev.preferences.sidebarCollapsed,
      },
    }));
  };

  // Sample Data Controls
  const requestClearSampleData = () => {
    setConfirmState({
      title: 'Reset / clear sample data?',
      description:
        'This removes all pre-loaded tasks, subjects, chapters, exam entries, test scores, and study streak logs so you can start with a clean workspace.',
      confirmLabel: 'Reset / Clear Sample Data',
      tone: 'danger',
      onConfirm: () => {
        setWorkspace((prev) => createEmptyWorkspace(prev.preferences));
        setSelectedSubjectId(null);
        setConfirmState(null);
        setNotice({ type: 'success', text: 'Sample data cleared. Ready for your study plan.' });
      },
    });
  };

  const loadSampleData = () => {
    const sample = createSampleWorkspace();
    setWorkspace((prev) => ({
      ...sample,
      preferences: prev.preferences,
    }));
    setSelectedSubjectId(sample.subjects[0]?.id ?? null);
    setNotice({ type: 'success', text: 'Sample academic workspace loaded.' });
  };

  // JSON Export & Import
  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `study-labs-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice({ type: 'success', text: 'Workspace JSON backup downloaded.' });
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseWorkspaceBackup(text);
      if (!parsed) {
        setNotice({
          type: 'error',
          text: 'Invalid backup file. Please choose a valid STUDY LABS JSON export.',
        });
        return;
      }
      setWorkspace(parsed);
      const firstSubj = [...parsed.subjects].sort((a, b) => a.order - b.order)[0];
      setSelectedSubjectId(firstSubj?.id ?? null);
      setNotice({ type: 'success', text: 'Workspace backup restored successfully.' });
    } catch {
      setNotice({ type: 'error', text: 'Could not read the selected backup file.' });
    }
  };

  // Task Handlers
  const handleAddTask = (input: {
    title: string;
    notes?: string;
    subjectId?: string;
    priority: Priority;
    level: TaskLevel;
    dueDate?: string;
  }) => {
    setWorkspace((prev) => {
      const nextOrder = prev.tasks.length;
      const newTask: StudyTask = {
        id: generateId('task'),
        title: input.title,
        notes: input.notes,
        subjectId: input.subjectId,
        priority: input.priority,
        level: input.level,
        completed: false,
        dueDate: input.dueDate,
        order: nextOrder,
        createdAt: new Date().toISOString(),
      };
      return { ...prev, tasks: [...prev.tasks, newTask] };
    });
  };

  const handleUpdateTask = (
    taskId: string,
    updates: Partial<Omit<StudyTask, 'id' | 'createdAt'>>
  ) => {
    setWorkspace((prev) => {
      const existing = prev.tasks.find((t) => t.id === taskId);
      const becameCompleted = Boolean(existing && !existing.completed && updates.completed);
      const nextLog = becameCompleted && existing
        ? recordStudyActivity(prev.studyLog, getTodayDateString(), {
            type: 'task',
            label: updates.title ?? existing.title,
          })
        : prev.studyLog;
      return {
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, ...updates } : t)),
        studyLog: nextLog,
      };
    });
  };

  const handleToggleTask = (taskId: string) => {
    setWorkspace((prev) => {
      const target = prev.tasks.find((t) => t.id === taskId);
      const willComplete = Boolean(target && !target.completed);
      const nextLog =
        willComplete && target
          ? recordStudyActivity(prev.studyLog, getTodayDateString(), {
              type: 'task',
              label: target.title,
            })
          : prev.studyLog;
      return {
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, completed: !t.completed } : t
        ),
        studyLog: nextLog,
      };
    });
  };

  const handleReorderTask = (fromId: string, toId: string) => {
    setWorkspace((prev) => {
      const ordered = [...prev.tasks].sort((a, b) => a.order - b.order);
      const fromIdx = ordered.findIndex((t) => t.id === fromId);
      const toIdx = ordered.findIndex((t) => t.id === toId);
      return { ...prev, tasks: reorderByIndex(ordered, fromIdx, toIdx) };
    });
  };

  const handleMoveTaskStep = (taskId: string, direction: 'up' | 'down') => {
    setWorkspace((prev) => {
      const ordered = [...prev.tasks].sort((a, b) => a.order - b.order);
      const idx = ordered.findIndex((t) => t.id === taskId);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      return { ...prev, tasks: reorderByIndex(ordered, idx, targetIdx) };
    });
  };

  const handleRequestDeleteTask = (task: StudyTask) => {
    setConfirmState({
      title: 'Delete study task?',
      description: `Remove "${task.title}" from your task list?`,
      confirmLabel: 'Delete Task',
      tone: 'danger',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          tasks: prev.tasks
            .filter((t) => t.id !== task.id)
            .map((t, idx) => ({ ...t, order: idx })),
        }));
        setConfirmState(null);
      },
    });
  };

  // Subject Handlers
  const handleAddSubject = (input: { name: string; code?: string; color: string }) => {
    const newId = generateId('subj');
    setWorkspace((prev) => {
      const newSubj: Subject = {
        id: newId,
        name: input.name,
        code: input.code,
        color: input.color,
        order: prev.subjects.length,
        chapters: [],
      };
      return { ...prev, subjects: [...prev.subjects, newSubj] };
    });
    setSelectedSubjectId(newId);
  };

  const handleUpdateSubject = (
    subjectId: string,
    updates: { name: string; code?: string; color: string }
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId ? { ...s, ...updates } : s
      ),
    }));
  };

  const handleReorderSubject = (fromId: string, toId: string) => {
    setWorkspace((prev) => {
      const ordered = [...prev.subjects].sort((a, b) => a.order - b.order);
      const fromIdx = ordered.findIndex((s) => s.id === fromId);
      const toIdx = ordered.findIndex((s) => s.id === toId);
      return { ...prev, subjects: reorderByIndex(ordered, fromIdx, toIdx) };
    });
  };

  const handleMoveSubjectStep = (subjectId: string, direction: 'up' | 'down') => {
    setWorkspace((prev) => {
      const ordered = [...prev.subjects].sort((a, b) => a.order - b.order);
      const idx = ordered.findIndex((s) => s.id === subjectId);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      return { ...prev, subjects: reorderByIndex(ordered, idx, targetIdx) };
    });
  };

  const handleRequestDeleteSubject = (subject: Subject) => {
    setConfirmState({
      title: `Delete "${subject.name}"?`,
      description:
        'All chapters and topics inside this subject will be permanently deleted.',
      confirmLabel: 'Delete Subject',
      tone: 'danger',
      onConfirm: () => {
        setWorkspace((prev) => {
          const remaining = prev.subjects
            .filter((s) => s.id !== subject.id)
            .sort((a, b) => a.order - b.order)
            .map((s, idx) => ({ ...s, order: idx }));
          if (selectedSubjectId === subject.id) {
            setSelectedSubjectId(remaining[0]?.id ?? null);
          }
          return { ...prev, subjects: remaining };
        });
        setConfirmState(null);
      },
    });
  };

  // Chapter Handlers
  const handleAddChapter = (
    subjectId: string,
    input: { title: string; priority: Priority }
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => {
        if (s.id !== subjectId) return s;
        const newChap: SyllabusChapter = {
          id: generateId('chap'),
          title: input.title,
          priority: input.priority,
          order: s.chapters.length,
          topics: [],
        };
        return { ...s, chapters: [...s.chapters, newChap] };
      }),
    }));
  };

  const handleUpdateChapter = (
    subjectId: string,
    chapterId: string,
    updates: Partial<Pick<SyllabusChapter, 'title' | 'priority'>>
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => {
        if (s.id !== subjectId) return s;
        return {
          ...s,
          chapters: s.chapters.map((c) =>
            c.id === chapterId ? { ...c, ...updates } : c
          ),
        };
      }),
    }));
  };

  const handleReorderChapter = (subjectId: string, fromId: string, toId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => {
        if (s.id !== subjectId) return s;
        const ordered = [...s.chapters].sort((a, b) => a.order - b.order);
        const fromIdx = ordered.findIndex((c) => c.id === fromId);
        const toIdx = ordered.findIndex((c) => c.id === toId);
        return { ...s, chapters: reorderByIndex(ordered, fromIdx, toIdx) };
      }),
    }));
  };

  const handleMoveChapterStep = (
    subjectId: string,
    chapterId: string,
    direction: 'up' | 'down'
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => {
        if (s.id !== subjectId) return s;
        const ordered = [...s.chapters].sort((a, b) => a.order - b.order);
        const idx = ordered.findIndex((c) => c.id === chapterId);
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        return { ...s, chapters: reorderByIndex(ordered, idx, targetIdx) };
      }),
    }));
  };

  const handleRequestDeleteChapter = (subjectId: string, chapter: SyllabusChapter) => {
    setConfirmState({
      title: `Delete chapter "${chapter.title}"?`,
      description: 'All topics under this chapter will be removed.',
      confirmLabel: 'Delete Chapter',
      tone: 'danger',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          subjects: prev.subjects.map((s) => {
            if (s.id !== subjectId) return s;
            const remaining = s.chapters
              .filter((c) => c.id !== chapter.id)
              .sort((a, b) => a.order - b.order)
              .map((c, idx) => ({ ...c, order: idx }));
            return { ...s, chapters: remaining };
          }),
        }));
        setConfirmState(null);
      },
    });
  };

  // Topic Handlers
  const handleAddTopic = (
    subjectId: string,
    chapterId: string,
    input: {
      title: string;
      priority: Priority;
      targetPeriod?: string;
      isImportant: boolean;
    }
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => {
        if (s.id !== subjectId) return s;
        return {
          ...s,
          chapters: s.chapters.map((c) => {
            if (c.id !== chapterId) return c;
            const newTopic: SyllabusTopic = {
              id: generateId('top'),
              title: input.title,
              priority: input.priority,
              status: 'Not Started',
              completed: false,
              targetPeriod: input.targetPeriod,
              isImportant: input.isImportant,
              order: c.topics.length,
            };
            return { ...c, topics: [...c.topics, newTopic] };
          }),
        };
      }),
    }));
  };

  const handleUpdateTopic = (
    subjectId: string,
    chapterId: string,
    topicId: string,
    updates: Partial<SyllabusTopic>
  ) => {
    setWorkspace((prev) => {
      const targetSubj = prev.subjects.find((s) => s.id === subjectId);
      const targetChap = targetSubj?.chapters.find((c) => c.id === chapterId);
      const targetTopic = targetChap?.topics.find((t) => t.id === topicId);
      const becameCompleted = Boolean(
        targetSubj &&
          targetTopic &&
          !targetTopic.completed &&
          (updates.completed === true || updates.status === 'Completed')
      );
      const nextLog =
        becameCompleted && targetSubj && targetTopic
          ? recordStudyActivity(prev.studyLog, getTodayDateString(), {
              type: 'topic',
              label: `${targetSubj.name}: ${updates.title ?? targetTopic.title}`,
            })
          : prev.studyLog;

      return {
        ...prev,
        subjects: prev.subjects.map((s) => {
          if (s.id !== subjectId) return s;
          return {
            ...s,
            chapters: s.chapters.map((c) => {
              if (c.id !== chapterId) return c;
              return {
                ...c,
                topics: c.topics.map((t) =>
                  t.id === topicId ? { ...t, ...updates } : t
                ),
              };
            }),
          };
        }),
        studyLog: nextLog,
      };
    });
  };

  const handleReorderTopic = (
    subjectId: string,
    chapterId: string,
    fromId: string,
    toId: string
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => {
        if (s.id !== subjectId) return s;
        return {
          ...s,
          chapters: s.chapters.map((c) => {
            if (c.id !== chapterId) return c;
            const ordered = [...c.topics].sort((a, b) => a.order - b.order);
            const fromIdx = ordered.findIndex((t) => t.id === fromId);
            const toIdx = ordered.findIndex((t) => t.id === toId);
            return { ...c, topics: reorderByIndex(ordered, fromIdx, toIdx) };
          }),
        };
      }),
    }));
  };

  const handleMoveTopicStep = (
    subjectId: string,
    chapterId: string,
    topicId: string,
    direction: 'up' | 'down'
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => {
        if (s.id !== subjectId) return s;
        return {
          ...s,
          chapters: s.chapters.map((c) => {
            if (c.id !== chapterId) return c;
            const ordered = [...c.topics].sort((a, b) => a.order - b.order);
            const idx = ordered.findIndex((t) => t.id === topicId);
            const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
            return { ...c, topics: reorderByIndex(ordered, idx, targetIdx) };
          }),
        };
      }),
    }));
  };

  const handleRequestDeleteTopic = (
    subjectId: string,
    chapterId: string,
    topic: SyllabusTopic
  ) => {
    setConfirmState({
      title: `Delete topic "${topic.title}"?`,
      description: 'This topic and its completion status will be removed from the chapter.',
      confirmLabel: 'Delete Topic',
      tone: 'danger',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          subjects: prev.subjects.map((s) => {
            if (s.id !== subjectId) return s;
            return {
              ...s,
              chapters: s.chapters.map((c) => {
                if (c.id !== chapterId) return c;
                const remaining = c.topics
                  .filter((t) => t.id !== topic.id)
                  .sort((a, b) => a.order - b.order)
                  .map((t, idx) => ({ ...t, order: idx }));
                return { ...c, topics: remaining };
              }),
            };
          }),
        }));
        setConfirmState(null);
      },
    });
  };

  // Exam Handlers
  const handleAddExam = (entry: Omit<ExamEntry, 'id'>) => {
    setWorkspace((prev) => ({
      ...prev,
      exams: [...prev.exams, { ...entry, id: generateId('exam') }],
    }));
  };

  const handleAddExamsBulk = (entries: Array<Omit<ExamEntry, 'id'>>) => {
    if (entries.length === 0) return;
    setWorkspace((prev) => ({
      ...prev,
      exams: [
        ...prev.exams,
        ...entries.map((entry) => ({ ...entry, id: generateId('exam') })),
      ],
    }));
    setNotice({
      type: 'success',
      text: `Added ${entries.length} exam ${entries.length === 1 ? 'entry' : 'entries'} to your datesheet.`,
    });
  };

  const handleImportScannedExams = (payload: ScannedImportPayload) => {
    const totalCount = payload.examsToAdd.length + payload.examsToReplace.length;
    if (totalCount === 0) return;

    const palette = ['#7C5CFC', '#4F46E5', '#DB2777', '#D97706', '#9333EA', '#6366F1'];
    let createdSubjectsCount = 0;

    setWorkspace((prev) => {
      const subjectIdByName = new Map<string, string>();
      for (const s of prev.subjects) {
        subjectIdByName.set(s.name.trim().toLowerCase(), s.id);
      }

      const nextSubjects = [...prev.subjects];
      if (payload.autoCreateSubjects && payload.newSubjectNames.length > 0) {
        const seenNew = new Set<string>();
        for (const rawName of payload.newSubjectNames) {
          const cleanName = rawName.trim();
          const key = cleanName.toLowerCase();
          if (!cleanName || subjectIdByName.has(key) || seenNew.has(key)) continue;
          seenNew.add(key);
          const newId = generateId('subj');
          nextSubjects.push({
            id: newId,
            name: cleanName,
            color: palette[nextSubjects.length % palette.length],
            order: nextSubjects.length,
            chapters: [],
          });
          subjectIdByName.set(key, newId);
          createdSubjectsCount += 1;
        }
      }

      const resolveSubjectId = (entry: Omit<ExamEntry, 'id'>): string | undefined => {
        if (entry.subjectId && nextSubjects.some((s) => s.id === entry.subjectId)) {
          return entry.subjectId;
        }
        return subjectIdByName.get(entry.subjectName.trim().toLowerCase());
      };

      const replaceMap = new Map<string, Omit<ExamEntry, 'id'>>();
      for (const item of payload.examsToReplace) {
        replaceMap.set(item.existingId, {
          ...item.entry,
          subjectId: resolveSubjectId(item.entry),
        });
      }

      const updatedExisting = prev.exams.map((ex) => {
        const replacement = replaceMap.get(ex.id);
        return replacement ? { ...replacement, id: ex.id } : ex;
      });

      const inserted = payload.examsToAdd.map((entry) => ({
        ...entry,
        subjectId: resolveSubjectId(entry),
        id: generateId('exam'),
      }));

      return {
        ...prev,
        subjects: nextSubjects,
        exams: [...updatedExisting, ...inserted],
      };
    });

    const parts: string[] = [
      `${totalCount} ${totalCount === 1 ? 'exam' : 'exams'} imported from ${payload.sourceLabel || 'your datesheet'}`,
    ];
    if (payload.examsToReplace.length > 0) {
      parts.push(`${payload.examsToReplace.length} updated`);
    }
    if (payload.autoCreateSubjects && payload.newSubjectNames.length > 0) {
      const uniqueCount = new Set(
        payload.newSubjectNames
          .map((n) => n.trim().toLowerCase())
          .filter(
            (n) => n && !workspace.subjects.some((s) => s.name.trim().toLowerCase() === n)
          )
      ).size;
      const shownCount = createdSubjectsCount || uniqueCount;
      if (shownCount > 0) {
        parts.push(`${shownCount} ${shownCount === 1 ? 'subject' : 'subjects'} added to Syllabus`);
      }
    }

    setNotice({
      type: 'success',
      text: `${parts.join(' · ')}.`,
    });
  };

  const handleUpdateExam = (examId: string, updates: Omit<ExamEntry, 'id'>) => {
    setWorkspace((prev) => ({
      ...prev,
      exams: prev.exams.map((ex) => (ex.id === examId ? { ...updates, id: examId } : ex)),
    }));
  };

  const handleRequestDeleteExam = (exam: ExamEntry) => {
    setConfirmState({
      title: 'Delete exam entry?',
      description: `Remove "${exam.subjectName} — ${exam.examName}" from your exam datesheet?`,
      confirmLabel: 'Delete Exam',
      tone: 'danger',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          exams: prev.exams.filter((ex) => ex.id !== exam.id),
        }));
        setConfirmState(null);
      },
    });
  };

  // Marks & Score Handlers
  const handleAddScore = (entry: Omit<ExamScoreEntry, 'id' | 'createdAt'>) => {
    const pct = computeScorePercentage(entry.marksScored, entry.maxMarks);
    const createdAt = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      scores: [
        ...prev.scores,
        {
          ...entry,
          id: generateId('score'),
          createdAt,
        },
      ],
      studyLog: recordStudyActivity(prev.studyLog, getTodayDateString(), {
        type: 'score',
        label: `${entry.subjectName} — ${entry.examName} (${pct}%)`,
      }),
    }));
    setNotice({
      type: 'success',
      text: `Logged score for ${entry.subjectName} (${pct}%) and marked today as studied.`,
    });
  };

  const handleUpdateScore = (
    scoreId: string,
    updates: Omit<ExamScoreEntry, 'id' | 'createdAt'>
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      scores: prev.scores.map((sc) =>
        sc.id === scoreId ? { ...sc, ...updates } : sc
      ),
    }));
  };

  const handleRequestDeleteScore = (score: ExamScoreEntry) => {
    setConfirmState({
      title: 'Delete score entry?',
      description: `Remove "${score.subjectName} — ${score.examName}" from your marks history?`,
      confirmLabel: 'Delete Score',
      tone: 'danger',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          scores: prev.scores.filter((sc) => sc.id !== score.id),
        }));
        setConfirmState(null);
      },
    });
  };

  // Study Streak & Weekly Goal Handlers
  const handleToggleManualToday = () => {
    const todayStr = getTodayDateString();
    setWorkspace((prev) => ({
      ...prev,
      studyLog: toggleManualStudyCheckIn(prev.studyLog, todayStr),
    }));
  };

  const handleChangeWeeklyGoal = (goalDays: number) => {
    const safeGoal = Math.max(1, Math.min(7, Math.round(goalDays || 5)));
    setWorkspace((prev) => ({
      ...prev,
      weeklyStudyGoalDays: safeGoal,
    }));
  };

  const streakStats = computeStreakStats(workspace.studyLog, getTodayDateString());

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-main)]">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFile}
        className="hidden"
        aria-hidden="true"
      />

      <Sidebar
        activeSection={activeSection}
        onSelectSection={(section) => handleNavigate(section)}
        collapsed={workspace.preferences.sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapse}
        theme={workspace.preferences.theme}
        onToggleTheme={toggleTheme}
        onExportJson={handleExportJson}
        onTriggerImport={() => fileInputRef.current?.click()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeSection={activeSection}
          theme={workspace.preferences.theme}
          hasSampleData={workspace.hasSampleData}
          currentStreak={streakStats.currentStreak}
          studiedToday={streakStats.studiedToday}
          onClickStreak={() => handleNavigate('dashboard')}
          onToggleTheme={toggleTheme}
          onRequestClearSampleData={requestClearSampleData}
          onLoadSampleData={loadSampleData}
          onExportJson={handleExportJson}
          onTriggerImport={() => fileInputRef.current?.click()}
        />

        {notice && (
          <div
            role="status"
            className={`mx-4 mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium sm:mx-6 lg:mx-8 ${
              notice.type === 'error'
                ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger-text)]'
                : 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary-text)]'
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{notice.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 p-6 pb-24 lg:p-8">
          {activeSection === 'dashboard' && (
            <DashboardView
              tasks={workspace.tasks}
              subjects={workspace.subjects}
              exams={workspace.exams}
              studyLog={workspace.studyLog}
              weeklyStudyGoalDays={workspace.weeklyStudyGoalDays}
              onToggleTask={handleToggleTask}
              onToggleManualToday={handleToggleManualToday}
              onChangeWeeklyGoal={handleChangeWeeklyGoal}
              onNavigate={handleNavigate}
            />
          )}

          {activeSection === 'planner' && (
            <StudyPlannerView
              activeTab={plannerTab}
              onChangeTab={setPlannerTab}
              tasks={workspace.tasks}
              subjects={workspace.subjects}
              selectedSubjectId={selectedSubjectId}
              onSelectSubject={setSelectedSubjectId}
              onAddTask={handleAddTask}
              onUpdateTask={handleUpdateTask}
              onToggleTask={handleToggleTask}
              onReorderTask={handleReorderTask}
              onMoveTaskStep={handleMoveTaskStep}
              onRequestDeleteTask={handleRequestDeleteTask}
              onAddSubject={handleAddSubject}
              onUpdateSubject={handleUpdateSubject}
              onReorderSubject={handleReorderSubject}
              onMoveSubjectStep={handleMoveSubjectStep}
              onRequestDeleteSubject={handleRequestDeleteSubject}
              onAddChapter={handleAddChapter}
              onUpdateChapter={handleUpdateChapter}
              onReorderChapter={handleReorderChapter}
              onMoveChapterStep={handleMoveChapterStep}
              onRequestDeleteChapter={handleRequestDeleteChapter}
              onAddTopic={handleAddTopic}
              onUpdateTopic={handleUpdateTopic}
              onReorderTopic={handleReorderTopic}
              onMoveTopicStep={handleMoveTopicStep}
              onRequestDeleteTopic={handleRequestDeleteTopic}
            />
          )}

          {activeSection === 'datesheet' && (
            <ExamDatesheetView
              exams={workspace.exams}
              subjects={workspace.subjects}
              onAddExam={handleAddExam}
              onAddExamsBulk={handleAddExamsBulk}
              onImportScannedExams={handleImportScannedExams}
              onUpdateExam={handleUpdateExam}
              onRequestDeleteExam={handleRequestDeleteExam}
              onOpenSubject={(subjId) =>
                handleNavigate('planner', { plannerTab: 'syllabus', subjectId: subjId })
              }
            />
          )}

          {activeSection === 'marks' && (
            <MarksAnalyticsView
              scores={workspace.scores}
              subjects={workspace.subjects}
              exams={workspace.exams}
              onAddScore={handleAddScore}
              onUpdateScore={handleUpdateScore}
              onRequestDeleteScore={handleRequestDeleteScore}
            />
          )}
        </main>
      </div>

      <MobileBottomNav
        activeSection={activeSection}
        onSelectSection={(section) => handleNavigate(section)}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        tone={confirmState?.tone || 'danger'}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
