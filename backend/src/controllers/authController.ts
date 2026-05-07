import { Request, Response } from 'express';
import pool from '../config/database';
import { hashPassword, comparePassword } from '../utils/password';
import { sanitizeInput } from '../utils/validation';
import {
  generateVerificationToken,
  sendVerificationEmail,
  sendPasswordResetEmail,
} from '../utils/emailService';
import jwt from 'jsonwebtoken';

/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     summary: Register a new user
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *     responses:
 *       201:
 *         description: User registered successfully
 *       400:
 *         description: User already exists
 */
export async function register(req: Request, res: Response) {
  const { email, username, password, firstName, lastName } = req.body;

  try {
    // Sanitize inputs to prevent XSS
    const sanitizedEmail = sanitizeInput(email.toLowerCase());
    const sanitizedUsername = sanitizeInput(username);
    const sanitizedFirstName = sanitizeInput(firstName);
    const sanitizedLastName = sanitizeInput(lastName);

    // Check if user already exists (using prepared statement)
    const existingUser = await pool.query(
      'SELECT id FROM users WHERE email = $1 OR username = $2',
      [sanitizedEmail, sanitizedUsername],
    );

    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Generate a unique verification token
    const verificationToken = generateVerificationToken();

    // Insert new user with verification token (email not verified by default)
    const result = await pool.query(
      `INSERT INTO users (email, username, password_hash, first_name, last_name, verification_token, email_verified) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       RETURNING id, email, username, first_name, last_name, created_at`,
      [
        sanitizedEmail,
        sanitizedUsername,
        passwordHash,
        sanitizedFirstName,
        sanitizedLastName,
        verificationToken,
        false,
      ],
    );

    const user = result.rows[0];

    // Create empty profile for user
    await pool.query('INSERT INTO profiles (user_id) VALUES ($1)', [user.id]);

    // Send verification email with unique token link
    try {
      await sendVerificationEmail(
        sanitizedEmail,
        verificationToken,
        sanitizedFirstName,
      );
      console.log('Verification email sent to:', sanitizedEmail);
    } catch (emailError) {
      console.error(' Failed to send verification email:', emailError);
      // Don't fail registration if email fails
    }

    // Log verification token in development or when explicitly enabled
    if (
      process.env.SHOW_VERIFICATION_TOKEN === 'true' ||
      process.env.NODE_ENV !== 'production'
    ) {
      console.log(
        `Verification token for ${sanitizedEmail}: ${verificationToken}`,
      );
      console.log(
        `Verification link: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/verify-email?token=${verificationToken}`,
      );
    }

    // Return success message WITHOUT the code
    res.status(201).json({
      message:
        'User registered successfully. Please check your email and follow the link to verify your account.',
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        firstName: user.first_name,
        lastName: user.last_name,
        createdAt: user.created_at,
      },
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     summary: Login user
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Login successful
 *       401:
 *         description: Invalid credentials
 */
export async function login(req: Request, res: Response) {
  const { email, password } = req.body;

  try {
    console.log('Login attempt for:', email);

    const sanitizedEmail = sanitizeInput(email.toLowerCase());

    // Find user by email (using prepared statement)
    const result = await pool.query(
      'SELECT id, email, username, password_hash, first_name, last_name, email_verified FROM users WHERE email = $1',
      [sanitizedEmail],
    );

    if (result.rows.length === 0) {
      console.log('User not found:', sanitizedEmail);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = result.rows[0];
    console.log('User found:', user.email);

    // Check if email is verified (temporarily disabled for development)
    // if (!user.email_verified) {
    //   return res.status(403).json({
    //     error: 'Email not verified. Please check your email for verification link.',
    //     needsVerification: true
    //   });
    // }

    // Compare password
    const isValidPassword = await comparePassword(password, user.password_hash);
    console.log('Password valid:', isValidPassword);

    if (!isValidPassword) {
      console.log('Invalid password for:', user.email);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Update last login (using prepared statement)
    await pool.query(
      'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
      [user.id],
    );

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '7d' },
    );

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        firstName: user.first_name,
        lastName: user.last_name,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
/**
 * @openapi
 * /api/auth/verify-email:
 *   post:
 *     summary: Verify user email with token or code
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               token:
 *                 type: string
 *               code:
 *                 type: string
 *               email:
 *                 type: string
 *     responses:
 *       200:
 *         description: Email verified successfully
 *       400:
 *         description: Invalid or expired token/code
 */
export async function verifyEmail(req: Request, res: Response) {
  const { token, code, email } = req.body;

  console.log('Verify email request:', {
    token: token ? '***' : null,
    code,
    email,
  });

  try {
    if (!token && !code) {
      console.error('No token or code provided');
      return res
        .status(400)
        .json({ error: 'Verification token or code is required' });
    }

    // Find user by verification token or code
    let result;
    if (code && email) {
      // Verification by code + email
      console.log('Verifying by code + email:', email);
      result = await pool.query(
        'SELECT id, email, username, first_name, last_name, email_verified FROM users WHERE email = $1 AND verification_token = $2',
        [email, code],
      );
    } else {
      // Verification by token (for email links)
      console.log('Verifying by token');
      result = await pool.query(
        'SELECT id, email, username, first_name, last_name, email_verified FROM users WHERE verification_token = $1',
        [token],
      );
    }

    console.log('Found users:', result.rows.length);

    if (result.rows.length === 0) {
      console.error('No user found with token/code');
      return res
        .status(400)
        .json({ error: 'Invalid or expired verification token' });
    }

    const user = result.rows[0];

    // Check if already verified
    if (user.email_verified) {
      console.warn('User already verified:', user.email);
      return res.status(400).json({ error: 'Email already verified' });
    }

    // Update user as verified
    console.log('Marking user as verified:', user.email);
    await pool.query(
      `UPDATE users 
       SET email_verified = TRUE, 
           verified_at = CURRENT_TIMESTAMP,
           verification_token = NULL
       WHERE id = $1`,
      [user.id],
    );

    // Generate JWT token for auto-login
    const jwtToken = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET || 'your-secret-key',
      { expiresIn: '7d' },
    );

    console.log('Email verification successful for:', user.email);
    res.json({
      message: 'Email verified successfully!',
      token: jwtToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        firstName: user.first_name,
        lastName: user.last_name,
      },
    });
  } catch (error) {
    console.error('Email verification error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/auth/resend-verification:
 *   post:
 *     summary: Resend verification email
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *     responses:
 *       200:
 *         description: Verification email sent
 *       404:
 *         description: User not found
 */
export async function resendVerification(req: Request, res: Response) {
  const { email } = req.body;

  try {
    const sanitizedEmail = sanitizeInput(email.toLowerCase());

    // Find user by email
    const result = await pool.query(
      'SELECT id, email, first_name, email_verified, verification_token FROM users WHERE email = $1',
      [sanitizedEmail],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = result.rows[0];

    if (user.email_verified) {
      return res.status(400).json({ error: 'Email already verified' });
    }

    // Generate new token if doesn't exist
    let verificationToken = user.verification_token;
    if (!verificationToken) {
      verificationToken = generateVerificationToken();
      await pool.query(
        'UPDATE users SET verification_token = $1 WHERE id = $2',
        [verificationToken, user.id],
      );
    }

    // Resend verification email
    await sendVerificationEmail(
      sanitizedEmail,
      verificationToken,
      user.first_name,
    );

    res.json({ message: 'Verification email sent successfully' });
  } catch (error) {
    console.error('Resend verification error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Request password reset: generate token, store in password_resets, and email link.
 */
export async function requestPasswordReset(req: Request, res: Response) {
  const { email } = req.body;

  try {
    const sanitizedEmail = sanitizeInput(email.toLowerCase());

    const result = await pool.query(
      'SELECT id, first_name FROM users WHERE email = $1',
      [sanitizedEmail],
    );

    if (result.rows.length === 0) {
      // Do not reveal whether the email exists
      return res.json({
        message: 'If an account exists, a reset email will be sent.',
      });
    }

    const user = result.rows[0];
    const token = generateVerificationToken();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await pool.query('DELETE FROM password_resets WHERE user_id = $1', [
      user.id,
    ]);

    await pool.query(
      `INSERT INTO password_resets (user_id, token, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, token, expiresAt],
    );

    try {
      await sendPasswordResetEmail(
        sanitizedEmail,
        token,
        user.first_name || '',
      );
      console.log('Password reset email sent to:', sanitizedEmail);
    } catch (sendErr) {
      console.error('Failed to send password reset email:', sendErr);
    }

    // Log reset token in development or when explicitly enabled
    if (
      process.env.SHOW_RESET_TOKEN === 'true' ||
      process.env.NODE_ENV !== 'production'
    ) {
      console.log(`Password reset token for ${sanitizedEmail}: ${token}`);
      console.log(
        `Password reset link: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password?token=${token}`,
      );
    }

    return res.json({
      message: 'If an account exists, a reset email will be sent.',
    });
  } catch (error) {
    console.error('Request password reset error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Reset password using token
 */
export async function resetPassword(req: Request, res: Response) {
  const { token, newPassword } = req.body;

  if (!token || !newPassword) {
    return res
      .status(400)
      .json({ error: 'Token and new password are required' });
  }

  try {
    const resetResult = await pool.query(
      'SELECT pr.id, pr.user_id, pr.expires_at, u.email FROM password_resets pr JOIN users u ON pr.user_id = u.id WHERE pr.token = $1',
      [token],
    );

    if (resetResult.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const resetRow = resetResult.rows[0];
    const expiresAt = new Date(resetRow.expires_at);
    if (expiresAt.getTime() < Date.now()) {
      return res.status(400).json({ error: 'Token has expired' });
    }

    const passwordHash = await hashPassword(newPassword);

    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [
      passwordHash,
      resetRow.user_id,
    ]);

    // Remove used token
    await pool.query('DELETE FROM password_resets WHERE id = $1', [
      resetRow.id,
    ]);

    return res.json({ message: 'Password has been reset successfully' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
/**
 * @openapi
 * /api/auth/profile/{userId}:
 *   get:
 *     summary: Get current user profile
 *     tags:
 *       - Profiles
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: User profile data
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id:
 *                   type: integer
 *                 email:
 *                   type: string
 *                 username:
 *                   type: string
 *                 firstName:
 *                   type: string
 *                 lastName:
 *                   type: string
 *                 gender:
 *                   type: string
 *                 sexualPreference:
 *                   type: string
 *                 biography:
 *                   type: string
 *                 age:
 *                   type: integer
 *                 latitude:
 *                   type: number
 *                 longitude:
 *                   type: number
 *                 interests:
 *                   type: array
 *                   items:
 *                     type: string
 *                 lastSeenAt:
 *                   type: string
 *                 fameRating:
 *                   type: integer
 *                 photos:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: integer
 *                       filename:
 *                         type: string
 *                       is_profile_picture:
 *                         type: boolean
 *       404:
 *         description: User not found
 */
export async function getProfile(req: Request, res: Response) {
  const userId = parseInt(req.params.userId as string);
  const currentUserId = req.query.currentUserId
    ? parseInt(req.query.currentUserId as string)
    : null;

  try {
    // Consolidated query: user + profile + photos + distance in ONE query
    const query = `SELECT 
      u.id, u.email, u.username, u.first_name, u.last_name, u.last_seen_at,
      p.gender, p.sexual_preference, p.biography, p.age, p.latitude, p.longitude,
      p.interests, p.fame_rating, p.city, p.country,
      ARRAY_AGG(json_build_object('id', ph.id, 'filename', ph.filename, 'is_profile_picture', ph.is_profile_picture) ORDER BY ph.is_profile_picture DESC) FILTER (WHERE ph.id IS NOT NULL) as photos,
      CASE 
        WHEN $2::integer IS NOT NULL AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL THEN
          ROUND(6371 * 2 * asin(sqrt(
            power(sin((radians(p.latitude) - radians(cp.latitude)) / 2), 2) + 
            cos(radians(cp.latitude)) * cos(radians(p.latitude)) * 
            power(sin((radians(p.longitude) - radians(cp.longitude)) / 2), 2)
          ))::numeric, 2)
        ELSE NULL
      END as distance
     FROM users u
     LEFT JOIN profiles p ON u.id = p.user_id
     LEFT JOIN photos ph ON u.id = ph.user_id
     LEFT JOIN profiles cp ON cp.user_id = $2::integer
     WHERE u.id = $1
     GROUP BY u.id, u.email, u.username, u.first_name, u.last_name, u.last_seen_at, 
              p.gender, p.sexual_preference, p.biography, p.age, p.latitude, p.longitude, 
              p.interests, p.fame_rating, p.city, p.country, cp.latitude, cp.longitude`;

    const params = [userId, currentUserId];
    const result = await pool.query(query, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = result.rows[0];
    const photos = user.photos && user.photos.length > 0 && user.photos[0].id ? user.photos : [];

    res.json({
      id: user.id,
      email: user.email,
      username: user.username,
      firstName: user.first_name,
      lastName: user.last_name,
      gender: user.gender,
      sexualPreference: user.sexual_preference,
      biography: user.biography,
      age: user.age,
      latitude: user.latitude,
      longitude: user.longitude,
      city: user.city,
      country: user.country,
      interests: user.interests || [],
      fameRating: user.fame_rating,
      lastSeenAt: user.last_seen_at,
      photos: photos,
      distance: user.distance,
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     summary: Get current user data from JWT token
 *     tags:
 *       - Auth
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Current user data
 *       401:
 *         description: Unauthorized
 */
export async function getCurrentUser(req: Request, res: Response) {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await pool.query(
      'SELECT id, email, username, first_name, last_name FROM users WHERE id = $1',
      [userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = result.rows[0];
    res.json({
      id: user.id,
      email: user.email,
      username: user.username,
      firstName: user.first_name,
      lastName: user.last_name,
    });
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
