import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { CAMPUS_MAP_IMAGE_POLICY, createSingleUploadMiddleware } from '../../utils/storage.util.js';
import * as controller from './campusmap.controller.js';
import {
  createPlaceSchema,
  listPlacesQuerySchema,
  placeIdParamsSchema,
  updatePlaceSchema,
} from './campusmap.validation.js';

const router = Router();
const uploadPhoto = createSingleUploadMiddleware('photo', CAMPUS_MAP_IMAGE_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /campusmap/meta:
 *   get:
 *     tags: [CampusMap]
 *     summary: Get default campus map center, zoom, and categories
 *     responses:
 *       200:
 *         description: Map config
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /campusmap/places:
 *   get:
 *     tags: [CampusMap]
 *     summary: List and filter campus places of interest
 *     responses:
 *       200:
 *         description: Places list with map config
 */
router.get('/places', validate({ query: listPlacesQuerySchema }), controller.listPlaces);

/**
 * @openapi
 * /campusmap/places/{id}:
 *   get:
 *     tags: [CampusMap]
 *     summary: Get details for a single campus place
 *     responses:
 *       200:
 *         description: Campus place detail
 */
router.get('/places/:id', validate({ params: placeIdParamsSchema }), controller.getPlace);
router.get('/places/:id/photo', validate({ params: placeIdParamsSchema }), controller.getPhoto);

/**
 * @openapi
 * /campusmap/places:
 *   post:
 *     tags: [CampusMap]
 *     summary: Add a new campus place (Admin only)
 *     responses:
 *       201:
 *         description: Place created
 */
router.post(
  '/places',
  requireRole(Role.ADMIN),
  uploadPhoto,
  validate({ body: createPlaceSchema }),
  controller.createPlace,
);

/**
 * @openapi
 * /campusmap/places/{id}:
 *   patch:
 *     tags: [CampusMap]
 *     summary: Edit a campus place (Admin only)
 *     responses:
 *       200:
 *         description: Place updated
 */
router.patch(
  '/places/:id',
  requireRole(Role.ADMIN),
  uploadPhoto,
  validate({ params: placeIdParamsSchema, body: updatePlaceSchema }),
  controller.updatePlace,
);

/**
 * @openapi
 * /campusmap/places/{id}:
 *   delete:
 *     tags: [CampusMap]
 *     summary: Delete a campus place (Admin only)
 *     responses:
 *       200:
 *         description: Place deleted
 */
router.delete(
  '/places/:id',
  requireRole(Role.ADMIN),
  validate({ params: placeIdParamsSchema }),
  controller.deletePlace,
);

export default router;
