import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { MATERIAL_UPLOAD_POLICY, createSingleUploadMiddleware } from '../../utils/storage.util.js';
import * as controller from './materials.controller.js';
import {
  courseIdParamsSchema,
  createMaterialSchema,
  listMaterialsQuerySchema,
  materialIdParamsSchema,
  reorderMaterialsSchema,
  updateMaterialSchema,
} from './materials.validation.js';

const router = Router();
const uploadMaterialFile = createSingleUploadMiddleware('file', MATERIAL_UPLOAD_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /materials/course/{courseId}:
 *   get:
 *     tags: [Materials]
 *     summary: List course materials for an enrolled student or owning teacher
 *     responses:
 *       200:
 *         description: List of course materials
 */
router.get(
  '/course/:courseId',
  validate({ params: courseIdParamsSchema, query: listMaterialsQuerySchema }),
  controller.list,
);

/**
 * @openapi
 * /materials:
 *   post:
 *     tags: [Materials]
 *     summary: Create a course material (Teacher/Admin)
 *     responses:
 *       201:
 *         description: Material created
 */
router.post(
  '/',
  requireRole('TEACHER', 'ADMIN'),
  uploadMaterialFile,
  validate({ body: createMaterialSchema }),
  controller.create,
);

router.patch(
  '/course/:courseId/reorder',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: courseIdParamsSchema, body: reorderMaterialsSchema }),
  controller.reorder,
);

router.patch(
  '/:id',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: materialIdParamsSchema }),
  uploadMaterialFile,
  validate({ body: updateMaterialSchema }),
  controller.update,
);

router.delete(
  '/:id',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: materialIdParamsSchema }),
  controller.remove,
);

router.post('/:id/view', validate({ params: materialIdParamsSchema }), controller.view);

router.get('/:id/download', validate({ params: materialIdParamsSchema }), controller.download);

export default router;
