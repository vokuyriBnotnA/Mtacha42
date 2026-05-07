import { Request, Response, NextFunction } from 'express';
import pool from '../config/database';
import '../types/express';

export async function updateLastSeen(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const userId = req.user?.id; // из auth middleware

  if (!userId) {
    return next();
  }

  try {
    await pool.query('UPDATE users SET last_seen_at = NOW() WHERE id = $1', [
      userId,
    ]);
  } catch (err) {
    console.error('updateLastSeen error:', err);
  }

  next();
}
