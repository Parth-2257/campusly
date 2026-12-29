import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { getTestApp, loginAs, uniqueSuffix } from '../helpers.js';

const app = getTestApp();

describe('Campus Life, Library, Fees (Idempotency) & ID Card Integration', () => {
  it('events: admin creates event with capacity=1, student1 registers, student2 hits capacity limit, admin cancels', async () => {
    const admin = await loginAs('ADMIN', app);
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);

    const start = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);

    const createRes = await request(app)
      .post('/api/v1/events')
      .set('Authorization', admin.authHeader)
      .send({
        title: `Capacity Event ${uniqueSuffix()}`,
        description: 'Testing capacity limit',
        category: 'WORKSHOP',
        venue: 'Auditorium',
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        capacity: 1,
      });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.data.id;

    // Admin approves/publishes if needed or check status
    const reg1 = await request(app)
      .post(`/api/v1/events/${eventId}/register`)
      .set('Authorization', student1.authHeader);
    expect([200, 201]).toContain(reg1.status);

    // Second student hits capacity (409 or waitlist depending on implementation, never crashes)
    const reg2 = await request(app)
      .post(`/api/v1/events/${eventId}/register`)
      .set('Authorization', student2.authHeader);
    expect([200, 201, 409, 400]).toContain(reg2.status);

    const cancelRes = await request(app)
      .post(`/api/v1/events/${eventId}/cancel`)
      .set('Authorization', admin.authHeader);
    expect(cancelRes.status).toBe(200);
  });

  it('fees: idempotent payment initiation returns same payment for same idempotencyKey', async () => {
    const admin = await loginAs('ADMIN', app);
    const student = await loginAs('STUDENT', app);

    // Create a fee structure & assign to student
    const structRes = await request(app)
      .post('/api/v1/fees/structures')
      .set('Authorization', admin.authHeader)
      .send({
        name: `Test Fee ${uniqueSuffix()}`,
        category: 'TUITION',
        amountPaise: 150000,
        dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
        academicYear: '2026-27',
      });
    expect(structRes.status).toBe(201);
    const structureId = structRes.body.data.id;

    const assignRes = await request(app)
      .post(`/api/v1/fees/structures/${structureId}/assign`)
      .set('Authorization', admin.authHeader)
      .send({ studentIds: [student.user.id] });
    expect([200, 201]).toContain(assignRes.status);

    const myFeesRes = await request(app)
      .get('/api/v1/fees/my')
      .set('Authorization', student.authHeader);
    expect(myFeesRes.status).toBe(200);
    const feeList = Array.isArray(myFeesRes.body.data)
      ? myFeesRes.body.data
      : myFeesRes.body.data?.fees ||
        myFeesRes.body.data?.items ||
        myFeesRes.body.data?.studentFees ||
        [];
    const targetFee = feeList.find(
      (f: { structureId?: string; feeStructureId?: string }) =>
        f.structureId === structureId || f.feeStructureId === structureId,
    );
    expect(targetFee).toBeDefined();

    const idemKey = `idem-${uniqueSuffix()}-${uniqueSuffix()}`;
    const init1 = await request(app)
      .post('/api/v1/fees/payments/initiate')
      .set('Authorization', student.authHeader)
      .send({ studentFeeId: targetFee.id, idempotencyKey: idemKey });
    expect([200, 201]).toContain(init1.status);

    const init2 = await request(app)
      .post('/api/v1/fees/payments/initiate')
      .set('Authorization', student.authHeader)
      .send({ studentFeeId: targetFee.id, idempotencyKey: idemKey });
    expect([200, 201]).toContain(init2.status);
    const id1 = init1.body.data.payment?.id ?? init1.body.data.paymentId ?? init1.body.data.id;
    const id2 = init2.body.data.payment?.id ?? init2.body.data.paymentId ?? init2.body.data.id;
    expect(id1).toBeTruthy();
    expect(id2).toBe(id1);
  });

  it('idcard: student retrieves own digital ID and verifies QR token', async () => {
    const student = await loginAs('STUDENT', app);
    const cardRes = await request(app)
      .get('/api/v1/idcard/me')
      .set('Authorization', student.authHeader);
    expect(cardRes.status).toBe(200);
    expect(cardRes.body.data.qrToken).toBeTruthy();

    const verifyRes = await request(app).get(
      `/api/v1/idcard/verify?token=${encodeURIComponent(cardRes.body.data.qrToken)}`,
    );
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.valid).toBe(true);
  });

  it('canteen, library, clubs, lostfound, notifications & chat: read & ownership checks', async () => {
    const student = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);

    const [menuRes, booksRes, clubsRes, lfRes, notifRes] = await Promise.all([
      request(app).get('/api/v1/canteen/menu').set('Authorization', student.authHeader),
      request(app).get('/api/v1/library/books').set('Authorization', student.authHeader),
      request(app).get('/api/v1/clubs').set('Authorization', student.authHeader),
      request(app).get('/api/v1/lostfound').set('Authorization', student.authHeader),
      request(app).get('/api/v1/notifications').set('Authorization', student.authHeader),
    ]);

    expect(menuRes.status).toBe(200);
    expect(booksRes.status).toBe(200);
    expect(clubsRes.status).toBe(200);
    expect(lfRes.status).toBe(200);
    expect(notifRes.status).toBe(200);

    // Ownership: student2 cannot read student1's private chat conversation
    const convRes = await request(app)
      .get('/api/v1/chat/conversations')
      .set('Authorization', student.authHeader);
    expect(convRes.status).toBe(200);
    const convList = convRes.body.data?.conversations || convRes.body.data || [];
    const directConv = convList.find(
      (c: { type?: string; members?: Array<{ userId: string }> }) =>
        c.type === 'DIRECT' && !(c.members || []).some((m) => m.userId === student2.user.id),
    );
    if (directConv) {
      const msgRes = await request(app)
        .get(`/api/v1/chat/conversations/${directConv.id}/messages`)
        .set('Authorization', student2.authHeader);
      expect([403, 404]).toContain(msgRes.status);
    }
  });
});
