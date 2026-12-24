import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as notificationsService from './notifications.service.js';
import type {
  ListNotificationsQuery,
  PushSubscribeInput,
  PushUnsubscribeInput,
  UpdatePreferencesInput,
} from './notifications.validation.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.query as unknown as ListNotificationsQuery;
    const data = await notificationsService.listNotifications(req.user!.id, query);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getUnreadCount(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notificationsService.getUnreadCount(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function markRead(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notificationsService.markNotificationRead(req.user!.id, req.params.id);
    sendSuccess(res, { message: 'Notification marked as read', data });
  } catch (err) {
    next(err);
  }
}

export async function markAllRead(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notificationsService.markAllNotificationsRead(req.user!.id);
    sendSuccess(res, { message: 'All notifications marked as read', data });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notificationsService.deleteNotification(req.user!.id, req.params.id);
    sendSuccess(res, { message: 'Notification deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function getPreferences(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notificationsService.getPreferences(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function updatePreferences(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as UpdatePreferencesInput;
    const data = await notificationsService.updatePreferences(req.user!.id, body);
    sendSuccess(res, { message: 'Notification preferences updated', data });
  } catch (err) {
    next(err);
  }
}

export async function getVapidKey(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = notificationsService.getVapidPublicKey();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function subscribePush(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as PushSubscribeInput;
    const data = await notificationsService.savePushSubscription(req.user!.id, body);
    sendSuccess(res, { statusCode: 201, message: 'Push subscription saved', data });
  } catch (err) {
    next(err);
  }
}

export async function unsubscribePush(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as PushUnsubscribeInput;
    const data = await notificationsService.removePushSubscription(req.user!.id, body.endpoint);
    sendSuccess(res, { message: 'Push subscription removed', data });
  } catch (err) {
    next(err);
  }
}
