import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as canteenService from './canteen.service.js';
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

export async function getMenu(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.getMenu(req.query as unknown as ListMenuQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getItemPhoto(req: Request, res: Response, next: NextFunction) {
  try {
    const file = await canteenService.getMenuItemPhoto(req.params.id as string);
    await sendStoredFile(res, { ...file, inline: true });
  } catch (err) {
    next(err);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.createCategory(req.body as CreateCategoryInput);
    sendSuccess(res, { statusCode: 201, message: 'Category created', data });
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.updateCategory(
      req.params.id as string,
      req.body as UpdateCategoryInput,
    );
    sendSuccess(res, { message: 'Category updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.deleteCategory(req.params.id as string);
    sendSuccess(res, { message: 'Category deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function createMenuItem(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.createMenuItem(
      req.body as CreateMenuItemInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Menu item created', data });
  } catch (err) {
    next(err);
  }
}

export async function updateMenuItem(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.updateMenuItem(
      req.params.id as string,
      req.body as UpdateMenuItemInput,
      req.file,
    );
    sendSuccess(res, { message: 'Menu item updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteMenuItem(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.deleteMenuItem(req.params.id as string);
    sendSuccess(res, { message: 'Menu item updated', data });
  } catch (err) {
    next(err);
  }
}

export async function placeOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.placeOrder(req.user!, req.body as CreateOrderInput);
    sendSuccess(res, { statusCode: 201, message: 'Order placed', data });
  } catch (err) {
    next(err);
  }
}

export async function reorder(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.reorderFromOrder(
      req.user!,
      req.params.id as string,
      req.body as ReorderInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Re-order placed', data });
  } catch (err) {
    next(err);
  }
}

export async function listMyOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.listMyOrders(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function cancelMyOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.cancelMyOrder(req.user!, req.params.id as string);
    sendSuccess(res, { message: 'Order cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function listOrderQueue(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.listOrderQueue(req.query as unknown as ListQueueQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function updateOrderStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.updateOrderStatus(
      req.user!,
      req.params.id as string,
      req.body as UpdateOrderStatusInput,
    );
    sendSuccess(res, { message: 'Order status updated', data });
  } catch (err) {
    next(err);
  }
}

export async function getDailySummary(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await canteenService.getDailySalesSummary(
      req.query as unknown as SalesSummaryQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}
