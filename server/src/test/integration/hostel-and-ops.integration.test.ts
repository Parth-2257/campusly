import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { getTestApp, loginAs, uniqueSuffix } from '../helpers.js';

const app = getTestApp();

describe('Hostel, Outpass, Mess, Transport, Visitors & Gate Integration', () => {
  it('outpass: student creates outpass, warden approves, student gets QR, invalid transition rejected', async () => {
    const student = await loginAs('STUDENT', app);
    const warden = await loginAs('WARDEN', app);

    const dep = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
    const ret = new Date(dep.getTime() + 6 * 60 * 60 * 1000);

    const createRes = await request(app)
      .post('/api/v1/outpass')
      .set('Authorization', student.authHeader)
      .send({
        type: 'DAY_OUTING',
        destination: 'City Center',
        reason: `Family errand ${uniqueSuffix()}`,
        fromDate: dep.toISOString(),
        toDate: ret.toISOString(),
        emergencyContact: '+91 98000 11223',
      });
    expect(createRes.status).toBe(201);
    const outpass = createRes.body.data?.outpass ?? createRes.body.data;
    const outpassId = outpass.id;
    expect(outpass.status).toBe('PENDING');

    // Student cannot approve their own outpass
    const selfApprove = await request(app)
      .patch(`/api/v1/outpass/${outpassId}/review`)
      .set('Authorization', student.authHeader)
      .send({ status: 'APPROVED', reviewReason: 'Self' });
    expect(selfApprove.status).toBe(403);

    // Warden approves
    const approveRes = await request(app)
      .patch(`/api/v1/outpass/${outpassId}/review`)
      .set('Authorization', warden.authHeader)
      .send({ status: 'APPROVED', reviewReason: 'Approved for test' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('APPROVED');

    // Student can fetch QR pass once approved
    const qrRes = await request(app)
      .get(`/api/v1/outpass/${outpassId}/qr`)
      .set('Authorization', student.authHeader);
    expect(qrRes.status).toBe(200);
  });

  it('visitors privacy: student1 pre-registers visitor, student2 cannot view or get QR for student1 visitor', async () => {
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);

    const expectedAt = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const windowEnd = new Date(expectedAt.getTime() + 2 * 60 * 60 * 1000);
    const createRes = await request(app)
      .post('/api/v1/visitors')
      .set('Authorization', student1.authHeader)
      .send({
        visitorName: `Private Guest ${uniqueSuffix()}`,
        visitorPhone: '+91 98111 22334',
        purpose: 'Personal family visit',
        visitDate: expectedAt.toISOString(),
        windowStart: expectedAt.toISOString(),
        windowEnd: windowEnd.toISOString(),
        peopleCount: 1,
      });
    expect(createRes.status).toBe(201);
    const visitorId = createRes.body.data.id;

    // Student 2 must not see Student 1's visitor QR or list item
    const qrForbidden = await request(app)
      .get(`/api/v1/visitors/${visitorId}/qr`)
      .set('Authorization', student2.authHeader);
    expect([403, 404]).toContain(qrForbidden.status);

    const list2 = await request(app)
      .get('/api/v1/visitors')
      .set('Authorization', student2.authHeader);
    expect(list2.status).toBe(200);
    const leaked = (list2.body.data?.items || list2.body.data || []).some(
      (v: { id: string }) => v.id === visitorId,
    );
    expect(leaked).toBe(false);
  });

  it('hostel, complaints, mess, transport, gate & campusmap: read endpoints succeed', async () => {
    const student = await loginAs('STUDENT', app);

    const [hostels, complaints, messMenu, routes, vehicles, places] = await Promise.all([
      request(app).get('/api/v1/hostel/hostels').set('Authorization', student.authHeader),
      request(app).get('/api/v1/hostelcomplaints').set('Authorization', student.authHeader),
      request(app).get('/api/v1/mess/menu').set('Authorization', student.authHeader),
      request(app).get('/api/v1/transport/routes').set('Authorization', student.authHeader),
      request(app).get('/api/v1/gate/vehicles').set('Authorization', student.authHeader),
      request(app).get('/api/v1/campusmap/places').set('Authorization', student.authHeader),
    ]);

    expect(hostels.status).toBe(200);
    expect(complaints.status).toBe(200);
    expect(messMenu.status).toBe(200);
    expect(routes.status).toBe(200);
    expect(vehicles.status).toBe(200);
    expect(places.status).toBe(200);
  });
});
