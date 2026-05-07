import { Request, Response } from 'express';
import pool from '../config/database';

// Типы уведомлений
export enum NotificationType {
  LIKE = 'like',
  VIEW = 'view',
  MESSAGE = 'message',
  UNLIKE = 'unlike',
  MATCH = 'match',
}

/**
 * Создать уведомление
 */
export async function createNotification(
  userId: number,
  type: NotificationType,
  fromUserId: number,
  message?: string,
) {
  try {
    await pool.query(
      `INSERT INTO notifications (user_id, type, from_user_id, message, is_read, created_at)
       VALUES ($1, $2, $3, $4, FALSE, NOW())`,
      [userId, type, fromUserId, message || null],
    );
  } catch (error) {
    console.error('Create notification error:', error);
  }
}

/**
 * @openapi
 * /api/notifications:
 *   get:
 *     summary: Get user notifications
 *     tags:
 *       - Notifications
 *     responses:
 *       200:
 *         description: List of notifications
 */
export async function getNotifications(req: Request, res: Response) {
  const userId = req.user?.id;

  console.log('getNotifications called, req.user:', req.user);
  console.log('userId:', userId);

  if (!userId) {
    console.log('Unauthorized: no userId');
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    console.log('Fetching notifications for user:', userId);
    const result = await pool.query(
      `SELECT 
        n.id,
        n.type,
        n.message,
        n.is_read,
        n.created_at,
        u.id as from_user_id,
        u.username as from_username,
        u.first_name as from_first_name,
        u.last_name as from_last_name
       FROM notifications n
       LEFT JOIN users u ON n.from_user_id = u.id
       WHERE n.user_id = $1
       ORDER BY n.created_at DESC
       LIMIT 50`,
      [userId],
    );

    console.log('Found notifications:', result.rows.length);
    res.json({
      notifications: result.rows,
    });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/notifications/unread-count:
 *   get:
 *     summary: Get count of unread notifications
 *     tags:
 *       - Notifications
 *     responses:
 *       200:
 *         description: Unread count
 */
export async function getUnreadCount(req: Request, res: Response) {
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const result = await pool.query(
      `SELECT COUNT(*) as count
       FROM notifications
       WHERE user_id = $1 AND is_read = FALSE`,
      [userId],
    );

    res.json({
      count: parseInt(result.rows[0].count),
    });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/notifications/{id}/read:
 *   put:
 *     summary: Mark notification as read
 *     tags:
 *       - Notifications
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Notification marked as read
 */
export async function markAsRead(req: Request, res: Response) {
  const userId = req.user?.id;
  const notificationId = parseInt(req.params.id as string);

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const result = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notificationId, userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.json({
      message: 'Notification marked as read',
      notification: result.rows[0],
    });
  } catch (error) {
    console.error('Mark as read error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/notifications/mark-all-read:
 *   put:
 *     summary: Mark all notifications as read
 *     tags:
 *       - Notifications
 *     responses:
 *       200:
 *         description: All notifications marked as read
 */
export async function markAllAsRead(req: Request, res: Response) {
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    await pool.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE user_id = $1 AND is_read = FALSE`,
      [userId],
    );

    res.json({
      message: 'All notifications marked as read',
    });
  } catch (error) {
    console.error('Mark all as read error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/notifications/{id}:
 *   delete:
 *     summary: Delete notification
 *     tags:
 *       - Notifications
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Notification deleted
 */
export async function deleteNotification(req: Request, res: Response) {
  const userId = req.user?.id;
  const notificationId = parseInt(req.params.id as string);

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const result = await pool.query(
      `DELETE FROM notifications
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notificationId, userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    res.json({
      message: 'Notification deleted',
    });
  } catch (error) {
    console.error('Delete notification error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
