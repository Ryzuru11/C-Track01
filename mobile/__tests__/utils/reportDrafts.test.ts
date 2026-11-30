import { describe, expect, it } from 'vitest';
import { findUnfinishedTaskToWarnAbout, REPORT_DRAFT_KEY_PREFIX } from '../../utils/reportDrafts';

describe('findUnfinishedTaskToWarnAbout', () => {
  it('finds an unfinished draft from a different task', () => {
    const tasks = [
      { takenTaskId: 'task-2', status: 'pending', task: { title: 'Tugas 2' } },
      { takenTaskId: 'task-1', status: 'in_progress', task: { title: 'Tugas 1' } },
    ];

    expect(
      findUnfinishedTaskToWarnAbout(
        tasks,
        'task-2',
        [`${REPORT_DRAFT_KEY_PREFIX}task-1`],
        null
      )
    ).toBe(tasks[1]);
  });

  it('warns when another task is still in progress after its draft was submitted', () => {
    const tasks = [
      { takenTaskId: 'task-2', status: 'pending', task: { title: 'Tugas 2' } },
      { takenTaskId: 'task-1', status: 'in_progress', task: { title: 'Tugas 1' } },
    ];

    expect(findUnfinishedTaskToWarnAbout(tasks, 'task-2', [], null)).toBe(tasks[1]);
  });

  it('ignores the target task and drafts for completed assignments', () => {
    const tasks = [
      { takenTaskId: 'target', status: 'pending' },
      { takenTaskId: 'completed', status: 'in_progress', userStatuses: { user1: 'completed' } },
    ];

    expect(
      findUnfinishedTaskToWarnAbout(
        tasks,
        'target',
        [`${REPORT_DRAFT_KEY_PREFIX}target`, `${REPORT_DRAFT_KEY_PREFIX}completed`],
        'user1'
      )
    ).toBeUndefined();
  });

  it('warns when opening the task that is still in progress', () => {
    const tasks = [
      { takenTaskId: 'target', status: 'in_progress' },
      { takenTaskId: 'another-task', status: 'in_progress' },
    ];

    expect(findUnfinishedTaskToWarnAbout(tasks, 'target', [], null)).toBe(tasks[0]);
  });

  it('uses the current user status instead of another teammate being in progress', () => {
    const tasks = [
      { takenTaskId: 'task-2', status: 'pending' },
      { takenTaskId: 'task-1', status: 'in_progress', userStatuses: { user1: 'pending' } },
    ];

    expect(findUnfinishedTaskToWarnAbout(tasks, 'task-2', [], 'user1')).toBeUndefined();
  });

  it('uses the current user status when deciding whether the selected task is in progress', () => {
    const tasks = [
      { takenTaskId: 'target', status: 'in_progress', userStatuses: { user1: 'pending' } },
    ];

    expect(findUnfinishedTaskToWarnAbout(tasks, 'target', [], 'user1')).toBeUndefined();
  });

  it('does not warn about a newer task while opening an earlier one', () => {
    const tasks = [
      { takenTaskId: 'task-2', status: 'in_progress' },
      { takenTaskId: 'task-1', status: 'pending' },
    ];

    expect(findUnfinishedTaskToWarnAbout(tasks, 'task-1', [], null)).toBeUndefined();
  });
});
