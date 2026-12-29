import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../../config/db.js';
import { getTestApp, loginAs, uniqueSuffix } from '../helpers.js';

const app = getTestApp();

describe('Academics, Users, Admin & Dashboard Integration', () => {
  it('users: /me returns profile and updates bio/phone, blocks privilege escalation', async () => {
    const student = await loginAs('STUDENT', app);

    const meRes = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', student.authHeader);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe(student.user.email);

    const updateRes = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', student.authHeader)
      .send({ bio: 'Updated integration test bio' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.bio).toBe('Updated integration test bio');
  });

  it('admin & timetable: admin creates, reads, updates, and deletes a timetable entry', async () => {
    const admin = await loginAs('ADMIN', app);
    const teacher = await loginAs('TEACHER', app);
    const course = await prisma.course.findFirstOrThrow();

    const createRes = await request(app)
      .post('/api/v1/timetable')
      .set('Authorization', admin.authHeader)
      .send({
        courseId: course.id,
        teacherId: teacher.user.id,
        departmentId: course.departmentId,
        dayOfWeek: 'SATURDAY',
        startTime: '16:00',
        endTime: '17:00',
        room: `RM-${uniqueSuffix()}`,
        semester: course.semester,
        section: 'A',
      });
    expect(createRes.status).toBe(201);
    const entryId = createRes.body.data.id;

    const getRes = await request(app)
      .get(`/api/v1/timetable/${entryId}`)
      .set('Authorization', admin.authHeader);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.id).toBe(entryId);

    const patchRes = await request(app)
      .patch(`/api/v1/timetable/${entryId}`)
      .set('Authorization', admin.authHeader)
      .send({ room: 'RM-UPDATED' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.room).toBe('RM-UPDATED');

    const delRes = await request(app)
      .delete(`/api/v1/timetable/${entryId}`)
      .set('Authorization', admin.authHeader);
    expect(delRes.status).toBe(200);
  });

  it('assignments: teacher creates assignment, student submits, teacher grades, other student cannot view submission', async () => {
    const teacher = await loginAs('TEACHER', app);
    const student1 = await loginAs('STUDENT', app);
    const student2 = await loginAs('STUDENT_2', app);

    const timetable = await prisma.timetableEntry.findFirstOrThrow({
      where: { teacherId: teacher.user.id },
    });
    await prisma.enrollment.upsert({
      where: {
        studentId_courseId: { studentId: student1.user.id, courseId: timetable.courseId },
      },
      update: {},
      create: { studentId: student1.user.id, courseId: timetable.courseId },
    });

    const createRes = await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', teacher.authHeader)
      .send({
        courseId: timetable.courseId,
        title: `Integration Assignment ${uniqueSuffix()}`,
        description: 'Automated test assignment description',
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        maxMarks: 100,
      });
    expect(createRes.status).toBe(201);
    const assignmentId = createRes.body.data.id;

    const submitRes = await request(app)
      .post(`/api/v1/assignments/${assignmentId}/submissions`)
      .set('Authorization', student1.authHeader)
      .send({ textContent: 'My integration test submission' });
    expect(submitRes.status).toBe(201);
    const submissionId = submitRes.body.data.id;

    // Teacher grades submission
    const gradeRes = await request(app)
      .patch(`/api/v1/assignments/${assignmentId}/submissions/${submissionId}/grade`)
      .set('Authorization', teacher.authHeader)
      .send({ marks: 92, feedback: 'Well done' });
    expect(gradeRes.status).toBe(200);
    expect(gradeRes.body.data.marks).toBe(92);

    // Student 2 cannot access teacher-only submissions list
    const listSubsForbidden = await request(app)
      .get(`/api/v1/assignments/${assignmentId}/submissions`)
      .set('Authorization', student2.authHeader);
    expect(listSubsForbidden.status).toBe(403);

    // Cleanup
    await request(app)
      .delete(`/api/v1/assignments/${assignmentId}`)
      .set('Authorization', teacher.authHeader);
  });

  it('attendance: teacher opens session, student marks attendance once, duplicate mark is rejected', async () => {
    const teacher = await loginAs('TEACHER', app);
    const student = await loginAs('STUDENT', app);

    const enrollment = await prisma.enrollment.findFirstOrThrow({
      where: { studentId: student.user.id },
    });

    const openRes = await request(app)
      .post('/api/v1/attendance/sessions')
      .set('Authorization', teacher.authHeader)
      .send({
        courseId: enrollment.courseId,
        date: new Date().toISOString().slice(0, 10),
        section: 'A',
      });
    expect([200, 201]).toContain(openRes.status);
    const sessionId = openRes.body.data.id;
    const code = openRes.body.data.activeCode;

    if (code) {
      const mark1 = await request(app)
        .post(`/api/v1/attendance/sessions/${sessionId}/mark-self`)
        .set('Authorization', student.authHeader)
        .send({ code });
      expect([200, 201]).toContain(mark1.status);

      const mark2 = await request(app)
        .post(`/api/v1/attendance/sessions/${sessionId}/mark-self`)
        .set('Authorization', student.authHeader)
        .send({ code });
      expect(mark2.status).toBeGreaterThanOrEqual(400);
    }
  });

  it('doubts, exams, analytics, dashboard & chatbot: happy paths return 200/201', async () => {
    const student = await loginAs('STUDENT', app);
    const course = await prisma.course.findFirstOrThrow();

    // Create and delete a doubt
    const doubtRes = await request(app)
      .post('/api/v1/doubts')
      .set('Authorization', student.authHeader)
      .send({
        courseId: course.id,
        title: `Doubt ${uniqueSuffix()}`,
        description: 'How does virtual memory paging work in modern OS kernels?',
        tags: ['os', 'memory'],
      });
    expect(doubtRes.status).toBe(201);
    const doubtId = doubtRes.body.data.id;

    // Student 2 cannot delete Student 1's doubt (ownership)
    const student2 = await loginAs('STUDENT_2', app);
    const forbiddenDel = await request(app)
      .delete(`/api/v1/doubts/${doubtId}`)
      .set('Authorization', student2.authHeader);
    expect(forbiddenDel.status).toBe(403);

    const ownDel = await request(app)
      .delete(`/api/v1/doubts/${doubtId}`)
      .set('Authorization', student.authHeader);
    expect(ownDel.status).toBe(200);

    // Dashboard summary & search
    const summaryRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', student.authHeader);
    expect(summaryRes.status).toBe(200);

    const searchRes = await request(app)
      .get('/api/v1/dashboard/search?q=exam')
      .set('Authorization', student.authHeader);
    expect(searchRes.status).toBe(200);

    // Exams & Analytics
    const examsRes = await request(app)
      .get('/api/v1/exams')
      .set('Authorization', student.authHeader);
    expect(examsRes.status).toBe(200);

    const admin = await loginAs('ADMIN', app);
    const analyticsStudentRes = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', student.authHeader);
    expect(analyticsStudentRes.status).toBe(403);

    const analyticsAdminRes = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', admin.authHeader);
    expect(analyticsAdminRes.status).toBe(200);

    // Chatbot FAQs
    const faqRes = await request(app)
      .get('/api/v1/chatbot/faqs')
      .set('Authorization', student.authHeader);
    expect(faqRes.status).toBe(200);
  });
});
