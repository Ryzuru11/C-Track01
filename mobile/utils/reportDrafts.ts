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

  return tasks.find((task, index) => {
    if (index <= targetIndex) return false;

    const userStatus = currentUserId ? task.userStatuses?.[currentUserId] : undefined;
    const status = userStatus || task.status;
    const hasSavedDraft = savedDraftKeys.has(`${REPORT_DRAFT_KEY_PREFIX}${task.takenTaskId}`);

    return status !== 'completed' && (status === 'in_progress' || hasSavedDraft);
  });
}
