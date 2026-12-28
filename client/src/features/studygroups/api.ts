import { api, downloadProtectedFile } from '../../lib/api';

export interface StudyGroupSummary {
  id: string;
  name: string;
  description: string;
  topic: string;
  maxSize: number;
  memberCount: number;
  privacy: 'PUBLIC' | 'APPROVAL_REQUIRED' | 'INVITE_ONLY';
  meetingPreference: 'ONLINE' | 'ON_CAMPUS' | 'HYBRID';
  inviteCode: string | null;
  hasOpenSpots: boolean;
  myRole: 'OWNER' | 'ADMIN' | 'MEMBER' | null;
  myJoinStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  course: { id: string; code: string; name: string } | null;
  department: { id: string; code: string; name: string } | null;
  owner: { id: string; name: string; role: string };
}

export interface StudyGroupDetail extends StudyGroupSummary {
  myIsMuted?: boolean;
  members: Array<{
    id: string;
    userId: string;
    role: 'OWNER' | 'ADMIN' | 'MEMBER';
    isMuted: boolean;
    user: { id: string; name: string; role: string; reputationPoints: number };
  }>;
  messages: Array<{
    id: string;
    content: string;
    isPinned: boolean;
    attachmentUrl: string | null;
    attachmentName: string | null;
    createdAt: string;
    sender: { id: string; name: string; role: string };
  }>;
  pinnedMessages: Array<{
    id: string;
    content: string;
    sender: { id: string; name: string };
  }>;
  resources: Array<{
    id: string;
    title: string;
    type: 'FILE' | 'LINK';
    url: string | null;
    fileName: string | null;
    createdAt: string;
    addedBy: { id: string; name: string };
  }>;
  sessions: Array<{
    id: string;
    title: string;
    description: string | null;
    startsAt: string;
    endsAt: string | null;
    location: string;
    isOnline: boolean;
    rsvps: Array<{
      userId: string;
      status: 'GOING' | 'MAYBE' | 'NOT_GOING';
      user: { id: string; name: string };
    }>;
  }>;
  goals: Array<{
    id: string;
    title: string;
    isCompleted: boolean;
    createdBy: { id: string; name: string };
    completedBy: { id: string; name: string } | null;
  }>;
  joinRequests: Array<{
    id: string;
    message: string | null;
    createdAt: string;
    user: { id: string; name: string; email: string; department: { code: string } | null };
  }>;
  weeklySummary: {
    messagesThisWeek: number;
    sessionsThisWeek: number;
    goalsCompletedThisWeek: number;
    resourcesAddedThisWeek: number;
  } | null;
}

export async function fetchStudyGroupsMeta() {
  const { data } = await api.get<{
    data: {
      departments: Array<{ id: string; code: string; name: string }>;
      courses: Array<{
        id: string;
        code: string;
        name: string;
        departmentId: string;
        semester: number;
      }>;
    };
  }>('/studygroups/meta');
  return data.data;
}

export async function fetchStudyGroups(params: {
  q?: string;
  courseId?: string;
  departmentId?: string;
  topic?: string;
  openOnly?: boolean;
  myGroupsOnly?: boolean;
}) {
  const { data } = await api.get<{ data: { items: StudyGroupSummary[] } }>('/studygroups', {
    params,
  });
  return data.data;
}

export async function fetchStudyGroupSuggestions() {
  const { data } = await api.get<{
    data: {
      groups: StudyGroupSummary[];
      partners: Array<{
        id: string;
        name: string;
        semester: number | null;
        reputationPoints: number;
        department: { code: string; name: string } | null;
      }>;
    };
  }>('/studygroups/suggestions');
  return data.data;
}

export async function fetchStudyGroupDetail(id: string): Promise<StudyGroupDetail> {
  const { data } = await api.get<{ data: StudyGroupDetail }>(`/studygroups/${id}`);
  return data.data;
}

