import { MentorshipRequestStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { createOrGetDirectConversation } from '../chat/chat.service.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateAlumniPostInput,
  CreateMentorshipRequestInput,
  ListAdminProfilesQuery,
  ListAlumniPostsQuery,
  ListDirectoryQuery,
  ListMyMentorshipRequestsQuery,
  RespondMentorshipRequestInput,
  UpdateAlumniPostInput,
  UpsertAlumniProfileInput,
  VerifyAlumniInput,
} from './alumni.validation.js';

const alumniProfileInclude = {
  user: {
    select: {
      id: true,
      name: true,
      role: true,
      avatarUrl: true,
      isActive: true,
    },
  },
  department: {
    select: { id: true, code: true, name: true },
  },
} satisfies Prisma.AlumniProfileInclude;

const studentSummarySelect = {
  id: true,
  name: true,
  email: true,
  rollNumber: true,
  year: true,
  semester: true,
  avatarUrl: true,
  department: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

function normalizeTags(items: string[]): string[] {
  return Array.from(new Set(items.map((s) => s.trim()).filter(Boolean)));
}

export async function assertVerifiedAlumniOrAdmin(authUser: AuthUser) {
  if (authUser.role === Role.ADMIN) return;
  if (authUser.role !== Role.ALUMNI) {
    throw new AppError('Only verified alumni or admins can perform this action', 403, 'FORBIDDEN');
  }
  const profile = await prisma.alumniProfile.findUnique({
    where: { userId: authUser.id },
    select: { isVerified: true },
  });
  if (!profile || !profile.isVerified) {
    throw new AppError(
      'Your alumni profile is pending admin verification',
      403,
      'ALUMNI_NOT_VERIFIED',
    );
  }
}

export async function getMeta(authUser: AuthUser) {
  const [departments, myProfile, verifiedProfiles] = await Promise.all([
    prisma.department.findMany({
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true },
    }),
    prisma.alumniProfile.findUnique({
      where: { userId: authUser.id },
      include: alumniProfileInclude,
    }),
    prisma.alumniProfile.findMany({
      where: { isVerified: true, user: { isActive: true } },
      select: { company: true, location: true, graduationYear: true },
    }),
  ]);

  const companies = Array.from(new Set(verifiedProfiles.map((p) => p.company))).sort((a, b) =>
    a.localeCompare(b),
  );
  const locations = Array.from(new Set(verifiedProfiles.map((p) => p.location))).sort((a, b) =>
    a.localeCompare(b),
  );
  const graduationYears = Array.from(new Set(verifiedProfiles.map((p) => p.graduationYear))).sort(
    (a, b) => b - a,
  );

  return {
    departments,
    companies,
    locations,
    graduationYears,
    myProfile,
    isAlumni: authUser.role === Role.ALUMNI,
    isVerifiedAlumni: Boolean(myProfile?.isVerified),
    isAdmin: authUser.role === Role.ADMIN,
    isStudent: authUser.role === Role.STUDENT,
  };
}

export async function getMyAlumniProfile(authUser: AuthUser) {
  if (authUser.role !== Role.ALUMNI && authUser.role !== Role.ADMIN) {
    throw new AppError('Only alumni accounts have an alumni profile', 403, 'FORBIDDEN');
  }
  return prisma.alumniProfile.findUnique({
    where: { userId: authUser.id },
    include: alumniProfileInclude,
  });
}

