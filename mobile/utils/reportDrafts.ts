export const REPORT_DRAFT_KEY_PREFIX = 'report_draft_';

export interface TaskAssignmentSummary {
  takenTaskId: string;
  status?: string;
  date?: string | Date | null;
  userStatuses?: Record<string, string>;
  task?: {
    title?: string;
    location?: string;
  };
}

export function findUnfinishedTaskToWarnAbout(
  tasks: TaskAssignmentSummary[],
  targetTakenTaskId: string,
  draftKeys: readonly string[],
  currentUserId: string | null
): TaskAssignmentSummary | undefined {
  const targetIndex = tasks.findIndex((task) => task.takenTaskId === targetTakenTaskId);
  if (targetIndex < 0) return undefined;

  const targetTask = tasks[targetIndex];
  const targetUserStatus = currentUserId
    ? targetTask.userStatuses?.[currentUserId]
    : undefined;
  if ((targetUserStatus || targetTask.status) === 'in_progress') return targetTask;

  const savedDraftKeys = new Set(draftKeys);

  const getStatus = (task: TaskAssignmentSummary) => {
    const userStatus = currentUserId ? task.userStatuses?.[currentUserId] : undefined;
    return userStatus || task.status;
  };

  const isUnfinished = (task: TaskAssignmentSummary) => {
    const status = getStatus(task);
    if (status === 'completed') return false;

    const hasSavedDraft = savedDraftKeys.has(`${REPORT_DRAFT_KEY_PREFIX}${task.takenTaskId}`);
    return status === 'in_progress' || hasSavedDraft;
  };

  // Name the task the user is actually working on first (the one shown as
  // "Tugas Sedang Dikerjakan"), wherever it sits relative to the opened task.
  // Array order is newest-first, so this is also the most recently created one.
  const unfinishedTasks = tasks.filter(
    (task) => task.takenTaskId !== targetTakenTaskId && isUnfinished(task)
  );

  return unfinishedTasks.find((task) => getStatus(task) === 'in_progress') || unfinishedTasks[0];
}
