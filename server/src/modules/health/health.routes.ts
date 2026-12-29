import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './health.controller.js';
import {
  bookAppointmentSchema,
  cancelAppointmentSchema,
  createAvailabilitySchema,
  createAwarenessSchema,
  createMedicineSchema,
  doctorSlotsQuerySchema,
  idParamSchema,
  issueCertificateSchema,
  rescheduleAppointmentSchema,
  updateHealthProfileSchema,
  updateMedicineSchema,
  upsertVisitRecordSchema,
  verifyCertificateQuerySchema,
} from './health.validation.js';

const router = Router();

// Public QR verification endpoint (returns NO diagnosis/medical content)
/**
 * @openapi
 * /health/certificates/verify:
 *   get:
 *     tags: [Health]
 *     summary: Verify a medical leave certificate by signed QR token
 *     security: []
 */
router.get(
  '/certificates/verify',
  validate({ query: verifyCertificateQuerySchema }),
  controller.verifyCertificatePublic,
);

router.get('/emergency-contacts', controller.getEmergencyContacts);

router.use(authenticate);

// Doctors & availability
router.get('/doctors', controller.listDoctors);
router.get(
  '/availability/my',
  requireRole('DOCTOR'),
  controller.listMyAvailability,
);
router.post(
  '/availability',
  requireRole('DOCTOR'),
  validate({ body: createAvailabilitySchema }),
  controller.createAvailability,
);
router.delete(
  '/availability/:id',
  requireRole('DOCTOR'),
  validate({ params: idParamSchema }),
  controller.deleteAvailability,
);
router.get(
  '/slots',
  validate({ query: doctorSlotsQuerySchema }),
  controller.getDoctorSlots,
);

// Appointments
router.post(
  '/appointments',
  validate({ body: bookAppointmentSchema }),
  controller.bookAppointment,
);
router.get('/appointments/my', controller.listMyAppointments);
router.post(
  '/appointments/:id/cancel',
  validate({ params: idParamSchema, body: cancelAppointmentSchema }),
  controller.cancelAppointment,
);
router.patch(
  '/appointments/:id/reschedule',
  validate({ params: idParamSchema, body: rescheduleAppointmentSchema }),
  controller.rescheduleAppointment,
);

// Strictly confidential visit records (treating doctor & patient only)
router.get(
  '/appointments/:id/record',
  validate({ params: idParamSchema }),
  controller.getVisitRecord,
);
router.put(
  '/appointments/:id/record',
  requireRole('DOCTOR'),
  validate({ params: idParamSchema, body: upsertVisitRecordSchema }),
  controller.upsertVisitRecord,
);

// Student health profile (consent-gated for doctor)
router.get('/profile/me', controller.getMyHealthProfile);
router.put(
  '/profile/me',
  validate({ body: updateHealthProfileSchema }),
  controller.updateMyHealthProfile,
);
router.get(
  '/appointments/:id/patient-profile',
  validate({ params: idParamSchema }),
  controller.getAppointmentProfile,
);

// Medical leave certificates
router.get('/certificates/my', controller.listMyCertificates);
router.post(
  '/certificates',
  requireRole('DOCTOR'),
  validate({ body: issueCertificateSchema }),
  controller.issueCertificate,
);
router.get(
  '/certificates/:id/pdf',
  validate({ params: idParamSchema }),
  controller.downloadCertificatePdf,
);
router.get(
  '/certificates/:id/qr',
  validate({ params: idParamSchema }),
  controller.getCertificateQr,
);

// Medicine stock (DOCTOR or ADMIN)
router.get(
  '/medicines',
  requireRole('DOCTOR', 'ADMIN'),
  controller.listMedicines,
);
router.post(
  '/medicines',
  requireRole('DOCTOR', 'ADMIN'),
  validate({ body: createMedicineSchema }),
  controller.createMedicine,
);
router.patch(
  '/medicines/:id',
  requireRole('DOCTOR', 'ADMIN'),
  validate({ params: idParamSchema, body: updateMedicineSchema }),
  controller.updateMedicine,
);

// Health awareness posts
router.get('/awareness', controller.listAwareness);
router.post(
  '/awareness',
  requireRole('ADMIN', 'DOCTOR'),
  validate({ body: createAwarenessSchema }),
  controller.createAwareness,
);

// Admin aggregated statistics (NO medical content)
router.get('/stats', requireRole('ADMIN'), controller.getStats);

export default router;
