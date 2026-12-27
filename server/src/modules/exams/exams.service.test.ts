import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExamType, Role } from '@prisma/client';

const mockPrisma = {
  course: { findUnique: vi.fn(), findMany: vi.fn() },
  exam: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  enrollment: { findMany: vi.fn(), findUnique: vi.fn() },
  examResult: { findMany: vi.fn(), upsert: vi.fn() },
  gradeScale: { findMany: vi.fn() },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn().mockResolvedValue({ createdCount: 0, pushedCount: 0 }),
}));

const {
  calculateCGPA,
  calculateGrade,
  calculateSGPA,
  createExam,
  DEFAULT_GRADE_SCALE,
  getExamResultsForStaff,
  getStudentPublishedResults,
  parseMarksCsv,
} = await import('./exams.service.js');

const student = { id: 'stu-1', email: 'stu1@campusly.local', role: Role.STUDENT };
const teacher1 = { id: 'tch-1', email: 't1@campusly.local', role: Role.TEACHER };
const teacher2 = { id: 'tch-2', email: 't2@campusly.local', role: Role.TEACHER };

describe('exams grade, SGPA, CGPA, visibility & permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calculates grades accurately with default and custom grade scales', () => {
    expect(calculateGrade(95, 100, 40, false, DEFAULT_GRADE_SCALE)).toEqual({
      grade: 'O',
      gradePoint: 10,
      percentage: 95,
      isPassed: true,
    });
    expect(calculateGrade(74, 100, 40, false, DEFAULT_GRADE_SCALE)).toEqual({
      grade: 'A',
      gradePoint: 8,
      percentage: 74,
      isPassed: true,
    });
    expect(calculateGrade(35, 100, 40, false, DEFAULT_GRADE_SCALE)).toEqual({
      grade: 'F',
      gradePoint: 0,
      percentage: 35,
      isPassed: false,
    });
    expect(calculateGrade(0, 100, 40, true, DEFAULT_GRADE_SCALE)).toEqual({
      grade: 'AB',
      gradePoint: 0,
      percentage: 0,
      isPassed: false,
    });
  });

  it('calculates weighted SGPA and cumulative CGPA', () => {
    const sem1 = [
      { credits: 4, gradePoint: 9 },
      { credits: 3, gradePoint: 8 },
      { credits: 3, gradePoint: 10 },
    ];
    // (36 + 24 + 30) / 10 = 9.0
    expect(calculateSGPA(sem1)).toBe(9);

    const sem2 = [
      { credits: 4, gradePoint: 7 },
      { credits: 2, gradePoint: 10 },
    ];
    // sem2 = (28 + 20) / 6 = 8.0
    expect(calculateSGPA(sem2)).toBe(8);
    // CGPA = (90 + 48) / 16 = 8.625 -> 8.63
    expect(calculateCGPA([sem1, sem2])).toBe(8.63);
  });

  it('keeps results hidden before publishing and exposes them only after publishing', async () => {
    // Unpublished: prisma query filters on resultsPublished: true, returning []
    mockPrisma.examResult.findMany.mockResolvedValueOnce([]);
    const beforePublish = await getStudentPublishedResults(student);
    expect(beforePublish.semesters).toHaveLength(0);
    expect(mockPrisma.examResult.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          studentId: student.id,
          exam: expect.objectContaining({ resultsPublished: true }),
        }),
      }),
    );

    // After publishing: returns published results with SGPA/CGPA
    mockPrisma.examResult.findMany.mockResolvedValueOnce([
      {
        id: 'res-1',
        examId: 'ex-1',
        studentId: student.id,
        marksObtained: 86,
        isAbsent: false,
        grade: 'A+',
        gradePoint: 9,
        isPassed: true,
        remarks: null,
        exam: {
          id: 'ex-1',
          title: 'End Sem',
          type: ExamType.FINAL,
          examDate: new Date('2026-12-20'),
          semester: 5,
          maxMarks: 100,
          passingMarks: 40,
          resultsPublished: true,
          courseId: 'c-1',
          course: { id: 'c-1', code: 'CS301', name: 'OS', credits: 4, semester: 5 },
        },
        reEvaluations: [],
      },
    ]);

    const afterPublish = await getStudentPublishedResults(student);
    expect(afterPublish.semesters).toHaveLength(1);
    expect(afterPublish.semesters[0].sgpa).toBe(9);
    expect(afterPublish.semesters[0].status).toBe('PASS');
    expect(afterPublish.cgpa).toBe(9);
  });

  it('enforces role and course-ownership permissions', async () => {
    mockPrisma.course.findUnique.mockResolvedValue({
      id: 'c-1',
      code: 'CS301',
      semester: 5,
      teacherId: teacher1.id,
    });

    // Student cannot schedule an exam
    await expect(
      createExam(student, {
        courseId: 'c-1',
        title: 'Unauthorized Exam',
        type: ExamType.MIDTERM,
        examDate: '2027-01-10',
        startTime: '09:00',
        endTime: '11:00',
        room: 'LH-1',
        maxMarks: 100,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    // Teacher 2 cannot manage Teacher 1's course
    mockPrisma.exam.findUnique.mockResolvedValue({
      id: 'ex-1',
      courseId: 'c-1',
    });
    await expect(getExamResultsForStaff(teacher2, 'ex-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('parses and validates marks CSV rows', () => {
    const csv = [
      'email,marksObtained,isAbsent,remarks',
      'a@campusly.local,82,false,Good',
      'b@campusly.local,AB,true,Medical',
      'c@campusly.local,-5,false,Bad',
    ].join('\n');

    const parsed = parseMarksCsv(csv);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({
      identifier: 'a@campusly.local',
      marksObtained: 82,
      isAbsent: false,
    });
    expect(parsed.rows[1]).toMatchObject({
      identifier: 'b@campusly.local',
      marksObtained: 0,
      isAbsent: true,
    });
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0].line).toBe(4);
  });
});
