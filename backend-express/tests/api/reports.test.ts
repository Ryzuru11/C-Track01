import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../src/app';
import prisma from '../../src/config/database';

vi.mock('../../src/config/database', () => {
  const models: Record<string, any> = {};
  const model = (name: string) =>
    (models[name] ??= new Proxy({} as Record<string, any>, {
      get: (target, method: string) =>
        (target[method] ??= vi.fn(async () => (method === 'findMany' ? [] : null))),
    }));
  const client: any = new Proxy({}, {
    get: (_target, prop: string) =>
      prop === '$transaction'
        ? (models.$transaction ??= vi.fn(async (ops: any) => (Array.isArray(ops) ? Promise.all(ops) : ops(client))))
        : model(prop),
  });
  return { default: client };
});

const db = prisma as any;
const userId = 'employee-1';
const taskLatitude = '-7.7603827';
const taskLongitude = '110.3695792';
const token = jwt.sign(
  { userId, email: 'employee@example.com' },
  process.env.JWT_SECRET || 'fallback-secret-key',
);

beforeEach(() => {
  vi.clearAllMocks();
  db.user.findUnique.mockResolvedValue({
    id: userId,
    email: 'employee@example.com',
    name: 'Employee',
    status: 'active',
    modelHasRoles: [{
      role: {
        id: 1n,
        name: 'employee',
        guardName: 'web',
        displayName: 'Employee',
        level: 10,
        platform: 'mobile',
        color: null,
        showTaskBadge: false,
        roleHasPermissions: [],
      },
    }],
  });
  db.takenTask.findUnique.mockResolvedValue({
    takenTaskId: 'assignment-1',
    userIds: JSON.stringify([userId]),
    status: 'in_progress',
    task: {
      taskId: 'task-1',
      title: 'Field task',
      latitude: taskLatitude,
      longitude: taskLongitude,
    },
  });
  db.report.findMany.mockResolvedValue([]);
});

describe('GET /api/reports/tasks/:takenTaskId', () => {
  it('returns task coordinates needed when creating another report', async () => {
    const response = await request(app)
      .get('/api/reports/tasks/assignment-1')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.takenTask.task).toMatchObject({
      latitude: taskLatitude,
      longitude: taskLongitude,
    });
    expect(db.takenTask.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        task: expect.objectContaining({
          select: expect.objectContaining({
            latitude: true,
            longitude: true,
          }),
        }),
      }),
    }));
  });
});
