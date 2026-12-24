import {
  PrismaClient,
  Role,
  DayOfWeek,
  AttendanceStatus,
  AssignmentSubmissionStatus,
  DoubtStatus,
} from '@prisma/client';
import { hashPassword } from '../src/utils/password.util.js';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Campusly database...');
  const defaultSeedPassword = process.env.SEED_DEFAULT_PASSWORD || 'Campusly@123';
  const defaultPasswordHash = hashPassword(defaultSeedPassword);

  // Departments
  const cse = await prisma.department.upsert({
    where: { code: 'CSE' },
    update: {},
    create: { code: 'CSE', name: 'Computer Science & Engineering' },
  });

  const ece = await prisma.department.upsert({
    where: { code: 'ECE' },
    update: {},
    create: { code: 'ECE', name: 'Electronics & Communication Engineering' },
  });

  const me = await prisma.department.upsert({
    where: { code: 'ME' },
    update: {},
    create: { code: 'ME', name: 'Mechanical Engineering' },
  });

  const it = await prisma.department.upsert({
    where: { code: 'IT' },
    update: {},
    create: { code: 'IT', name: 'Information Technology' },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      designation: 'System Administrator',
      employeeId: 'EMP-ADM-001',
    },
    create: {
      email: 'admin@campusly.local',
      name: 'Campus Admin',
      passwordHash: defaultPasswordHash,
      role: Role.ADMIN,
      departmentId: cse.id,
      phone: '+91 98000 00001',
      bio: 'Central academic operations and campus system administrator.',
      designation: 'System Administrator',
      employeeId: 'EMP-ADM-001',
    },
  });

  const teacher1 = await prisma.user.upsert({
    where: { email: 'anita.sharma@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      designation: 'Professor',
      employeeId: 'EMP-CSE-101',
    },
    create: {
      email: 'anita.sharma@campusly.local',
      name: 'Dr. Anita Sharma',
      passwordHash: defaultPasswordHash,
      role: Role.TEACHER,
      departmentId: cse.id,
      phone: '+91 98000 00101',
      bio: 'Systems and distributed computing faculty in CSE.',
      designation: 'Professor',
      employeeId: 'EMP-CSE-101',
    },
  });

  const teacher2 = await prisma.user.upsert({
    where: { email: 'rajesh.verma@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      designation: 'Associate Professor',
      employeeId: 'EMP-CSE-102',
    },
    create: {
      email: 'rajesh.verma@campusly.local',
      name: 'Prof. Rajesh Verma',
      passwordHash: defaultPasswordHash,
      role: Role.TEACHER,
      departmentId: cse.id,
      phone: '+91 98000 00102',
      bio: 'Database architecture and query optimization instructor.',
      designation: 'Associate Professor',
      employeeId: 'EMP-CSE-102',
    },
  });

  const teacher3 = await prisma.user.upsert({
    where: { email: 'priya.menon@campusly.local' },
    update: {},
    create: {
      email: 'priya.menon@campusly.local',
      name: 'Dr. Priya Menon',
      passwordHash: defaultPasswordHash,
      role: Role.TEACHER,
      departmentId: ece.id,
      phone: '+91 98000 00103',
      bio: 'Signal processing and embedded systems researcher.',
      designation: 'Assistant Professor',
      employeeId: 'EMP-ECE-103',
    },
  });

  const student1 = await prisma.user.upsert({
    where: { email: 'aarav.patel@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      enrollmentNumber: 'ENR2023CSE001',
      year: 3,
    },
    create: {
      email: 'aarav.patel@campusly.local',
      name: 'Aarav Patel',
      passwordHash: defaultPasswordHash,
      role: Role.STUDENT,
      departmentId: cse.id,
      year: 3,
      semester: 5,
      section: 'A',
      rollNumber: 'CSE23A001',
      enrollmentNumber: 'ENR2023CSE001',
      phone: '+91 98111 00001',
      bio: 'Third-year CSE student interested in operating systems and cloud infra.',
    },
  });

  const student2 = await prisma.user.upsert({
    where: { email: 'meera.nair@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      enrollmentNumber: 'ENR2023CSE002',
      year: 3,
    },
    create: {
      email: 'meera.nair@campusly.local',
      name: 'Meera Nair',
      passwordHash: defaultPasswordHash,
      role: Role.STUDENT,
      departmentId: cse.id,
      year: 3,
      semester: 5,
      section: 'A',
      rollNumber: 'CSE23A002',
      enrollmentNumber: 'ENR2023CSE002',
      phone: '+91 98111 00002',
      bio: 'Full-stack builder and campus hackathon organizer.',
    },
  });

  const student3 = await prisma.user.upsert({
    where: { email: 'rohan.das@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      enrollmentNumber: 'ENR2023CSE003',
      year: 3,
    },
    create: {
      email: 'rohan.das@campusly.local',
      name: 'Rohan Das',
      passwordHash: defaultPasswordHash,
      role: Role.STUDENT,
      departmentId: cse.id,
      year: 3,
      semester: 5,
      section: 'A',
      rollNumber: 'CSE23A003',
      enrollmentNumber: 'ENR2023CSE003',
      phone: '+91 98111 00003',
      bio: 'Networking enthusiast and robotics club lead.',
    },
  });

  const student4 = await prisma.user.upsert({
    where: { email: 'diya.kapoor@campusly.local' },
    update: {},
    create: {
      email: 'diya.kapoor@campusly.local',
      name: 'Diya Kapoor',
      passwordHash: defaultPasswordHash,
      role: Role.STUDENT,
      departmentId: ece.id,
      year: 3,
      semester: 5,
      section: 'B',
      rollNumber: 'ECE23B001',
      enrollmentNumber: 'ENR2023ECE001',
      phone: '+91 98111 00004',
      bio: 'VLSI and DSP undergraduate student.',
    },
  });

  const student5 = await prisma.user.upsert({
    where: { email: 'kabir.singh@campusly.local' },
    update: {},
    create: {
      email: 'kabir.singh@campusly.local',
      name: 'Kabir Singh',
      passwordHash: defaultPasswordHash,
      role: Role.STUDENT,
      departmentId: it.id,
      year: 2,
      semester: 4,
      section: 'A',
      rollNumber: 'IT24A001',
      enrollmentNumber: 'ENR2024IT001',
      phone: '+91 98111 00005',
      bio: 'Second-year IT student exploring AI and web engineering.',
    },
  });

  // Courses
  const cs501 = await prisma.course.upsert({
    where: { code: 'CS501' },
    update: {},
    create: {
      code: 'CS501',
      name: 'Operating Systems',
      departmentId: cse.id,
      semester: 5,
      teacherId: teacher1.id,
      credits: 4,
    },
  });

  const cs502 = await prisma.course.upsert({
    where: { code: 'CS502' },
    update: {},
    create: {
      code: 'CS502',
      name: 'Database Management Systems',
      departmentId: cse.id,
      semester: 5,
      teacherId: teacher2.id,
      credits: 4,
    },
  });

  const cs503 = await prisma.course.upsert({
    where: { code: 'CS503' },
    update: {},
    create: {
      code: 'CS503',
      name: 'Computer Networks',
      departmentId: cse.id,
      semester: 5,
      teacherId: teacher1.id,
      credits: 3,
    },
  });

  const ec501 = await prisma.course.upsert({
    where: { code: 'EC501' },
    update: { teacherId: teacher3.id },
    create: {
      code: 'EC501',
      name: 'Digital Signal Processing',
      departmentId: ece.id,
      semester: 5,
      teacherId: teacher3.id,
      credits: 4,
    },
  });

  const it401 = await prisma.course.upsert({
    where: { code: 'IT401' },
    update: {},
    create: {
      code: 'IT401',
      name: 'Web Engineering & APIs',
      departmentId: it.id,
      semester: 4,
      teacherId: teacher2.id,
      credits: 3,
    },
  });

  await prisma.course.upsert({
    where: { code: 'ME301' },
    update: {},
    create: {
      code: 'ME301',
      name: 'Thermodynamics',
      departmentId: me.id,
      semester: 3,
      credits: 4,
    },
  });

  // Enrollments (CSE Sem 5 Sec A + ECE/IT samples)
  const students = [student1, student2, student3];
  const courses = [cs501, cs502, cs503];
  for (const student of students) {
    for (const course of courses) {
      await prisma.enrollment.upsert({
        where: { studentId_courseId: { studentId: student.id, courseId: course.id } },
        update: {},
        create: { studentId: student.id, courseId: course.id },
      });
    }
  }
  await prisma.enrollment.upsert({
    where: { studentId_courseId: { studentId: student4.id, courseId: ec501.id } },
    update: {},
    create: { studentId: student4.id, courseId: ec501.id },
  });
  await prisma.enrollment.upsert({
    where: { studentId_courseId: { studentId: student5.id, courseId: it401.id } },
    update: {},
    create: { studentId: student5.id, courseId: it401.id },
  });

  // Timetable entries (idempotent via fixed IDs)
  const timetableData = [
    {
      id: 'tt-mon-cs501',
      courseId: cs501.id,
      teacherId: teacher1.id,
      departmentId: cse.id,
      dayOfWeek: DayOfWeek.MONDAY,
      startTime: '09:00',
      endTime: '10:00',
      room: 'Block A - 301',
      semester: 5,
      section: 'A',
    },
    {
      id: 'tt-mon-cs502',
      courseId: cs502.id,
      teacherId: teacher2.id,
      departmentId: cse.id,
      dayOfWeek: DayOfWeek.MONDAY,
      startTime: '10:15',
      endTime: '11:15',
      room: 'Block A - 302',
      semester: 5,
      section: 'A',
    },
    {
      id: 'tt-tue-cs503',
      courseId: cs503.id,
      teacherId: teacher1.id,
      departmentId: cse.id,
      dayOfWeek: DayOfWeek.TUESDAY,
      startTime: '09:00',
      endTime: '10:00',
      room: 'Block B - 204',
      semester: 5,
      section: 'A',
    },
    {
      id: 'tt-wed-cs501',
      courseId: cs501.id,
      teacherId: teacher1.id,
      departmentId: cse.id,
      dayOfWeek: DayOfWeek.WEDNESDAY,
      startTime: '11:30',
      endTime: '12:30',
      room: 'Block A - 301',
      semester: 5,
      section: 'A',
    },
    {
      id: 'tt-thu-cs502',
      courseId: cs502.id,
      teacherId: teacher2.id,
      departmentId: cse.id,
      dayOfWeek: DayOfWeek.THURSDAY,
      startTime: '14:00',
      endTime: '15:00',
      room: 'Lab 2',
      semester: 5,
      section: 'A',
    },
    {
      id: 'tt-fri-cs503',
      courseId: cs503.id,
      teacherId: teacher1.id,
      departmentId: cse.id,
      dayOfWeek: DayOfWeek.FRIDAY,
      startTime: '10:15',
      endTime: '11:15',
      room: 'Block B - 204',
      semester: 5,
      section: 'A',
    },
  ];

  for (const entry of timetableData) {
    await prisma.timetableEntry.upsert({
      where: { id: entry.id },
      update: {},
      create: entry,
    });
  }

  // Sample closed attendance sessions (demonstrates >=75% and <75% warning states)
  const sessionSpecs = [
    {
      id: 'att-sess-cs501-1',
      courseId: cs501.id,
      timetableEntryId: 'tt-mon-cs501',
      teacherId: teacher1.id,
      daysAgo: 10,
      statuses: [AttendanceStatus.PRESENT, AttendanceStatus.PRESENT, AttendanceStatus.ABSENT],
    },
    {
      id: 'att-sess-cs501-2',
      courseId: cs501.id,
      timetableEntryId: 'tt-wed-cs501',
      teacherId: teacher1.id,
      daysAgo: 7,
      statuses: [AttendanceStatus.PRESENT, AttendanceStatus.LATE, AttendanceStatus.ABSENT],
    },
    {
      id: 'att-sess-cs501-3',
      courseId: cs501.id,
      timetableEntryId: 'tt-mon-cs501',
      teacherId: teacher1.id,
      daysAgo: 3,
      statuses: [AttendanceStatus.PRESENT, AttendanceStatus.PRESENT, AttendanceStatus.PRESENT],
    },
    {
      id: 'att-sess-cs502-1',
      courseId: cs502.id,
      timetableEntryId: 'tt-mon-cs502',
      teacherId: teacher2.id,
      daysAgo: 6,
      statuses: [AttendanceStatus.PRESENT, AttendanceStatus.ABSENT, AttendanceStatus.PRESENT],
    },
  ];

  for (const spec of sessionSpecs) {
    const startedAt = new Date(Date.now() - spec.daysAgo * 24 * 60 * 60 * 1000);
    const closedAt = new Date(startedAt.getTime() + 60 * 60 * 1000);

    await prisma.attendanceSession.upsert({
      where: { id: spec.id },
      update: {},
      create: {
        id: spec.id,
        courseId: spec.courseId,
        timetableEntryId: spec.timetableEntryId,
        teacherId: spec.teacherId,
        code: 'SEED00',
        codeExpiresAt: startedAt,
        isActive: false,
        startedAt,
        closedAt,
      },
    });

    for (let i = 0; i < students.length; i += 1) {
      await prisma.attendanceRecord.upsert({
        where: { sessionId_studentId: { sessionId: spec.id, studentId: students[i].id } },
        update: {},
        create: {
          sessionId: spec.id,
          studentId: students[i].id,
          status: spec.statuses[i],
          checkedInAt: startedAt,
          markedManually: true,
          updatedById: admin.id,
        },
      });
    }
  }

  // Initial admin audit log entry (idempotent via fixed ID)
  await prisma.adminAuditLog.upsert({
    where: { id: 'audit-seed-init' },
    update: {},
    create: {
      id: 'audit-seed-init',
      actorId: admin.id,
      action: 'SYSTEM_SEED',
      entityType: 'DEPARTMENT',
      entityId: cse.id,
      summary: 'Initialized baseline departments, courses, faculty, and student enrollments.',
      metadata: { departments: ['CSE', 'ECE', 'ME', 'IT'] },
    },
  });

  // Academics Core: Assignments seed data (idempotent)
  const assignment1 = await prisma.assignment.upsert({
    where: { id: 'asgn-cs501-deadlock' },
    update: {},
    create: {
      id: 'asgn-cs501-deadlock',
      courseId: cs501.id,
      teacherId: teacher1.id,
      title: 'Banker’s Algorithm Implementation',
      description:
        'Implement the safety check and resource-request algorithm in C/C++ or Python and include two test traces.',
      dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      maxMarks: 50,
      allowLateSubmission: true,
    },
  });

  const assignment2 = await prisma.assignment.upsert({
    where: { id: 'asgn-cs502-normalization' },
    update: {},
    create: {
      id: 'asgn-cs502-normalization',
      courseId: cs502.id,
      teacherId: teacher2.id,
      title: 'Schema Normalization up to BCNF',
      description:
        'Decompose the provided hospital billing relation into 1NF, 2NF, 3NF, and BCNF showing functional dependencies.',
      dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      maxMarks: 40,
      allowLateSubmission: false,
    },
  });

  await prisma.assignment.upsert({
    where: { id: 'asgn-cs503-subnetting' },
    update: {},
    create: {
      id: 'asgn-cs503-subnetting',
      courseId: cs503.id,
      teacherId: teacher1.id,
      title: 'VLSM Subnetting Worksheet',
      description: 'Design an IPv4 addressing plan for four campus buildings using VLSM.',
      dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      maxMarks: 30,
      allowLateSubmission: true,
    },
  });

  await prisma.assignmentSubmission.upsert({
    where: { assignmentId_studentId: { assignmentId: assignment1.id, studentId: student2.id } },
    update: {},
    create: {
      assignmentId: assignment1.id,
      studentId: student2.id,
      textContent: 'Implemented safety check with allocation/max/need matrices and two edge cases.',
      status: AssignmentSubmissionStatus.SUBMITTED,
      isLate: false,
    },
  });

  await prisma.assignmentSubmission.upsert({
    where: { assignmentId_studentId: { assignmentId: assignment2.id, studentId: student1.id } },
    update: {},
    create: {
      assignmentId: assignment2.id,
      studentId: student1.id,
      textContent:
        'Normalized billing relation into Patient, Invoice, Doctor, and LineItem tables.',
      status: AssignmentSubmissionStatus.GRADED,
      isLate: false,
      marks: 37,
      feedback: 'Clear functional dependencies and lossless-join proof. Minor typo on step 3.',
      gradedById: teacher2.id,
      gradedAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
    },
  });

  // Academics Core: Notes Sharing seed data (idempotent)
  const note1 = await prisma.note.upsert({
    where: { id: 'note-cs501-sync' },
    update: {},
    create: {
      id: 'note-cs501-sync',
      title: 'Process Synchronization Summary',
      description:
        'Concise cheat sheet covering mutexes, semaphores, monitors, and classic problems.',
      subject: 'Process Synchronization',
      semester: 5,
      tags: ['os', 'semaphores', 'midterm'],
      courseId: cs501.id,
      departmentId: cse.id,
      authorId: student1.id,
      fileUrl: 'local:notes/seed-os-sync.pdf',
      fileName: 'os-synchronization-notes.pdf',
      fileMimeType: 'application/pdf',
      fileSize: 245760,
      downloadCount: 18,
      averageRating: 4.5,
      ratingCount: 2,
    },
  });

  const note2 = await prisma.note.upsert({
    where: { id: 'note-cs502-indexing' },
    update: {},
    create: {
      id: 'note-cs502-indexing',
      title: 'B+ Trees & Indexing Slides',
      description: 'Illustrated slides explaining B+ tree inserts, splits, and clustered indexes.',
      subject: 'Indexing & Hashing',
      semester: 5,
      tags: ['dbms', 'btree', 'slides'],
      courseId: cs502.id,
      departmentId: cse.id,
      authorId: teacher2.id,
      fileUrl: 'local:notes/seed-dbms-btree.pptx',
      fileName: 'dbms-bplus-trees.pptx',
      fileMimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      fileSize: 512000,
      downloadCount: 31,
      averageRating: 5,
      ratingCount: 1,
    },
  });

  await prisma.noteRating.upsert({
    where: { noteId_userId: { noteId: note1.id, userId: student2.id } },
    update: {},
    create: { noteId: note1.id, userId: student2.id, rating: 5 },
  });

  await prisma.noteRating.upsert({
    where: { noteId_userId: { noteId: note1.id, userId: student3.id } },
    update: {},
    create: { noteId: note1.id, userId: student3.id, rating: 4 },
  });

  await prisma.noteRating.upsert({
    where: { noteId_userId: { noteId: note2.id, userId: student1.id } },
    update: {},
    create: { noteId: note2.id, userId: student1.id, rating: 5 },
  });

  await prisma.noteBookmark.upsert({
    where: { noteId_userId: { noteId: note2.id, userId: student1.id } },
    update: {},
    create: { noteId: note2.id, userId: student1.id },
  });

  // Academics Core: Doubt Forum seed data (idempotent)
  const doubt1 = await prisma.doubtQuestion.upsert({
    where: { id: 'doubt-cs501-mutex-semaphore' },
    update: {},
    create: {
      id: 'doubt-cs501-mutex-semaphore',
      title: 'When should I use a binary semaphore instead of a mutex?',
      description:
        'Both seem to allow only one thread at a time. Are there practical cases in OS assignments where a binary semaphore is strictly better?',
      courseId: cs501.id,
      authorId: student1.id,
      tags: ['os', 'concurrency', 'mutex'],
      voteScore: 4,
      answerCount: 1,
      status: DoubtStatus.SOLVED,
    },
  });

  const answer1 = await prisma.doubtAnswer.upsert({
    where: { id: 'doubt-ans-1' },
    update: {},
    create: {
      id: 'doubt-ans-1',
      questionId: doubt1.id,
      authorId: teacher1.id,
      content:
        'A mutex enforces ownership: only the thread that locked it may unlock it. Use a binary semaphore for signaling between two different threads (producer/consumer style).',
      voteScore: 3,
      isVerified: true,
      verifiedById: teacher1.id,
      verifiedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    },
  });

  await prisma.doubtQuestion.update({
    where: { id: doubt1.id },
    data: { bestAnswerId: answer1.id },
  });

  await prisma.doubtComment.upsert({
    where: { id: 'doubt-cmt-1' },
    update: {},
    create: {
      id: 'doubt-cmt-1',
      answerId: answer1.id,
      authorId: student1.id,
      content: 'That ownership distinction makes total sense, thank you!',
    },
  });

  await prisma.doubtQuestion.upsert({
    where: { id: 'doubt-cs502-bcnf-3nf' },
    update: {},
    create: {
      id: 'doubt-cs502-bcnf-3nf',
      title: 'How do you handle a dependency that is lost when decomposing to BCNF?',
      description:
        'In our DBMS practice problem, achieving BCNF broke dependency preservation. Should we stop at 3NF instead?',
      courseId: cs502.id,
      authorId: student3.id,
      tags: ['dbms', 'normalization', 'bcnf'],
      voteScore: 2,
      answerCount: 0,
      status: DoubtStatus.OPEN,
    },
  });

  console.log('Seed completed.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
