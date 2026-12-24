import { api, type ApiResponse } from '../../lib/api';

export type CanteenOrderStatus = 'PLACED' | 'PREPARING' | 'READY' | 'COLLECTED' | 'CANCELLED';
export type CanteenPaymentStatus = 'PAY_AT_COUNTER' | 'PAID' | 'REFUNDED';

export interface CanteenCategory {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface CanteenMenuItem {
  id: string;
  categoryId: string;
  category: { id: string; name: string; sortOrder: number };
  name: string;
  description: string | null;
  price: number;
  hasPhoto: boolean;
  photoUrl: string | null;
  isVeg: boolean;
  isAvailable: boolean;
  rawIsAvailable: boolean;
  dailyStockLimit: number | null;
  orderedToday: number;
  remainingStock: number | null;
}

export interface CanteenMenuResponse {
  pickupSlots: string[];
  categories: CanteenCategory[];
  items: CanteenMenuItem[];
}

export interface CanteenOrderLine {
  id: string;
  menuItemId: string;
  itemName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface CanteenOrder {
  id: string;
  orderNumber: string;
  studentId: string;
  status: CanteenOrderStatus;
  pickupSlot: string;
  pickupDate: string;
  notes: string | null;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: CanteenPaymentStatus;
  placedAt: string;
  preparingAt: string | null;
  readyAt: string | null;
  collectedAt: string | null;
  cancelledAt: string | null;
  student?: { id: string; name: string; email: string; rollNumber: string | null };
  items: CanteenOrderLine[];
}

export interface CanteenSalesSummary {
  date: string;
  totalOrders: number;
  cancelledOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  statusBreakdown: Record<CanteenOrderStatus, number>;
  topItems: Array<{
    menuItemId: string;
    itemName: string;
    quantitySold: number;
    revenue: number;
  }>;
}

export async function fetchCanteenMenu(params?: {
  search?: string;
  categoryId?: string;
  isVeg?: boolean;
}): Promise<CanteenMenuResponse> {
  const { data } = await api.get<ApiResponse<CanteenMenuResponse>>('/canteen/menu', { params });
  return data.data;
}

export async function createCanteenCategory(payload: {
  name: string;
  description?: string;
  sortOrder?: number;
}): Promise<CanteenCategory> {
  const { data } = await api.post<ApiResponse<CanteenCategory>>('/canteen/categories', payload);
  return data.data;
}

export async function deleteCanteenCategory(id: string): Promise<void> {
  await api.delete(`/canteen/categories/${id}`);
}

export async function createCanteenMenuItem(payload: {
  categoryId: string;
  name: string;
  description?: string;
  price: number;
  isVeg: boolean;
  isAvailable: boolean;
  dailyStockLimit?: number | null;
  photo?: File | null;
}): Promise<CanteenMenuItem> {
  const form = new FormData();
  form.append('categoryId', payload.categoryId);
  form.append('name', payload.name);
  if (payload.description) form.append('description', payload.description);
  form.append('price', String(payload.price));
  form.append('isVeg', String(payload.isVeg));
  form.append('isAvailable', String(payload.isAvailable));
  if (payload.dailyStockLimit !== undefined && payload.dailyStockLimit !== null) {
    form.append('dailyStockLimit', String(payload.dailyStockLimit));
  }
  if (payload.photo) form.append('photo', payload.photo);
  const { data } = await api.post<ApiResponse<CanteenMenuItem>>('/canteen/items', form);
  return data.data;
}

export async function updateCanteenMenuItem(
  id: string,
  payload: {
    categoryId?: string;
    name?: string;
    description?: string | null;
    price?: number;
    isVeg?: boolean;
    isAvailable?: boolean;
    dailyStockLimit?: number | null;
    photo?: File | null;
  },
): Promise<CanteenMenuItem> {
  const form = new FormData();
  if (payload.categoryId !== undefined) form.append('categoryId', payload.categoryId);
  if (payload.name !== undefined) form.append('name', payload.name);
  if (payload.description !== undefined) form.append('description', payload.description ?? '');
  if (payload.price !== undefined) form.append('price', String(payload.price));
  if (payload.isVeg !== undefined) form.append('isVeg', String(payload.isVeg));
  if (payload.isAvailable !== undefined) form.append('isAvailable', String(payload.isAvailable));
  if (payload.dailyStockLimit !== undefined) {
    form.append(
      'dailyStockLimit',
      payload.dailyStockLimit === null ? '' : String(payload.dailyStockLimit),
    );
  }
  if (payload.photo) form.append('photo', payload.photo);
  const { data } = await api.patch<ApiResponse<CanteenMenuItem>>(`/canteen/items/${id}`, form);
  return data.data;
}

export async function deleteCanteenMenuItem(id: string): Promise<void> {
  await api.delete(`/canteen/items/${id}`);
}

export async function placeCanteenOrder(payload: {
  pickupSlot: string;
  notes?: string;
  items: Array<{ menuItemId: string; quantity: number }>;
}): Promise<CanteenOrder> {
  const { data } = await api.post<ApiResponse<CanteenOrder>>('/canteen/orders', payload);
  return data.data;
}

export async function fetchMyCanteenOrders(): Promise<CanteenOrder[]> {
  const { data } = await api.get<ApiResponse<CanteenOrder[]>>('/canteen/orders/my');
  return data.data;
}

export async function cancelMyCanteenOrder(id: string): Promise<CanteenOrder> {
  const { data } = await api.post<ApiResponse<CanteenOrder>>(`/canteen/orders/${id}/cancel`);
  return data.data;
}

export async function reorderCanteenOrder(
  id: string,
  payload: { pickupSlot: string; notes?: string },
): Promise<CanteenOrder> {
  const { data } = await api.post<ApiResponse<CanteenOrder>>(
    `/canteen/orders/${id}/reorder`,
    payload,
  );
  return data.data;
}

export async function fetchCanteenOrderQueue(params?: {
  status?: CanteenOrderStatus;
  date?: string;
}): Promise<CanteenOrder[]> {
  const { data } = await api.get<ApiResponse<CanteenOrder[]>>('/canteen/orders/queue', {
    params,
  });
  return data.data;
}

export async function updateCanteenOrderStatus(
  id: string,
  status: CanteenOrderStatus,
): Promise<CanteenOrder> {
  const { data } = await api.patch<ApiResponse<CanteenOrder>>(`/canteen/orders/${id}/status`, {
    status,
  });
  return data.data;
}

export async function fetchCanteenSalesSummary(date?: string): Promise<CanteenSalesSummary> {
  const { data } = await api.get<ApiResponse<CanteenSalesSummary>>('/canteen/summary', {
    params: date ? { date } : undefined,
  });
  return data.data;
}
