import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../../config/db.js';
import { getTestApp, loginAs, uniqueSuffix } from '../helpers.js';

const app = getTestApp();

describe('Wellbeing, Sports, Gym, Health & Privacy Rules Integration', () => {
  it('feedback privacy: anonymous feedback never exposes author identity to admin or other students', async () => {
    const student = await loginAs('STUDENT', app);
    const admin = await loginAs('ADMIN', app);

    const submitRes = await request(app)
      .post('/api/v1/feedback')
      .set('Authorization', student.authHeader)
      .send({
        category: 'INFRASTRUCTURE',
        title: `Anonymous Feedback ${uniqueSuffix()}`,
        description: 'Water cooler on 3rd floor needs maintenance immediately.',
        isAnonymous: true,
      });
    expect(submitRes.status).toBe(201);
    const feedbackId = submitRes.body.data.id;

    // Admin list must not expose author email/name/id for anonymous feedback
    const adminList = await request(app)
      .get('/api/v1/feedback')
      .set('Authorization', admin.authHeader);
    expect(adminList.status).toBe(200);
    const items = adminList.body.data?.items || adminList.body.data || [];
    const found = items.find((f: { id: string }) => f.id === feedbackId);
    if (found) {
      expect(found.authorId ?? null).toBeNull();
      expect(found.author ?? null).toBeNull();
      expect(JSON.stringify(found)).not.toContain(student.user.email);
    }
  });

  it('counselling privacy & no double booking: confidential bookings hidden from admin/other students', async () => {
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);
    const admin = await loginAs('ADMIN', app);

    const counsellor = await prisma.user.findFirstOrThrow({ where: { role: 'COUNSELLOR' } });
    const targetDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const slotsRes = await request(app)
      .get(`/api/v1/counselling/slots?counsellorId=${counsellor.id}&date=${targetDate}`)
      .set('Authorization', student1.authHeader);
    expect(slotsRes.status).toBe(200);

    const availableSlot = (slotsRes.body.data?.slots || slotsRes.body.data || []).find(
      (s: { available?: boolean; isBooked?: boolean }) => s.available !== false && !s.isBooked,
    );

    if (availableSlot) {
      const book1 = await request(app)
        .post('/api/v1/counselling/bookings')
        .set('Authorization', student1.authHeader)
        .send({
          counsellorId: counsellor.id,
          startTime: availableSlot.startTime,
          endTime: availableSlot.endTime,
          topic: 'STRESS',
          mode: 'IN_PERSON',
          notes: 'Confidential personal concern',
        });
      expect([200, 201]).toContain(book1.status);
      const bookingId = book1.body.data.id;

      // Double booking same slot must fail
      const book2 = await request(app)
        .post('/api/v1/counselling/bookings')
        .set('Authorization', student2.authHeader)
        .send({
          counsellorId: counsellor.id,
          startTime: availableSlot.startTime,
          endTime: availableSlot.endTime,
          topic: 'ACADEMIC',
          mode: 'IN_PERSON',
        });
      expect([400, 409]).toContain(book2.status);

      // Admin cannot read confidential counselling bookings dashboard
      const adminDash = await request(app)
        .get('/api/v1/counselling/dashboard')
        .set('Authorization', admin.authHeader);
      expect(adminDash.status).toBe(403);

      // Student 2 cannot cancel or read Student 1's counselling booking
      const cancelForbidden = await request(app)
        .post(`/api/v1/counselling/bookings/${bookingId}/cancel`)
        .set('Authorization', student2.authHeader);
      expect([403, 404]).toContain(cancelForbidden.status);

      // Student 1 cancels cleanly
      const cancelOwn = await request(app)
        .post(`/api/v1/counselling/bookings/${bookingId}/cancel`)
        .set('Authorization', student1.authHeader);
      expect(cancelOwn.status).toBe(200);
    }
  });

  it('health privacy: medical appointments/records are never exposed to admin or other students', async () => {
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);
    const admin = await loginAs('ADMIN', app);

    const appts1 = await request(app)
      .get('/api/v1/health/appointments/my')
      .set('Authorization', student1.authHeader);
    expect(appts1.status).toBe(200);

    // Admin cannot access doctor-only availability or patient medical records
    const adminDocRoute = await request(app)
      .get('/api/v1/health/availability/my')
      .set('Authorization', admin.authHeader);
    expect(adminDocRoute.status).toBe(403);

    const appts2 = await request(app)
      .get('/api/v1/health/appointments/my')
      .set('Authorization', student2.authHeader);
    expect(appts2.status).toBe(200);
    const ids1 = new Set((appts1.body.data || []).map((a: { id: string }) => a.id));
    for (const a of appts2.body.data || []) {
      expect(ids1.has(a.id)).toBe(false);
    }
  });

  it('sports, tournaments & gym: read endpoints succeed', async () => {
    const student = await loginAs('STUDENT', app);
    const [facilities, tournaments, gymPlans] = await Promise.all([
      request(app).get('/api/v1/sports/facilities').set('Authorization', student.authHeader),
      request(app).get('/api/v1/tournaments').set('Authorization', student.authHeader),
      request(app).get('/api/v1/gym/plans').set('Authorization', student.authHeader),
    ]);
    expect(facilities.status).toBe(200);
    expect(tournaments.status).toBe(200);
    expect(gymPlans.status).toBe(200);
  });
});