export async function createStudyGroup(payload: {
  name: string;
  description: string;
  topic: string;
  courseId?: string;
  departmentId?: string;
  maxSize: number;
  privacy: 'PUBLIC' | 'APPROVAL_REQUIRED' | 'INVITE_ONLY';
  meetingPreference: 'ONLINE' | 'ON_CAMPUS' | 'HYBRID';
}) {
  const { data } = await api.post<{ data: StudyGroupSummary }>('/studygroups', payload);
  return data.data;
}

export async function joinStudyGroup(id: string, inviteCode?: string) {
  const { data } = await api.post(`/studygroups/${id}/join`, inviteCode ? { inviteCode } : {});
  return data.data;
}

export async function requestStudyGroupJoin(id: string, message?: string) {
  const { data } = await api.post(`/studygroups/${id}/request`, { message });
  return data.data;
}

export async function reviewStudyGroupRequest(
  groupId: string,
  requestId: string,
  action: 'APPROVE' | 'REJECT',
) {
  const { data } = await api.patch(`/studygroups/${groupId}/requests/${requestId}`, { action });
  return data.data;
}

export async function leaveStudyGroup(id: string) {
  const { data } = await api.post(`/studygroups/${id}/leave`);
  return data.data;
}

export async function removeStudyGroupMember(groupId: string, userId: string) {
  const { data } = await api.delete(`/studygroups/${groupId}/members/${userId}`);
  return data.data;
}

export async function muteStudyGroupMember(groupId: string, userId: string, isMuted: boolean) {
  const { data } = await api.patch(`/studygroups/${groupId}/members/${userId}`, {
    isMuted,
    muteHours: 24,
  });
  return data.data;
}

export async function sendStudyGroupMessage(groupId: string, content: string) {
  const { data } = await api.post(`/studygroups/${groupId}/messages`, { content });
  return data.data;
}

export async function togglePinStudyGroupMessage(groupId: string, messageId: string) {
  const { data } = await api.patch(`/studygroups/${groupId}/messages/${messageId}/pin`);
  return data.data;
}

export async function addStudyGroupResource(groupId: string, formData: FormData) {
  const { data } = await api.post(`/studygroups/${groupId}/resources`, formData);
  return data.data;
}

export async function downloadGroupResource(groupId: string, resourceId: string, name: string) {
  await downloadProtectedFile(`/studygroups/${groupId}/resources/${resourceId}/download`, name);
}

export async function createStudyGroupSession(
  groupId: string,
  payload: {
    title: string;
    description?: string;
    startsAt: string;
    location: string;
    isOnline: boolean;
  },
) {
  const { data } = await api.post(`/studygroups/${groupId}/sessions`, payload);
  return data.data;
}

export async function rsvpStudyGroupSession(
  groupId: string,
  sessionId: string,
  status: 'GOING' | 'MAYBE' | 'NOT_GOING',
) {
  const { data } = await api.post(`/studygroups/${groupId}/sessions/${sessionId}/rsvp`, {
    status,
  });
  return data.data;
}

export async function downloadSessionIcs(groupId: string, sessionId: string) {
  await downloadProtectedFile(
    `/studygroups/${groupId}/sessions/${sessionId}/ics`,
    `study-session-${sessionId}.ics`,
  );
}

export async function addStudyGroupGoal(groupId: string, title: string) {
  const { data } = await api.post(`/studygroups/${groupId}/goals`, { title });
  return data.data;
}

export async function toggleStudyGroupGoal(groupId: string, goalId: string) {
  const { data } = await api.patch(`/studygroups/${groupId}/goals/${goalId}/toggle`);
  return data.data;
}

export async function reportStudyGroup(groupId: string, reason: string, messageId?: string) {
  const { data } = await api.post(`/studygroups/${groupId}/report`, { reason, messageId });
  return data.data;
}

export async function disbandStudyGroup(groupId: string) {
  const { data } = await api.delete(`/studygroups/${groupId}`);
  return data.data;
}
