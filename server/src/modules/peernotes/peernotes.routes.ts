import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createSingleUploadMiddleware, PEER_NOTE_UPLOAD_POLICY } from '../../utils/storage.util.js';
import * as controller from './peernotes.controller.js';
import {
  createPeerNoteSchema,
  listPeerNotesQuerySchema,
  peerNoteIdParamsSchema,
  peerNoteReportIdParamsSchema,
  ratePeerNoteSchema,
  reportPeerNoteSchema,
  resolvePeerNoteReportSchema,
} from './peernotes.validation.js';

const router = Router();
const uploadPeerNoteFile = createSingleUploadMiddleware('file', PEER_NOTE_UPLOAD_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /peernotes/meta:
 *   get:
 *     tags: [PeerNotes]
 *     summary: Get departments, courses, popular tags, and upload size limit for Peer Notes
 *     responses:
 *       200:
 *         description: Peer notes metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /peernotes/leaderboard:
 *   get:
 *     tags: [PeerNotes]
 *     summary: Get top uploaders and most helpful contributors leaderboard
 *     responses:
 *       200:
 *         description: Contributor leaderboard
 */
router.get('/leaderboard', controller.leaderboard);

router.get('/reports', requireRole('TEACHER', 'MODERATOR', 'ADMIN'), controller.listReports);

router.patch(
  '/reports/:reportId',
  requireRole('TEACHER', 'MODERATOR', 'ADMIN'),
  validate({ params: peerNoteReportIdParamsSchema, body: resolvePeerNoteReportSchema }),
  controller.resolveReport,
);

/**
 * @openapi
 * /peernotes:
 *   get:
 *     tags: [PeerNotes]
 *     summary: Browse, search, filter, and sort peer-shared notes
 *     responses:
 *       200:
 *         description: Paginated peer notes list
 */
router.get('/', validate({ query: listPeerNotesQuerySchema }), controller.list);

/**
 * @openapi
 * /peernotes:
 *   post:
 *     tags: [PeerNotes]
 *     summary: Upload a new peer note with duplicate hash detection and copyright notice acceptance
 *     responses:
 *       201:
 *         description: Peer note uploaded
 */
router.post('/', uploadPeerNoteFile, validate({ body: createPeerNoteSchema }), controller.create);

router.get('/:id/file', validate({ params: peerNoteIdParamsSchema }), controller.previewFile);

router.get('/:id/download', validate({ params: peerNoteIdParamsSchema }), controller.downloadFile);

router.post(
  '/:id/rate',
  validate({ params: peerNoteIdParamsSchema, body: ratePeerNoteSchema }),
  controller.rate,
);

router.post(
  '/:id/bookmark',
  validate({ params: peerNoteIdParamsSchema }),
  controller.toggleBookmark,
);

router.patch(
  '/:id/verify',
  requireRole('TEACHER', 'MODERATOR', 'ADMIN'),
  validate({ params: peerNoteIdParamsSchema }),
  controller.verify,
);

router.delete('/:id', validate({ params: peerNoteIdParamsSchema }), controller.remove);

router.post(
  '/:id/report',
  validate({ params: peerNoteIdParamsSchema, body: reportPeerNoteSchema }),
  controller.report,
);

export default router;
