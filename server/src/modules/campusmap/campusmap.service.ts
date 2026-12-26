import { CampusPlaceCategory, Prisma, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import {
  CAMPUS_MAP_IMAGE_POLICY,
  persistUploadedFile,
  removeStoredFile,
} from '../../utils/storage.util.js';
import type { AuthUser } from '../../types/express.js';
import type {
  CreatePlaceInput,
  ListPlacesQuery,
  UpdatePlaceInput,
} from './campusmap.validation.js';

export const PLACE_CATEGORIES = Object.values(CampusPlaceCategory);

export function getDefaultMapConfig() {
  const latRaw = process.env.CAMPUS_MAP_DEFAULT_LAT || process.env.CAMPUS_LAT || '28.545';
  const lngRaw = process.env.CAMPUS_MAP_DEFAULT_LNG || process.env.CAMPUS_LNG || '77.1926';
  const zoomRaw = process.env.CAMPUS_MAP_DEFAULT_ZOOM || '16';

  const lat = Number.parseFloat(latRaw);
  const lng = Number.parseFloat(lngRaw);
  const zoom = Number.parseInt(zoomRaw, 10);

  return {
    name: process.env.CAMPUS_MAP_NAME || 'Campusly Main Campus',
    center: {
      latitude: Number.isFinite(lat) ? lat : 28.545,
      longitude: Number.isFinite(lng) ? lng : 77.1926,
    },
    zoom: Number.isFinite(zoom) && zoom >= 1 && zoom <= 20 ? zoom : 16,
    categories: PLACE_CATEGORIES,
  };
}

function serializePlace<
  T extends {
    id: string;
    name: string;
    category: CampusPlaceCategory;
    description: string | null;
    latitude: number;
    longitude: number;
    openingHours: string | null;
    buildingCode: string | null;
    floorInfo: string | null;
    contactInfo: string | null;
    photoUrl: string | null;
    photoName: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
>(place: T) {
  return {
    id: place.id,
    name: place.name,
    category: place.category,
    description: place.description,
    latitude: place.latitude,
    longitude: place.longitude,
    openingHours: place.openingHours,
    buildingCode: place.buildingCode,
    floorInfo: place.floorInfo,
    contactInfo: place.contactInfo,
    hasPhoto: Boolean(place.photoUrl),
    photoName: place.photoName,
    isActive: place.isActive,
    createdAt: place.createdAt,
    updatedAt: place.updatedAt,
  };
}

export async function listPlaces(authUser: AuthUser | undefined, query: ListPlacesQuery) {
  const isAdmin = authUser?.role === Role.ADMIN;
  const where: Prisma.CampusPlaceWhereInput = {
    ...(query.category ? { category: query.category } : {}),
    ...(isAdmin && query.includeInactive ? {} : { isActive: true }),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { description: { contains: query.search, mode: 'insensitive' } },
            { buildingCode: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const rows = await prisma.campusPlace.findMany({
    where,
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });

  return {
    config: getDefaultMapConfig(),
    places: rows.map((r) => serializePlace(r)),
  };
}

export async function getPlaceById(id: string) {
  const place = await prisma.campusPlace.findUnique({ where: { id } });
  if (!place) {
    throw new AppError('Campus place not found', 404, 'PLACE_NOT_FOUND');
  }
  return serializePlace(place);
}

export async function getPlacePhoto(id: string) {
  const place = await prisma.campusPlace.findUnique({
    where: { id },
    select: { photoUrl: true, photoName: true, photoMimeType: true },
  });
  if (!place || !place.photoUrl) {
    throw new AppError('Place photo not found', 404, 'FILE_NOT_FOUND');
  }
  return {
    url: place.photoUrl,
    name: place.photoName || 'place-photo',
    mimeType: place.photoMimeType || 'image/jpeg',
  };
}

export async function createPlace(
  authUser: AuthUser,
  input: CreatePlaceInput,
  file?: Express.Multer.File,
) {
  if (authUser.role !== Role.ADMIN) {
    throw new AppError('Only admins can add campus map places.', 403, 'FORBIDDEN');
  }

  let storedPhoto: { url: string; name: string; mimeType: string; size: number } | null = null;
  if (file) {
    storedPhoto = await persistUploadedFile(file, CAMPUS_MAP_IMAGE_POLICY);
  }

  try {
    const created = await prisma.campusPlace.create({
      data: {
        name: input.name,
        category: input.category,
        description: input.description ?? null,
        latitude: input.latitude,
        longitude: input.longitude,
        openingHours: input.openingHours ?? null,
        buildingCode: input.buildingCode ?? null,
        floorInfo: input.floorInfo ?? null,
        contactInfo: input.contactInfo ?? null,
        isActive: input.isActive,
        createdById: authUser.id,
        ...(storedPhoto
          ? {
              photoUrl: storedPhoto.url,
              photoName: storedPhoto.name,
              photoMimeType: storedPhoto.mimeType,
              photoSize: storedPhoto.size,
            }
          : {}),
      },
    });
    return serializePlace(created);
  } catch (err) {
    if (storedPhoto) await removeStoredFile(storedPhoto.url);
    throw err;
  }
}

export async function updatePlace(
  authUser: AuthUser,
  id: string,
  input: UpdatePlaceInput,
  file?: Express.Multer.File,
) {
  if (authUser.role !== Role.ADMIN) {
    throw new AppError('Only admins can edit campus map places.', 403, 'FORBIDDEN');
  }

  const existing = await prisma.campusPlace.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Campus place not found', 404, 'PLACE_NOT_FOUND');
  }

  let storedPhoto: { url: string; name: string; mimeType: string; size: number } | null = null;
  if (file) {
    storedPhoto = await persistUploadedFile(file, CAMPUS_MAP_IMAGE_POLICY);
  }

  try {
    const updated = await prisma.campusPlace.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
        ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
        ...(input.openingHours !== undefined ? { openingHours: input.openingHours } : {}),
        ...(input.buildingCode !== undefined ? { buildingCode: input.buildingCode } : {}),
        ...(input.floorInfo !== undefined ? { floorInfo: input.floorInfo } : {}),
        ...(input.contactInfo !== undefined ? { contactInfo: input.contactInfo } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(storedPhoto
          ? {
              photoUrl: storedPhoto.url,
              photoName: storedPhoto.name,
              photoMimeType: storedPhoto.mimeType,
              photoSize: storedPhoto.size,
            }
          : {}),
      },
    });

    if (storedPhoto && existing.photoUrl) {
      await removeStoredFile(existing.photoUrl);
    }

    return serializePlace(updated);
  } catch (err) {
    if (storedPhoto) await removeStoredFile(storedPhoto.url);
    throw err;
  }
}

export async function deletePlace(authUser: AuthUser, id: string) {
  if (authUser.role !== Role.ADMIN) {
    throw new AppError('Only admins can delete campus map places.', 403, 'FORBIDDEN');
  }

  const existing = await prisma.campusPlace.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Campus place not found', 404, 'PLACE_NOT_FOUND');
  }

  await prisma.campusPlace.delete({ where: { id } });
  if (existing.photoUrl) {
    await removeStoredFile(existing.photoUrl);
  }
  return { id, deleted: true };
}
