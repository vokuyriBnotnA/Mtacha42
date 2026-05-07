import { Request, Response } from 'express';
import pool from '../config/database';
import profiles from '../routes/profiles';
import {
  createNotification,
  NotificationType,
} from './notificationController';

/**
 * @openapi
 * /api/messages:
 *   post:
 *     summary: Send a message
 *     description: Отправить сообщение в чат.
 *     tags:
 *       - Messages
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               chatId:
 *                 type: integer
 *                 example: 1
 *               senderId:
 *                 type: integer
 *                 example: 2
 *               message:
 *                 type: string
 *                 example: "Привет!"
 *     responses:
 *       200:
 *         description: Message sent
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 messageId:
 *                   type: integer
 *                 created_at:
 *                   type: string
 *                   format: date-time
 *                 message:
 *                   type: string
 *                   example: "Привет!"
 *       400:
 *         description: Invalid input
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 */
export async function sendMessage(req: Request, res: Response) {
  const { chatId, senderId, message } = req.body;
  if (!chatId || !senderId || !message) {
    return res
      .status(400)
      .json({ error: 'chatId, senderId и message обязательны' });
  }
  try {
    // Получить участников чата и определить получателя
    const chatInfo = await pool.query(
      `SELECT matches.user1_id, matches.user2_id
       FROM chats
       JOIN matches ON chats.match_id = matches.id
       WHERE chats.id = $1`,
      [chatId],
    );

    if (chatInfo.rows.length === 0) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    const { user1_id, user2_id } = chatInfo.rows[0];
    const recipientId = user1_id === senderId ? user2_id : user1_id;

    // Проверка блокировки в обе стороны
    const blockCheck = await pool.query(
      `SELECT blocker_id, blocked_id FROM blocks 
       WHERE (blocker_id = $1 AND blocked_id = $2)
          OR (blocker_id = $2 AND blocked_id = $1)`
      , [senderId, recipientId]);

    if (blockCheck.rows.length > 0) {
      return res.status(403).json({ error: 'Messaging is blocked for this chat' });
    }

    // Messaging allowed only when both users currently like each other
    const mutualLike = await pool.query(
      `SELECT COUNT(*) AS cnt FROM likes 
       WHERE (liker_id = $1 AND liked_id = $2)
          OR (liker_id = $2 AND liked_id = $1)`,
      [senderId, recipientId],
    );

    if (parseInt(mutualLike.rows[0].cnt, 10) < 2) {
      return res.status(403).json({ error: 'Messaging available only for mutual likes. Send a like to continue.' });
    }

    const result = await pool.query(
      `INSERT INTO messages (chat_id, sender_id, message, created_at)
       VALUES ($1, $2, $3, NOW()) RETURNING id, created_at`,
      [chatId, senderId, message],
    );

    // Создать уведомление о новом сообщении
    await createNotification(
      recipientId,
      NotificationType.MESSAGE,
      senderId,
      message.substring(0, 100), // Первые 100 символов сообщения
    );

    res.json({
      messageId: result.rows[0].id,
      created_at: result.rows[0].created_at,
      message,
    });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
/**
 * @openapi
 * /api/{userId}/messages/{chatId}:
 *   get:
 *     summary: Get chat messages
 *     description: Получить сообщения чата по chatId (сортировка по времени, новые вверху).
 *     tags:
 *       - Messages
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID пользователя
 *       - in: path
 *         name: chatId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID чата
 *     responses:
 *       200:
 *         description: Список сообщений
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 messages:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: integer
 *                       sender_id:
 *                         type: integer
 *                       message:
 *                         type: string
 *                       created_at:
 *                         type: string
 *                         format: date-time
 *       400:
 *         description: Invalid input
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 */
export async function getMessages(req: Request, res: Response) {
  const chatId = Number(req.params.chatId);
  if (!chatId) {
    return res.status(400).json({ error: 'chatId обязателен' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT id, sender_id, message, created_at
       FROM messages
       WHERE chat_id = $1
       ORDER BY created_at DESC`,
      [chatId],
    );
    res.json({ messages: rows });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/{userId}/chats:
 *   get:
 *     summary: Get chats
 *     description: Получить список чатов пользователя.
 *     tags:
 *       - Messages
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID пользователя
 *     responses:
 *       200:
 *         description: Список чатов
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 chats:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       chat_id:
 *                         type: integer
 *                       match_id:
 *                         type: integer
 *                       companion_id:
 *                         type: integer
 *       400:
 *         description: Invalid input
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 */
export async function getChats(req: Request, res: Response) {
  const userId = Number(req.params.userId);
  if (!userId) {
    return res.status(400).json({ error: 'userId обязателен' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT 
         chats.id as chat_id,
         matches.id as match_id,
         CASE 
           WHEN matches.user1_id = $1 THEN matches.user2_id
           ELSE matches.user1_id
         END as companion_id,
         u.username,
         u.first_name,
         u.last_name,
         u.last_seen_at,
         (SELECT filename FROM photos WHERE user_id = CASE WHEN matches.user1_id = $1 THEN matches.user2_id ELSE matches.user1_id END AND is_profile_picture = true LIMIT 1) as profile_photo,
         (SELECT message FROM messages WHERE chat_id = chats.id ORDER BY created_at DESC LIMIT 1) as last_message,
          (SELECT created_at FROM messages WHERE chat_id = chats.id ORDER BY created_at DESC LIMIT 1) as last_message_time,
          EXISTS(
            SELECT 1 FROM blocks b 
            WHERE b.blocker_id = $1 
              AND b.blocked_id = CASE WHEN matches.user1_id = $1 THEN matches.user2_id ELSE matches.user1_id END
          ) AS blocked_by_me,
          EXISTS(
            SELECT 1 FROM blocks b 
            WHERE b.blocker_id = CASE WHEN matches.user1_id = $1 THEN matches.user2_id ELSE matches.user1_id END
              AND b.blocked_id = $1
          ) AS blocked_me
       FROM chats
       JOIN matches ON chats.match_id = matches.id
       JOIN users u ON u.id = CASE WHEN matches.user1_id = $1 THEN matches.user2_id ELSE matches.user1_id END
       WHERE matches.user1_id = $1 OR matches.user2_id = $1
       ORDER BY last_message_time DESC NULLS LAST`,
      [userId],
    );
    res.json({ chats: rows });
  } catch (error) {
    console.error('Get chats error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/activity/{userId}/like:
 *   post:
 *     summary: Like a profile
 *     description: User likes another profile. Returns a success or error message.
 *     tags:
 *       - Activity
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID of the user who is liking the profile
 *         example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               likedId:
 *                 type: integer
 *                 description: ID of the user who is being liked
 *                 example: 2
 *     responses:
 *       200:
 *         description: Profile liked successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Profile liked successfully
 *       400:
 *         description: Already liked this profile
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: Already liked this profile
 *
 */
export async function likeProfile(req: Request, res: Response) {
  const likerId = parseInt(req.params.userId as string);
  const likedId = parseInt(req.body.likedId);

  try {
    // Check if already liked (using prepared statement)
    const existingLike = await pool.query(
      'SELECT id FROM likes WHERE liker_id = $1 AND liked_id = $2',
      [likerId, likedId],
    );

    if (existingLike.rows.length > 0) {
      return res.status(400).json({ error: 'Already liked this profile' });
    }

    // Insert like (using prepared statement)
    await pool.query(
      'INSERT INTO likes (liker_id, liked_id, created_at) VALUES ($1, $2, NOW())',
      [likerId, likedId],
    );

    // Update fame rating (using prepared statement)
    await pool.query(
      'UPDATE profiles SET fame_rating = fame_rating + 1 WHERE user_id = $1',
      [likedId],
    );

    // Создать уведомление о лайке
    await createNotification(likedId, NotificationType.LIKE, likerId);

    // Проверяем, есть ли обратный лайк (likedId -> likerId)
    const mutualLike = await pool.query(
      'SELECT id FROM likes WHERE liker_id = $1 AND liked_id = $2',
      [likedId, likerId],
    );

    let matchCreated = false;
    let chatCreated = false;
    let matchId = null;
    let chatId = null;

    if (mutualLike.rows.length > 0) {
      // Взаимный лайк — создаём матч и чат, если их ещё нет
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // Создать матч
        const matchResult = await client.query(
          `INSERT INTO matches (user1_id, user2_id)
           VALUES ($1, $2)
           ON CONFLICT (user1_id, user2_id) DO NOTHING
           RETURNING id`,
          [Math.min(likerId, likedId), Math.max(likerId, likedId)],
        );
        if (matchResult.rows.length > 0) {
          matchCreated = true;
          matchId = matchResult.rows[0].id;
          // Уведомления о мэтче для обоих пользователей
          await createNotification(likerId, NotificationType.MATCH, likedId);
          await createNotification(likedId, NotificationType.MATCH, likerId);
        } else {
          // Уже был матч
          const existingMatch = await client.query(
            'SELECT id FROM matches WHERE user1_id = $1 AND user2_id = $2',
            [Math.min(likerId, likedId), Math.max(likerId, likedId)],
          );
          matchId = existingMatch.rows[0]?.id || null;
        }
        // Создать чат
        const chatResult = await client.query(
          `INSERT INTO chats (match_id)
           VALUES ($1)
           ON CONFLICT (match_id) DO NOTHING
           RETURNING id`,
          [matchId],
        );
        if (chatResult.rows.length > 0) {
          chatCreated = true;
          chatId = chatResult.rows[0].id;
        } else {
          // Уже был чат
          const existingChat = await client.query(
            'SELECT id FROM chats WHERE match_id = $1',
            [matchId],
          );
          chatId = existingChat.rows[0]?.id || null;
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        console.error('Ошибка при автосоздании матча/чата:', err);
      } finally {
        client.release();
      }
    }

    res.json({
      message: 'Profile liked successfully',
      matchCreated,
      chatCreated,
      matchId,
      chatId,
    });
  } catch (error) {
    console.error('Like profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/activity/{userId}/checklike/{likedId}:
 *   get:
 *     summary: Check if user liked another profile
 *     description: Проверяет, поставил ли пользователь лайк другому профилю.
 *     tags:
 *       - Activity
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID пользователя, который мог поставить лайк
 *         example: 1
 *       - in: path
 *         name: likedId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID пользователя, которому могли поставить лайк
 *         example: 2
 *     responses:
 *       200:
 *         description: Результат проверки наличия лайка
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 liked:
 *                   type: boolean
 *                   description: true, если лайк есть, иначе false
 *                   example: true
 *       400:
 *         description: Некорректные параметры
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: Invalid userId or likedId
 */
export async function checkLike(req: Request, res: Response) {
  const likerId = parseInt(req.params.userId as string);
  const likedId = parseInt(req.params.likedId as string);

  if (isNaN(likerId) || isNaN(likedId)) {
    return res.status(400).json({ error: 'Invalid userId or likedId' });
  }

  try {
    const { rows } = await pool.query(
      'SELECT 1 FROM likes WHERE liker_id = $1 AND liked_id = $2',
      [likerId, likedId],
    );
    res.json({ liked: rows.length > 0 });
  } catch (error) {
    console.error('checkLike error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/activity/{userId}/unlike:
 *   delete:
 *     summary: Unlike a profile
 *     tags:
 *       - Activity
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID of the user who is unliking the profile
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               likedId:
 *                 type: integer
 *                 description: ID of the user who is being unliked
 *     responses:
 *       200:
 *         description: Profile unliked successfully
 *       404:
 *         description: Like not found
 */
export async function unlikeProfile(req: Request, res: Response) {
  const likerId = parseInt(req.params.userId as string);
  const likedId = parseInt(req.body.likedId);

  try {
    // Delete like (using prepared statement)
    const result = await pool.query(
      'DELETE FROM likes WHERE liker_id = $1 AND liked_id = $2 RETURNING id',
      [likerId, likedId],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Like not found' });
    }

    // Update fame rating (using prepared statement)
    await pool.query(
      'UPDATE profiles SET fame_rating = GREATEST(fame_rating - 1, 0) WHERE user_id = $1',
      [likedId],
    );

    // Проверить, был ли мэтч (для уведомления о unlike после мэтча)
    const matchCheck = await pool.query(
      'SELECT id FROM matches WHERE (user1_id = $1 AND user2_id = $2) OR (user1_id = $2 AND user2_id = $1)',
      [Math.min(likerId, likedId), Math.max(likerId, likedId)],
    );

    if (matchCheck.rows.length > 0) {
      // Был мэтч - отправить уведомление о unlike
      await createNotification(likedId, NotificationType.UNLIKE, likerId);
    }

    res.json({ message: 'Profile unliked successfully' });
  } catch (error) {
    console.error('Unlike profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/activity/{userId}/likes:
 *   get:
 *     summary: Get Likes
 *     description: Получить список пользователей, которым поставил лайк данный пользователь, с подробной информацией.
 *     tags:
 *       - Activity
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID пользователя, чьи лайки запрашиваются
 *         example: 1
 *     responses:
 *       200:
 *         description: Список лайков пользователя с подробной информацией
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 likes:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       liked_id:
 *                         type: integer
 *                         description: ID пользователя, которому поставлен лайк
 *                         example: 2
 *                       first_name:
 *                         type: string
 *                         example: "Anna"
 *                       last_name:
 *                         type: string
 *                         example: "Ivanova"
 *                       city:
 *                         type: string
 *                         example: "Moscow"
 *                       created_at:
 *                         type: string
 *                         format: date-time
 *                         example: "2026-01-27T12:34:56.000Z"
 *       404:
 *         description: Лайки не найдены
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: Likes not found
 */
export async function getLikes(req: Request, res: Response) {
  const likerId = parseInt(req.params.userId as string);

  try {
    // Получить подробную информацию о лайкнутых пользователях
    const { rows } = await pool.query(
      `SELECT 
        l.liked_id, 
        u.first_name, 
        u.last_name,
        u.last_seen_at,
        p.age,
        p.gender,
        p.biography,
        p.interests,
        p.fame_rating,
        p.city,
        p.country,
        l.created_at,
        (SELECT filename FROM photos WHERE user_id = l.liked_id AND is_profile_picture = true LIMIT 1) as profile_photo
       FROM likes l
       JOIN users u ON u.id = l.liked_id
       JOIN profiles p ON p.user_id = l.liked_id
       WHERE l.liker_id = $1
       ORDER BY l.created_at DESC`,
      [likerId],
    );

    res.json({ likes: rows });
  } catch (error) {
    console.error('getLikes error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/{userId}/likedByOthers:
 *   get:
 *     summary: Get users who liked the current user
 *     description: Получить список пользователей, которые лайкнули текущего пользователя.
 *     tags:
 *       - Activity
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID текущего пользователя
 *     responses:
 *       200:
 *         description: List of users who liked this user
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 likes:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       liker_id:
 *                         type: integer
 *                       first_name:
 *                         type: string
 *                       last_name:
 *                         type: string
 *                       city:
 *                         type: string
 *                       created_at:
 *                         type: string
 *       404:
 *         description: No likes found
 */
export async function getLikedByOthers(req: Request, res: Response) {
  const userId = parseInt(req.params.userId as string);

  try {
    // Получить пользователей, которые лайкнули текущего пользователя
    const { rows } = await pool.query(
      `SELECT 
        l.liker_id, 
        u.first_name, 
        u.last_name,
        u.last_seen_at,
        p.age,
        p.gender,
        p.biography,
        p.interests,
        p.fame_rating,
        p.city,
        p.country,
        l.created_at,
        (SELECT filename FROM photos WHERE user_id = l.liker_id AND is_profile_picture = true LIMIT 1) as profile_photo
       FROM likes l
       JOIN users u ON u.id = l.liker_id
       JOIN profiles p ON p.user_id = l.liker_id
       WHERE l.liked_id = $1
       ORDER BY l.created_at DESC`,
      [userId],
    );

    res.json({ likes: rows });
  } catch (error) {
    console.error('getLikedByOthers error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/profiles/{userId}/block:
 *   post:
 *     summary: Block a user
 *     tags:
 *       - Profiles
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               blockedId:
 *                 type: integer
 *     responses:
 *       200:
 *         description: User blocked successfully
 *       400:
 *         description: User already blocked
 */
export async function blockUser(req: Request, res: Response) {
  const blockerId = parseInt(req.params.userId as string);
  const blockedId = parseInt(req.body.blockedId);

  try {
    // Check if already blocked (using prepared statement)
    const existingBlock = await pool.query(
      'SELECT id FROM blocks WHERE blocker_id = $1 AND blocked_id = $2',
      [blockerId, blockedId],
    );

    if (existingBlock.rows.length > 0) {
      return res.status(400).json({ error: 'User already blocked' });
    }

    // Insert block (using prepared statement)
    await pool.query(
      'INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2)',
      [blockerId, blockedId],
    );

    res.json({ message: 'User blocked successfully' });
  } catch (error) {
    console.error('Block user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/profiles/{userId}/fake:
 *   post:
 *     summary: Mark profile as fake (hide from browse for this user)
 *     tags:
 *       - Profiles
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reportedId:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Profile marked as fake
 *       400:
 *         description: Invalid request
 */
export async function markFakeProfile(req: Request, res: Response) {
  const reporterId = parseInt(req.params.userId as string);
  const reportedId = parseInt(req.body.reportedId);

  if (!reporterId || !reportedId) {
    return res.status(400).json({ error: 'Invalid reporterId or reportedId' });
  }

  if (reporterId === reportedId) {
    return res.status(400).json({ error: 'Cannot mark yourself as fake' });
  }

  try {
    const existing = await pool.query(
      'SELECT id FROM fake_reports WHERE reporter_id = $1 AND reported_id = $2',
      [reporterId, reportedId],
    );

    if (existing.rows.length > 0) {
      return res.json({ message: 'Already marked as fake' });
    }

    await pool.query(
      'INSERT INTO fake_reports (reporter_id, reported_id) VALUES ($1, $2)',
      [reporterId, reportedId],
    );

    return res.json({ message: 'Profile marked as fake' });
  } catch (error) {
    console.error('Mark fake profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
/**
 * @openapi
 * /api/profiles/{userId}/unblock:
 *   delete:
 *     summary: Unblock a user
 *     tags:
 *       - Profiles
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               blockedId:
 *                 type: integer
 *     responses:
 *       200:
 *         description: User unblocked successfully
 *       400:
 *         description: User not blocked
 */
export async function unblockUser(req: Request, res: Response) {
  const blockerId = parseInt(req.params.userId as string);
  const blockedId = parseInt(req.body.blockedId);

  try {
    // Check if already blocked (using prepared statement)
    const existingBlock = await pool.query(
      'SELECT id FROM blocks WHERE blocker_id = $1 AND blocked_id = $2',
      [blockerId, blockedId],
    );

    if (existingBlock.rows.length === 0) {
      return res.status(400).json({ error: 'User not blocked' });
    }

    // Delete block (using prepared statement)
    await pool.query(
      'DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2',
      [blockerId, blockedId],
    );

    res.json({ message: 'User unblocked successfully' });
  } catch (error) {
    console.error('unblock user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/activity/{userId}/view:
 *   post:
 *     summary: View a user profile (record view or update timestamp)
 *     tags:
 *       - Activity
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               viewedId:
 *                 type: integer
 *     responses:
 *       200:
 *         description: User viewed successfully
 *
 */
export async function viewUser(req: Request, res: Response) {
  const viewerId = Number(req.params.userId);
  const viewedId = Number(req.body.viewedId);

  if (viewerId === viewedId) {
    return res.status(400).json({ error: 'Cannot view yourself' });
  }

  try {
    await pool.query(
      `INSERT INTO views (viewer_id, viewed_id, created_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (viewer_id, viewed_id)
       DO UPDATE SET created_at = NOW()`,
      [viewerId, viewedId],
    );

    // Создать уведомление о просмотре
    await createNotification(viewedId, NotificationType.VIEW, viewerId);

    res.json({ message: 'View recorded' });
  } catch (error) {
    console.error('View user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/activity/{userId}/viewers:
 *   get:
 *     summary: Get profile Viewers
 *     tags:
 *       - Activity
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: List of profile viewers with information retrieved successfully
 */
export async function getProfileViewers(req: Request, res: Response) {
  const userId = Number(req.params.userId);

  try {
    const { rows } = await pool.query(
      `SELECT
        v.viewer_id,
        u.first_name,
        u.last_name,
        u.last_seen_at,
        p.age,
        p.gender,
        p.biography,
        p.interests,
        p.fame_rating,
        p.city,
        p.country,
        v.created_at,
        (SELECT filename FROM photos WHERE user_id = v.viewer_id AND is_profile_picture = true LIMIT 1) as profile_photo
      FROM views v
      JOIN users u ON u.id = v.viewer_id
      JOIN profiles p ON p.user_id = v.viewer_id
      WHERE v.viewed_id = $1
      ORDER BY v.created_at DESC;`,
      [userId],
    );

    res.json({ views: rows });
  } catch (error) {
    console.error('Get profile views error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/activity/{userId}/views:
 *   get:
 *     summary: Get my views
 *     tags:
 *       - Activity
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID of the user whose profile views are being requested
 *     responses:
 *       200:
 *         description: List of my profile views with information retrieved successfully, список кого я посмотрел
 */
export async function getMyViews(req: Request, res: Response) {
  const userId = Number(req.params.userId);

  try {
    const { rows } = await pool.query(
      `SELECT
        v.viewed_id,
        u.first_name,
        u.last_name,
        u.last_seen_at,
        p.age,
        p.gender,
        p.biography,
        p.interests,
        p.fame_rating,
        p.city,
        p.country,
        v.created_at,
        (SELECT filename FROM photos WHERE user_id = v.viewed_id AND is_profile_picture = true LIMIT 1) as profile_photo
      FROM views v
      JOIN users u ON u.id = v.viewed_id
      JOIN profiles p ON p.user_id = v.viewed_id
      WHERE v.viewer_id = $1
      ORDER BY v.created_at DESC;`,
      [userId],
    );

    res.json({ views: rows });
  } catch (error) {
    console.error('Get my views error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
