import crypto from 'node:crypto';
import {
  CanteenOrderStatus,
  CanteenPaymentStatus,
  Prisma,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitCanteenStaffUpdate, emitUserNotification } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  CANTEEN_IMAGE_POLICY,
  persistUploadedFile,
  removeStoredFile,
} from '../../utils/storage.util.js';
import type {
  CreateCategoryInput,
  CreateMenuItemInput,
  CreateOrderInput,
  ListMenuQuery,
  ListQueueQuery,
  ReorderInput,
  SalesSummaryQuery,
  UpdateCategoryInput,
  UpdateMenuItemInput,
  UpdateOrderStatusInput,
} from './canteen.validation.js';

export const CANTEEN_PICKUP_SLOTS = [
  '08:30 - 08:45',
  '09:30 - 09:45',
  '10:30 - 10:45',
  '11:30 - 11:45',
  '12:00 - 12:15',
  '12:30 - 12:45',
  '13:00 - 13:15',
  '13:30 - 13:45',
  '15:30 - 15:45',
  '16:30 - 16:45',
  '17:30 - 17:45',
] as const;

export const ALLOWED_ORDER_TRANSITIONS: Record<CanteenOrderStatus, CanteenOrderStatus[]> = {
  PLACED: [CanteenOrderStatus.PREPARING, CanteenOrderStatus.CANCELLED],
  PREPARING: [CanteenOrderStatus.READY, CanteenOrderStatus.CANCELLED],
  READY: [CanteenOrderStatus.COLLECTED],
  COLLECTED: [],
  CANCELLED: [],
};

export function assertValidOrderTransition(
  current: CanteenOrderStatus,
  next: CanteenOrderStatus,
): void {
  if (current === next) return;
  const allowed = ALLOWED_ORDER_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new AppError(
      `Invalid order status transition from ${current} to ${next}`,
      400,
      'INVALID_STATUS_TRANSITION',
    );
  }
}

export function getDayWindow(dateStr?: string): { start: Date; end: Date; dateLabel: string } {
  const base = dateStr ? new Date(`${dateStr}T00:00:00.000Z`) : new Date();
  const year = dateStr ? base.getUTCFullYear() : base.getFullYear();
  const month = dateStr ? base.getUTCMonth() : base.getMonth();
  const day = dateStr ? base.getUTCDate() : base.getDate();

  const start = new Date(year, month, day, 0, 0, 0, 0);
  const end = new Date(year, month, day, 23, 59, 59, 999);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    start,
    end,
    dateLabel: `${year}-${pad(month + 1)}-${pad(day)}`,
  };
}

