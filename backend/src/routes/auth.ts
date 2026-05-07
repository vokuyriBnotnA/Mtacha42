import { Router } from 'express';
import {
  register,
  login,
  getProfile,
  verifyEmail,
  resendVerification,
  getCurrentUser,
  requestPasswordReset,
  resetPassword,
} from '../controllers/authController';
import {
  registerValidation,
  loginValidation,
  checkValidation,
} from '../middleware/validation';
import { authenticateToken } from '../middleware/auth';
import { updateLastSeen } from '../middleware/updateLastSeen';

const router = Router();

// Authentication routes
router.post('/register', registerValidation, checkValidation, register);
router.post('/login', loginValidation, checkValidation, login);
router.post('/verify-email', verifyEmail);
router.post('/resend-verification', resendVerification);
router.post('/request-password-reset', requestPasswordReset);
router.post('/reset-password', resetPassword);
router.get('/me', authenticateToken, getCurrentUser);

// Heartbeat endpoint to update last_seen_at
router.post('/heartbeat', authenticateToken, updateLastSeen, (req, res) => {
  res.json({ success: true });
});

export default router;
