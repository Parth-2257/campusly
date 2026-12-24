import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createSingleUploadMiddleware, NOTE_UPLOAD_POLICY } from '../../utils/storage.util.js';
import * as controller from './notes.controller.js';
import {
  createNoteSchema,
  listNotesQuerySchema,
  noteIdParamsSchema,
  rateNoteSchema,
  reportIdParamsSchema,
  reportNoteSchema,
  resolveReportSchema,
  updateNoteSchema,
} from './notes.validation.js';

const router = Router();
const uploadNoteFile = createSingleUploadMiddleware('file', NOTE_UPLOAD_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /notes/meta:
 *   get:
 *     tags: [Notes]
 *     summary: Get departments, courses, and popular tags for note filters and uploads
 *     responses:
 *       200:
 *         description: Notes metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /notes/reports:
 *   get:
 *     tags: [Notes]
 *     summary: List reported notes for moderation (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Note reports list
 */
router.get('/reports', requireRole('TEACHER', 'ADMIN'), controller.listReports);

/**
 * @openapi
 * /notes/reports/{reportId}:
 *   patch:
 *     tags: [Notes]
 *     summary: Mark a note report as reviewed or dismissed (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Report status updated
 */
router.patch(
  '/reports/:reportId',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: reportIdParamsSchema, body: resolveReportSchema }),
  controller.resolveReport,
);

/**
 * @openapi
 * /notes:
 *   get:
 *     tags: [Notes]
 *     summary: Browse, search, filter, and sort shared notes
 *     responses:
 *       200:
 *         description: Paginated notes list
 */
router.get('/', validate({ query: listNotesQuerySchema }), controller.list);

/**
 * @openapi
 * /notes:
 *   post:
 *     tags: [Notes]
 *     summary: Upload a new note (PDF, DOC/DOCX, PPT/PPTX, or image up to 15 MB)
 *     responses:
 *       201:
 *         description: Note created
 */
router.post('/', uploadNoteFile, validate({ body: createNoteSchema }), controller.create);

/**
 * @openapi
 * /notes/{id}:
 *   patch:
 *     tags: [Notes]
 *     summary: Edit note metadata (owner or Admin)
 *     responses:
 *       200:
 *         description: Note updated
 */
router.patch(
  '/:id',
  validate({ params: noteIdParamsSchema, body: updateNoteSchema }),
  controller.update,
);

/**
 * @openapi
 * /notes/{id}:
 *   delete:
 *     tags: [Notes]
 *     summary: Delete a note (owner, Teacher, or Admin)
 *     responses:
 *       200:
 *         description: Note deleted
 */
router.delete('/:id', validate({ params: noteIdParamsSchema }), controller.remove);

/**
 * @openapi
 * /notes/{id}/download:
 *   get:
 *     tags: [Notes]
 *     summary: Download a note file and increment its download count
 *     responses:
 *       200:
 *         description: Note file stream
 */
router.get('/:id/download', validate({ params: noteIdParamsSchema }), controller.download);

/**
 * @openapi
 * /notes/{id}/rate:
 *   post:
 *     tags: [Notes]
 *     summary: Rate a note from 1 to 5 (one rating per user, updatable)
 *     responses:
 *       200:
 *         description: Updated rating stats
 */
router.post(
  '/:id/rate',
  validate({ params: noteIdParamsSchema, body: rateNoteSchema }),
  controller.rate,
);

/**
 * @openapi
 * /notes/{id}/bookmark:
 *   post:
 *     tags: [Notes]
 *     summary: Toggle bookmark status for a note
 *     responses:
 *       200:
 *         description: Bookmark state toggled
 */
router.post('/:id/bookmark', validate({ params: noteIdParamsSchema }), controller.toggleBookmark);

/**
 * @openapi
 * /notes/{id}/report:
 *   post:
 *     tags: [Notes]
 *     summary: Report an inappropriate note for moderation
 *     responses:
 *       201:
 *         description: Report submitted
 */
router.post(
  '/:id/report',
  validate({ params: noteIdParamsSchema, body: reportNoteSchema }),
  controller.report,
);

export default router;
