import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CampusPlaceCategory, Role } from '@prisma/client';

const mockPrisma = {
  campusPlace: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));

const { createPlace, deletePlace, getDefaultMapConfig, updatePlace } =
  await import('./campusmap.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('campus map permissions and config', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows only ADMIN to create, edit, or delete campus places', async () => {
    await expect(
      createPlace(student, {
        name: 'Secret Spot',
        category: CampusPlaceCategory.OTHER,
        latitude: 28.545,
        longitude: 77.1926,
        isActive: true,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    await expect(updatePlace(student, 'place-1', { name: 'Hacked Name' })).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    await expect(deletePlace(student, 'place-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    mockPrisma.campusPlace.create.mockResolvedValue({
      id: 'place-1',
      name: 'Central Library',
      category: CampusPlaceCategory.LIBRARY,
      description: 'Main library',
      latitude: 28.5455,
      longitude: 77.1921,
      openingHours: '8 AM - 10 PM',
      buildingCode: 'LIB-1',
      floorInfo: null,
      contactInfo: null,
      photoUrl: null,
      photoName: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const created = await createPlace(admin, {
      name: 'Central Library',
      category: CampusPlaceCategory.LIBRARY,
      description: 'Main library',
      latitude: 28.5455,
      longitude: 77.1921,
      openingHours: '8 AM - 10 PM',
      buildingCode: 'LIB-1',
      isActive: true,
    });
    expect(created.name).toBe('Central Library');
  });

  it('reads configurable campus coordinates from env', () => {
    const prevLat = process.env.CAMPUS_MAP_DEFAULT_LAT;
    const prevLng = process.env.CAMPUS_MAP_DEFAULT_LNG;
    process.env.CAMPUS_MAP_DEFAULT_LAT = '12.9716';
    process.env.CAMPUS_MAP_DEFAULT_LNG = '77.5946';

    const config = getDefaultMapConfig();
    expect(config.center.latitude).toBeCloseTo(12.9716);
    expect(config.center.longitude).toBeCloseTo(77.5946);

    process.env.CAMPUS_MAP_DEFAULT_LAT = prevLat;
    process.env.CAMPUS_MAP_DEFAULT_LNG = prevLng;
  });
});
