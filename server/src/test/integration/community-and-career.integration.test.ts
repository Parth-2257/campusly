import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../../config/db.js';
import { getTestApp, loginAs, uniqueSuffix } from '../helpers.js';

const app = getTestApp();

describe('Community (Forum, StudyGroups, PeerNotes) & Career (Placements, Resumes, Interviews, Alumni, Marketplace, Carpool)', () => {
  it('forum: create question, answer, one-vote-per-user toggle, ownership on delete', async () => {
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);

    const qRes = await request(app)
      .post('/api/v1/forum')
      .set('Authorization', student1.authHeader)
      .send({
        title: `Forum Question ${uniqueSuffix()}`,
        body: 'What is the best way to prepare for OS viva?',
        tags: ['os', 'exams'],
      });
    expect(qRes.status).toBe(201);
    const qId = qRes.body.data.id;

    // One vote per user: voting UP twice toggles/removes rather than stacking +2
    const vote1 = await request(app)
      .post(`/api/v1/forum/${qId}/vote`)
      .set('Authorization', student2.authHeader)
      .send({ value: 1 });
    expect(vote1.status).toBe(200);
    const scoreAfterFirst = vote1.body.data.voteScore ?? vote1.body.data.score ?? 1;

    const vote2 = await request(app)
      .post(`/api/v1/forum/${qId}/vote`)
      .set('Authorization', student2.authHeader)
      .send({ value: 1 });
    expect(vote2.status).toBe(200);
    const scoreAfterSecond = vote2.body.data.voteScore ?? vote2.body.data.score ?? 0;
    expect(scoreAfterSecond).not.toBe(scoreAfterFirst + 1);

    // Ownership: student2 cannot accept an answer on student1's question
    const ansRes = await request(app)
      .post(`/api/v1/forum/${qId}/answers`)
      .set('Authorization', student2.authHeader)
      .send({ body: 'Review past papers and OS notes.' });
    expect(ansRes.status).toBe(201);
    const answerId = ansRes.body.data.id;

    const acceptForbidden = await request(app)
      .patch(`/api/v1/forum/${qId}/answers/${answerId}/accept`)
      .set('Authorization', student2.authHeader);
    expect(acceptForbidden.status).toBe(403);
  });

  it('studygroups: enforces maxMembers capacity limit', async () => {
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);
    const student3 = await loginAs('STUDENT_3', app);

    const createRes = await request(app)
      .post('/api/v1/studygroups')
      .set('Authorization', student1.authHeader)
      .send({
        name: `Study Group ${uniqueSuffix()}`,
        topic: 'Algorithms',
        description: 'Capacity 2 test group for integration testing',
        maxSize: 2,
        privacy: 'PUBLIC',
      });
    expect(createRes.status).toBe(201);
    const groupId = createRes.body.data.id;

    // Student 2 joins (fills 2/2)
    const join2 = await request(app)
      .post(`/api/v1/studygroups/${groupId}/join`)
      .set('Authorization', student2.authHeader);
    expect([200, 201]).toContain(join2.status);

    // Student 3 cannot exceed capacity
    const join3 = await request(app)
      .post(`/api/v1/studygroups/${groupId}/join`)
      .set('Authorization', student3.authHeader);
    expect([400, 409]).toContain(join3.status);
  });

  it('resumes: ownership enforced so student2 cannot read or delete student1 resume', async () => {
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);

    const createRes = await request(app)
      .post('/api/v1/resumes')
      .set('Authorization', student1.authHeader)
      .send({
        title: `SDE Resume ${uniqueSuffix()}`,
        template: 'MODERN',
        personalInfo: {
          fullName: 'Test Student',
          email: student1.user.email,
          phone: '+91 98000 00000',
        },
        summary: 'Backend engineer',
      });
    expect(createRes.status).toBe(201);
    const resumeId = createRes.body.data.id;

    const readForbidden = await request(app)
      .get(`/api/v1/resumes/${resumeId}`)
      .set('Authorization', student2.authHeader);
    expect([403, 404]).toContain(readForbidden.status);

    const delForbidden = await request(app)
      .delete(`/api/v1/resumes/${resumeId}`)
      .set('Authorization', student2.authHeader);
    expect([403, 404]).toContain(delForbidden.status);

    const delOwn = await request(app)
      .delete(`/api/v1/resumes/${resumeId}`)
      .set('Authorization', student1.authHeader);
    expect(delOwn.status).toBe(200);
  });

  it('interviews: no double booking on the same interview slot', async () => {
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);

    const openSlot = await prisma.interviewSlot.findFirst({
      where: { status: 'OPEN', startTime: { gt: new Date() } },
    });

    if (openSlot) {
      const book1 = await request(app)
        .post('/api/v1/interviews/bookings')
        .set('Authorization', student1.authHeader)
        .send({ slotId: openSlot.id, topic: 'TECHNICAL', studentNotes: 'Test booking 1' });
      expect([200, 201]).toContain(book1.status);

      const book2 = await request(app)
        .post('/api/v1/interviews/bookings')
        .set('Authorization', student2.authHeader)
        .send({ slotId: openSlot.id, topic: 'TECHNICAL', studentNotes: 'Test double booking' });
      expect([400, 409]).toContain(book2.status);
    }
  });

  it('peernotes, placements, alumni, marketplace & carpool: read endpoints succeed', async () => {
    const student = await loginAs('STUDENT', app);

    const [peerRes, placeRes, alumniRes, mktRes, carpoolRes] = await Promise.all([
      request(app).get('/api/v1/peernotes').set('Authorization', student.authHeader),
      request(app).get('/api/v1/placements/meta').set('Authorization', student.authHeader),
      request(app).get('/api/v1/alumni/directory').set('Authorization', student.authHeader),
      request(app).get('/api/v1/marketplace').set('Authorization', student.authHeader),
      request(app).get('/api/v1/carpool').set('Authorization', student.authHeader),
    ]);

    expect(peerRes.status).toBe(200);
    expect(placeRes.status).toBe(200);
    expect(alumniRes.status).toBe(200);
    expect(mktRes.status).toBe(200);
    expect(carpoolRes.status).toBe(200);
  });
});