export async function upsertMyAlumniProfile(authUser: AuthUser, input: UpsertAlumniProfileInput) {
  if (authUser.role !== Role.ALUMNI && authUser.role !== Role.ADMIN) {
    throw new AppError('Only alumni accounts can update an alumni profile', 403, 'FORBIDDEN');
  }

  if (input.departmentId) {
    const dept = await prisma.department.findUnique({
      where: { id: input.departmentId },
      select: { id: true },
    });
    if (!dept) {
      throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
    }
  }

  const normalizedSkills = normalizeTags(input.skills);
  const existing = await prisma.alumniProfile.findUnique({
    where: { userId: authUser.id },
    select: { id: true, isVerified: true },
  });

  const saved = await prisma.alumniProfile.upsert({
    where: { userId: authUser.id },
    create: {
      userId: authUser.id,
      graduationYear: input.graduationYear,
      departmentId: input.departmentId ?? null,
      company: input.company,
      jobRole: input.jobRole,
      location: input.location,
      skills: normalizedSkills,
      bio: input.bio ?? null,
      linkedinUrl: input.linkedinUrl ?? null,
      openToMentoring: input.openToMentoring,
      isVerified: authUser.role === Role.ADMIN,
      ...(authUser.role === Role.ADMIN
        ? { verifiedById: authUser.id, verifiedAt: new Date() }
        : {}),
    },
    update: {
      graduationYear: input.graduationYear,
      departmentId: input.departmentId ?? null,
      company: input.company,
      jobRole: input.jobRole,
      location: input.location,
      skills: normalizedSkills,
      bio: input.bio ?? null,
      linkedinUrl: input.linkedinUrl ?? null,
      openToMentoring: input.openToMentoring,
    },
    include: alumniProfileInclude,
  });

  if (!existing && authUser.role === Role.ALUMNI) {
    const admins = await prisma.user.findMany({
      where: { role: Role.ADMIN, isActive: true },
      select: { id: true },
    });
    if (admins.length > 0) {
      void notify(
        admins.map((a) => a.id),
        {
          type: 'ALUMNI',
          title: 'Alumni Verification Pending',
          body: `${saved.user.name} (${saved.company}) submitted an alumni profile for verification.`,
          link: '/alumni?tab=verify',
          metadata: { alumniProfileId: saved.id },
        },
      ).catch(() => {});
    }
  }

  return saved;
}

