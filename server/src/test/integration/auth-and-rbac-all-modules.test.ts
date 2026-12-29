import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { getTestApp, loginAs, type SeededAccountKey } from '../helpers.js';

const app = getTestApp();

describe('All Modules: Authentication (401) & RBAC (403) & Validation (400)', () => {
  const protectedEndpoints: Array<{ method: 'get' | 'post'; path: string; module: string }> = [
    { method: 'get', path: '/api/v1/timetable', module: 'timetable' },
    { method: 'get', path: '/api/v1/attendance/sessions', module: 'attendance' },
    { method: 'get', path: '/api/v1/users/me', module: 'users' },
    { method: 'get', path: '/api/v1/admin/dashboard', module: 'admin' },
    { method: 'get', path: '/api/v1/assignments', module: 'assignments' },
    {
      method: 'get',
      path: '/api/v1/materials?courseId=00000000-0000-0000-0000-000000000000',
      module: 'materials',
    },
    { method: 'get', path: '/api/v1/coursehub/courses', module: 'coursehub' },
    { method: 'get', path: '/api/v1/notes', module: 'notes' },
    { method: 'get', path: '/api/v1/doubts', module: 'doubts' },
    { method: 'get', path: '/api/v1/clubs', module: 'clubs' },
    { method: 'get', path: '/api/v1/events', module: 'events' },
    { method: 'get', path: '/api/v1/lostfound', module: 'lostfound' },
    { method: 'get', path: '/api/v1/canteen/menu', module: 'canteen' },
    { method: 'get', path: '/api/v1/notifications', module: 'notifications' },
    { method: 'get', path: '/api/v1/chat/conversations', module: 'chat' },
    { method: 'get', path: '/api/v1/library/books', module: 'library' },
    { method: 'get', path: '/api/v1/hostel/hostels', module: 'hostel' },
    { method: 'get', path: '/api/v1/outpass', module: 'outpass' },
    { method: 'get', path: '/api/v1/hostelcomplaints', module: 'hostelcomplaints' },
    { method: 'get', path: '/api/v1/mess/menu', module: 'mess' },
    { method: 'get', path: '/api/v1/placements/meta', module: 'placements' },
    { method: 'get', path: '/api/v1/resumes', module: 'resumes' },
    { method: 'get', path: '/api/v1/interviews/mentors', module: 'interviews' },
    { method: 'get', path: '/api/v1/alumni/directory', module: 'alumni' },
    { method: 'get', path: '/api/v1/marketplace', module: 'marketplace' },
    { method: 'get', path: '/api/v1/carpool', module: 'carpool' },
    { method: 'get', path: '/api/v1/feedback/mine', module: 'feedback' },
    { method: 'get', path: '/api/v1/counselling/counsellors', module: 'counselling' },
    { method: 'get', path: '/api/v1/campusmap/places', module: 'campusmap' },
    { method: 'get', path: '/api/v1/exams', module: 'exams' },
    { method: 'get', path: '/api/v1/fees/my', module: 'fees' },
    { method: 'get', path: '/api/v1/idcard/me', module: 'idcard' },
    { method: 'get', path: '/api/v1/chatbot/conversations', module: 'chatbot' },
    { method: 'get', path: '/api/v1/analytics/overview', module: 'analytics' },
    { method: 'get', path: '/api/v1/dashboard/summary', module: 'dashboard' },
    { method: 'get', path: '/api/v1/forum', module: 'forum' },
    { method: 'get', path: '/api/v1/studygroups', module: 'studygroups' },
    { method: 'get', path: '/api/v1/peernotes', module: 'peernotes' },
    { method: 'get', path: '/api/v1/sports/facilities', module: 'sports' },
    { method: 'get', path: '/api/v1/tournaments', module: 'tournaments' },
    { method: 'get', path: '/api/v1/gym/plans', module: 'gym' },
    { method: 'get', path: '/api/v1/health/doctors', module: 'health' },
    { method: 'get', path: '/api/v1/transport/routes', module: 'transport' },
    { method: 'get', path: '/api/v1/visitors', module: 'visitors' },
    { method: 'get', path: '/api/v1/gate/vehicles', module: 'gate' },
  ];

  it.each(protectedEndpoints)(
    'returns 401 without token for $module ($method $path)',
    async ({ method, path }) => {
      const res = await request(app)[method](path);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    },
  );

  it('returns 401 for malformed or invalid Bearer tokens', async () => {
    const res = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', 'Bearer not-a-valid-jwt-token');
    expect(res.status).toBe(401);
  });

  const roleRestrictedCases: Array<{
    module: string;
    method: 'get' | 'post' | 'patch';
    path: string;
    forbiddenAs: SeededAccountKey;
    allowedAs: SeededAccountKey;
    body?: Record<string, unknown>;
  }> = [
    {
      module: 'admin',
      method: 'get',
      path: '/api/v1/admin/dashboard',
      forbiddenAs: 'STUDENT',
      allowedAs: 'ADMIN',
    },
    {
      module: 'attendance',
      method: 'get',
      path: '/api/v1/attendance/my-summary',
      forbiddenAs: 'TEACHER',
      allowedAs: 'STUDENT',
    },
    {
      module: 'notes',
      method: 'get',
      path: '/api/v1/notes/reports',
      forbiddenAs: 'STUDENT',
      allowedAs: 'TEACHER',
    },
    {
      module: 'lostfound',
      method: 'get',
      path: '/api/v1/lostfound/reports',
      forbiddenAs: 'STUDENT',
      allowedAs: 'ADMIN',
    },
    {
      module: 'fees',
      method: 'get',
      path: '/api/v1/fees/admin/dashboard',
      forbiddenAs: 'STUDENT',
      allowedAs: 'ADMIN',
    },
    {
      module: 'hostel',
      method: 'get',
      path: '/api/v1/hostel/students',
      forbiddenAs: 'STUDENT',
      allowedAs: 'WARDEN',
    },
    {
      module: 'outpass',
      method: 'get',
      path: '/api/v1/outpass/summary',
      forbiddenAs: 'STUDENT',
      allowedAs: 'WARDEN',
    },
    {
      module: 'hostelcomplaints',
      method: 'get',
      path: '/api/v1/hostelcomplaints/sla',
      forbiddenAs: 'STUDENT',
      allowedAs: 'WARDEN',
    },
    {
      module: 'forum',
      method: 'get',
      path: '/api/v1/forum/moderation',
      forbiddenAs: 'STUDENT',
      allowedAs: 'MODERATOR',
    },
    {
      module: 'peernotes',
      method: 'get',
      path: '/api/v1/peernotes/reports',
      forbiddenAs: 'STUDENT',
      allowedAs: 'MODERATOR',
    },
    {
      module: 'feedback',
      method: 'get',
      path: '/api/v1/feedback/stats',
      forbiddenAs: 'STUDENT',
      allowedAs: 'ADMIN',
    },
    {
      module: 'counselling',
      method: 'get',
      path: '/api/v1/counselling/dashboard',
      forbiddenAs: 'STUDENT',
      allowedAs: 'COUNSELLOR',
    },
    {
      module: 'counselling',
      method: 'get',
      path: '/api/v1/counselling/stats',
      forbiddenAs: 'TEACHER',
      allowedAs: 'COUNSELLOR',
    },
    {
      module: 'health',
      method: 'get',
      path: '/api/v1/health/availability/my',
      forbiddenAs: 'STUDENT',
      allowedAs: 'DOCTOR',
    },
    {
      module: 'gym',
      method: 'get',
      path: '/api/v1/gym/memberships',
      forbiddenAs: 'STUDENT',
      allowedAs: 'SPORTS_STAFF',
    },
    {
      module: 'transport',
      method: 'get',
      path: '/api/v1/transport/drivers',
      forbiddenAs: 'STUDENT',
      allowedAs: 'TRANSPORT_MANAGER',
    },
    {
      module: 'visitors',
      method: 'get',
      path: '/api/v1/visitors/blacklist',
      forbiddenAs: 'STUDENT',
      allowedAs: 'SECURITY',
    },
    {
      module: 'gate',
      method: 'get',
      path: '/api/v1/gate/inside',
      forbiddenAs: 'STUDENT',
      allowedAs: 'SECURITY',
    },
    {
      module: 'alumni',
      method: 'get',
      path: '/api/v1/alumni/dashboard',
      forbiddenAs: 'STUDENT',
      allowedAs: 'ALUMNI',
    },
    {
      module: 'exams',
      method: 'get',
      path: '/api/v1/exams/courses',
      forbiddenAs: 'STUDENT',
      allowedAs: 'TEACHER',
    },
    {
      module: 'marketplace',
      method: 'get',
      path: '/api/v1/marketplace/reports',
      forbiddenAs: 'STUDENT',
      allowedAs: 'ADMIN',
    },
    {
      module: 'carpool',
      method: 'get',
      path: '/api/v1/carpool/reports',
      forbiddenAs: 'STUDENT',
      allowedAs: 'ADMIN',
    },
  ];

  it.each(roleRestrictedCases)(
    'enforces RBAC 403 for $forbiddenAs and allows $allowedAs on $module ($path)',
    async ({ method, path, forbiddenAs, allowedAs, body }) => {
      const forbiddenSession = await loginAs(forbiddenAs, app);
      const forbiddenRes = await request(app)
        [method](path)
        .set('Authorization', forbiddenSession.authHeader)
        .send(body);
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body.success).toBe(false);

      const allowedSession = await loginAs(allowedAs, app);
      const allowedRes = await request(app)
        [method](path)
        .set('Authorization', allowedSession.authHeader)
        .send(body);
      expect(allowedRes.status).toBeLessThan(400);
    },
  );

  it('returns Zod 400 validation errors on invalid payloads', async () => {
    const student = await loginAs('STUDENT', app);
    const admin = await loginAs('ADMIN', app);

    // 1. Auth login missing password
    const badLogin = await request(app).post('/api/v1/auth/login').send({ email: 'not-an-email' });
    expect(badLogin.status).toBe(400);
    expect(badLogin.body.error.code).toBe('VALIDATION_ERROR');

    // 2. Admin create user with invalid email
    const badUser = await request(app)
      .post('/api/v1/admin/users')
      .set('Authorization', admin.authHeader)
      .send({ email: 'invalid', name: 'X', role: 'STUDENT' });
    expect(badUser.status).toBe(400);
    expect(badUser.body.error.code).toBe('VALIDATION_ERROR');

    // 3. Forum question with empty title
    const badForum = await request(app)
      .post('/api/v1/forum')
      .set('Authorization', student.authHeader)
      .send({ title: '', body: '' });
    expect(badForum.status).toBe(400);
    expect(badForum.body.error.code).toBe('VALIDATION_ERROR');

    // 4. Outpass with empty reason
    const badOutpass = await request(app)
      .post('/api/v1/outpass')
      .set('Authorization', student.authHeader)
      .send({ reason: '' });
    expect(badOutpass.status).toBe(400);
    expect(badOutpass.body.error.code).toBe('VALIDATION_ERROR');
  });
});
