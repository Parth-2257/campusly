import { api, downloadProtectedFile, type ApiResponse } from '../../lib/api';

export type SymptomCategory =
  | 'GENERAL'
  | 'FEVER_COLD'
  | 'INJURY'
  | 'STOMACH'
  | 'RESPIRATORY'
  | 'SKIN'
  | 'DENTAL'
  | 'EYE'
  | 'MENTAL_WELLBEING'
  | 'FOLLOW_UP'
  | 'OTHER';

export interface EmergencyContacts {
  ambulance: string;
  campusHealthDesk: string;
  security: string;
  hours: string;
  location: string;
}

export interface DoctorInfo {
  id: string;
  name: string;
  email: string;
  designation: string | null;
  bio: string | null;
}

export interface DoctorSlot {
  startTime: string;
  endTime: string;
  label: string;
  room: string | null;
  isAvailable: boolean;
}

export interface HealthAppointment {
  id: string;
  studentId: string;
  doctorId: string;
  startTime: string;
  endTime: string;
  symptomCategory: SymptomCategory;
  reason: string;
  status: 'BOOKED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  shareHealthProfile: boolean;
  doctor?: { id: string; name: string; designation: string | null };
  student?: { id: string; name: string; email: string; rollNumber?: string | null };
  visitRecord?: { id: string; followUpDate: string | null } | null;
}

export interface HealthVisitRecord {
  id: string;
  diagnosis: string;
  prescription: string;
  advice: string | null;
  followUpDate: string | null;
  createdAt: string;
}

export interface StudentHealthProfile {
  bloodGroup: string | null;
  allergies: string | null;
  chronicConditions: string | null;
  medications: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
}

export interface MedicalCertificate {
  id: string;
  certificateNumber: string;
  validFrom: string;
  validUntil: string;
  restDays: number;
  remarks: string;
  issuedAt: string;
  doctor?: { id: string; name: string; designation: string | null };
  student?: { id: string; name: string; rollNumber?: string | null };
}

export interface MedicineItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  lowStockThreshold: number;
  batchNumber: string | null;
  expiryDate: string | null;
  isLowStock: boolean;
}

export interface AwarenessPost {
  id: string;
  type: 'TIP' | 'VACCINATION_DRIVE' | 'HEALTH_CAMP' | 'ALERT';
  title: string;
  content: string;
  eventDate: string | null;
  location: string | null;
  createdAt: string;
}

export interface HealthStats {
  appointmentsByStatus: Array<{ status: string; count: number }>;
  appointmentsByCategory: Array<{ category: string; count: number }>;
  totalDoctors: number;
  totalCertificates: number;
  totalMedicines: number;
  lowStockCount: number;
  auditLogCount: number;
}

export async function fetchEmergencyContacts() {
  const { data } = await api.get<ApiResponse<EmergencyContacts>>('/health/emergency-contacts');
  return data.data;
}

export async function fetchDoctors() {
  const { data } = await api.get<ApiResponse<DoctorInfo[]>>('/health/doctors');
  return data.data;
}

export async function fetchDoctorSlots(doctorId: string, date: string) {
  const { data } = await api.get<ApiResponse<{ slots: DoctorSlot[] }>>('/health/slots', {
    params: { doctorId, date },
  });
  return data.data.slots;
}

export async function bookAppointment(payload: {
  doctorId: string;
  startTime: string;
  endTime: string;
  symptomCategory: SymptomCategory;
  reason: string;
  shareHealthProfile: boolean;
}) {
  const { data } = await api.post<ApiResponse<HealthAppointment>>('/health/appointments', payload);
  return data.data;
}

export async function fetchMyAppointments() {
  const { data } = await api.get<ApiResponse<HealthAppointment[]>>('/health/appointments/my');
  return data.data;
}

export async function cancelAppointment(id: string) {
  const { data } = await api.post(`/health/appointments/${id}/cancel`, {});
  return data.data;
}

export async function fetchVisitRecord(appointmentId: string) {
  const { data } = await api.get<ApiResponse<HealthVisitRecord | null>>(
    `/health/appointments/${appointmentId}/record`,
  );
  return data.data;
}

export async function saveVisitRecord(
  appointmentId: string,
  payload: { diagnosis: string; prescription: string; advice?: string; followUpDate?: string },
) {
  const { data } = await api.put<ApiResponse<HealthVisitRecord>>(
    `/health/appointments/${appointmentId}/record`,
    payload,
  );
  return data.data;
}

export async function fetchMyHealthProfile() {
  const { data } = await api.get<ApiResponse<StudentHealthProfile | null>>('/health/profile/me');
  return data.data;
}

export async function updateMyHealthProfile(payload: Partial<StudentHealthProfile>) {
  const { data } = await api.put<ApiResponse<StudentHealthProfile>>('/health/profile/me', payload);
  return data.data;
}

export async function fetchPatientProfile(appointmentId: string) {
  const { data } = await api.get<ApiResponse<StudentHealthProfile | null>>(
    `/health/appointments/${appointmentId}/patient-profile`,
  );
  return data.data;
}

export async function fetchMyCertificates() {
  const { data } = await api.get<ApiResponse<MedicalCertificate[]>>('/health/certificates/my');
  return data.data;
}

export async function issueCertificate(payload: {
  studentId: string;
  appointmentId?: string;
  validFrom: string;
  validUntil: string;
  remarks: string;
}) {
  const { data } = await api.post<ApiResponse<MedicalCertificate>>('/health/certificates', payload);
  return data.data;
}

export async function fetchCertificateQr(certId: string) {
  const { data } = await api.get<
    ApiResponse<{ certificateNumber: string; qrDataUrl: string; verifyUrl: string }>
  >(`/health/certificates/${certId}/qr`);
  return data.data;
}

export async function downloadCertificate(certId: string, num: string) {
  await downloadProtectedFile(`/health/certificates/${certId}/pdf`, `${num}.pdf`);
}

export async function verifyCertificatePublic(token: string) {
  const { data } = await api.get<
    ApiResponse<{
      valid: boolean;
      reason?: string;
      certificateNumber?: string;
      studentName?: string;
      doctorName?: string;
      validFrom?: string;
      validUntil?: string;
      restDays?: number;
    }>
  >('/health/certificates/verify', { params: { token } });
  return data.data;
}

export async function fetchMedicines() {
  const { data } = await api.get<ApiResponse<MedicineItem[]>>('/health/medicines');
  return data.data;
}

export async function createMedicine(payload: {
  name: string;
  category: string;
  unit: string;
  quantity: number;
  lowStockThreshold: number;
}) {
  const { data } = await api.post<ApiResponse<MedicineItem>>('/health/medicines', payload);
  return data.data;
}

export async function updateMedicineQty(id: string, quantity: number) {
  const { data } = await api.patch<ApiResponse<MedicineItem>>(`/health/medicines/${id}`, {
    quantity,
  });
  return data.data;
}

export async function fetchAwareness() {
  const { data } = await api.get<ApiResponse<AwarenessPost[]>>('/health/awareness');
  return data.data;
}

export async function createAwareness(payload: {
  type: 'TIP' | 'VACCINATION_DRIVE' | 'HEALTH_CAMP' | 'ALERT';
  title: string;
  content: string;
  location?: string;
}) {
  const { data } = await api.post<ApiResponse<AwarenessPost>>('/health/awareness', payload);
  return data.data;
}

export async function fetchHealthStats() {
  const { data } = await api.get<ApiResponse<HealthStats>>('/health/stats');
  return data.data;
}
