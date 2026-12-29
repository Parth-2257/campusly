import {
  PrismaClient,
  Role,
  DayOfWeek,
  AttendanceStatus,
  AssignmentSubmissionStatus,
  DoubtStatus,
  ClubMemberRole,
  EventStatus,
  EventRegistrationStatus,
  LostFoundType,
  LostFoundStatus,
  LostFoundClaimStatus,
  CanteenOrderStatus,
  CanteenPaymentStatus,
  ConversationType,
  ConversationRole,
  MessageType,
  PlacementPostingType,
  PlacementPostingStatus,
  PlacementApplicationStatus,
  ResumeTemplate,
  InterviewTopic,
  InterviewSlotStatus,
  InterviewBookingStatus,
  MentorshipRequestStatus,
  AlumniPostType,
  MarketplaceCategory,
  MarketplaceCondition,
  MarketplaceListingStatus,
  MarketplaceInterestStatus,
  CarpoolRideStatus,
  CarpoolRequestStatus,
  CarpoolVehicleType,
  FeedbackCategory,
  FeedbackStatus,
  CounsellingTopic,
  CounsellingMode,
  CounsellingBookingStatus,
  WellbeingMood,
  CampusPlaceCategory,
  ExamType,
  FeeCategory,
  StudentFeeStatus,
  FeePaymentMethod,
  FeePaymentStatus,
  DigitalIdStatus,
  LibraryIssueStatus,
  LibraryReservationStatus,
  HostelType,
  HostelRoomStatus,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  OutpassStatus,
  OutpassType,
  MealType,
  Gender,
  SportFacilityType,
  EquipmentCondition,
  TournamentFormat,
  TournamentStatus,
  TeamRegistrationStatus,
  GymMembershipStatus,
  SymptomCategory,
  HealthAwarenessType,
  BusCondition,
  BusShift,
  BusPassPeriod,
  BusPassStatus,
  VisitorRequestStatus,
  VehicleType,
  VehicleRegistrationStatus,
  GateLogEntityType,
  GateDirection,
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

  // ============================================================================
  // Campus Life: Canteen Staff User, Clubs, Events, Lost & Found, Canteen
  // ============================================================================

  const canteenStaff = await prisma.user.upsert({
    where: { email: 'canteen@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      designation: 'Canteen Operations Manager',
      employeeId: 'EMP-CNT-001',
    },
    create: {
      email: 'canteen@campusly.local',
      name: 'Ramesh Kulkarni',
      passwordHash: defaultPasswordHash,
      role: Role.CANTEEN_STAFF,
      phone: '+91 98000 00201',
      bio: 'Manages daily campus canteen kitchen menu and pre-order pickup counter.',
      designation: 'Canteen Operations Manager',
      employeeId: 'EMP-CNT-001',
    },
  });

  // Clubs
  const roboticsClub = await prisma.club.upsert({
    where: { id: 'club-robotics' },
    update: {},
    create: {
      id: 'club-robotics',
      name: 'Robotics & Automation Club',
      description:
        'Hands-on autonomous bots, embedded hardware, ROS2 workshops, and inter-college robotics competitions.',
      category: 'Technical',
      createdById: teacher1.id,
    },
  });

  const codingClub = await prisma.club.upsert({
    where: { id: 'club-coding' },
    update: {},
    create: {
      id: 'club-coding',
      name: 'Campus Hackers & Coding Guild',
      description:
        'Weekly algorithm sprints, open-source nights, full-stack hackathons, and peer code reviews.',
      category: 'Technical',
      createdById: admin.id,
    },
  });

  const photoClub = await prisma.club.upsert({
    where: { id: 'club-photography' },
    update: {},
    create: {
      id: 'club-photography',
      name: 'Shutterbug Photography Society',
      description:
        'Campus photo walks, darkroom editing workshops, and official coverage for cultural fests.',
      category: 'Arts & Culture',
      createdById: teacher3.id,
    },
  });

  // Club memberships (including club-level LEADERs)
  const clubMemberSeeds = [
    { clubId: roboticsClub.id, userId: student3.id, role: ClubMemberRole.LEADER },
    { clubId: roboticsClub.id, userId: student1.id, role: ClubMemberRole.MEMBER },
    { clubId: roboticsClub.id, userId: student4.id, role: ClubMemberRole.MEMBER },
    { clubId: codingClub.id, userId: student2.id, role: ClubMemberRole.LEADER },
    { clubId: codingClub.id, userId: student1.id, role: ClubMemberRole.MEMBER },
    { clubId: codingClub.id, userId: student5.id, role: ClubMemberRole.MEMBER },
    { clubId: photoClub.id, userId: student4.id, role: ClubMemberRole.LEADER },
  ];
  for (const m of clubMemberSeeds) {
    await prisma.clubMember.upsert({
      where: { clubId_userId: { clubId: m.clubId, userId: m.userId } },
      update: {},
      create: m,
    });
  }

  await prisma.clubAnnouncement.upsert({
    where: { id: 'club-ann-robotics-1' },
    update: {},
    create: {
      id: 'club-ann-robotics-1',
      clubId: roboticsClub.id,
      authorId: student3.id,
      title: 'Line-Follower Bot Build Session This Friday',
      content:
        'Bring your ESP32 kits to Robotics Lab 3 at 4:30 PM. Extra IR sensor arrays are available at the club desk.',
    },
  });

  await prisma.clubAnnouncement.upsert({
    where: { id: 'club-ann-coding-1' },
    update: {},
    create: {
      id: 'club-ann-coding-1',
      clubId: codingClub.id,
      authorId: student2.id,
      title: 'Spring Hackathon Team Mixer',
      content:
        'Looking for frontend, backend, or UI/UX teammates? Join us Wednesday 5 PM in Auditorium Annex.',
    },
  });

  // Events
  const dayMs = 24 * 60 * 60 * 1000;
  const event1 = await prisma.event.upsert({
    where: { id: 'evt-hackathon-2026' },
    update: {},
    create: {
      id: 'evt-hackathon-2026',
      title: 'Campusly 24-Hour Buildathon',
      description:
        'Build practical campus tools with teammates across CSE, ECE, and IT. Mentors and midnight snacks included.',
      category: 'Hackathon',
      venue: 'Main Auditorium',
      startTime: new Date(Date.now() + 2 * dayMs),
      endTime: new Date(Date.now() + 3 * dayMs),
      capacity: 60,
      status: EventStatus.PUBLISHED,
      clubId: codingClub.id,
      organizerId: student2.id,
    },
  });

  const event2 = await prisma.event.upsert({
    where: { id: 'evt-ros2-workshop' },
    update: {},
    create: {
      id: 'evt-ros2-workshop',
      title: 'ROS2 & Autonomous Navigation Workshop',
      description:
        'Hands-on lab covering LIDAR mapping, SLAM basics, and simulated differential-drive bots. Limited seats!',
      category: 'Workshop',
      venue: 'Robotics Lab 3',
      startTime: new Date(Date.now() + 4 * dayMs),
      endTime: new Date(Date.now() + 4 * dayMs + 3 * 60 * 60 * 1000),
      capacity: 2, // Intentionally small to demonstrate waitlist in seed data
      status: EventStatus.PUBLISHED,
      clubId: roboticsClub.id,
      organizerId: student3.id,
    },
  });

  await prisma.event.upsert({
    where: { id: 'evt-ai-colloquium' },
    update: {},
    create: {
      id: 'evt-ai-colloquium',
      title: 'Distributed Systems & Edge AI Colloquium',
      description:
        'Faculty-led technical talk exploring fault-tolerant inference pipelines on campus clusters.',
      category: 'Seminar',
      venue: 'Seminar Hall B',
      startTime: new Date(Date.now() + 6 * dayMs),
      endTime: new Date(Date.now() + 6 * dayMs + 2 * 60 * 60 * 1000),
      capacity: 120,
      status: EventStatus.PUBLISHED,
      organizerId: teacher1.id,
    },
  });

  await prisma.eventRegistration.upsert({
    where: { eventId_userId: { eventId: event1.id, userId: student1.id } },
    update: {},
    create: {
      eventId: event1.id,
      userId: student1.id,
      status: EventRegistrationStatus.REGISTERED,
    },
  });

  await prisma.eventRegistration.upsert({
    where: { eventId_userId: { eventId: event2.id, userId: student1.id } },
    update: {},
    create: {
      eventId: event2.id,
      userId: student1.id,
      status: EventRegistrationStatus.REGISTERED,
    },
  });

  await prisma.eventRegistration.upsert({
    where: { eventId_userId: { eventId: event2.id, userId: student2.id } },
    update: {},
    create: {
      eventId: event2.id,
      userId: student2.id,
      status: EventRegistrationStatus.REGISTERED,
    },
  });

  await prisma.eventRegistration.upsert({
    where: { eventId_userId: { eventId: event2.id, userId: student4.id } },
    update: {},
    create: {
      eventId: event2.id,
      userId: student4.id,
      status: EventRegistrationStatus.WAITLISTED,
      waitlistPosition: 1,
    },
  });

  // Lost & Found
  const lf1 = await prisma.lostFoundItem.upsert({
    where: { id: 'lf-found-calculator' },
    update: {},
    create: {
      id: 'lf-found-calculator',
      type: LostFoundType.FOUND,
      title: 'Casio fx-991EX Scientific Calculator',
      description:
        'Found near the second-row desks in Block A - 301 right after the 10 AM DBMS lecture. Has a small sticker on the back cover.',
      category: 'Electronics',
      location: 'Block A - 301',
      itemDate: new Date(Date.now() - 1 * dayMs),
      status: LostFoundStatus.OPEN,
      expiresAt: new Date(Date.now() + 29 * dayMs),
      posterId: student2.id,
    },
  });

  await prisma.lostFoundItem.upsert({
    where: { id: 'lf-lost-idcard' },
    update: {},
    create: {
      id: 'lf-lost-idcard',
      type: LostFoundType.LOST,
      title: 'Blue Campus Lanyard with Student ID Card',
      description:
        'Misplaced between the Central Library reading hall and the Main Canteen around 1:15 PM.',
      category: 'ID & Cards',
      location: 'Central Library / Canteen Path',
      itemDate: new Date(Date.now() - 2 * dayMs),
      status: LostFoundStatus.OPEN,
      expiresAt: new Date(Date.now() + 28 * dayMs),
      posterId: student1.id,
    },
  });

  await prisma.lostFoundItem.upsert({
    where: { id: 'lf-found-bottle' },
    update: {},
    create: {
      id: 'lf-found-bottle',
      type: LostFoundType.FOUND,
      title: 'Matte Black Insulated Steel Bottle',
      description: 'Left beside the Robotics Lab 3 charging bench. Returned to owner.',
      category: 'Accessories',
      location: 'Robotics Lab 3',
      itemDate: new Date(Date.now() - 5 * dayMs),
      status: LostFoundStatus.RESOLVED,
      resolvedAt: new Date(Date.now() - 3 * dayMs),
      expiresAt: new Date(Date.now() + 25 * dayMs),
      posterId: student3.id,
    },
  });

  await prisma.lostFoundClaim.upsert({
    where: { itemId_claimantId: { itemId: lf1.id, claimantId: student1.id } },
    update: {},
    create: {
      itemId: lf1.id,
      claimantId: student1.id,
      message: 'That might be mine—it has a blue hexagon sticker on the slide cover.',
      contactNote: 'Usually outside Lab 2 after 2 PM',
      status: LostFoundClaimStatus.PENDING,
    },
  });

  // Canteen Categories, Menu Items & Sample Orders
  const catMeals = await prisma.canteenCategory.upsert({
    where: { id: 'cnt-cat-meals' },
    update: {},
    create: {
      id: 'cnt-cat-meals',
      name: 'Hot Meals & Bowls',
      description: 'Freshly cooked campus lunch specials',
      sortOrder: 1,
    },
  });

  const catSnacks = await prisma.canteenCategory.upsert({
    where: { id: 'cnt-cat-snacks' },
    update: {},
    create: {
      id: 'cnt-cat-snacks',
      name: 'Quick Snacks & Wraps',
      description: 'Grab-and-go sandwiches, rolls, and chaat',
      sortOrder: 2,
    },
  });

  const catBeverages = await prisma.canteenCategory.upsert({
    where: { id: 'cnt-cat-beverages' },
    update: {},
    create: {
      id: 'cnt-cat-beverages',
      name: 'Beverages',
      description: 'Filter coffee, masala chai, and fresh coolers',
      sortOrder: 3,
    },
  });

  const itemDosa = await prisma.canteenMenuItem.upsert({
    where: { id: 'cnt-item-dosa' },
    update: {},
    create: {
      id: 'cnt-item-dosa',
      categoryId: catMeals.id,
      name: 'Crispy Masala Dosa',
      description: 'Served with coconut chutney and hot sambar.',
      price: 65,
      isVeg: true,
      isAvailable: true,
      dailyStockLimit: 40,
    },
  });

  const itemChickenRoll = await prisma.canteenMenuItem.upsert({
    where: { id: 'cnt-item-chicken-roll' },
    update: {},
    create: {
      id: 'cnt-item-chicken-roll',
      categoryId: catSnacks.id,
      name: 'Smoked Chicken Kathi Roll',
      description: 'Chargrilled chicken tikka wrapped in flaky paratha with mint mayo.',
      price: 95,
      isVeg: false,
      isAvailable: true,
      dailyStockLimit: 30,
    },
  });

  const itemPaneerSandwich = await prisma.canteenMenuItem.upsert({
    where: { id: 'cnt-item-paneer-sandwich' },
    update: {},
    create: {
      id: 'cnt-item-paneer-sandwich',
      categoryId: catSnacks.id,
      name: 'Grilled Paneer Tikka Sandwich',
      description: 'Multigrain toast stuffed with spiced cottage cheese and peppers.',
      price: 75,
      isVeg: true,
      isAvailable: true,
      dailyStockLimit: 35,
    },
  });

  const itemColdCoffee = await prisma.canteenMenuItem.upsert({
    where: { id: 'cnt-item-cold-coffee' },
    update: {},
    create: {
      id: 'cnt-item-cold-coffee',
      categoryId: catBeverages.id,
      name: 'Iced Campus Cold Coffee',
      description: 'Double-shot espresso blended with chilled milk.',
      price: 55,
      isVeg: true,
      isAvailable: true,
      dailyStockLimit: 50,
    },
  });

  await prisma.canteenOrder.upsert({
    where: { id: 'cnt-order-seed-1' },
    update: {},
    create: {
      id: 'cnt-order-seed-1',
      orderNumber: 'ORD-SEED01',
      studentId: student1.id,
      status: CanteenOrderStatus.READY,
      pickupSlot: '12:30 - 12:45',
      pickupDate: new Date(),
      notes: 'Less spicy chutney please',
      totalAmount: 120,
      paymentMethod: 'PAY_AT_COUNTER',
      paymentStatus: CanteenPaymentStatus.PAY_AT_COUNTER,
      preparingAt: new Date(Date.now() - 15 * 60 * 1000),
      readyAt: new Date(Date.now() - 5 * 60 * 1000),
      updatedById: canteenStaff.id,
      items: {
        create: [
          {
            menuItemId: itemDosa.id,
            itemName: itemDosa.name,
            unitPrice: itemDosa.price,
            quantity: 1,
            subtotal: 65,
          },
          {
            menuItemId: itemColdCoffee.id,
            itemName: itemColdCoffee.name,
            unitPrice: itemColdCoffee.price,
            quantity: 1,
            subtotal: 55,
          },
        ],
      },
    },
  });

  await prisma.canteenOrder.upsert({
    where: { id: 'cnt-order-seed-2' },
    update: {},
    create: {
      id: 'cnt-order-seed-2',
      orderNumber: 'ORD-SEED02',
      studentId: student2.id,
      status: CanteenOrderStatus.COLLECTED,
      pickupSlot: '10:30 - 10:45',
      pickupDate: new Date(),
      totalAmount: 170,
      paymentMethod: 'PAY_AT_COUNTER',
      paymentStatus: CanteenPaymentStatus.PAID,
      preparingAt: new Date(Date.now() - 90 * 60 * 1000),
      readyAt: new Date(Date.now() - 80 * 60 * 1000),
      collectedAt: new Date(Date.now() - 75 * 60 * 1000),
      updatedById: canteenStaff.id,
      items: {
        create: [
          {
            menuItemId: itemChickenRoll.id,
            itemName: itemChickenRoll.name,
            unitPrice: itemChickenRoll.price,
            quantity: 1,
            subtotal: 95,
          },
          {
            menuItemId: itemPaneerSandwich.id,
            itemName: itemPaneerSandwich.name,
            unitPrice: itemPaneerSandwich.price,
            quantity: 1,
            subtotal: 75,
          },
        ],
      },
    },
  });

  // Notifications & Chat seed data
  await prisma.notification.upsert({
    where: { id: 'notif-seed-1' },
    update: {},
    create: {
      id: 'notif-seed-1',
      userId: student1.id,
      type: 'CLUB',
      title: 'Coding & AI Club: Welcome!',
      body: 'Weekly DSA & AI workshop starts this Friday at 4:00 PM in Lab 3.',
      link: '/clubs',
      read: false,
    },
  });

  await prisma.notification.upsert({
    where: { id: 'notif-seed-2' },
    update: {},
    create: {
      id: 'notif-seed-2',
      userId: student1.id,
      type: 'SYSTEM',
      title: 'Welcome to Campusly',
      body: 'Your academic workspace, real-time chat, and notifications are ready.',
      link: '/chat',
      read: true,
      readAt: new Date(),
    },
  });

  const directKey = [student1.id, teacher1.id].sort().join(':');
  const dmConv = await prisma.conversation.upsert({
    where: { directKey },
    update: {},
    create: {
      id: 'conv-seed-dm-1',
      type: ConversationType.DIRECT,
      directKey,
      createdById: student1.id,
      lastMessageAt: new Date(),
      members: {
        create: [
          { userId: student1.id, role: ConversationRole.MEMBER },
          { userId: teacher1.id, role: ConversationRole.MEMBER },
        ],
      },
    },
  });

  await prisma.message.upsert({
    where: { id: 'msg-seed-1' },
    update: {},
    create: {
      id: 'msg-seed-1',
      conversationId: dmConv.id,
      senderId: student1.id,
      type: MessageType.TEXT,
      content: 'Good morning Ma’am, could you share the reference slides for Module 3?',
      deliveredToIds: [teacher1.id],
      readByIds: [student1.id, teacher1.id],
    },
  });

  await prisma.message.upsert({
    where: { id: 'msg-seed-2' },
    update: {},
    create: {
      id: 'msg-seed-2',
      conversationId: dmConv.id,
      senderId: teacher1.id,
      type: MessageType.TEXT,
      content: 'Sure! I have uploaded them in the Notes section.',
      deliveredToIds: [student1.id],
      readByIds: [teacher1.id],
    },
  });

  const groupConv = await prisma.conversation.upsert({
    where: { id: 'conv-seed-group-1' },
    update: {},
    create: {
      id: 'conv-seed-group-1',
      type: ConversationType.GROUP,
      name: 'CSE Sem 5 Study Group',
      createdById: student1.id,
      lastMessageAt: new Date(),
      members: {
        create: [
          { userId: student1.id, role: ConversationRole.ADMIN },
          { userId: student2.id, role: ConversationRole.MEMBER },
        ],
      },
    },
  });

  await prisma.message.upsert({
    where: { id: 'msg-seed-3' },
    update: {},
    create: {
      id: 'msg-seed-3',
      conversationId: groupConv.id,
      senderId: student2.id,
      type: MessageType.TEXT,
      content: 'Hey everyone, let us review OS scheduling algorithms before tomorrow’s quiz!',
      deliveredToIds: [student1.id],
      readByIds: [student2.id],
    },
  });

  // ============================================================================
  // Placements & Resume Builder Seed Data
  // ============================================================================

  const placementOfficer = await prisma.user.upsert({
    where: { email: 'placement@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      designation: 'Training & Placement Officer',
      employeeId: 'EMP-TPO-001',
    },
    create: {
      email: 'placement@campusly.local',
      name: 'Vikram Deshmukh',
      passwordHash: defaultPasswordHash,
      role: Role.PLACEMENT_OFFICER,
      departmentId: cse.id,
      phone: '+91 98000 00301',
      bio: 'Leads campus recruitment drives, corporate partnerships, and student career prep.',
      designation: 'Training & Placement Officer',
      employeeId: 'EMP-TPO-001',
    },
  });

  const placementProfiles = [
    {
      userId: student1.id,
      cgpa: 8.65,
      graduationYear: 2027,
      skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Docker', 'DSA'],
      linkedinUrl: 'https://linkedin.com/in/aarav-patel-dev',
      githubUrl: 'https://github.com/aarav-patel',
    },
    {
      userId: student2.id,
      cgpa: 9.1,
      graduationYear: 2027,
      skills: ['Python', 'Go', 'Kubernetes', 'React', 'System Design'],
      linkedinUrl: 'https://linkedin.com/in/meera-nair-eng',
      githubUrl: 'https://github.com/meera-nair',
    },
    {
      userId: student3.id,
      cgpa: 7.2,
      graduationYear: 2027,
      skills: ['C++', 'Linux', 'Networking', 'ROS2'],
      linkedinUrl: 'https://linkedin.com/in/rohan-das-sys',
      githubUrl: 'https://github.com/rohan-das',
    },
    {
      userId: student4.id,
      cgpa: 8.3,
      graduationYear: 2027,
      skills: ['MATLAB', 'Verilog', 'Embedded C', 'Python'],
      linkedinUrl: 'https://linkedin.com/in/diya-kapoor-ece',
      githubUrl: null,
    },
    {
      userId: student5.id,
      cgpa: 7.8,
      graduationYear: 2028,
      skills: ['JavaScript', 'React', 'Tailwind', 'Express'],
      linkedinUrl: null,
      githubUrl: 'https://github.com/kabir-singh',
    },
  ];
  for (const profile of placementProfiles) {
    await prisma.placementProfile.upsert({
      where: { userId: profile.userId },
      update: {},
      create: profile,
    });
  }

  const companyCloudScale = await prisma.company.upsert({
    where: { name: 'CloudScale Technologies' },
    update: {},
    create: {
      id: 'comp-cloudscale',
      name: 'CloudScale Technologies',
      industry: 'Cloud Infrastructure',
      website: 'https://cloudscale.example.com',
      description: 'Builds multi-region developer infrastructure and observability tooling.',
      createdById: placementOfficer.id,
    },
  });

  const companyFinPeak = await prisma.company.upsert({
    where: { name: 'FinPeak Systems' },
    update: {},
    create: {
      id: 'comp-finpeak',
      name: 'FinPeak Systems',
      industry: 'FinTech',
      website: 'https://finpeak.example.com',
      description: 'Real-time payment processing and risk analytics platform.',
      createdById: placementOfficer.id,
    },
  });

  const companySiliconCore = await prisma.company.upsert({
    where: { name: 'SiliconCore Labs' },
    update: {},
    create: {
      id: 'comp-siliconcore',
      name: 'SiliconCore Labs',
      industry: 'Semiconductors & Embedded',
      website: 'https://siliconcore.example.com',
      description: 'Edge AI chips and low-power signal processing hardware.',
      createdById: placementOfficer.id,
    },
  });

  const postingSde = await prisma.placementPosting.upsert({
    where: { id: 'post-cloudscale-sde' },
    update: {},
    create: {
      id: 'post-cloudscale-sde',
      companyId: companyCloudScale.id,
      createdById: placementOfficer.id,
      title: 'Software Development Engineer (Full-Time)',
      type: PlacementPostingType.JOB,
      status: PlacementPostingStatus.OPEN,
      location: 'Bengaluru',
      workMode: 'HYBRID',
      compensationLabel: '18 LPA',
      packageLpa: 18,
      eligibleDepartments: ['CSE', 'IT'],
      minCgpa: 7.5,
      graduationYears: [2027],
      requiredSkills: ['TypeScript', 'Node.js', 'PostgreSQL', 'DSA'],
      extraQuestions: [
        { id: 'q-github', label: 'Share your best GitHub project URL', required: true },
        { id: 'q-relocate', label: 'Are you open to relocating to Bengaluru?', required: false },
      ],
      deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      description:
        'Join our core API & distributed tracing team. Process: Online Assessment -> 2 Technical Rounds -> Hiring Manager.',
    },
  });

  const postingIntern = await prisma.placementPosting.upsert({
    where: { id: 'post-finpeak-intern' },
    update: {},
    create: {
      id: 'post-finpeak-intern',
      companyId: companyFinPeak.id,
      createdById: placementOfficer.id,
      title: 'Backend Engineering Intern (Summer)',
      type: PlacementPostingType.INTERNSHIP,
      status: PlacementPostingStatus.OPEN,
      location: 'Mumbai',
      workMode: 'REMOTE',
      compensationLabel: '₹60,000 / month',
      stipendMonthly: 60000,
      packageLpa: 14,
      eligibleDepartments: [],
      minCgpa: 7.0,
      graduationYears: [2027, 2028],
      requiredSkills: ['Python', 'SQL', 'REST APIs'],
      extraQuestions: [],
      deadline: new Date(Date.now() + 36 * 60 * 60 * 1000), // Closing soon for reminder banner!
      description:
        '10-week paid engineering internship building resilient ledger APIs with high PPO conversion rate.',
    },
  });

  const postingEmbedded = await prisma.placementPosting.upsert({
    where: { id: 'post-siliconcore-emb' },
    update: {},
    create: {
      id: 'post-siliconcore-emb',
      companyId: companySiliconCore.id,
      createdById: placementOfficer.id,
      title: 'Embedded Firmware Engineer',
      type: PlacementPostingType.JOB,
      status: PlacementPostingStatus.OPEN,
      location: 'Hyderabad',
      workMode: 'ONSITE',
      compensationLabel: '14.5 LPA',
      packageLpa: 14.5,
      eligibleDepartments: ['ECE', 'CSE'],
      minCgpa: 8.0,
      graduationYears: [2027],
      requiredSkills: ['Embedded C', 'Verilog', 'RTOS'],
      extraQuestions: [],
      deadline: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
      description:
        'Work on firmware bring-up and hardware-software co-design for next-gen DSP cores.',
    },
  });

  await prisma.placementPosting.upsert({
    where: { id: 'post-cloudscale-expired' },
    update: {},
    create: {
      id: 'post-cloudscale-expired',
      companyId: companyCloudScale.id,
      createdById: placementOfficer.id,
      title: 'Platform Engineering Intern (Closed)',
      type: PlacementPostingType.INTERNSHIP,
      status: PlacementPostingStatus.CLOSED,
      location: 'Remote',
      workMode: 'REMOTE',
      compensationLabel: '₹50,000 / month',
      stipendMonthly: 50000,
      eligibleDepartments: ['CSE', 'IT'],
      minCgpa: 7.0,
      graduationYears: [2027],
      requiredSkills: ['Docker', 'Linux'],
      extraQuestions: [],
      deadline: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      description: 'Past-deadline internship cohort retained for testing deadline enforcement.',
    },
  });

  const seedResume1 = await prisma.resume.upsert({
    where: { id: 'res-seed-aarav-1' },
    update: {},
    create: {
      id: 'res-seed-aarav-1',
      userId: student1.id,
      title: 'SDE Full-Stack Resume',
      template: ResumeTemplate.MODERN,
      isDefault: true,
      personalInfo: {
        fullName: 'Aarav Patel',
        headline: 'Full-Stack & Distributed Systems Undergraduate',
        email: 'aarav.patel@campusly.local',
        phone: '+91 98111 00001',
        location: 'Campus',
        department: 'Computer Science & Engineering',
        rollNumber: 'CSE23A001',
      },
      summary:
        'Third-year CSE undergraduate passionate about operating systems, cloud infrastructure, and building reliable TypeScript web applications used by 500+ students on campus.',
      education: [
        {
          id: 'edu-1',
          institution: 'Campusly Institute of Technology',
          degree: 'B.Tech',
          field: 'Computer Science & Engineering',
          startYear: '2023',
          endYear: '2027',
          score: 'CGPA 8.65/10',
          highlights: 'Relevant coursework: OS, DBMS, Computer Networks.',
        },
      ],
      experience: [
        {
          id: 'exp-1',
          company: 'Campus Tech Lab',
          role: 'Backend Developer Intern',
          location: 'Remote',
          startDate: 'May 2025',
          endDate: 'Jul 2025',
          current: false,
          bullets: [
            'Built REST APIs with Express and PostgreSQL serving 15k+ weekly requests.',
            'Reduced P95 query latency by 38% via composite indexing and Redis caching.',
          ],
        },
      ],
      projects: [
        {
          id: 'proj-1',
          name: 'Campusly Super App',
          techStack: 'React, TypeScript, Express, Prisma',
          url: 'https://github.com/aarav-patel/campusly',
          date: '2026',
          bullets: ['Engineered real-time Socket.IO modules adopted by 500+ active students.'],
        },
      ],
      skills: [
        { id: 'sk-1', category: 'Languages', items: ['TypeScript', 'JavaScript', 'Python', 'SQL'] },
        {
          id: 'sk-2',
          category: 'Frameworks & Tools',
          items: ['React', 'Node.js', 'PostgreSQL', 'Docker'],
        },
      ],
      certifications: [
        {
          id: 'cert-1',
          name: 'AWS Cloud Practitioner',
          issuer: 'Amazon Web Services',
          date: '2025',
          url: '',
        },
      ],
      achievements: [
        {
          id: 'ach-1',
          title: 'Finalist — Smart Campus Hackathon',
          description: 'Ranked top 3 out of 120+ teams.',
          date: '2025',
        },
      ],
      links: [
        { id: 'lnk-1', label: 'GitHub', url: 'https://github.com/aarav-patel' },
        { id: 'lnk-2', label: 'LinkedIn', url: 'https://linkedin.com/in/aarav-patel-dev' },
      ],
    },
  });

  await prisma.placementBookmark.upsert({
    where: { postingId_userId: { postingId: postingIntern.id, userId: student1.id } },
    update: {},
    create: { postingId: postingIntern.id, userId: student1.id },
  });

  await prisma.placementApplication.upsert({
    where: { postingId_userId: { postingId: postingSde.id, userId: student1.id } },
    update: {},
    create: {
      postingId: postingSde.id,
      userId: student1.id,
      resumeId: seedResume1.id,
      resumeSnapshot: {
        title: seedResume1.title,
        template: seedResume1.template,
        sectionOrder: seedResume1.sectionOrder,
        personalInfo: seedResume1.personalInfo,
        summary: seedResume1.summary,
        education: seedResume1.education,
        experience: seedResume1.experience,
        projects: seedResume1.projects,
        skills: seedResume1.skills,
        certifications: seedResume1.certifications,
        achievements: seedResume1.achievements,
        links: seedResume1.links,
      },
      coverNote: 'Excited about distributed tracing and TypeScript backend systems.',
      answers: { 'q-github': 'https://github.com/aarav-patel/campusly', 'q-relocate': 'Yes' },
      status: PlacementApplicationStatus.SHORTLISTED,
    },
  });

  await prisma.placementApplication.upsert({
    where: { postingId_userId: { postingId: postingSde.id, userId: student2.id } },
    update: {},
    create: {
      postingId: postingSde.id,
      userId: student2.id,
      coverNote: 'Strong systems and Kubernetes background.',
      answers: { 'q-github': 'https://github.com/meera-nair', 'q-relocate': 'Yes' },
      status: PlacementApplicationStatus.SELECTED,
      offeredPackageLpa: 18,
    },
  });

  await prisma.placementApplication.upsert({
    where: { postingId_userId: { postingId: postingEmbedded.id, userId: student4.id } },
    update: {},
    create: {
      postingId: postingEmbedded.id,
      userId: student4.id,
      coverNote: 'Passionate about Verilog, DSP, and RTOS bring-up.',
      status: PlacementApplicationStatus.SELECTED,
      offeredPackageLpa: 14.5,
    },
  });

  // ============================================================================
  // Alumni Directory & Mentorship + Mock Interviews
  // ============================================================================

  const alumni1 = await prisma.user.upsert({
    where: { email: 'rohan.kapoor@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      designation: 'Senior Software Engineer @ Google',
    },
    create: {
      email: 'rohan.kapoor@campusly.local',
      name: 'Rohan Kapoor',
      passwordHash: defaultPasswordHash,
      role: Role.ALUMNI,
      departmentId: cse.id,
      phone: '+91 98222 00001',
      bio: 'Class of 2021 CSE alumnus working on distributed cloud systems at Google.',
      designation: 'Senior Software Engineer @ Google',
    },
  });

  const alumni2 = await prisma.user.upsert({
    where: { email: 'sneha.iyer@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      designation: 'Product Manager @ Microsoft',
    },
    create: {
      email: 'sneha.iyer@campusly.local',
      name: 'Sneha Iyer',
      passwordHash: defaultPasswordHash,
      role: Role.ALUMNI,
      departmentId: ece.id,
      phone: '+91 98222 00002',
      bio: 'Class of 2022 ECE alumna helping students with PM & tech interviews.',
      designation: 'Product Manager @ Microsoft',
    },
  });

  const alumniUnverified = await prisma.user.upsert({
    where: { email: 'vikram.joshi@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      designation: 'Software Engineer II @ Flipkart',
    },
    create: {
      email: 'vikram.joshi@campusly.local',
      name: 'Vikram Joshi',
      passwordHash: defaultPasswordHash,
      role: Role.ALUMNI,
      departmentId: it.id,
      phone: '+91 98222 00003',
      bio: 'Class of 2023 IT alumnus working on payments infrastructure.',
      designation: 'Software Engineer II @ Flipkart',
    },
  });

  await prisma.alumniProfile.upsert({
    where: { userId: alumni1.id },
    update: {},
    create: {
      id: 'alumni-prof-rohan',
      userId: alumni1.id,
      graduationYear: 2021,
      departmentId: cse.id,
      company: 'Google',
      jobRole: 'Senior Software Engineer',
      location: 'Bengaluru',
      skills: ['System Design', 'Go', 'Distributed Systems', 'Kubernetes'],
      bio: 'Happy to mentor CSE/IT students on backend architecture, DSA, and cloud careers.',
      linkedinUrl: 'https://linkedin.com/in/rohan-kapoor-demo',
      openToMentoring: true,
      isVerified: true,
      verifiedById: admin.id,
      verifiedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.alumniProfile.upsert({
    where: { userId: alumni2.id },
    update: {},
    create: {
      id: 'alumni-prof-sneha',
      userId: alumni2.id,
      graduationYear: 2022,
      departmentId: ece.id,
      company: 'Microsoft',
      jobRole: 'Product Manager',
      location: 'Hyderabad',
      skills: ['Product Strategy', 'SQL', 'A/B Testing', 'Resume Review'],
      bio: 'Mentor for product thinking, behavioral interviews, and engineering-to-PM transitions.',
      linkedinUrl: 'https://linkedin.com/in/sneha-iyer-demo',
      openToMentoring: true,
      isVerified: true,
      verifiedById: admin.id,
      verifiedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.alumniProfile.upsert({
    where: { userId: alumniUnverified.id },
    update: {},
    create: {
      id: 'alumni-prof-vikram',
      userId: alumniUnverified.id,
      graduationYear: 2023,
      departmentId: it.id,
      company: 'Flipkart',
      jobRole: 'Software Engineer II',
      location: 'Bengaluru',
      skills: ['Java', 'Spring Boot', 'Kafka', 'Redis'],
      bio: 'Pending admin verification demo account.',
      linkedinUrl: 'https://linkedin.com/in/vikram-joshi-demo',
      openToMentoring: true,
      isVerified: false,
    },
  });

  // Direct chat conversation for accepted mentorship
  const mentorshipDirectKey = [alumni1.id, student1.id].sort().join(':');
  const mentorshipConv = await prisma.conversation.upsert({
    where: { directKey: mentorshipDirectKey },
    update: {},
    create: {
      type: ConversationType.DIRECT,
      directKey: mentorshipDirectKey,
      createdById: alumni1.id,
      lastMessageAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
      members: {
        create: [
          { userId: alumni1.id, role: ConversationRole.MEMBER },
          { userId: student1.id, role: ConversationRole.MEMBER },
        ],
      },
    },
  });

  const existingMentorshipMsg = await prisma.message.findFirst({
    where: { conversationId: mentorshipConv.id },
    select: { id: true },
  });
  if (!existingMentorshipMsg) {
    await prisma.message.create({
      data: {
        conversationId: mentorshipConv.id,
        senderId: alumni1.id,
        type: MessageType.TEXT,
        content:
          'Hi Aarav! Happy to mentor you this semester. Share your resume before our mock interview.',
      },
    });
  }

  await prisma.mentorshipRequest.upsert({
    where: { id: 'mentorship-seed-1' },
    update: {},
    create: {
      id: 'mentorship-seed-1',
      studentId: student1.id,
      alumniId: alumni1.id,
      message:
        'Hi Rohan, I am a 3rd-year CSE student preparing for backend internships and would love guidance on system design.',
      topics: ['System Design', 'Backend Careers'],
      status: MentorshipRequestStatus.ACCEPTED,
      responseNote: 'Glad to help! Let us connect in chat and book a mock interview.',
      conversationId: mentorshipConv.id,
      respondedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.mentorshipRequest.upsert({
    where: { id: 'mentorship-seed-2' },
    update: {},
    create: {
      id: 'mentorship-seed-2',
      studentId: student2.id,
      alumniId: alumni2.id,
      message:
        'Hello Sneha! I am interested in product management roles and would appreciate advice on portfolio building.',
      topics: ['Product Management', 'Resume Review'],
      status: MentorshipRequestStatus.PENDING,
    },
  });

  await prisma.alumniPost.upsert({
    where: { id: 'alumni-post-seed-1' },
    update: {},
    create: {
      id: 'alumni-post-seed-1',
      authorId: alumni1.id,
      type: AlumniPostType.REFERRAL,
      title: 'Backend Engineering Intern & New Grad Referral — Google Cloud',
      content:
        'Our Cloud Storage team in Bengaluru has openings for 2027 Summer Interns and New Grads. Send me a mentorship request or prepare your ATS resume before applying via the link.',
      company: 'Google',
      jobRole: 'Software Engineer Intern / New Grad',
      location: 'Bengaluru',
      applyUrl: 'https://careers.google.com',
      tags: ['referral', 'backend', 'cloud', 'internship'],
    },
  });

  await prisma.alumniPost.upsert({
    where: { id: 'alumni-post-seed-2' },
    update: {},
    create: {
      id: 'alumni-post-seed-2',
      authorId: alumni2.id,
      type: AlumniPostType.CAREER_TIP,
      title: 'How to Ace Behavioral & Product Sense Interviews',
      content:
        'Structure every behavioral answer using STAR (Situation, Task, Action, Result) and quantify your impact. Focus on why you made a trade-off, not just what you built.',
      tags: ['career-tip', 'interviews', 'hr', 'product'],
    },
  });

  // Mock Interview Slots, Bookings & Feedback
  const interviewDayMs = 24 * 60 * 60 * 1000;
  const interviewHourMs = 60 * 60 * 1000;

  await prisma.interviewSlot.upsert({
    where: { id: 'slot-open-alumni-1' },
    update: {},
    create: {
      id: 'slot-open-alumni-1',
      mentorId: alumni1.id,
      startTime: new Date(Date.now() + 2 * interviewDayMs),
      endTime: new Date(Date.now() + 2 * interviewDayMs + 45 * 60 * 1000),
      topics: [InterviewTopic.TECHNICAL, InterviewTopic.HR],
      title: 'Backend & System Design Mock',
      notes: 'Keep a clean IDE or whiteboard ready.',
      meetingLink: 'https://meet.google.com/campusly-rohan-01',
      status: InterviewSlotStatus.OPEN,
    },
  });

  await prisma.interviewSlot.upsert({
    where: { id: 'slot-open-teacher-1' },
    update: {},
    create: {
      id: 'slot-open-teacher-1',
      mentorId: teacher1.id,
      startTime: new Date(Date.now() + 3 * interviewDayMs),
      endTime: new Date(Date.now() + 3 * interviewDayMs + 45 * 60 * 1000),
      topics: [InterviewTopic.TECHNICAL, InterviewTopic.APTITUDE],
      title: 'Core CS Fundamentals & OS Mock',
      notes: 'Covers OS, DBMS, and problem solving.',
      meetingLink: 'https://meet.google.com/campusly-anita-01',
      status: InterviewSlotStatus.OPEN,
    },
  });

  await prisma.interviewSlot.upsert({
    where: { id: 'slot-open-po-1' },
    update: {},
    create: {
      id: 'slot-open-po-1',
      mentorId: placementOfficer.id,
      startTime: new Date(Date.now() + 4 * interviewDayMs),
      endTime: new Date(Date.now() + 4 * interviewDayMs + 60 * 60 * 1000),
      topics: [InterviewTopic.HR, InterviewTopic.GROUP_DISCUSSION],
      title: 'HR & Group Discussion Readiness',
      notes: 'Focus on communication clarity and structured arguments.',
      meetingLink: 'https://meet.google.com/campusly-po-01',
      status: InterviewSlotStatus.OPEN,
    },
  });

  const bookedSlotUpcoming = await prisma.interviewSlot.upsert({
    where: { id: 'slot-booked-upcoming-1' },
    update: {},
    create: {
      id: 'slot-booked-upcoming-1',
      mentorId: alumni1.id,
      startTime: new Date(Date.now() + 1 * interviewDayMs + 3 * interviewHourMs),
      endTime: new Date(Date.now() + 1 * interviewDayMs + 3 * interviewHourMs + 45 * 60 * 1000),
      topics: [InterviewTopic.TECHNICAL],
      title: 'DSA & Distributed Caching Mock',
      meetingLink: 'https://meet.google.com/campusly-upcoming-01',
      status: InterviewSlotStatus.BOOKED,
    },
  });

  await prisma.interviewBooking.upsert({
    where: { id: 'booking-upcoming-1' },
    update: {},
    create: {
      id: 'booking-upcoming-1',
      slotId: bookedSlotUpcoming.id,
      mentorId: alumni1.id,
      studentId: student1.id,
      topic: InterviewTopic.TECHNICAL,
      meetingLink: 'https://meet.google.com/campusly-upcoming-01',
      studentNotes: 'Focusing on graph algorithms and Redis caching strategies.',
      status: InterviewBookingStatus.BOOKED,
    },
  });

  // Past completed slots + feedback for student1 progress chart
  const pastSlot1 = await prisma.interviewSlot.upsert({
    where: { id: 'slot-past-1' },
    update: {},
    create: {
      id: 'slot-past-1',
      mentorId: teacher1.id,
      startTime: new Date(Date.now() - 14 * interviewDayMs),
      endTime: new Date(Date.now() - 14 * interviewDayMs + 45 * 60 * 1000),
      topics: [InterviewTopic.TECHNICAL],
      title: 'Baseline Technical Mock',
      status: InterviewSlotStatus.BOOKED,
    },
  });

  const pastBooking1 = await prisma.interviewBooking.upsert({
    where: { id: 'booking-past-1' },
    update: {},
    create: {
      id: 'booking-past-1',
      slotId: pastSlot1.id,
      mentorId: teacher1.id,
      studentId: student1.id,
      topic: InterviewTopic.TECHNICAL,
      meetingLink: 'https://meet.google.com/campusly-past-01',
      status: InterviewBookingStatus.COMPLETED,
    },
  });

  await prisma.interviewFeedback.upsert({
    where: { bookingId: pastBooking1.id },
    update: {},
    create: {
      bookingId: pastBooking1.id,
      mentorId: teacher1.id,
      studentId: student1.id,
      communication: 3,
      technical: 4,
      confidence: 3,
      overallScore: 3.33,
      strengths: 'Strong grasp of concurrency primitives and SQL indexing.',
      improvements: 'Speak aloud while deriving time complexity before coding.',
      comments: 'Good baseline technical depth; practice thinking out loud more consistently.',
    },
  });

  const pastSlot2 = await prisma.interviewSlot.upsert({
    where: { id: 'slot-past-2' },
    update: {},
    create: {
      id: 'slot-past-2',
      mentorId: alumni1.id,
      startTime: new Date(Date.now() - 5 * interviewDayMs),
      endTime: new Date(Date.now() - 5 * interviewDayMs + 45 * 60 * 1000),
      topics: [InterviewTopic.TECHNICAL, InterviewTopic.HR],
      title: 'Follow-up Backend Mock',
      status: InterviewSlotStatus.BOOKED,
    },
  });

  const pastBooking2 = await prisma.interviewBooking.upsert({
    where: { id: 'booking-past-2' },
    update: {},
    create: {
      id: 'booking-past-2',
      slotId: pastSlot2.id,
      mentorId: alumni1.id,
      studentId: student1.id,
      topic: InterviewTopic.TECHNICAL,
      meetingLink: 'https://meet.google.com/campusly-past-02',
      status: InterviewBookingStatus.COMPLETED,
    },
  });

  await prisma.interviewFeedback.upsert({
    where: { bookingId: pastBooking2.id },
    update: {},
    create: {
      bookingId: pastBooking2.id,
      mentorId: alumni1.id,
      studentId: student1.id,
      communication: 4,
      technical: 5,
      confidence: 4,
      overallScore: 4.33,
      strengths: 'Clear API trade-offs, solid edge-case handling, calm pacing.',
      improvements: 'Add quantitative estimates when discussing QPS and storage sizing.',
      comments: 'Noticeable improvement in communication clarity and system design rigor!',
    },
  });

  // Feedback pending session for alumni1 mentor dashboard
  const pendingFeedbackSlot = await prisma.interviewSlot.upsert({
    where: { id: 'slot-pending-fb-1' },
    update: {},
    create: {
      id: 'slot-pending-fb-1',
      mentorId: alumni1.id,
      startTime: new Date(Date.now() - 1 * interviewDayMs),
      endTime: new Date(Date.now() - 1 * interviewDayMs + 45 * 60 * 1000),
      topics: [InterviewTopic.HR],
      title: 'Behavioral Mock Session',
      status: InterviewSlotStatus.BOOKED,
    },
  });

  await prisma.interviewBooking.upsert({
    where: { id: 'booking-pending-fb-1' },
    update: {},
    create: {
      id: 'booking-pending-fb-1',
      slotId: pendingFeedbackSlot.id,
      mentorId: alumni1.id,
      studentId: student2.id,
      topic: InterviewTopic.HR,
      meetingLink: 'https://meet.google.com/campusly-pending-fb',
      status: InterviewBookingStatus.COMPLETED,
    },
  });

  // =========================================================================
  // Marketplace Seed Data
  // =========================================================================
  const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const mktListing1 = await prisma.marketplaceListing.upsert({
    where: { id: 'seed-mkt-1' },
    update: {},
    create: {
      id: 'seed-mkt-1',
      sellerId: student1.id,
      title: 'Operating System Concepts (Galvin, 10th Ed)',
      description: 'Lightly highlighted textbook with crisp binding. Ideal for CSE semester 4.',
      category: MarketplaceCategory.BOOKS,
      condition: MarketplaceCondition.LIKE_NEW,
      price: 450,
      isFree: false,
      pickupLocation: 'Central Library Steps',
      status: MarketplaceListingStatus.ACTIVE,
      expiresAt: thirtyDaysFromNow,
    },
  });

  await prisma.marketplaceListing.upsert({
    where: { id: 'seed-mkt-2' },
    update: {},
    create: {
      id: 'seed-mkt-2',
      sellerId: student2.id,
      title: 'Hero Sprint Geared Cycle',
      description: '21-speed geared bicycle with front basket and lock. Serviced last month.',
      category: MarketplaceCategory.CYCLES,
      condition: MarketplaceCondition.USED,
      price: 4200,
      isFree: false,
      pickupLocation: 'Hostel A Reception',
      status: MarketplaceListingStatus.ACTIVE,
      expiresAt: thirtyDaysFromNow,
    },
  });

  await prisma.marketplaceListing.upsert({
    where: { id: 'seed-mkt-3' },
    update: {},
    create: {
      id: 'seed-mkt-3',
      sellerId: student3.id,
      title: 'Free Wooden Study Desk Lamp & Extension Cord',
      description: 'Graduating soon and giving away my spare desk lamp to any junior who needs it.',
      category: MarketplaceCategory.FURNITURE,
      condition: MarketplaceCondition.USED,
      price: 0,
      isFree: true,
      pickupLocation: 'Hostel B Reception',
      status: MarketplaceListingStatus.ACTIVE,
      expiresAt: thirtyDaysFromNow,
    },
  });

  const mktSoldListing = await prisma.marketplaceListing.upsert({
    where: { id: 'seed-mkt-4' },
    update: {},
    create: {
      id: 'seed-mkt-4',
      sellerId: student1.id,
      buyerId: student2.id,
      title: 'Casio FX-991EX Scientific Calculator',
      description: 'Original ClassWiz calculator with slide cover.',
      category: MarketplaceCategory.ELECTRONICS,
      condition: MarketplaceCondition.LIKE_NEW,
      price: 850,
      isFree: false,
      pickupLocation: 'Academic Block A Lobby',
      status: MarketplaceListingStatus.SOLD,
      soldAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      expiresAt: thirtyDaysFromNow,
    },
  });

  await prisma.marketplaceInterest.upsert({
    where: { listingId_buyerId: { listingId: mktListing1.id, buyerId: student2.id } },
    update: {},
    create: {
      listingId: mktListing1.id,
      buyerId: student2.id,
      message: 'Hi Aarav, can I pick this up after the afternoon lab?',
      status: MarketplaceInterestStatus.OPEN,
    },
  });

  await prisma.marketplaceSavedItem.upsert({
    where: { userId_listingId: { userId: student2.id, listingId: mktListing1.id } },
    update: {},
    create: { userId: student2.id, listingId: mktListing1.id },
  });

  await prisma.marketplaceRating.upsert({
    where: { listingId: mktSoldListing.id },
    update: {},
    create: {
      listingId: mktSoldListing.id,
      sellerId: student1.id,
      buyerId: student2.id,
      rating: 5,
      review: 'Works perfectly and met right on time near Block A!',
    },
  });

  // =========================================================================
  // Carpool Seed Data
  // =========================================================================
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const twoDays = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const carpoolRide1 = await prisma.carpoolRide.upsert({
    where: { id: 'seed-ride-1' },
    update: {},
    create: {
      id: 'seed-ride-1',
      driverId: student1.id,
      fromLocation: 'College Campus Main Gate',
      toLocation: 'Railway Station',
      departureTime: tomorrow,
      totalSeats: 3,
      availableSeats: 2,
      costPerSeat: 60,
      isFree: false,
      vehicleType: CarpoolVehicleType.CAR,
      notes: 'Leaving right after 5 PM lecture. Small backpacks only please.',
      womenOnly: false,
      isRecurring: true,
      recurringDays: ['MON', 'WED', 'FRI'],
      status: CarpoolRideStatus.OPEN,
    },
  });

  await prisma.carpoolRide.upsert({
    where: { id: 'seed-ride-2' },
    update: {},
    create: {
      id: 'seed-ride-2',
      driverId: student2.id,
      fromLocation: 'Hostel Block A',
      toLocation: 'City Centre',
      departureTime: twoDays,
      totalSeats: 1,
      availableSeats: 1,
      costPerSeat: 0,
      isFree: true,
      vehicleType: CarpoolVehicleType.SCOOTER,
      notes: 'Extra helmet available. Heading to City Centre for groceries.',
      womenOnly: true,
      isRecurring: false,
      recurringDays: [],
      status: CarpoolRideStatus.OPEN,
    },
  });

  const completedRide = await prisma.carpoolRide.upsert({
    where: { id: 'seed-ride-3' },
    update: {},
    create: {
      id: 'seed-ride-3',
      driverId: student3.id,
      fromLocation: 'College Campus Main Gate',
      toLocation: 'Central Bus Stand',
      departureTime: yesterday,
      totalSeats: 2,
      availableSeats: 1,
      costPerSeat: 40,
      isFree: false,
      vehicleType: CarpoolVehicleType.CAR,
      notes: 'Evening drop to bus stand.',
      status: CarpoolRideStatus.COMPLETED,
      completedAt: new Date(Date.now() - 20 * 60 * 60 * 1000),
    },
  });

  await prisma.carpoolRequest.upsert({
    where: { rideId_riderId: { rideId: carpoolRide1.id, riderId: student2.id } },
    update: {},
    create: {
      rideId: carpoolRide1.id,
      riderId: student2.id,
      seatsRequested: 1,
      message: 'Catching the 6:15 PM train — would love to join!',
      status: CarpoolRequestStatus.ACCEPTED,
      respondedAt: new Date(),
    },
  });

  await prisma.carpoolRequest.upsert({
    where: { rideId_riderId: { rideId: completedRide.id, riderId: student1.id } },
    update: {},
    create: {
      rideId: completedRide.id,
      riderId: student1.id,
      seatsRequested: 1,
      status: CarpoolRequestStatus.ACCEPTED,
      respondedAt: yesterday,
    },
  });

  await prisma.carpoolRating.upsert({
    where: {
      rideId_raterId_rateeId: {
        rideId: completedRide.id,
        raterId: student1.id,
        rateeId: student3.id,
      },
    },
    update: {},
    create: {
      rideId: completedRide.id,
      raterId: student1.id,
      rateeId: student3.id,
      rating: 5,
      review: 'Smooth drive and right on schedule.',
    },
  });

  // =========================================================================
  // Feedback & Course Evaluation Seed Data
  // =========================================================================
  await prisma.feedbackCommitteeMember.upsert({
    where: { userId: teacher2.id },
    update: {},
    create: {
      userId: teacher2.id,
      addedById: admin.id,
      note: 'Faculty representative for student welfare feedback committee',
    },
  });

  await prisma.feedbackItem.upsert({
    where: { trackingCode: 'CMP-DEMO-1001' },
    update: {},
    create: {
      trackingCode: 'CMP-DEMO-1001',
      isAnonymous: true,
      submitterId: null,
      category: FeedbackCategory.INFRASTRUCTURE,
      title: 'Wi-Fi dead zone on 2nd floor of Academic Block B',
      description:
        'Signal drops frequently near lecture halls B-204 and B-205 during afternoon lab sessions.',
      status: FeedbackStatus.UNDER_REVIEW,
      assignedToId: teacher2.id,
      officialResponse: 'Network team has been notified and is surveying access point placement.',
      respondedById: admin.id,
      respondedAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
    },
  });

  await prisma.feedbackItem.upsert({
    where: { trackingCode: 'CMP-DEMO-1002' },
    update: {},
    create: {
      trackingCode: 'CMP-DEMO-1002',
      isAnonymous: true,
      submitterId: null,
      category: FeedbackCategory.CANTEEN,
      title: 'Add more evening snack options after 5 PM',
      description:
        'Students staying late for lab work and club meetings would appreciate healthier warm snacks.',
      status: FeedbackStatus.RESOLVED,
      assignedToId: admin.id,
      officialResponse: 'Extended evening menu starts Monday with sprouts, sandwiches, and soups.',
      respondedById: admin.id,
      respondedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      resolvedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.feedbackItem.upsert({
    where: { trackingCode: 'CMP-DEMO-1003' },
    update: {},
    create: {
      trackingCode: 'CMP-DEMO-1003',
      isAnonymous: false,
      submitterId: student1.id,
      category: FeedbackCategory.OTHER,
      title: 'Request extended reading room hours during exams',
      description: 'Keeping the quiet reading hall open until midnight helps exam prep.',
      status: FeedbackStatus.SUBMITTED,
    },
  });

  const existingCourseFb = await prisma.courseFeedback.count({
    where: { courseId: cs501.id, semesterLabel: '2026-ODD' },
  });
  if (existingCourseFb === 0) {
    const seedDay = new Date(Date.UTC(2026, 11, 20));
    await prisma.courseFeedback.createMany({
      data: [
        {
          courseId: cs501.id,
          semesterLabel: '2026-ODD',
          teachingRating: 5,
          contentRating: 5,
          communicationRating: 4,
          overallRating: 5,
          comment: 'Real-world query optimization examples made DBMS very engaging.',
          submittedDay: seedDay,
        },
        {
          courseId: cs501.id,
          semesterLabel: '2026-ODD',
          teachingRating: 4,
          contentRating: 4,
          communicationRating: 5,
          overallRating: 4,
          comment: 'Great lab exercises; more time on indexing internals would be helpful.',
          submittedDay: seedDay,
        },
      ],
    });
  }

  // =========================================================================
  // Counselling & Wellbeing Seed Data
  // =========================================================================
  const counsellor = await prisma.user.upsert({
    where: { email: 'counsellor@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      role: Role.COUNSELLOR,
      designation: 'Senior Campus Counsellor',
      employeeId: 'EMP-CNS-001',
    },
    create: {
      email: 'counsellor@campusly.local',
      name: 'Dr. Meera Nair',
      passwordHash: defaultPasswordHash,
      role: Role.COUNSELLOR,
      departmentId: cse.id,
      phone: '+91 98000 00901',
      bio: 'Licensed student wellness counsellor specializing in stress, academic balance, and transitions.',
      designation: 'Senior Campus Counsellor',
      employeeId: 'EMP-CNS-001',
    },
  });

  const avDays = [DayOfWeek.MONDAY, DayOfWeek.WEDNESDAY, DayOfWeek.FRIDAY] as const;
  for (const day of avDays) {
    await prisma.counsellingAvailability.upsert({
      where: { id: `seed-cns-av-${day.toLowerCase()}` },
      update: {},
      create: {
        id: `seed-cns-av-${day.toLowerCase()}`,
        counsellorId: counsellor.id,
        dayOfWeek: day,
        startTime: '10:00',
        endTime: '13:00',
        slotDurationMinutes: 45,
        defaultMode:
          day === DayOfWeek.WEDNESDAY ? CounsellingMode.ONLINE : CounsellingMode.IN_PERSON,
        defaultRoom: day === DayOfWeek.WEDNESDAY ? null : 'Student Wellness Room 204',
        defaultMeetingLink:
          day === DayOfWeek.WEDNESDAY ? 'https://meet.google.com/campusly-wellness' : null,
      },
    });
  }

  const upcomingCnsDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  upcomingCnsDate.setUTCHours(10, 0, 0, 0);
  const upcomingCnsEnd = new Date(upcomingCnsDate.getTime() + 45 * 60 * 1000);

  await prisma.counsellingBooking.upsert({
    where: { id: 'seed-cns-booking-1' },
    update: {},
    create: {
      id: 'seed-cns-booking-1',
      counsellorId: counsellor.id,
      studentId: student1.id,
      startTime: upcomingCnsDate,
      endTime: upcomingCnsEnd,
      topic: CounsellingTopic.STRESS,
      mode: CounsellingMode.IN_PERSON,
      room: 'Student Wellness Room 204',
      studentNote: 'Looking for strategies to manage exam stress and sleep.',
      status: CounsellingBookingStatus.BOOKED,
    },
  });

  const pastCnsDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  pastCnsDate.setUTCHours(11, 0, 0, 0);
  const pastCnsBooking = await prisma.counsellingBooking.upsert({
    where: { id: 'seed-cns-booking-past-1' },
    update: {},
    create: {
      id: 'seed-cns-booking-past-1',
      counsellorId: counsellor.id,
      studentId: student1.id,
      startTime: pastCnsDate,
      endTime: new Date(pastCnsDate.getTime() + 45 * 60 * 1000),
      topic: CounsellingTopic.ACADEMICS,
      mode: CounsellingMode.ONLINE,
      meetingLink: 'https://meet.google.com/campusly-wellness',
      status: CounsellingBookingStatus.COMPLETED,
    },
  });

  await prisma.counsellingSessionNote.upsert({
    where: { bookingId: pastCnsBooking.id },
    update: {},
    create: {
      bookingId: pastCnsBooking.id,
      counsellorId: counsellor.id,
      content: 'Discussed Pomodoro study blocks and sleep hygiene. Check in next week.',
      followUpRecommended: true,
    },
  });

  await prisma.counsellingResource.upsert({
    where: { id: 'seed-cns-res-1' },
    update: {},
    create: {
      id: 'seed-cns-res-1',
      title: '5-Minute Grounding Exercise for Exam Anxiety',
      summary: 'Simple sensory technique to calm racing thoughts before tests or presentations.',
      content:
        'Try the 5-4-3-2-1 method: notice 5 things you see, 4 things you can touch, 3 things you hear, 2 things you smell, and 1 thing you taste. Pair this with slow box breathing (4s inhale, 4s hold, 4s exhale, 4s hold).',
      category: 'stress',
      resourceType: 'ARTICLE',
      isUrgent: false,
      sortOrder: 1,
      authorId: counsellor.id,
    },
  });

  await prisma.counsellingResource.upsert({
    where: { id: 'seed-cns-res-2' },
    update: {},
    create: {
      id: 'seed-cns-res-2',
      title: '24/7 Mental Health Support Helpline (Tele-MANAS)',
      summary: 'Free, confidential round-the-clock phone support across India.',
      content:
        'Call 14416 anytime to speak directly with a trained mental health professional in your preferred language.',
      category: 'crisis',
      resourceType: 'HELPLINE',
      phone: '14416',
      isUrgent: true,
      sortOrder: 0,
      authorId: admin.id,
    },
  });

  await prisma.counsellingResource.upsert({
    where: { id: 'seed-cns-res-3' },
    update: {},
    create: {
      id: 'seed-cns-res-3',
      title: 'Building Sustainable Sleep Habits During Finals',
      summary: 'Evidence-based sleep hygiene steps that improve memory retention.',
      content:
        'Keep a consistent wake time, dim screens 45 minutes before bed, avoid caffeine after 4 PM, and use short 20-minute afternoon naps only when needed.',
      category: 'sleep',
      resourceType: 'ARTICLE',
      isUrgent: false,
      sortOrder: 2,
      authorId: counsellor.id,
    },
  });

  const moodWeeks = [
    { offsetWeeks: -3, score: 3, mood: WellbeingMood.NEUTRAL, energy: 3 },
    { offsetWeeks: -2, score: 2, mood: WellbeingMood.LOW, energy: 2 },
    { offsetWeeks: -1, score: 4, mood: WellbeingMood.GOOD, energy: 4 },
    { offsetWeeks: 0, score: 4, mood: WellbeingMood.GOOD, energy: 4 },
  ];
  for (const w of moodWeeks) {
    const now = new Date();
    const utcDay = now.getUTCDay();
    const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
    const weekStart = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + diffToMonday + w.offsetWeeks * 7,
      ),
    );
    await prisma.wellbeingCheckIn.upsert({
      where: { studentId_weekStart: { studentId: student1.id, weekStart } },
      update: {},
      create: {
        studentId: student1.id,
        moodScore: w.score,
        moodLabel: w.mood,
        energyScore: w.energy,
        reflection: w.offsetWeeks === 0 ? 'Feeling steadier after planning my week.' : null,
        weekStart,
      },
    });
  }

  // =========================================================================
  // Campus Map Seed Data
  // =========================================================================
  const baseLat = Number.parseFloat(process.env.CAMPUS_MAP_DEFAULT_LAT || '28.545');
  const baseLng = Number.parseFloat(process.env.CAMPUS_MAP_DEFAULT_LNG || '77.1926');

  const seedPlaces: Array<{
    id: string;
    name: string;
    category: CampusPlaceCategory;
    description: string;
    dLat: number;
    dLng: number;
    openingHours: string;
    buildingCode?: string;
  }> = [
    {
      id: 'seed-place-main-gate',
      name: 'Main Campus Entrance (Gate 1)',
      category: CampusPlaceCategory.ENTRANCE,
      description: 'Primary entry gate with 24/7 security and visitor pass desk.',
      dLat: -0.0022,
      dLng: -0.0012,
      openingHours: 'Open 24 hours',
      buildingCode: 'GATE-1',
    },
    {
      id: 'seed-place-admin',
      name: 'Administration Building',
      category: CampusPlaceCategory.ADMIN_OFFICE,
      description: 'Registrar, fee counter, academic affairs, and student ID office.',
      dLat: -0.0008,
      dLng: -0.0004,
      openingHours: 'Mon–Fri, 9:00 AM – 5:30 PM',
      buildingCode: 'ADM-01',
    },
    {
      id: 'seed-place-library',
      name: 'Central Library',
      category: CampusPlaceCategory.LIBRARY,
      description: 'Multi-floor library with digital archive, study pods, and quiet reading hall.',
      dLat: 0.0003,
      dLng: -0.0009,
      openingHours: 'Mon–Sun, 8:00 AM – 10:00 PM',
      buildingCode: 'LIB-01',
    },
    {
      id: 'seed-place-cse',
      name: 'CSE & IT Department Block',
      category: CampusPlaceCategory.DEPARTMENT,
      description: 'Computer Science labs, faculty cabins, seminar halls, and lecture rooms.',
      dLat: 0.0011,
      dLng: 0.0005,
      openingHours: 'Mon–Sat, 8:00 AM – 7:00 PM',
      buildingCode: 'ACAD-A',
    },
    {
      id: 'seed-place-canteen',
      name: 'Main Campus Canteen',
      category: CampusPlaceCategory.CANTEEN,
      description: 'Central dining court with pre-order pickup counter and coffee bar.',
      dLat: -0.0002,
      dLng: 0.0014,
      openingHours: 'Daily, 7:30 AM – 9:30 PM',
      buildingCode: 'CAF-01',
    },
    {
      id: 'seed-place-hostel-a',
      name: 'Hostel Block A (Nilgiri)',
      category: CampusPlaceCategory.HOSTEL,
      description: 'Residential hostel with common room, laundry, and mess hall.',
      dLat: 0.0018,
      dLng: -0.0016,
      openingHours: 'Open 24 hours (Curfew 10:30 PM)',
      buildingCode: 'HST-A',
    },
    {
      id: 'seed-place-ground',
      name: 'Central Sports Ground',
      category: CampusPlaceCategory.GROUND,
      description: 'Athletics track, football field, cricket pitch, and floodlit courts.',
      dLat: 0.0009,
      dLng: 0.0024,
      openingHours: 'Daily, 5:30 AM – 9:00 PM',
    },
    {
      id: 'seed-place-medical',
      name: 'Campus Medical Room',
      category: CampusPlaceCategory.MEDICAL_ROOM,
      description: 'Primary health clinic, first aid, and on-call nurse and doctor.',
      dLat: -0.0011,
      dLng: 0.0008,
      openingHours: 'Daily, 8:00 AM – 8:00 PM (24/7 Emergency)',
      buildingCode: 'MED-01',
    },
    {
      id: 'seed-place-atm',
      name: 'Campus ATM Kiosk',
      category: CampusPlaceCategory.ATM,
      description: '24/7 multi-bank ATM next to the Admin Plaza.',
      dLat: -0.0014,
      dLng: -0.0002,
      openingHours: 'Open 24 hours',
    },
    {
      id: 'seed-place-parking',
      name: 'Student & Visitor Parking Lot',
      category: CampusPlaceCategory.PARKING,
      description: 'Covered bicycle racks and designated two/four-wheeler parking.',
      dLat: -0.0019,
      dLng: -0.0019,
      openingHours: 'Daily, 6:00 AM – 10:00 PM',
    },
  ];

  for (const p of seedPlaces) {
    await prisma.campusPlace.upsert({
      where: { id: p.id },
      update: {},
      create: {
        id: p.id,
        name: p.name,
        category: p.category,
        description: p.description,
        latitude: Number((baseLat + p.dLat).toFixed(6)),
        longitude: Number((baseLng + p.dLng).toFixed(6)),
        openingHours: p.openingHours,
        buildingCode: p.buildingCode ?? null,
        createdById: admin.id,
      },
    });
  }

  // =========================================================================
  // Exams & Results Seed Data
  // =========================================================================
  const defaultGradeBands = [
    {
      grade: 'O',
      minPercent: 90,
      maxPercent: 100,
      gradePoint: 10,
      isPassing: true,
      description: 'Outstanding',
      sortOrder: 1,
    },
    {
      grade: 'A+',
      minPercent: 80,
      maxPercent: 89.99,
      gradePoint: 9,
      isPassing: true,
      description: 'Excellent',
      sortOrder: 2,
    },
    {
      grade: 'A',
      minPercent: 70,
      maxPercent: 79.99,
      gradePoint: 8,
      isPassing: true,
      description: 'Very Good',
      sortOrder: 3,
    },
    {
      grade: 'B+',
      minPercent: 60,
      maxPercent: 69.99,
      gradePoint: 7,
      isPassing: true,
      description: 'Good',
      sortOrder: 4,
    },
    {
      grade: 'B',
      minPercent: 50,
      maxPercent: 59.99,
      gradePoint: 6,
      isPassing: true,
      description: 'Above Average',
      sortOrder: 5,
    },
    {
      grade: 'C',
      minPercent: 45,
      maxPercent: 49.99,
      gradePoint: 5,
      isPassing: true,
      description: 'Average',
      sortOrder: 6,
    },
    {
      grade: 'P',
      minPercent: 40,
      maxPercent: 44.99,
      gradePoint: 4,
      isPassing: true,
      description: 'Pass',
      sortOrder: 7,
    },
    {
      grade: 'F',
      minPercent: 0,
      maxPercent: 39.99,
      gradePoint: 0,
      isPassing: false,
      description: 'Fail',
      sortOrder: 8,
    },
  ];

  for (const band of defaultGradeBands) {
    await prisma.gradeScale.upsert({
      where: { grade: band.grade },
      update: {},
      create: band,
    });
  }

  const nowMs = Date.now();
  const seedExamOsMid = await prisma.exam.upsert({
    where: { id: 'seed-exam-cs501-mid' },
    update: {},
    create: {
      id: 'seed-exam-cs501-mid',
      courseId: cs501.id,
      createdById: teacher1.id,
      title: 'Mid-Semester Examination',
      type: ExamType.MIDTERM,
      examDate: new Date(nowMs - 10 * 86400000),
      startTime: '09:30',
      endTime: '11:30',
      room: 'LH-101',
      maxMarks: 100,
      passingMarks: 40,
      syllabusNote: 'Units 1–3: Processes, Threads, CPU Scheduling, Synchronization.',
      semester: 5,
      resultsPublished: true,
      publishedAt: new Date(nowMs - 3 * 86400000),
      publishedById: teacher1.id,
    },
  });

  const seedExamDbmsMid = await prisma.exam.upsert({
    where: { id: 'seed-exam-cs502-mid' },
    update: {},
    create: {
      id: 'seed-exam-cs502-mid',
      courseId: cs502.id,
      createdById: teacher2.id,
      title: 'Mid-Semester Examination',
      type: ExamType.MIDTERM,
      examDate: new Date(nowMs - 8 * 86400000),
      startTime: '14:00',
      endTime: '16:00',
      room: 'LH-102',
      maxMarks: 100,
      passingMarks: 40,
      syllabusNote: 'ER Modeling, Relational Algebra, SQL, Normalization.',
      semester: 5,
      resultsPublished: true,
      publishedAt: new Date(nowMs - 2 * 86400000),
      publishedById: teacher2.id,
    },
  });

  await prisma.exam.upsert({
    where: { id: 'seed-exam-cs503-final' },
    update: {},
    create: {
      id: 'seed-exam-cs503-final',
      courseId: cs503.id,
      createdById: teacher1.id,
      title: 'End-Semester Examination',
      type: ExamType.FINAL,
      examDate: new Date(nowMs + 7 * 86400000),
      startTime: '10:00',
      endTime: '13:00',
      room: 'EXAM-HALL-A',
      maxMarks: 100,
      passingMarks: 40,
      syllabusNote: 'Full syllabus: OSI layers, TCP/IP, Routing, Congestion Control.',
      semester: 5,
      resultsPublished: false,
    },
  });

  const seedExamResults = [
    {
      examId: seedExamOsMid.id,
      studentId: student1.id,
      marksObtained: 88,
      grade: 'A+',
      gradePoint: 9,
      isPassed: true,
      enteredById: teacher1.id,
    },
    {
      examId: seedExamOsMid.id,
      studentId: student2.id,
      marksObtained: 94,
      grade: 'O',
      gradePoint: 10,
      isPassed: true,
      enteredById: teacher1.id,
    },
    {
      examId: seedExamOsMid.id,
      studentId: student3.id,
      marksObtained: 68,
      grade: 'B+',
      gradePoint: 7,
      isPassed: true,
      enteredById: teacher1.id,
    },
    {
      examId: seedExamDbmsMid.id,
      studentId: student1.id,
      marksObtained: 79,
      grade: 'A',
      gradePoint: 8,
      isPassed: true,
      enteredById: teacher2.id,
    },
    {
      examId: seedExamDbmsMid.id,
      studentId: student2.id,
      marksObtained: 84,
      grade: 'A+',
      gradePoint: 9,
      isPassed: true,
      enteredById: teacher2.id,
    },
  ];

  for (const r of seedExamResults) {
    await prisma.examResult.upsert({
      where: { examId_studentId: { examId: r.examId, studentId: r.studentId } },
      update: {},
      create: r,
    });
  }

  // =========================================================================
  // Fee Payment Seed Data (integer paise)
  // =========================================================================
  const tuitionFee = await prisma.feeStructure.upsert({
    where: { id: 'seed-fee-tuition-sem5' },
    update: {},
    create: {
      id: 'seed-fee-tuition-sem5',
      name: 'Semester 5 Tuition Fee',
      description: 'Core academic tuition for CSE Semester 5.',
      departmentId: cse.id,
      semester: 5,
      category: FeeCategory.TUITION,
      amountPaise: 4500000, // INR 45,000.00
      dueDate: new Date(nowMs + 15 * 86400000),
      lateFinePerDayPaise: 5000, // INR 50/day
      lateFineCapPaise: 150000, // INR 1,500 cap
      academicYear: '2026-27',
      createdById: admin.id,
    },
  });

  const examFee = await prisma.feeStructure.upsert({
    where: { id: 'seed-fee-exam-sem5' },
    update: {},
    create: {
      id: 'seed-fee-exam-sem5',
      name: 'End-Semester Exam Registration Fee',
      description: 'Mandatory examination hall ticket and evaluation fee.',
      departmentId: cse.id,
      semester: 5,
      category: FeeCategory.EXAM,
      amountPaise: 250000, // INR 2,500.00
      dueDate: new Date(nowMs - 5 * 86400000), // Overdue
      lateFinePerDayPaise: 2500, // INR 25/day
      lateFineCapPaise: 50000, // INR 500 cap
      academicYear: '2026-27',
      createdById: admin.id,
    },
  });

  const s1Tuition = await prisma.studentFee.upsert({
    where: { feeStructureId_studentId: { feeStructureId: tuitionFee.id, studentId: student1.id } },
    update: {},
    create: {
      feeStructureId: tuitionFee.id,
      studentId: student1.id,
      amountPaise: tuitionFee.amountPaise,
      paidPaise: tuitionFee.amountPaise,
      dueDate: tuitionFee.dueDate,
      status: StudentFeeStatus.PAID,
    },
  });

  await prisma.feePayment.upsert({
    where: { receiptNumber: 'CMP-RCP-20261220-SEED01' },
    update: {},
    create: {
      studentFeeId: s1Tuition.id,
      studentId: student1.id,
      amountPaise: tuitionFee.amountPaise,
      lateFinePaise: 0,
      method: FeePaymentMethod.MOCK_GATEWAY,
      status: FeePaymentStatus.COMPLETED,
      provider: 'mock',
      gatewayOrderId: 'order_mock_seed_001',
      gatewayPaymentId: 'pay_mock_seed_001',
      receiptNumber: 'CMP-RCP-20261220-SEED01',
      paidAt: new Date(nowMs - 7 * 86400000),
    },
  });

  await prisma.studentFee.upsert({
    where: { feeStructureId_studentId: { feeStructureId: examFee.id, studentId: student1.id } },
    update: {},
    create: {
      feeStructureId: examFee.id,
      studentId: student1.id,
      amountPaise: examFee.amountPaise,
      paidPaise: 0,
      dueDate: examFee.dueDate,
      status: StudentFeeStatus.OVERDUE,
    },
  });

  await prisma.studentFee.upsert({
    where: { feeStructureId_studentId: { feeStructureId: tuitionFee.id, studentId: student2.id } },
    update: {},
    create: {
      feeStructureId: tuitionFee.id,
      studentId: student2.id,
      amountPaise: tuitionFee.amountPaise,
      paidPaise: 0,
      dueDate: tuitionFee.dueDate,
      status: StudentFeeStatus.PENDING,
    },
  });

  // =========================================================================
  // Digital ID Card Seed Data
  // =========================================================================
  await prisma.user.update({
    where: { id: student1.id },
    data: { bloodGroup: 'O+' },
  });
  await prisma.user.update({
    where: { id: teacher1.id },
    data: { bloodGroup: 'B+' },
  });

  const validFromSeed = new Date(nowMs - 30 * 86400000);
  const validUntilSeed = new Date(nowMs + 335 * 86400000);

  const seedIdCards = [
    {
      id: 'seed-idcard-student1',
      userId: student1.id,
      cardNumber: 'CMP-ID-2026-STU001',
      tokenNonce: 'seednonce001stu',
    },
    {
      id: 'seed-idcard-student2',
      userId: student2.id,
      cardNumber: 'CMP-ID-2026-STU002',
      tokenNonce: 'seednonce002stu',
    },
    {
      id: 'seed-idcard-teacher1',
      userId: teacher1.id,
      cardNumber: 'CMP-ID-2026-TCH101',
      tokenNonce: 'seednonce101tch',
    },
    {
      id: 'seed-idcard-admin',
      userId: admin.id,
      cardNumber: 'CMP-ID-2026-ADM001',
      tokenNonce: 'seednonce001adm',
    },
  ];

  for (const c of seedIdCards) {
    await prisma.digitalIdCard.upsert({
      where: { cardNumber: c.cardNumber },
      update: {},
      create: {
        id: c.id,
        userId: c.userId,
        cardNumber: c.cardNumber,
        tokenNonce: c.tokenNonce,
        status: DigitalIdStatus.ACTIVE,
        validFrom: validFromSeed,
        validUntil: validUntilSeed,
        issuedById: admin.id,
      },
    });
  }

  // Chatbot FAQ Knowledge Base
  const seedFaqs = [
    {
      id: 'seed-faq-attendance',
      category: 'Academics',
      question: 'What is the minimum attendance requirement?',
      answer:
        'Students must maintain at least 75% attendance in each enrolled course to be eligible for end-semester examinations.',
      questionHi: 'न्यूनतम उपस्थिति आवश्यकता क्या है?',
      answerHi:
        'अंतिम सेमेस्टर परीक्षाओं के लिए पात्र होने के लिए छात्रों को प्रत्येक पाठ्यक्रम में कम से कम 75% उपस्थिति बनाए रखनी होगी।',
      keywords: ['attendance', 'minimum', '75%', 'exam', 'उपस्थिति'],
    },
    {
      id: 'seed-faq-library',
      category: 'Library',
      question: 'How long can I borrow a library book and what is the late fine?',
      answer:
        'Books can be issued for 14 days with up to 2 renewals. Late returns incur a fine of ₹5 per day per book.',
      questionHi: 'मैं पुस्तकालय से किताब कितने समय के लिए ले सकता हूँ और देर होने पर जुर्माना क्या है?',
      answerHi:
        'पुस्तकें 14 दिनों के लिए जारी की जा सकती हैं और 2 बार नवीनीकृत की जा सकती हैं। देर से लौटाने पर ₹5 प्रति दिन प्रति पुस्तक जुर्माना लगता है।',
      keywords: ['library', 'book', 'fine', 'renew', 'due', 'पुस्तकालय'],
    },
    {
      id: 'seed-faq-hostel',
      category: 'Hostel',
      question: 'What are the hostel gate timings and outpass rules?',
      answer:
        'Hostel main gates close at 10:30 PM on weekdays. Overnight leaves require an approved outpass from the Hostel Warden through the Hostel module.',
      questionHi: 'हॉस्टल गेट का समय और आउटपास नियम क्या हैं?',
      answerHi:
        'हॉस्टल के मुख्य गेट कार्यदिवसों में रात 10:30 बजे बंद होते हैं। रात भर बाहर रहने के लिए हॉस्टल मॉड्यूल के माध्यम से वार्डन से स्वीकृत आउटपास आवश्यक है।',
      keywords: ['hostel', 'gate', 'curfew', 'outpass', 'warden', 'हॉस्टल'],
    },
    {
      id: 'seed-faq-admission',
      category: 'Admissions',
      question: 'Whom should I contact for admission or ID card corrections?',
      answer:
        'Contact the Academic Office (Block A, Ground Floor, Mon–Fri 9:30 AM to 5:00 PM) or email admissions@campusly.local for enrollment and ID card updates.',
      questionHi: 'प्रवेश या आईडी कार्ड सुधार के लिए मुझे किससे संपर्क करना चाहिए?',
      answerHi:
        'नामांकन और आईडी कार्ड अपडेट के लिए अकादमिक कार्यालय (ब्लॉक ए, ग्राउंड फ्लोर, सोम–शुक्र सुबह 9:30 से शाम 5:00 बजे तक) से संपर्क करें या admissions@campusly.local पर ईमेल करें।',
      keywords: ['admission', 'id', 'card', 'office', 'contact', 'प्रवेश'],
    },
    {
      id: 'seed-faq-counselling',
      category: 'Wellbeing',
      question: 'Are counselling sessions and anonymous feedback confidential?',
      answer:
        'Yes. Counselling bookings and session notes are strictly private, and anonymous feedback hides your identity from reviewers.',
      questionHi: 'क्या काउंसलिंग सत्र और गुमनाम फ़ीडबैक गोपनीय होते हैं?',
      answerHi:
        'हाँ। काउंसलिंग बुकिंग और सत्र नोट्स पूरी तरह निजी हैं, और गुमनाम फ़ीडबैक समीक्षकों से आपकी पहचान छिपाता है।',
      keywords: ['counselling', 'wellbeing', 'anonymous', 'feedback', 'privacy', 'helpline'],
    },
  ];

  for (const faq of seedFaqs) {
    await prisma.chatbotFaq.upsert({
      where: { id: faq.id },
      update: {},
      create: {
        ...faq,
        isActive: true,
        updatedById: admin.id,
      },
    });
  }

  // Sample chatbot conversation for student1
  const seedConv = await prisma.chatbotConversation.upsert({
    where: { id: 'seed-chatbot-conv-1' },
    update: {},
    create: {
      id: 'seed-chatbot-conv-1',
      userId: student1.id,
      title: 'Attendance & Library Policy',
    },
  });

  const existingMsgCount = await prisma.chatbotMessage.count({
    where: { conversationId: seedConv.id },
  });
  if (existingMsgCount === 0) {
    await prisma.chatbotMessage.createMany({
      data: [
        {
          conversationId: seedConv.id,
          role: 'USER',
          content: 'What is the minimum attendance requirement?',
          language: 'en',
        },
        {
          conversationId: seedConv.id,
          role: 'ASSISTANT',
          content:
            'Students must maintain at least 75% attendance in each enrolled course to be eligible for end-semester examinations.',
          language: 'en',
          sources: [
            { type: 'FAQ', label: 'Academics: What is the minimum attendance requirement?' },
          ],
          provider: 'faq-kb',
          isMock: false,
        },
      ],
    });
  }

  // =========================================================================
  // Library & Hostel Users and Seed Data
  // =========================================================================
  const librarian = await prisma.user.upsert({
    where: { email: 'librarian@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      role: Role.LIBRARIAN,
      designation: 'Chief Librarian',
      employeeId: 'EMP-LIB-001',
    },
    create: {
      email: 'librarian@campusly.local',
      name: 'Suresh Kulkarni',
      passwordHash: defaultPasswordHash,
      role: Role.LIBRARIAN,
      departmentId: cse.id,
      phone: '+91 98000 00401',
      bio: 'Manages central library catalogue, reservations, issues, and overdue fines.',
      designation: 'Chief Librarian',
      employeeId: 'EMP-LIB-001',
    },
  });

  const warden = await prisma.user.upsert({
    where: { email: 'warden@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      role: Role.WARDEN,
      designation: 'Chief Hostel Warden',
      employeeId: 'EMP-WRD-001',
    },
    create: {
      email: 'warden@campusly.local',
      name: 'Col. Arvind Menon',
      passwordHash: defaultPasswordHash,
      role: Role.WARDEN,
      departmentId: me.id,
      phone: '+91 98000 00501',
      bio: 'Supervises campus hostels, student allocations, outpasses, and mess operations.',
      designation: 'Chief Hostel Warden',
      employeeId: 'EMP-WRD-001',
    },
  });

  const bookOs = await prisma.libraryBook.upsert({
    where: { isbn: '978-1119800361' },
    update: {},
    create: {
      id: 'seed-book-os',
      title: 'Operating System Concepts',
      author: 'Abraham Silberschatz',
      isbn: '978-1119800361',
      category: 'Computer Science',
      publisher: 'Wiley',
      edition: '10th',
      totalCopies: 5,
      availableCopies: 4,
      shelfLocation: 'CS-A1-04',
    },
  });

  const bookDbms = await prisma.libraryBook.upsert({
    where: { isbn: '978-0078022159' },
    update: {},
    create: {
      id: 'seed-book-dbms',
      title: 'Database System Concepts',
      author: 'Henry F. Korth',
      isbn: '978-0078022159',
      category: 'Computer Science',
      publisher: 'McGraw-Hill',
      edition: '7th',
      totalCopies: 4,
      availableCopies: 3,
      shelfLocation: 'CS-A2-11',
    },
  });

  await prisma.libraryBook.upsert({
    where: { isbn: '978-0132126953' },
    update: {},
    create: {
      id: 'seed-book-cn',
      title: 'Computer Networks',
      author: 'Andrew S. Tanenbaum',
      isbn: '978-0132126953',
      category: 'Computer Science',
      publisher: 'Pearson',
      edition: '6th',
      totalCopies: 3,
      availableCopies: 3,
      shelfLocation: 'CS-B1-02',
    },
  });

  await prisma.libraryIssue.upsert({
    where: { id: 'seed-lib-issue-1' },
    update: {},
    create: {
      id: 'seed-lib-issue-1',
      bookId: bookOs.id,
      userId: student1.id,
      issuedById: librarian.id,
      dueDate: new Date(nowMs + 10 * 86400000),
      status: LibraryIssueStatus.ISSUED,
    },
  });

  await prisma.libraryReservation.upsert({
    where: { id: 'seed-lib-res-1' },
    update: {},
    create: {
      id: 'seed-lib-res-1',
      bookId: bookDbms.id,
      userId: student2.id,
      status: LibraryReservationStatus.PENDING,
      expiresAt: new Date(nowMs + 48 * 3600000),
    },
  });

  const nilgiriHostel = await prisma.hostel.upsert({
    where: { name: 'Nilgiri Boys Hostel' },
    update: { wardenId: warden.id },
    create: {
      id: 'seed-hostel-nilgiri',
      name: 'Nilgiri Boys Hostel',
      type: HostelType.BOYS,
      wardenId: warden.id,
      rules: 'Main gate closes at 10:30 PM. Visitors allowed in common area 9 AM – 7 PM.',
    },
  });

  const nilgiriFloor1 = await prisma.hostelFloor.upsert({
    where: { hostelId_floorNumber: { hostelId: nilgiriHostel.id, floorNumber: 1 } },
    update: {},
    create: {
      id: 'seed-hostel-floor-1',
      hostelId: nilgiriHostel.id,
      floorNumber: 1,
      name: 'First Floor',
    },
  });

  const room101 = await prisma.hostelRoom.upsert({
    where: { hostelId_roomNumber: { hostelId: nilgiriHostel.id, roomNumber: 'N-101' } },
    update: {},
    create: {
      id: 'seed-hostel-room-101',
      hostelId: nilgiriHostel.id,
      floorId: nilgiriFloor1.id,
      roomNumber: 'N-101',
      capacity: 2,
      type: 'DOUBLE',
      status: HostelRoomStatus.FULL,
    },
  });

  await prisma.hostelRoom.upsert({
    where: { hostelId_roomNumber: { hostelId: nilgiriHostel.id, roomNumber: 'N-102' } },
    update: {},
    create: {
      id: 'seed-hostel-room-102',
      hostelId: nilgiriHostel.id,
      floorId: nilgiriFloor1.id,
      roomNumber: 'N-102',
      capacity: 2,
      type: 'DOUBLE',
      status: HostelRoomStatus.AVAILABLE,
    },
  });

  const bed101A = await prisma.hostelBed.upsert({
    where: { roomId_bedNumber: { roomId: room101.id, bedNumber: 'B1' } },
    update: { isOccupied: true },
    create: { id: 'seed-bed-101-b1', roomId: room101.id, bedNumber: 'B1', isOccupied: true },
  });
  const bed101B = await prisma.hostelBed.upsert({
    where: { roomId_bedNumber: { roomId: room101.id, bedNumber: 'B2' } },
    update: { isOccupied: true },
    create: { id: 'seed-bed-101-b2', roomId: room101.id, bedNumber: 'B2', isOccupied: true },
  });

  await prisma.hostelAllocation.upsert({
    where: { id: 'seed-hostel-alloc-1' },
    update: {},
    create: {
      id: 'seed-hostel-alloc-1',
      hostelId: nilgiriHostel.id,
      roomId: room101.id,
      bedId: bed101A.id,
      studentId: student1.id,
      isActive: true,
    },
  });

  await prisma.hostelAllocation.upsert({
    where: { id: 'seed-hostel-alloc-2' },
    update: {},
    create: {
      id: 'seed-hostel-alloc-2',
      hostelId: nilgiriHostel.id,
      roomId: room101.id,
      bedId: bed101B.id,
      studentId: student3.id,
      isActive: true,
    },
  });

  await prisma.hostelMessMenu.upsert({
    where: { hostelId_dayOfWeek: { hostelId: nilgiriHostel.id, dayOfWeek: DayOfWeek.MONDAY } },
    update: {},
    create: {
      hostelId: nilgiriHostel.id,
      dayOfWeek: DayOfWeek.MONDAY,
      breakfast: 'Aloo Paratha, Curd, Tea/Coffee',
      lunch: 'Rajma Chawal, Jeera Aloo, Roti, Salad',
      snacks: 'Samosa & Masala Chai',
      dinner: 'Paneer Butter Masala, Dal Tadka, Rice, Roti',
      updatedById: warden.id,
    },
  });

  await prisma.hostelAnnouncement.upsert({
    where: { id: 'seed-hostel-ann-1' },
    update: {},
    create: {
      id: 'seed-hostel-ann-1',
      hostelId: nilgiriHostel.id,
      authorId: warden.id,
      title: 'Solar Water Heater Maintenance',
      content: 'Hot water supply in Wing A will undergo routine inspection Sunday 2 PM – 4 PM.',
    },
  });

  await prisma.hostelComplaint.upsert({
    where: { id: 'seed-hostel-cmp-1' },
    update: {},
    create: {
      id: 'seed-hostel-cmp-1',
      hostelId: nilgiriHostel.id,
      roomId: room101.id,
      studentId: student1.id,
      category: ComplaintCategory.WIFI,
      priority: ComplaintPriority.MEDIUM,
      title: 'Intermittent Wi-Fi signal in Room N-101',
      description: 'Speed drops noticeably after 9 PM near the study desk.',
      status: ComplaintStatus.IN_PROGRESS,
    },
  });

  await prisma.hostelOutpass.upsert({
    where: { id: 'seed-hostel-outpass-1' },
    update: {},
    create: {
      id: 'seed-hostel-outpass-1',
      studentId: student1.id,
      hostelId: nilgiriHostel.id,
      type: OutpassType.OVERNIGHT,
      destination: 'Home (Pune)',
      emergencyContact: '+91 98000 00999',
      fromDate: new Date(nowMs + 3 * 86400000),
      toDate: new Date(nowMs + 5 * 86400000),
      reason: 'Weekend family visit',
      status: OutpassStatus.PENDING,
    },
  });

  // Security guard demo user
  await prisma.user.upsert({
    where: { email: 'security@campusly.local' },
    update: {
      passwordHash: defaultPasswordHash,
      role: Role.SECURITY,
      designation: 'Main Gate Security Officer',
      employeeId: 'EMP-SEC-001',
    },
    create: {
      email: 'security@campusly.local',
      name: 'Rajesh Singh',
      passwordHash: defaultPasswordHash,
      role: Role.SECURITY,
      departmentId: me.id,
      phone: '+91 98000 00601',
      bio: 'Handles hostel gate QR outpass verification and entry/exit logging.',
      designation: 'Main Gate Security Officer',
      employeeId: 'EMP-SEC-001',
    },
  });

  // Set sample gender on seeded hostel residents
  await prisma.user.update({ where: { id: student1.id }, data: { gender: Gender.MALE } });
  await prisma.user.update({ where: { id: student2.id }, data: { gender: Gender.FEMALE } });
  await prisma.user.update({ where: { id: student3.id }, data: { gender: Gender.MALE } });

  // Hostel block, room metadata, and girls hostel
  await prisma.hostel.update({
    where: { id: nilgiriHostel.id },
    data: { address: 'North Residential Zone, Campus Road 2' },
  });

  const blockA = await prisma.hostelBlock.upsert({
    where: { hostelId_name: { hostelId: nilgiriHostel.id, name: 'Block A' } },
    update: {},
    create: {
      id: 'seed-hostel-block-a',
      hostelId: nilgiriHostel.id,
      name: 'Block A',
      code: 'N-A',
    },
  });

  await prisma.hostelFloor.update({
    where: { id: nilgiriFloor1.id },
    data: { blockId: blockA.id },
  });

  await prisma.hostelRoom.update({
    where: { id: room101.id },
    data: {
      blockId: blockA.id,
      amenities: ['Wi-Fi', 'Study Desk', 'Ceiling Fan', 'Wardrobe'],
      fee: 32000,
    },
  });

  const room102 = await prisma.hostelRoom.update({
    where: { id: 'seed-hostel-room-102' },
    data: {
      blockId: blockA.id,
      amenities: ['Wi-Fi', 'Balcony', 'Study Desk', 'Wardrobe'],
      fee: 35000,
    },
  });
  await prisma.hostelBed.upsert({
    where: { roomId_bedNumber: { roomId: room102.id, bedNumber: 'B1' } },
    update: {},
    create: { id: 'seed-bed-102-b1', roomId: room102.id, bedNumber: 'B1', isOccupied: false },
  });
  await prisma.hostelBed.upsert({
    where: { roomId_bedNumber: { roomId: room102.id, bedNumber: 'B2' } },
    update: {},
    create: { id: 'seed-bed-102-b2', roomId: room102.id, bedNumber: 'B2', isOccupied: false },
  });

  const aravalliHostel = await prisma.hostel.upsert({
    where: { name: 'Aravalli Girls Hostel' },
    update: { wardenId: warden.id },
    create: {
      id: 'seed-hostel-aravalli',
      name: 'Aravalli Girls Hostel',
      type: HostelType.GIRLS,
      wardenId: warden.id,
      address: 'South Residential Zone, Lake View Road',
      rules: 'Main gate closes at 10:00 PM. Overnight leave requires parent confirmation.',
    },
  });
  const aravalliFloor1 = await prisma.hostelFloor.upsert({
    where: { hostelId_floorNumber: { hostelId: aravalliHostel.id, floorNumber: 1 } },
    update: {},
    create: {
      id: 'seed-hostel-aravalli-f1',
      hostelId: aravalliHostel.id,
      floorNumber: 1,
      name: 'First Floor',
    },
  });
  const aravalliRoom = await prisma.hostelRoom.upsert({
    where: { hostelId_roomNumber: { hostelId: aravalliHostel.id, roomNumber: 'A-101' } },
    update: {},
    create: {
      id: 'seed-hostel-room-a101',
      hostelId: aravalliHostel.id,
      floorId: aravalliFloor1.id,
      roomNumber: 'A-101',
      capacity: 2,
      type: 'DOUBLE',
      amenities: ['Wi-Fi', 'Geyser', 'Study Desk'],
      fee: 34000,
      status: HostelRoomStatus.AVAILABLE,
    },
  });
  await prisma.hostelBed.upsert({
    where: { roomId_bedNumber: { roomId: aravalliRoom.id, bedNumber: 'B1' } },
    update: {},
    create: { id: 'seed-bed-a101-b1', roomId: aravalliRoom.id, bedNumber: 'B1', isOccupied: false },
  });

  await prisma.hostelApplication.upsert({
    where: { id: 'seed-hostel-app-1' },
    update: {},
    create: {
      id: 'seed-hostel-app-1',
      studentId: student2.id,
      preferredHostelId: aravalliHostel.id,
      preferredRoomType: 'DOUBLE',
      notes: 'Prefer quiet floor near study room.',
    },
  });

  // Sample approved outpass + late return outpass
  await prisma.hostelOutpass.upsert({
    where: { id: 'seed-hostel-outpass-2' },
    update: {},
    create: {
      id: 'seed-hostel-outpass-2',
      studentId: student3.id,
      hostelId: nilgiriHostel.id,
      type: OutpassType.DAY_OUTING,
      destination: 'City Mall',
      emergencyContact: '+91 98000 00888',
      fromDate: new Date(nowMs - 86400000),
      toDate: new Date(nowMs - 86400000 + 6 * 3600000),
      actualExitAt: new Date(nowMs - 86400000),
      actualEntryAt: new Date(nowMs - 86400000 + 7 * 3600000),
      isLateReturn: true,
      lateMinutes: 45,
      reason: 'Shopping & movie',
      status: OutpassStatus.APPROVED,
      reviewedById: warden.id,
      qrNonce: 'seed-nonce-outpass-2',
    },
  });

  // Complaint timeline seed
  await prisma.hostelComplaintTimeline.upsert({
    where: { id: 'seed-cmp-tl-1' },
    update: {},
    create: {
      id: 'seed-cmp-tl-1',
      complaintId: 'seed-hostel-cmp-1',
      actorId: student1.id,
      fromStatus: null,
      toStatus: ComplaintStatus.SUBMITTED,
      note: 'Complaint submitted by student',
    },
  });

  // Full weekly mess menu (Tuesday–Sunday alongside Monday)
  const extraMenus: Array<[DayOfWeek, string, string, string, string]> = [
    [
      DayOfWeek.TUESDAY,
      'Idli Sambar, Chutney',
      'Dal Makhani, Jeera Rice, Roti',
      'Poha & Tea',
      'Veg Pulao, Raita, Paneer Curry',
    ],
    [
      DayOfWeek.WEDNESDAY,
      'Poha, Banana, Milk',
      'Chole Bhature, Salad',
      'Veg Cutlet',
      'Egg/Paneer Curry, Rice, Roti',
    ],
    [
      DayOfWeek.THURSDAY,
      'Upma, Boiled Egg/Sprouts',
      'Kadhi Pakora, Rice, Roti',
      'Bhel Puri',
      'Mix Veg, Dal Fry, Chapati',
    ],
    [
      DayOfWeek.FRIDAY,
      'Dosa, Sambar, Chutney',
      'Veg Biryani, Raita',
      'Bread Pakora',
      'Malai Kofta, Naan, Rice',
    ],
    [
      DayOfWeek.SATURDAY,
      'Pav Bhaji, Tea',
      'Aloo Gobhi, Dal, Rice',
      'Cookies & Chai',
      'Chilli Paneer, Fried Rice',
    ],
    [
      DayOfWeek.SUNDAY,
      'Chole Kulche, Lassi',
      'Special Thali & Sweet',
      'Maggi & Coffee',
      'Dal Khichdi, Papad, Salad',
    ],
  ];
  for (const [dayOfWeek, breakfast, lunch, snacks, dinner] of extraMenus) {
    await prisma.hostelMessMenu.upsert({
      where: { hostelId_dayOfWeek: { hostelId: nilgiriHostel.id, dayOfWeek } },
      update: {},
      create: {
        hostelId: nilgiriHostel.id,
        dayOfWeek,
        breakfast,
        lunch,
        snacks,
        dinner,
        updatedById: warden.id,
      },
    });
  }

  const tomorrowDate = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 1),
  );
  await prisma.hostelMealSkip.upsert({
    where: {
      studentId_mealDate_mealType: {
        studentId: student1.id,
        mealDate: tomorrowDate,
        mealType: MealType.LUNCH,
      },
    },
    update: {},
    create: {
      hostelId: nilgiriHostel.id,
      studentId: student1.id,
      mealDate: tomorrowDate,
      mealType: MealType.LUNCH,
      reason: 'Department workshop off-campus',
    },
  });

  const todayDate = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()),
  );
  await prisma.hostelMealRating.upsert({
    where: {
      studentId_mealDate_mealType: {
        studentId: student1.id,
        mealDate: todayDate,
        mealType: MealType.BREAKFAST,
      },
    },
    update: {},
    create: {
      hostelId: nilgiriHostel.id,
      studentId: student1.id,
      mealDate: todayDate,
      mealType: MealType.BREAKFAST,
      rating: 4,
      comment: 'Hot and fresh parathas today.',
    },
  });

  console.log('Seeding Forum, Study Groups, and Peer Notes...');

  const moderator = await prisma.user.upsert({
    where: { email: 'moderator@campusly.local' },
    update: { passwordHash: defaultPasswordHash },
    create: {
      email: 'moderator@campusly.local',
      name: 'Campus Moderator',
      passwordHash: defaultPasswordHash,
      role: Role.MODERATOR,
      departmentId: cse.id,
      designation: 'Community Moderator',
      employeeId: 'EMP-MOD-001',
    },
  });

  // Forum seed data
  const existingForumCount = await prisma.forumQuestion.count();
  if (existingForumCount === 0) {
    const q1 = await prisma.forumQuestion.create({
      data: {
        title: 'How does B+ Tree node splitting work during concurrent inserts?',
        body: 'In DBMS indexing, when a leaf node overflows, how do we keep parent pointers consistent?\n\n```sql\nCREATE INDEX idx_student_roll ON students(roll_number);\n```',
        tags: ['dbms', 'indexing', 'b-tree'],
        courseId: cs501.id,
        departmentId: cse.id,
        authorId: student1.id,
        voteScore: 4,
        answerCount: 1,
      },
    });

    const a1 = await prisma.forumAnswer.create({
      data: {
        questionId: q1.id,
        authorId: student2.id,
        body: 'Split the leaf node in half, copy the middle key up to the parent, and use latch crabbing (lock coupling) to prevent concurrent readers from seeing partial splits.',
        voteScore: 3,
        isVerifiedByFaculty: true,
        verifiedById: teacher1.id,
        verifiedAt: new Date(),
      },
    });

    await prisma.forumQuestion.update({
      where: { id: q1.id },
      data: { acceptedAnswerId: a1.id },
    });

    await prisma.forumQuestion.create({
      data: {
        title: 'Feeling overwhelmed before midterms — how do you structure revision?',
        body: 'Looking for practical study schedules for 5-course semesters without burning out.',
        tags: ['study-tips', 'midterms', 'wellness'],
        departmentId: cse.id,
        authorId: student3.id,
        isAnonymous: true,
        voteScore: 6,
      },
    });

    await prisma.forumTagFollow.upsert({
      where: { tag_userId: { tag: 'dbms', userId: student1.id } },
      update: {},
      create: { tag: 'dbms', userId: student1.id },
    });

    await prisma.user.update({
      where: { id: student2.id },
      data: { reputationPoints: { increment: 40 } },
    });
    await prisma.reputationEvent.create({
      data: {
        userId: student2.id,
        sourceType: 'FORUM_ACCEPTED_ANSWER',
        sourceId: a1.id,
        points: 15,
        reason: 'Accepted answer on B+ Tree indexing',
      },
    });
  }

  // Study Groups seed data
  const existingSgCount = await prisma.studyGroup.count();
  if (existingSgCount === 0) {
    const sg1 = await prisma.studyGroup.create({
      data: {
        name: 'CS501 DBMS & Systems Pod',
        description:
          'Weekly problem-solving group for DBMS normalization, transactions, and query optimization.',
        topic: 'Database Management Systems',
        courseId: cs501.id,
        departmentId: cse.id,
        maxSize: 15,
        privacy: 'PUBLIC',
        meetingPreference: 'HYBRID',
        ownerId: student1.id,
        memberCount: 2,
        members: {
          create: [
            { userId: student1.id, role: 'OWNER' },
            { userId: student2.id, role: 'MEMBER' },
          ],
        },
        messages: {
          create: [
            {
              senderId: student1.id,
              content: 'Welcome everyone! Let us tackle normalization sheets before Friday.',
              isPinned: true,
              pinnedById: student1.id,
            },
          ],
        },
        resources: {
          create: [
            {
              addedById: student1.id,
              title: 'PostgreSQL Indexing Cheatsheet',
              type: 'LINK',
              url: 'https://www.postgresql.org/docs/current/indexes.html',
            },
          ],
        },
        sessions: {
          create: [
            {
              createdById: student1.id,
              title: 'ER Diagram & BCNF Walkthrough',
              description: 'Bring past midterm papers.',
              startsAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
              location: 'Library Room 204',
              isOnline: false,
            },
          ],
        },
        goals: {
          create: [
            {
              createdById: student1.id,
              title: 'Finish Unit 3 practice problems',
              isCompleted: false,
            },
            {
              createdById: student2.id,
              title: 'Review ACID isolation levels',
              isCompleted: true,
              completedById: student2.id,
              completedAt: new Date(),
            },
          ],
        },
      },
    });

    await prisma.studyGroup.create({
      data: {
        name: 'OS Kernel & Concurrency Club',
        description: 'Approval-required deep dive into scheduling, deadlocks, and virtual memory.',
        topic: 'Operating Systems',
        courseId: cs502.id,
        departmentId: cse.id,
        maxSize: 10,
        privacy: 'APPROVAL_REQUIRED',
        meetingPreference: 'ONLINE',
        ownerId: student2.id,
        memberCount: 1,
        members: { create: [{ userId: student2.id, role: 'OWNER' }] },
      },
    });
    void sg1;
  }

  // Peer Notes seed data
  const existingPnCount = await prisma.peerNote.count();
  if (existingPnCount === 0) {
    const pn1 = await prisma.peerNote.create({
      data: {
        title: 'Unit 1-3 Complete DBMS Revision Notes',
        description:
          'Concise handwritten-style summary covering ER models, relational algebra, and BCNF.',
        unitOrTopic: 'Units 1-3: Relational Model & Normalization',
        courseId: cs501.id,
        departmentId: cse.id,
        semester: 5,
        tags: ['dbms', 'normalization', 'midterm'],
        authorId: student1.id,
        externalUrl: 'https://ocw.mit.edu/courses/electrical-engineering-and-computer-science/',
        acceptedTerms: true,
        isVerified: true,
        verifiedById: teacher1.id,
        verifiedAt: new Date(),
        downloadCount: 28,
        averageRating: 5,
        ratingCount: 1,
      },
    });

    await prisma.peerNoteRating.create({
      data: {
        noteId: pn1.id,
        userId: student2.id,
        rating: 5,
        review: 'Super clear examples on lossless join decomposition!',
      },
    });

    await prisma.peerNoteBookmark.create({
      data: { noteId: pn1.id, userId: student2.id },
    });
  }

  // Peer Notes seed data end
  // ===========================================================================
  // Sports, Tournaments, Gym & Health Centre Seed Data
  // ===========================================================================
  const sportsStaff = await prisma.user.upsert({
    where: { email: 'sports.staff@campusly.local' },
    update: { role: Role.SPORTS_STAFF, isActive: true },
    create: {
      email: 'sports.staff@campusly.local',
      name: 'Coach Vikram Rao',
      passwordHash: defaultPasswordHash,
      role: Role.SPORTS_STAFF,
      designation: 'Sports Complex Manager',
      employeeId: 'EMP-SPT-001',
    },
  });

  const doctor1 = await prisma.user.upsert({
    where: { email: 'dr.sharma@campusly.local' },
    update: { role: Role.DOCTOR, isActive: true },
    create: {
      email: 'dr.sharma@campusly.local',
      name: 'Dr. Kavita Sharma',
      passwordHash: defaultPasswordHash,
      role: Role.DOCTOR,
      designation: 'Senior Campus Physician',
      employeeId: 'EMP-MED-001',
      bio: 'General Medicine & Student Healthcare.',
    },
  });

  const facilitySpecs: Array<{
    name: string;
    sportType: SportFacilityType;
    location: string;
    openTime: string;
    closeTime: string;
    slotDurationMinutes: number;
    capacityPerSlot: number;
    rules: string;
  }> = [
    {
      name: 'Badminton Court 1',
      sportType: SportFacilityType.BADMINTON,
      location: 'Indoor Sports Complex - Hall A',
      openTime: '06:00',
      closeTime: '22:00',
      slotDurationMinutes: 60,
      capacityPerSlot: 4,
      rules: 'Non-marking shoes mandatory. Bring your own shuttlecocks.',
    },
    {
      name: 'Basketball Court',
      sportType: SportFacilityType.BASKETBALL,
      location: 'North Sports Ground',
      openTime: '06:00',
      closeTime: '21:00',
      slotDurationMinutes: 60,
      capacityPerSlot: 10,
      rules: 'Proper sports footwear required. Respect slot changeovers.',
    },
    {
      name: 'Cricket Nets',
      sportType: SportFacilityType.CRICKET,
      location: 'Main Stadium Practice Zone',
      openTime: '06:00',
      closeTime: '19:00',
      slotDurationMinutes: 60,
      capacityPerSlot: 6,
      rules: 'Protective gear recommended during leather-ball sessions.',
    },
    {
      name: 'Football Ground',
      sportType: SportFacilityType.FOOTBALL,
      location: 'Main Athletics Field',
      openTime: '06:00',
      closeTime: '20:00',
      slotDurationMinutes: 90,
      capacityPerSlot: 22,
      rules: 'Studs allowed only on turf field. No metal cleats.',
    },
    {
      name: 'Table Tennis Hall',
      sportType: SportFacilityType.TABLE_TENNIS,
      location: 'Student Activity Centre - 2F',
      openTime: '08:00',
      closeTime: '22:00',
      slotDurationMinutes: 45,
      capacityPerSlot: 8,
      rules: 'Return paddles promptly after play.',
    },
    {
      name: 'Swimming Pool',
      sportType: SportFacilityType.SWIMMING,
      location: 'Aquatics Centre',
      openTime: '06:00',
      closeTime: '20:00',
      slotDurationMinutes: 60,
      capacityPerSlot: 20,
      rules: 'Swim cap and shower mandatory before entering.',
    },
    {
      name: 'Indoor Games Room',
      sportType: SportFacilityType.INDOOR_GAMES,
      location: 'Student Activity Centre - 1F',
      openTime: '09:00',
      closeTime: '22:00',
      slotDurationMinutes: 60,
      capacityPerSlot: 16,
      rules: 'Chess, carrom, and foosball available. Keep noise moderate.',
    },
  ];

  for (const spec of facilitySpecs) {
    await prisma.sportsFacility.upsert({
      where: { name: spec.name },
      update: {},
      create: { ...spec, createdById: sportsStaff.id },
    });
  }

  const equipmentSpecs = [
    { name: 'Yonex Badminton Racket', category: 'Racket', totalQuantity: 20, defaultLoanHours: 2 },
    { name: 'Spalding Basketball', category: 'Ball', totalQuantity: 10, defaultLoanHours: 2 },
    { name: 'Cricket Bat & Ball Kit', category: 'Kit', totalQuantity: 6, defaultLoanHours: 3 },
    { name: 'Adidas Match Football', category: 'Ball', totalQuantity: 8, defaultLoanHours: 2 },
    { name: 'Table Tennis Paddle Set', category: 'Racket', totalQuantity: 16, defaultLoanHours: 2 },
    { name: 'Badminton Net', category: 'Net', totalQuantity: 6, defaultLoanHours: 4 },
  ];

  for (const eq of equipmentSpecs) {
    await prisma.sportsEquipment.upsert({
      where: { name: eq.name },
      update: {},
      create: {
        ...eq,
        availableQuantity: eq.totalQuantity,
        condition: EquipmentCondition.GOOD,
      },
    });
  }

  // Sample Tournament
  if ((await prisma.tournament.count()) === 0) {
    const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const end = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    const deadline = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const tourney = await prisma.tournament.create({
      data: {
        name: 'Inter-Department Badminton Cup 2026',
        sportType: SportFacilityType.BADMINTON,
        format: TournamentFormat.KNOCKOUT,
        status: TournamentStatus.REGISTRATION_OPEN,
        description: 'Annual Campusly knockout doubles badminton championship.',
        rules: 'Best of 3 games to 21 points. Standard BWF rules apply.',
        prizes: 'Trophy + Certificates + Campus Sports Merit Points',
        venue: 'Indoor Sports Complex - Hall A',
        startDate: start,
        endDate: end,
        registrationDeadline: deadline,
        teamSizeMin: 1,
        teamSizeMax: 2,
        maxTeams: 16,
        createdById: sportsStaff.id,
      },
    });

    await prisma.tournamentTeam.create({
      data: {
        tournamentId: tourney.id,
        name: 'CSE Smashers',
        captainId: student1.id,
        registrationStatus: TeamRegistrationStatus.APPROVED,
        seed: 1,
        reviewedById: sportsStaff.id,
        reviewedAt: new Date(),
        members: { create: [{ userId: student1.id }, { userId: student2.id }] },
      },
    });

    await prisma.sportsAchievement.create({
      data: {
        userId: student1.id,
        tournamentId: tourney.id,
        sportType: SportFacilityType.BADMINTON,
        title: 'Most Promising Player',
        points: 50,
        awardedById: sportsStaff.id,
      },
    });
  }

  // Gym plans, slots, workout plan & membership
  const monthlyPlan = await prisma.gymPlan.upsert({
    where: { name: 'Monthly Fitness Pass' },
    update: {},
    create: {
      name: 'Monthly Fitness Pass',
      description: 'Full access to weights, cardio, and group slots for 30 days.',
      durationDays: 30,
      pricePaise: 50000,
      features: ['All gym equipment', '1 slot booking per day', 'Locker access'],
      createdById: admin.id,
    },
  });
  await prisma.gymPlan.upsert({
    where: { name: 'Semester Power Plan' },
    update: {},
    create: {
      name: 'Semester Power Plan',
      description: 'Best value for students covering one full semester.',
      durationDays: 180,
      pricePaise: 220000,
      features: ['All gym equipment', 'Workout tracker & trainer plans', 'Locker access'],
      createdById: admin.id,
    },
  });

  const gymSlots = [
    { name: 'Morning Batch A', startTime: '06:00', endTime: '07:30', capacity: 30 },
    { name: 'Morning Batch B', startTime: '07:30', endTime: '09:00', capacity: 30 },
    { name: 'Afternoon Batch', startTime: '14:00', endTime: '15:30', capacity: 25 },
    { name: 'Evening Batch A', startTime: '17:00', endTime: '18:30', capacity: 35 },
    { name: 'Evening Batch B', startTime: '18:30', endTime: '20:00', capacity: 35 },
  ];
  for (const gs of gymSlots) {
    await prisma.gymSlotConfig.upsert({
      where: { name: gs.name },
      update: {},
      create: gs,
    });
  }

  if ((await prisma.gymMembership.count({ where: { userId: student1.id } })) === 0) {
    const start = new Date();
    const end = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
    await prisma.gymMembership.create({
      data: {
        userId: student1.id,
        planId: monthlyPlan.id,
        status: GymMembershipStatus.ACTIVE,
        startDate: start,
        endDate: end,
        approvedById: sportsStaff.id,
        approvedAt: new Date(),
      },
    });
  }

  if ((await prisma.workoutPlan.count()) === 0) {
    await prisma.workoutPlan.create({
      data: {
        title: 'Beginner Full Body Split',
        description: '3-day foundational strength program for campus gym starters.',
        level: 'BEGINNER',
        exercises: [
          { name: 'Goblet Squat', sets: 3, reps: '12', restSeconds: 60 },
          { name: 'Push-Ups', sets: 3, reps: '10-12', restSeconds: 60 },
          { name: 'Seated Cable Row', sets: 3, reps: '12', restSeconds: 60 },
          { name: 'Plank Hold', sets: 3, reps: '45s', restSeconds: 45 },
        ],
        createdById: sportsStaff.id,
      },
    });
  }

  // Health Centre seed data
  if ((await prisma.doctorAvailability.count({ where: { doctorId: doctor1.id } })) === 0) {
    const days: DayOfWeek[] = [
      DayOfWeek.MONDAY,
      DayOfWeek.TUESDAY,
      DayOfWeek.WEDNESDAY,
      DayOfWeek.THURSDAY,
      DayOfWeek.FRIDAY,
    ];
    for (const day of days) {
      await prisma.doctorAvailability.create({
        data: {
          doctorId: doctor1.id,
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '13:00',
          slotDurationMinutes: 20,
          room: 'Room 102 - OPD',
        },
      });
    }
  }

  if ((await prisma.healthAppointment.count()) === 0) {
    const apptStart = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    apptStart.setUTCHours(10, 0, 0, 0);
    const apptEnd = new Date(apptStart.getTime() + 20 * 60 * 1000);
    await prisma.healthAppointment.create({
      data: {
        studentId: student1.id,
        doctorId: doctor1.id,
        startTime: apptStart,
        endTime: apptEnd,
        symptomCategory: SymptomCategory.GENERAL,
        reason: 'Routine seasonal check-up',
        shareHealthProfile: true,
      },
    });
  }

  await prisma.studentHealthProfile.upsert({
    where: { userId: student1.id },
    update: {},
    create: {
      userId: student1.id,
      bloodGroup: 'O+',
      allergies: 'None known',
      emergencyContactName: 'Rajesh Patel',
      emergencyContactPhone: '+91 98000 00001',
      emergencyContactRelation: 'Father',
    },
  });

  const medicines = [
    {
      name: 'Paracetamol 500mg',
      category: 'Fever & Pain',
      unit: 'tablets',
      quantity: 200,
      lowStockThreshold: 30,
    },
    {
      name: 'ORS Sachets',
      category: 'Hydration',
      unit: 'sachets',
      quantity: 12,
      lowStockThreshold: 20,
    },
    {
      name: 'Antiseptic Solution',
      category: 'First Aid',
      unit: 'bottles',
      quantity: 15,
      lowStockThreshold: 5,
    },
    {
      name: 'Bandage Rolls',
      category: 'First Aid',
      unit: 'rolls',
      quantity: 40,
      lowStockThreshold: 10,
    },
  ];
  for (const med of medicines) {
    await prisma.medicineStock.upsert({
      where: { name: med.name },
      update: {},
      create: { ...med, updatedById: doctor1.id },
    });
  }

  if ((await prisma.healthAwarenessPost.count()) === 0) {
    await prisma.healthAwarenessPost.create({
      data: {
        type: HealthAwarenessType.VACCINATION_DRIVE,
        title: 'Annual Flu Vaccination Camp',
        content:
          'Free seasonal flu shots available for all students and staff at the Campus Health Centre this Friday (10 AM - 4 PM).',
        location: 'Campus Health Centre Lobby',
        authorId: admin.id,
      },
    });
  }

  // ==========================================================================
  // Transport, Visitor & Gate Management Seed
  // ==========================================================================
  const transportManager = await prisma.user.upsert({
    where: { email: 'transport@campusly.local' },
    update: { passwordHash: defaultPasswordHash, role: Role.TRANSPORT_MANAGER },
    create: {
      email: 'transport@campusly.local',
      name: 'Vikram Mehta',
      passwordHash: defaultPasswordHash,
      role: Role.TRANSPORT_MANAGER,
      phone: '+91 98000 00801',
      designation: 'Transport Manager',
      employeeId: 'EMP-TRN-001',
    },
  });

  const busDriver = await prisma.user.upsert({
    where: { email: 'driver@campusly.local' },
    update: { passwordHash: defaultPasswordHash, role: Role.BUS_DRIVER },
    create: {
      email: 'driver@campusly.local',
      name: 'Suresh Kumar',
      passwordHash: defaultPasswordHash,
      role: Role.BUS_DRIVER,
      phone: '+91 98000 00802',
      designation: 'Senior Bus Driver',
      employeeId: 'EMP-DRV-001',
    },
  });

  const securityGuard = await prisma.user.findUnique({
    where: { email: 'security@campusly.local' },
  });

  const routeNorth = await prisma.busRoute.upsert({
    where: { code: 'R-NORTH' },
    update: {},
    create: {
      code: 'R-NORTH',
      name: 'North City Express',
      description: 'Connects North Metro, Sector 14, and Main Campus Gate.',
      stops: {
        create: [
          {
            name: 'North Metro Station',
            sequence: 1,
            latitude: 28.562,
            longitude: 77.185,
            scheduledOffsetMin: 0,
            landmark: 'Gate 2 Metro Exit',
          },
          {
            name: 'Sector 14 Market',
            sequence: 2,
            latitude: 28.554,
            longitude: 77.189,
            scheduledOffsetMin: 12,
            landmark: 'Opposite City Mall',
          },
          {
            name: 'Campus Main Gate',
            sequence: 3,
            latitude: 28.545,
            longitude: 77.1926,
            scheduledOffsetMin: 25,
            landmark: 'Security Gate 1',
          },
        ],
      },
    },
    include: { stops: { orderBy: { sequence: 'asc' } } },
  });

  const routeSouth = await prisma.busRoute.upsert({
    where: { code: 'R-SOUTH' },
    update: {},
    create: {
      code: 'R-SOUTH',
      name: 'South Campus Shuttle',
      description: 'Covers South Enclave, Tech Park, and Academic Block.',
      stops: {
        create: [
          {
            name: 'South Enclave',
            sequence: 1,
            latitude: 28.532,
            longitude: 77.198,
            scheduledOffsetMin: 0,
          },
          {
            name: 'Tech Park Chowk',
            sequence: 2,
            latitude: 28.538,
            longitude: 77.195,
            scheduledOffsetMin: 10,
          },
          {
            name: 'Campus Main Gate',
            sequence: 3,
            latitude: 28.545,
            longitude: 77.1926,
            scheduledOffsetMin: 20,
          },
        ],
      },
    },
    include: { stops: { orderBy: { sequence: 'asc' } } },
  });

  const bus1 = await prisma.bus.upsert({
    where: { numberPlate: 'DL01PC4501' },
    update: { driverId: busDriver.id },
    create: {
      numberPlate: 'DL01PC4501',
      label: 'Campus Bus 01',
      capacity: 40,
      driverId: busDriver.id,
      condition: BusCondition.GOOD,
    },
  });

  const bus2 = await prisma.bus.upsert({
    where: { numberPlate: 'DL01PC4502' },
    update: {},
    create: {
      numberPlate: 'DL01PC4502',
      label: 'Campus Bus 02',
      capacity: 35,
      condition: BusCondition.GOOD,
    },
  });

  if ((await prisma.busSchedule.count()) === 0) {
    await prisma.busSchedule.createMany({
      data: [
        {
          routeId: routeNorth.id,
          busId: bus1.id,
          dayOfWeek: DayOfWeek.MONDAY,
          shift: BusShift.MORNING,
          departureTime: '07:30',
        },
        {
          routeId: routeNorth.id,
          busId: bus1.id,
          dayOfWeek: DayOfWeek.WEDNESDAY,
          shift: BusShift.MORNING,
          departureTime: '07:30',
        },
        {
          routeId: routeSouth.id,
          busId: bus2.id,
          dayOfWeek: DayOfWeek.MONDAY,
          shift: BusShift.MORNING,
          departureTime: '08:00',
        },
      ],
    });
  }

  const firstNorthStop = routeNorth.stops[0];
  if (firstNorthStop) {
    await prisma.busRouteSubscription.upsert({
      where: { routeId_userId: { routeId: routeNorth.id, userId: student1.id } },
      update: {},
      create: {
        routeId: routeNorth.id,
        userId: student1.id,
        stopId: firstNorthStop.id,
      },
    });

    if ((await prisma.busPass.count()) === 0) {
      const now = new Date();
      const validUntil = new Date(now);
      validUntil.setMonth(validUntil.getMonth() + 6);
      await prisma.busPass.create({
        data: {
          userId: student1.id,
          routeId: routeNorth.id,
          stopId: firstNorthStop.id,
          period: BusPassPeriod.SEMESTER,
          status: BusPassStatus.APPROVED,
          validFrom: now,
          validUntil,
          tokenNonce: 'seed-bus-pass-nonce-001',
          approvedById: transportManager.id,
          approvedAt: now,
        },
      });
    }
  }

  if ((await prisma.visitorPass.count()) === 0) {
    const now = new Date();
    const winStart = new Date(now.getTime() - 60 * 60 * 1000);
    const winEnd = new Date(now.getTime() + 4 * 60 * 60 * 1000);
    await prisma.visitorPass.createMany({
      data: [
        {
          hostId: teacher1.id,
          registeredById: teacher1.id,
          isWalkIn: false,
          visitorName: 'Rohan Kulkarni',
          visitorPhone: '+919822000111',
          purpose: 'Guest Lecture Coordination',
          visitDate: now,
          windowStart: winStart,
          windowEnd: winEnd,
          peopleCount: 1,
          shortCode: 'VP-DEMO01',
          tokenNonce: 'seed-visitor-nonce-001',
          status: VisitorRequestStatus.APPROVED,
          hostApprovedById: teacher1.id,
          hostApprovedAt: now,
        },
        {
          hostId: student1.id,
          registeredById: securityGuard?.id ?? admin.id,
          isWalkIn: true,
          visitorName: 'Neha Patel',
          visitorPhone: '+919822000222',
          purpose: 'Family visit at Main Gate',
          visitDate: now,
          windowStart: winStart,
          windowEnd: winEnd,
          peopleCount: 2,
          shortCode: 'VP-WALK01',
          status: VisitorRequestStatus.PENDING_HOST,
        },
      ],
    });
  }

  await prisma.visitorBlacklist.upsert({
    where: { phone: '+919999900000' },
    update: {},
    create: {
      visitorName: 'Blocked Demo Person',
      phone: '+919999900000',
      reason: 'Repeated unauthorized campus entry attempt',
      addedById: admin.id,
    },
  });

  const lotA = await prisma.parkingLot.upsert({
    where: { code: 'LOT-A' },
    update: {},
    create: {
      code: 'LOT-A',
      name: 'Main Gate Visitor & Staff Lot',
      capacity: 120,
      locationDesc: 'Near Gate 1 Security Booth',
      latitude: 28.5455,
      longitude: 77.1928,
    },
  });

  await prisma.parkingLot.upsert({
    where: { code: 'LOT-B' },
    update: {},
    create: {
      code: 'LOT-B',
      name: 'Two-Wheeler Student Lot',
      capacity: 250,
      locationDesc: 'Adjacent to Academic Block B',
      latitude: 28.5448,
      longitude: 77.1915,
    },
  });

  const teacherVehicle = await prisma.vehicleRegistration.upsert({
    where: { numberPlate: 'DL01AB1234' },
    update: {},
    create: {
      ownerId: teacher1.id,
      vehicleType: VehicleType.CAR,
      numberPlate: 'DL01AB1234',
      makeModel: 'Honda City',
      color: 'Silver',
      stickerNumber: 'STK-2026-DEMO01',
      tokenNonce: 'seed-vehicle-nonce-001',
      status: VehicleRegistrationStatus.APPROVED,
      approvedById: securityGuard?.id ?? admin.id,
      approvedAt: new Date(),
    },
  });

  await prisma.vehicleRegistration.upsert({
    where: { numberPlate: 'DL03XY9876' },
    update: {},
    create: {
      ownerId: student1.id,
      vehicleType: VehicleType.MOTORCYCLE,
      numberPlate: 'DL03XY9876',
      makeModel: 'Royal Enfield Classic',
      color: 'Black',
      status: VehicleRegistrationStatus.PENDING,
    },
  });

  if ((await prisma.gateLog.count()) === 0) {
    await prisma.gateLog.create({
      data: {
        gateName: 'Main Gate',
        entityType: GateLogEntityType.VEHICLE,
        direction: GateDirection.ENTRY,
        subjectName: `${teacher1.name} (DL01AB1234)`,
        identifier: 'DL01AB1234',
        userId: teacher1.id,
        vehicleId: teacherVehicle.id,
        parkingLotId: lotA.id,
        loggedById: securityGuard?.id ?? admin.id,
      },
    });
  }

  void moderator;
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
