import { Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import pool from '../config/database';

// Allowed file types for security
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/webp',
];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

/**
 * Configure multer for file uploads with security checks
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads');

    // Ensure upload directory exists
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename to prevent collisions and directory traversal
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `photo-${uniqueSuffix}${ext}`);
  },
});

// File filter for security
const fileFilter = (
  req: any,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback,
) => {
  // Check MIME type
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    return cb(
      new Error('Invalid file type. Only JPEG, PNG, and WebP are allowed.'),
    );
  }

  // Check file extension
  const ext = path.extname(file.originalname).toLowerCase();
  if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    return cb(new Error('Invalid file extension.'));
  }

  cb(null, true);
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 5, // Maximum 5 files per upload
  },
});

/**
 * @openapi
 * /api/upload/{userId}/photo:
 *   post:
 *     summary: Upload photo
 *     tags:
 *       - Upload
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *               isProfilePicture:
 *                 type: boolean
 *     responses:
 *       201:
 *         description: Photo uploaded successfully
 *       400:
 *         description: No file uploaded or invalid image file
 */
export async function uploadPhoto(req: Request, res: Response) {
  const userId = parseInt(req.params.userId as string);
  const isProfilePicture = req.body.isProfilePicture === 'true';

  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    // Additional security check: verify file signature (magic numbers)
    const fileBuffer = fs.readFileSync(req.file.path);
    const isValidImage = verifyImageSignature(fileBuffer);

    if (!isValidImage) {
      // Delete the uploaded file
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Invalid image file' });
    }

    // If setting as profile picture, unset previous profile picture
    if (isProfilePicture) {
      await pool.query(
        'UPDATE photos SET is_profile_picture = FALSE WHERE user_id = $1',
        [userId],
      );
    }

    // Insert photo record (using prepared statement)
    const result = await pool.query(
      'INSERT INTO photos (user_id, filename, is_profile_picture) VALUES ($1, $2, $3) RETURNING *',
      [userId, req.file.filename, isProfilePicture],
    );

    res.status(201).json({
      message: 'Photo uploaded successfully',
      photo: result.rows[0],
    });
  } catch (error) {
    console.error('Upload photo error:', error);

    // Clean up uploaded file on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/upload/{userId}/photo/{photoId}:
 *   delete:
 *     summary: Delete photo
 *     tags:
 *       - Upload
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *       - in: path
 *         name: photoId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Photo deleted successfully
 *       404:
 *         description: Photo not found
 */
export async function deletePhoto(req: Request, res: Response) {
  const userId = parseInt(req.params.userId as string);
  const photoId = parseInt(req.params.photoId as string);

  try {
    // Get photo info (using prepared statement)
    const photoResult = await pool.query(
      'SELECT * FROM photos WHERE id = $1 AND user_id = $2',
      [photoId, userId],
    );

    if (photoResult.rows.length === 0) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    const photo = photoResult.rows[0];
    const filePath = path.join(__dirname, '../../uploads', photo.filename);

    // Delete file from filesystem
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Delete photo record (using prepared statement)
    await pool.query('DELETE FROM photos WHERE id = $1', [photoId]);

    res.json({ message: 'Photo deleted successfully' });
  } catch (error) {
    console.error('Delete photo error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/upload/{userId}/photo/{photoId}/profile:
 *   put:
 *     summary: Set photo as profile picture
 *     tags:
 *       - Upload
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *       - in: path
 *         name: photoId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Profile picture set successfully
 *       404:
 *         description: Photo not found
 */
export async function setProfilePicture(req: Request, res: Response) {
  const userId = parseInt(req.params.userId as string);
  const photoId = parseInt(req.params.photoId as string);

  try {
    // Verify photo belongs to user
    const photoResult = await pool.query(
      'SELECT * FROM photos WHERE id = $1 AND user_id = $2',
      [photoId, userId],
    );

    if (photoResult.rows.length === 0) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    // Unset all other profile pictures for this user
    await pool.query(
      'UPDATE photos SET is_profile_picture = FALSE WHERE user_id = $1',
      [userId],
    );

    // Set this photo as profile picture
    await pool.query(
      'UPDATE photos SET is_profile_picture = TRUE WHERE id = $1',
      [photoId],
    );

    res.json({ message: 'Profile picture set successfully' });
  } catch (error) {
    console.error('Set profile picture error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Verify image file signature (magic numbers) for security
 */
function verifyImageSignature(buffer: Buffer): boolean {
  // Check for common image file signatures
  const signatures = [
    { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
    { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47] },
    { mime: 'image/webp', bytes: [0x52, 0x49, 0x46, 0x46] }, // RIFF
  ];

  return signatures.some((sig) => {
    return sig.bytes.every((byte, index) => buffer[index] === byte);
  });
}