export async function listAdminProfiles(authUser: AuthUser, query: ListAdminProfilesQuery) {
  if (authUser.role !== Role.ADMIN) {
    throw new AppError('Only admins can view alumni verification queue', 403, 'FORBIDDEN');
  }

  const where: Prisma.AlumniProfileWhereInput = {
    ...(query.verified !== undefined ? { isVerified: query.verified } : {}),
    ...(query.search
      ? {
          OR: [
            { company: { contains: query.search, mode: 'insensitive' } },
            { jobRole: { contains: query.search, mode: 'insensitive' } },
            { user: { name: { contains: query.search, mode: 'insensitive' } } },
            { user: { email: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [total, items] = await Promise.all([
    prisma.alumniProfile.count({ where }),
    prisma.alumniProfile.findMany({
      where,
      include: {
        ...alumniProfileInclude,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            avatarUrl: true,
            isActive: true,
          },
        },
      },
      orderBy: [{ isVerified: 'asc' }, { createdAt: 'desc' }],
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function verifyAlumniProfile(
  authUser: AuthUser,
  profileId: string,
  input: VerifyAlumniInput,
) {
  if (authUser.role !== Role.ADMIN) {
    throw new AppError('Only admins can verify alumni accounts', 403, 'FORBIDDEN');
  }

  const existing = await prisma.alumniProfile.findUnique({
    where: { id: profileId },
    include: alumniProfileInclude,
  });

  if (!existing) {
    throw new AppError('Alumni profile not found', 404, 'ALUMNI_PROFILE_NOT_FOUND');
  }

  const updated = await prisma.alumniProfile.update({
    where: { id: profileId },
    data: {
      isVerified: input.isVerified,
      verifiedById: input.isVerified ? authUser.id : null,
      verifiedAt: input.isVerified ? new Date() : null,
    },
    include: alumniProfileInclude,
  });

  void notify(updated.userId, {
    type: 'ALUMNI',
    title: input.isVerified ? 'Alumni Profile Verified' : 'Alumni Verification Revoked',
    body: input.isVerified
      ? 'Your alumni account is now verified and visible in the Campusly Alumni Directory.'
      : 'Your alumni profile verification status was updated by an administrator.',
    link: '/alumni',
    metadata: { alumniProfileId: updated.id },
  }).catch(() => {});

  return updated;
}

export async function listDirectory(authUser: AuthUser, query: ListDirectoryQuery) {
  const where: Prisma.AlumniProfileWhereInput = {
    isVerified: true,
    user: { isActive: true },
    ...(query.company ? { company: { contains: query.company, mode: 'insensitive' } } : {}),
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    ...(query.graduationYear ? { graduationYear: query.graduationYear } : {}),
    ...(query.location ? { location: { contains: query.location, mode: 'insensitive' } } : {}),
    ...(query.openToMentoring !== undefined ? { openToMentoring: query.openToMentoring } : {}),
    ...(query.search
      ? {
          OR: [
            { user: { name: { contains: query.search, mode: 'insensitive' } } },
            { company: { contains: query.search, mode: 'insensitive' } },
            { jobRole: { contains: query.search, mode: 'insensitive' } },
            { location: { contains: query.search, mode: 'insensitive' } },
            { bio: { contains: query.search, mode: 'insensitive' } },
            { skills: { has: query.search } },
          ],
        }
      : {}),
  };

  // Skill substring filter (case-insensitive across array) handled cleanly in Prisma or post-filter
  const allMatching = await prisma.alumniProfile.findMany({
    where,
    include: {
      ...alumniProfileInclude,
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          avatarUrl: true,
          isActive: true,
          interviewSlots: {
            where: { status: 'OPEN', startTime: { gt: new Date() } },
            select: { id: true },
          },
        },
      },
    },
    orderBy: [{ openToMentoring: 'desc' }, { graduationYear: 'desc' }, { createdAt: 'desc' }],
  });

  const skillFilter = query.skill?.toLowerCase();
  const filtered = skillFilter
    ? allMatching.filter((p) => p.skills.some((s) => s.toLowerCase().includes(skillFilter)))
    : allMatching;

  const total = filtered.length;
  const skip = (query.page - 1) * query.limit;
  const pageItems = filtered.slice(skip, skip + query.limit);

  const alumniIds = pageItems.map((p) => p.userId);
  const myRequests =
    authUser.role === Role.STUDENT && alumniIds.length > 0
      ? await prisma.mentorshipRequest.findMany({
          where: {
            studentId: authUser.id,
            alumniId: { in: alumniIds },
            status: { in: [MentorshipRequestStatus.PENDING, MentorshipRequestStatus.ACCEPTED] },
          },
          select: { id: true, alumniId: true, status: true, conversationId: true },
        })
      : [];

  const reqByAlumniId = new Map(myRequests.map((r) => [r.alumniId, r]));

  return {
    items: pageItems.map((p) => ({
      id: p.id,
      userId: p.userId,
      graduationYear: p.graduationYear,
      department: p.department,
      company: p.company,
      jobRole: p.jobRole,
      location: p.location,
      skills: p.skills,
      bio: p.bio,
      linkedinUrl: p.linkedinUrl,
      openToMentoring: p.openToMentoring,
      isVerified: p.isVerified,
      openInterviewSlotsCount: p.user.interviewSlots.length,
      user: {
        id: p.user.id,
        name: p.user.name,
        role: p.user.role,
        avatarUrl: p.user.avatarUrl,
      },
      myMentorship: reqByAlumniId.get(p.userId) ?? null,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function createMentorshipRequest(
  authUser: AuthUser,
  input: CreateMentorshipRequestInput,
) {
  if (authUser.role !== Role.STUDENT) {
    throw new AppError('Only students can send mentorship requests', 403, 'FORBIDDEN');
  }

  if (input.alumniId === authUser.id) {
    throw new AppError('You cannot send a mentorship request to yourself', 400, 'INVALID_TARGET');
  }

  const profile = await prisma.alumniProfile.findUnique({
    where: { userId: input.alumniId },
    include: { user: { select: { id: true, name: true, isActive: true } } },
  });

  if (!profile || !profile.user.isActive) {
    throw new AppError('Alumnus profile not found', 404, 'ALUMNI_NOT_FOUND');
  }
  if (!profile.isVerified) {
    throw new AppError(
      'This alumnus account has not been verified yet',
      400,
      'ALUMNI_NOT_VERIFIED',
    );
  }
  if (!profile.openToMentoring) {
    throw new AppError(
      'This alumnus is currently not accepting new mentorship requests',
      400,
      'MENTORING_DISABLED',
    );
  }

  const existingActive = await prisma.mentorshipRequest.findFirst({
    where: {
      studentId: authUser.id,
      alumniId: input.alumniId,
      status: { in: [MentorshipRequestStatus.PENDING, MentorshipRequestStatus.ACCEPTED] },
    },
    select: { id: true, status: true },
  });

  if (existingActive) {
    throw new AppError(
      existingActive.status === MentorshipRequestStatus.ACCEPTED
        ? 'You already have an active mentorship with this alumnus'
        : 'You already have a pending mentorship request with this alumnus',
      409,
      'DUPLICATE_MENTORSHIP_REQUEST',
    );
  }

  const created = await prisma.mentorshipRequest.create({
    data: {
      studentId: authUser.id,
      alumniId: input.alumniId,
      message: input.message,
      topics: normalizeTags(input.topics),
      status: MentorshipRequestStatus.PENDING,
    },
    include: {
      student: { select: studentSummarySelect },
      alumni: {
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          alumniProfile: {
            select: { company: true, jobRole: true, graduationYear: true, location: true },
          },
        },
      },
    },
  });

  void notify(input.alumniId, {
    type: 'MENTORSHIP',
    title: 'New Mentorship Request',
    body: `${created.student.name} sent you a mentorship request.`,
    link: '/alumni?tab=dashboard',
    metadata: { requestId: created.id },
  }).catch(() => {});

  return created;
}

export async function listMyMentorshipRequests(
  authUser: AuthUser,
  query: ListMyMentorshipRequestsQuery,
) {
  return prisma.mentorshipRequest.findMany({
    where: {
      studentId: authUser.id,
      ...(query.status ? { status: query.status } : {}),
    },
    include: {
      alumni: {
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          alumniProfile: {
            select: {
              company: true,
              jobRole: true,
              graduationYear: true,
              location: true,
              linkedinUrl: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getAlumniDashboard(authUser: AuthUser) {
  if (authUser.role !== Role.ALUMNI && authUser.role !== Role.ADMIN) {
    throw new AppError('Only alumni or admins can access the alumni dashboard', 403, 'FORBIDDEN');
  }

  const [myProfile, requests, myPosts] = await Promise.all([
    prisma.alumniProfile.findUnique({
      where: { userId: authUser.id },
      include: alumniProfileInclude,
    }),
    prisma.mentorshipRequest.findMany({
      where: { alumniId: authUser.id },
      include: { student: { select: studentSummarySelect } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.alumniPost.findMany({
      where: { authorId: authUser.id, isActive: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const incomingRequests = requests.filter((r) => r.status === MentorshipRequestStatus.PENDING);
  const activeMentees = requests.filter((r) => r.status === MentorshipRequestStatus.ACCEPTED);
  const pastRequests = requests.filter(
    (r) =>
      r.status === MentorshipRequestStatus.DECLINED ||
      r.status === MentorshipRequestStatus.CANCELLED,
  );

  return {
    myProfile,
    incomingRequests,
    activeMentees,
    pastRequests,
    myPosts,
    stats: {
      pendingCount: incomingRequests.length,
      activeMenteesCount: activeMentees.length,
      postsCount: myPosts.length,
    },
  };
}

export async function respondToMentorshipRequest(
  authUser: AuthUser,
  requestId: string,
  input: RespondMentorshipRequestInput,
) {
  const existing = await prisma.mentorshipRequest.findUnique({
    where: { id: requestId },
    include: {
      student: { select: { id: true, name: true } },
      alumni: { select: { id: true, name: true } },
    },
  });

  if (!existing) {
    throw new AppError('Mentorship request not found', 404, 'REQUEST_NOT_FOUND');
  }
  if (existing.alumniId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('Only the recipient alumnus can respond to this request', 403, 'FORBIDDEN');
  }
  if (existing.status !== MentorshipRequestStatus.PENDING) {
    throw new AppError(
      'This mentorship request has already been processed',
      400,
      'ALREADY_RESPONDED',
    );
  }

  const nextStatus =
    input.action === 'ACCEPT' ? MentorshipRequestStatus.ACCEPTED : MentorshipRequestStatus.DECLINED;

  let conversationId: string | null = null;
  if (nextStatus === MentorshipRequestStatus.ACCEPTED) {
    try {
      const conversation = await createOrGetDirectConversation(
        existing.alumniId,
        existing.studentId,
      );
      conversationId = conversation.id;
    } catch {
      conversationId = null;
    }
  }

  const updated = await prisma.mentorshipRequest.update({
    where: { id: requestId },
    data: {
      status: nextStatus,
      responseNote: input.responseNote ?? null,
      conversationId,
      respondedAt: new Date(),
    },
    include: {
      student: { select: studentSummarySelect },
      alumni: {
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          alumniProfile: { select: { company: true, jobRole: true } },
        },
      },
    },
  });

  void notify(existing.studentId, {
    type: 'MENTORSHIP',
    title:
      nextStatus === MentorshipRequestStatus.ACCEPTED
        ? 'Mentorship Request Accepted'
        : 'Mentorship Request Declined',
    body:
      nextStatus === MentorshipRequestStatus.ACCEPTED
        ? `${existing.alumni.name} accepted your mentorship request! You can now chat directly.`
        : `${existing.alumni.name} declined your mentorship request.`,
    link:
      nextStatus === MentorshipRequestStatus.ACCEPTED && conversationId
        ? `/chat?conversationId=${conversationId}`
        : '/alumni',
    metadata: { requestId: updated.id, conversationId },
  }).catch(() => {});

  return updated;
}

export async function cancelMentorshipRequest(authUser: AuthUser, requestId: string) {
  const existing = await prisma.mentorshipRequest.findUnique({ where: { id: requestId } });
  if (!existing) {
    throw new AppError('Mentorship request not found', 404, 'REQUEST_NOT_FOUND');
  }
  if (existing.studentId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('You can only cancel your own mentorship requests', 403, 'FORBIDDEN');
  }
  if (existing.status !== MentorshipRequestStatus.PENDING) {
    throw new AppError('Only pending requests can be cancelled', 400, 'REQUEST_NOT_CANCELLABLE');
  }

  return prisma.mentorshipRequest.update({
    where: { id: requestId },
    data: { status: MentorshipRequestStatus.CANCELLED, respondedAt: new Date() },
  });
}

export async function listAlumniPosts(query: ListAlumniPostsQuery) {
  const where: Prisma.AlumniPostWhereInput = {
    isActive: true,
    ...(query.type ? { type: query.type } : {}),
    ...(query.company ? { company: { contains: query.company, mode: 'insensitive' } } : {}),
    ...(query.tag ? { tags: { has: query.tag } } : {}),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: 'insensitive' } },
            { content: { contains: query.search, mode: 'insensitive' } },
            { company: { contains: query.search, mode: 'insensitive' } },
            { jobRole: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const [total, items] = await Promise.all([
    prisma.alumniPost.count({ where }),
    prisma.alumniPost.findMany({
      where,
      include: {
        author: {
          select: {
            id: true,
            name: true,
            role: true,
            avatarUrl: true,
            alumniProfile: {
              select: { company: true, jobRole: true, graduationYear: true, isVerified: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function createAlumniPost(authUser: AuthUser, input: CreateAlumniPostInput) {
  await assertVerifiedAlumniOrAdmin(authUser);

  const created = await prisma.alumniPost.create({
    data: {
      authorId: authUser.id,
      type: input.type,
      title: input.title,
      content: input.content,
      company: input.company ?? null,
      jobRole: input.jobRole ?? null,
      location: input.location ?? null,
      applyUrl: input.applyUrl ?? null,
      tags: normalizeTags(input.tags),
    },
    include: {
      author: {
        select: {
          id: true,
          name: true,
          role: true,
          avatarUrl: true,
          alumniProfile: {
            select: { company: true, jobRole: true, graduationYear: true, isVerified: true },
          },
        },
      },
    },
  });

  return created;
}

export async function updateAlumniPost(
  authUser: AuthUser,
  postId: string,
  input: UpdateAlumniPostInput,
) {
  const existing = await prisma.alumniPost.findUnique({ where: { id: postId } });
  if (!existing || !existing.isActive) {
    throw new AppError('Post not found', 404, 'POST_NOT_FOUND');
  }
  if (existing.authorId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('You can only edit your own alumni posts', 403, 'FORBIDDEN');
  }

  return prisma.alumniPost.update({
    where: { id: postId },
    data: {
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.company !== undefined ? { company: input.company } : {}),
      ...(input.jobRole !== undefined ? { jobRole: input.jobRole } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.applyUrl !== undefined ? { applyUrl: input.applyUrl } : {}),
      ...(input.tags !== undefined ? { tags: normalizeTags(input.tags) } : {}),
    },
    include: {
      author: {
        select: {
          id: true,
          name: true,
          role: true,
          avatarUrl: true,
          alumniProfile: {
            select: { company: true, jobRole: true, graduationYear: true, isVerified: true },
          },
        },
      },
    },
  });
}

export async function deleteAlumniPost(authUser: AuthUser, postId: string) {
  const existing = await prisma.alumniPost.findUnique({ where: { id: postId } });
  if (!existing || !existing.isActive) {
    throw new AppError('Post not found', 404, 'POST_NOT_FOUND');
  }
  if (existing.authorId !== authUser.id && authUser.role !== Role.ADMIN) {
    throw new AppError('You can only delete your own alumni posts', 403, 'FORBIDDEN');
  }

  await prisma.alumniPost.update({
    where: { id: postId },
    data: { isActive: false },
  });

  return { id: postId, deleted: true };
}
