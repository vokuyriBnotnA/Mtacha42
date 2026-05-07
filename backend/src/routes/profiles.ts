import { Router } from 'express';
import {
  updateProfile,
  getProfiles,
  createProfile,
  checkProfileComplete,
} from '../controllers/profileController';

import { blockUser, unblockUser, markFakeProfile } from '../controllers/activityController';

import { getProfile } from '../controllers/authController';
import { profileValidation, checkValidation } from '../middleware/validation';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// Profile routes
router.get('/check-complete', authenticateToken, checkProfileComplete);
router.get('/profile/:userId', getProfile);
router.put('/:userId', profileValidation, checkValidation, updateProfile);
router.post('/:userId', profileValidation, checkValidation, createProfile);
router.post('/:userId/block', blockUser);
router.delete('/:userId/unblock', unblockUser);
router.get('/:userId/checkblock/:blockedId', authenticateToken, async (req, res) => {
  const blockerId = parseInt(req.params.userId as string);
  const blockedId = parseInt(req.params.blockedId as string);
  
  try {
    const pool = require('../config/database').default;
    const result = await pool.query(
      'SELECT * FROM blocks WHERE blocker_id = $1 AND blocked_id = $2',
      [blockerId, blockedId]
    );
    res.json({ blocked: result.rows.length > 0 });
  } catch (error) {
    console.error('Check block error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
router.post('/:userId/fake', markFakeProfile);
router.get('/', getProfiles);

export default router;