function roundCurrency(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function generateOrderNumber(): string {
  const code = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${code}`;
}

export async function getMenu(query: ListMenuQuery) {
  const { start, end } = getDayWindow();

  const itemWhere: Prisma.CanteenMenuItemWhereInput = {};
  if (query.categoryId) itemWhere.categoryId = query.categoryId;
  if (query.isVeg !== undefined) itemWhere.isVeg = query.isVeg;
  if (query.availableOnly) itemWhere.isAvailable = true;
  if (query.search) {
    itemWhere.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const [categories, items, orderedTodayGroups] = await Promise.all([
    prisma.canteenCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    prisma.canteenMenuItem.findMany({
      where: itemWhere,
      orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
      include: {
        category: { select: { id: true, name: true, sortOrder: true } },
      },
    }),
    prisma.canteenOrderItem.groupBy({
      by: ['menuItemId'],
      where: {
        order: {
          status: { not: CanteenOrderStatus.CANCELLED },
          placedAt: { gte: start, lte: end },
        },
      },
      _sum: { quantity: true },
    }),
  ]);

  const orderedMap = new Map<string, number>();
  for (const row of orderedTodayGroups) {
    orderedMap.set(row.menuItemId, row._sum.quantity ?? 0);
  }

  return {
    pickupSlots: [...CANTEEN_PICKUP_SLOTS],
    categories,
    items: items.map((item) => {
      const orderedToday = orderedMap.get(item.id) ?? 0;
      const remainingStock =
        item.dailyStockLimit !== null ? Math.max(0, item.dailyStockLimit - orderedToday) : null;
      return {
        id: item.id,
        categoryId: item.categoryId,
        category: item.category,
        name: item.name,
        description: item.description,
        price: item.price,
        hasPhoto: Boolean(item.photoUrl),
        photoUrl: item.photoUrl ? `/api/v1/canteen/items/${item.id}/photo` : null,
        isVeg: item.isVeg,
        isAvailable: item.isAvailable && (remainingStock === null || remainingStock > 0),
        rawIsAvailable: item.isAvailable,
        dailyStockLimit: item.dailyStockLimit,
        orderedToday,
        remainingStock,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      };
    }),
  };
}

export async function getMenuItemPhoto(itemId: string) {
  const item = await prisma.canteenMenuItem.findUnique({
    where: { id: itemId },
    select: { photoUrl: true, photoName: true, photoMimeType: true },
  });
  if (!item || !item.photoUrl) {
    throw new AppError('Menu item photo not found', 404, 'PHOTO_NOT_FOUND');
  }
  return {
    url: item.photoUrl,
    name: item.photoName ?? 'menu-item.png',
    mimeType: item.photoMimeType ?? 'image/png',
  };
}

export async function createCategory(input: CreateCategoryInput) {
  const existing = await prisma.canteenCategory.findFirst({
    where: { name: { equals: input.name, mode: 'insensitive' } },
  });
  if (existing) {
    throw new AppError('Category name already exists', 409, 'CATEGORY_EXISTS');
  }

  return prisma.canteenCategory.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      sortOrder: input.sortOrder,
    },
  });
}

export async function updateCategory(categoryId: string, input: UpdateCategoryInput) {
  const existing = await prisma.canteenCategory.findUnique({ where: { id: categoryId } });
  if (!existing) {
    throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
  }

  if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
    const dup = await prisma.canteenCategory.findFirst({
      where: { name: { equals: input.name, mode: 'insensitive' }, id: { not: categoryId } },
    });
    if (dup) throw new AppError('Category name already exists', 409, 'CATEGORY_EXISTS');
  }

  return prisma.canteenCategory.update({
    where: { id: categoryId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
}

export async function deleteCategory(categoryId: string) {
  const existing = await prisma.canteenCategory.findUnique({
    where: { id: categoryId },
    include: { _count: { select: { items: true } } },
  });
  if (!existing) {
    throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
  }
  if (existing._count.items > 0) {
    throw new AppError(
      'Cannot delete category while menu items are assigned to it',
      409,
      'CATEGORY_IN_USE',
    );
  }
  await prisma.canteenCategory.delete({ where: { id: categoryId } });
  return { id: categoryId, deleted: true };
}

export async function createMenuItem(
  input: CreateMenuItemInput,
  file?: Express.Multer.File,
) {
  const category = await prisma.canteenCategory.findUnique({
    where: { id: input.categoryId },
    select: { id: true },
  });
  if (!category) {
    throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
  }

  const stored = file ? await persistUploadedFile(file, CANTEEN_IMAGE_POLICY) : null;

  try {
    const created = await prisma.canteenMenuItem.create({
      data: {
        categoryId: input.categoryId,
        name: input.name,
        description: input.description ?? null,
        price: roundCurrency(input.price),
        isVeg: input.isVeg,
        isAvailable: input.isAvailable,
        dailyStockLimit: input.dailyStockLimit ?? null,
        photoUrl: stored?.url,
        photoName: stored?.name,
        photoMimeType: stored?.mimeType,
        photoSize: stored?.size,
      },
      include: { category: { select: { id: true, name: true, sortOrder: true } } },
    });

    return {
      ...created,
      hasPhoto: Boolean(created.photoUrl),
      photoUrl: created.photoUrl ? `/api/v1/canteen/items/${created.id}/photo` : null,
    };
  } catch (err) {
    if (stored) await removeStoredFile(stored.url);
    throw err;
  }
}

export async function updateMenuItem(
  itemId: string,
  input: UpdateMenuItemInput,
  file?: Express.Multer.File,
) {
  const existing = await prisma.canteenMenuItem.findUnique({ where: { id: itemId } });
  if (!existing) {
    throw new AppError('Menu item not found', 404, 'MENU_ITEM_NOT_FOUND');
  }

  if (input.categoryId) {
    const cat = await prisma.canteenCategory.findUnique({ where: { id: input.categoryId } });
    if (!cat) throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
  }

  const stored = file ? await persistUploadedFile(file, CANTEEN_IMAGE_POLICY) : null;
  const oldPhoto = existing.photoUrl;

  try {
    const updated = await prisma.canteenMenuItem.update({
      where: { id: itemId },
      data: {
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.price !== undefined ? { price: roundCurrency(input.price) } : {}),
        ...(input.isVeg !== undefined ? { isVeg: input.isVeg } : {}),
        ...(input.isAvailable !== undefined ? { isAvailable: input.isAvailable } : {}),
        ...(input.dailyStockLimit !== undefined ? { dailyStockLimit: input.dailyStockLimit } : {}),
        ...(stored
          ? {
              photoUrl: stored.url,
              photoName: stored.name,
              photoMimeType: stored.mimeType,
              photoSize: stored.size,
            }
          : {}),
      },
      include: { category: { select: { id: true, name: true, sortOrder: true } } },
    });

    if (stored && oldPhoto) {
      await removeStoredFile(oldPhoto);
    }

    return {
      ...updated,
      hasPhoto: Boolean(updated.photoUrl),
      photoUrl: updated.photoUrl ? `/api/v1/canteen/items/${updated.id}/photo` : null,
    };
  } catch (err) {
    if (stored) await removeStoredFile(stored.url);
    throw err;
  }
}

export async function deleteMenuItem(itemId: string) {
  const existing = await prisma.canteenMenuItem.findUnique({
    where: { id: itemId },
    include: { _count: { select: { orderItems: true } } },
  });
  if (!existing) {
    throw new AppError('Menu item not found', 404, 'MENU_ITEM_NOT_FOUND');
  }

  if (existing._count.orderItems > 0) {
    // Preserve order history integrity: mark unavailable instead of hard delete when ordered before.
    const updated = await prisma.canteenMenuItem.update({
      where: { id: itemId },
      data: { isAvailable: false },
    });
    return { id: updated.id, deleted: false, archivedUnavailable: true };
  }

  await prisma.canteenMenuItem.delete({ where: { id: itemId } });
  if (existing.photoUrl) await removeStoredFile(existing.photoUrl);
  return { id: itemId, deleted: true, archivedUnavailable: false };
}

export async function placeOrder(actor: AuthUser, input: CreateOrderInput) {
  // Aggregate duplicate menuItemIds in payload
  const qtyByItem = new Map<string, number>();
  for (const line of input.items) {
    qtyByItem.set(line.menuItemId, (qtyByItem.get(line.menuItemId) ?? 0) + line.quantity);
  }
  const itemIds = Array.from(qtyByItem.keys());
  const { start, end } = getDayWindow();

  const order = await prisma.$transaction(async (tx) => {
    const menuItems = await tx.canteenMenuItem.findMany({
      where: { id: { in: itemIds } },
    });
    const menuMap = new Map(menuItems.map((m) => [m.id, m]));

    for (const itemId of itemIds) {
      const menuItem = menuMap.get(itemId);
      if (!menuItem) {
        throw new AppError(`Menu item "${itemId}" not found`, 404, 'MENU_ITEM_NOT_FOUND');
      }
      if (!menuItem.isAvailable) {
        throw new AppError(
          `"${menuItem.name}" is currently unavailable`,
          409,
          'ITEM_UNAVAILABLE',
        );
      }
    }

    const orderedToday = await tx.canteenOrderItem.groupBy({
      by: ['menuItemId'],
      where: {
        menuItemId: { in: itemIds },
        order: {
          status: { not: CanteenOrderStatus.CANCELLED },
          placedAt: { gte: start, lte: end },
        },
      },
      _sum: { quantity: true },
    });
    const orderedMap = new Map(
      orderedToday.map((r) => [r.menuItemId, r._sum.quantity ?? 0]),
    );

    const lineRecords: Array<{
      menuItemId: string;
      itemName: string;
      unitPrice: number;
      quantity: number;
      subtotal: number;
    }> = [];

    let totalAmount = 0;

    for (const [menuItemId, quantity] of qtyByItem.entries()) {
      const menuItem = menuMap.get(menuItemId)!;
      if (menuItem.dailyStockLimit !== null) {
        const alreadyOrdered = orderedMap.get(menuItemId) ?? 0;
        const remaining = menuItem.dailyStockLimit - alreadyOrdered;
        if (quantity > remaining) {
          throw new AppError(
            `Insufficient daily stock for "${menuItem.name}". Remaining: ${Math.max(0, remaining)}`,
            409,
            'INSUFFICIENT_STOCK',
          );
        }
      }

      const subtotal = roundCurrency(menuItem.price * quantity);
      totalAmount = roundCurrency(totalAmount + subtotal);
      lineRecords.push({
        menuItemId,
        itemName: menuItem.name,
        unitPrice: menuItem.price,
        quantity,
        subtotal,
      });
    }

    return tx.canteenOrder.create({
      data: {
        orderNumber: generateOrderNumber(),
        studentId: actor.id,
        status: CanteenOrderStatus.PLACED,
        pickupSlot: input.pickupSlot,
        pickupDate: new Date(),
        notes: input.notes ?? null,
        totalAmount,
        paymentMethod: input.paymentMethod || 'PAY_AT_COUNTER',
        paymentStatus: CanteenPaymentStatus.PAY_AT_COUNTER,
        items: { create: lineRecords },
      },
      include: {
        student: { select: { id: true, name: true, email: true, rollNumber: true } },
        items: true,
      },
    });
  });

  emitCanteenStaffUpdate('canteen:order:created', order);
  return order;
}

export async function reorderFromOrder(actor: AuthUser, orderId: string, input: ReorderInput) {
  const previous = await prisma.canteenOrder.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!previous) {
    throw new AppError('Original order not found', 404, 'ORDER_NOT_FOUND');
  }
  if (previous.studentId !== actor.id) {
    throw new AppError('You can only re-order your own past orders', 403, 'FORBIDDEN');
  }

  return placeOrder(actor, {
    pickupSlot: input.pickupSlot,
    notes: input.notes,
    paymentMethod: previous.paymentMethod || 'PAY_AT_COUNTER',
    items: previous.items.map((i) => ({
      menuItemId: i.menuItemId,
      quantity: i.quantity,
    })),
  });
}

export async function listMyOrders(actor: AuthUser) {
  return prisma.canteenOrder.findMany({
    where: { studentId: actor.id },
    orderBy: { placedAt: 'desc' },
    take: 50,
    include: {
      items: true,
    },
  });
}

export async function cancelMyOrder(actor: AuthUser, orderId: string) {
  const order = await prisma.canteenOrder.findUnique({
    where: { id: orderId },
  });
  if (!order) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }
  if (order.studentId !== actor.id) {
    throw new AppError('You can only cancel your own orders', 403, 'FORBIDDEN');
  }
  if (order.status !== CanteenOrderStatus.PLACED) {
    throw new AppError(
      'Orders can only be cancelled before preparation starts',
      400,
      'CANNOT_CANCEL_ORDER',
    );
  }

  const updated = await prisma.canteenOrder.update({
    where: { id: orderId },
    data: {
      status: CanteenOrderStatus.CANCELLED,
      cancelledAt: new Date(),
      updatedById: actor.id,
    },
    include: {
      student: { select: { id: true, name: true, email: true, rollNumber: true } },
      items: true,
    },
  });

  emitCanteenStaffUpdate('canteen:order:updated', updated);
  emitUserNotification(updated.studentId, 'canteen:order:updated', updated);

  return updated;
}

export async function listOrderQueue(query: ListQueueQuery) {
  const { start, end } = getDayWindow(query.date);

  const where: Prisma.CanteenOrderWhereInput = {
    placedAt: { gte: start, lte: end },
  };
  if (query.status) {
    where.status = query.status;
  }

  return prisma.canteenOrder.findMany({
    where,
    orderBy: [{ status: 'asc' }, { placedAt: 'asc' }],
    include: {
      student: { select: { id: true, name: true, email: true, rollNumber: true } },
      items: true,
    },
  });
}

export async function updateOrderStatus(
  actor: AuthUser,
  orderId: string,
  input: UpdateOrderStatusInput,
) {
  const existing = await prisma.canteenOrder.findUnique({
    where: { id: orderId },
  });
  if (!existing) {
    throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  }

  assertValidOrderTransition(existing.status, input.status);

  const now = new Date();
  const timestamps: Prisma.CanteenOrderUpdateInput = {
    status: input.status,
    updatedBy: { connect: { id: actor.id } },
    ...(input.status === CanteenOrderStatus.PREPARING ? { preparingAt: now } : {}),
    ...(input.status === CanteenOrderStatus.READY ? { readyAt: now } : {}),
    ...(input.status === CanteenOrderStatus.COLLECTED ? { collectedAt: now } : {}),
    ...(input.status === CanteenOrderStatus.CANCELLED ? { cancelledAt: now } : {}),
    ...(input.paymentStatus !== undefined ? { paymentStatus: input.paymentStatus } : {}),
    ...(input.status === CanteenOrderStatus.COLLECTED &&
    input.paymentStatus === undefined &&
    existing.paymentStatus === CanteenPaymentStatus.PAY_AT_COUNTER
      ? { paymentStatus: CanteenPaymentStatus.PAID }
      : {}),
  };

  const updated = await prisma.canteenOrder.update({
    where: { id: orderId },
    data: timestamps,
    include: {
      student: { select: { id: true, name: true, email: true, rollNumber: true } },
      items: true,
    },
  });

  emitUserNotification(updated.studentId, 'canteen:order:updated', updated);
  emitCanteenStaffUpdate('canteen:order:updated', updated);

  return updated;
}

export async function getDailySalesSummary(query: SalesSummaryQuery) {
  const { start, end, dateLabel } = getDayWindow(query.date);

  const orders = await prisma.canteenOrder.findMany({
    where: {
      placedAt: { gte: start, lte: end },
    },
    include: {
      items: true,
    },
  });

  const statusBreakdown: Record<CanteenOrderStatus, number> = {
    PLACED: 0,
    PREPARING: 0,
    READY: 0,
    COLLECTED: 0,
    CANCELLED: 0,
  };

  let totalRevenue = 0;
  let totalOrders = 0;
  const itemTotals = new Map<
    string,
    { menuItemId: string; itemName: string; quantitySold: number; revenue: number }
  >();

  for (const order of orders) {
    statusBreakdown[order.status] += 1;
    if (order.status === CanteenOrderStatus.CANCELLED) continue;

    totalOrders += 1;
    totalRevenue = roundCurrency(totalRevenue + order.totalAmount);

    for (const line of order.items) {
      const current = itemTotals.get(line.menuItemId) ?? {
        menuItemId: line.menuItemId,
        itemName: line.itemName,
        quantitySold: 0,
        revenue: 0,
      };
      current.quantitySold += line.quantity;
      current.revenue = roundCurrency(current.revenue + line.subtotal);
      itemTotals.set(line.menuItemId, current);
    }
  }

  const topItems = Array.from(itemTotals.values())
    .sort((a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue)
    .slice(0, 10);

  return {
    date: dateLabel,
    totalOrders,
    cancelledOrders: statusBreakdown.CANCELLED,
    totalRevenue,
    averageOrderValue: totalOrders > 0 ? roundCurrency(totalRevenue / totalOrders) : 0,
    statusBreakdown,
    topItems,
  };
}
