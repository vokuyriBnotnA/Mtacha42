import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import * as dotenv from 'dotenv';
import path from 'path';
import * as fs from 'fs';
import pool from './config/database';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth';
import profileRoutes from './routes/profiles';
import uploadRoutes from './routes/upload';
import activityRoutes from './routes/activity';
import notificationRoutes from './routes/notifications';
import { updateLastSeen } from './middleware/updateLastSeen';
import { authenticateToken } from './middleware/auth';
import { reverseGeocode, searchGeocode } from './controllers/profileController';
import setupSwagger from './swagger';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
setupSwagger(app);

const limiter = rateLimit({
  windowMs: 60 * 60 * 10000, // 10 hours
  max: 220000, // Limit each IP to 220000 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
});

const authLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 100, // Limit auth attempts to 100 per 5 minutes
  message: 'Too many authentication attempts, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      error: 'Too many authentication attempts, please try again later.',
    });
  },
});

// Apply rate limiting to all requests
app.use(limiter);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Simple test endpoint first
app.get('/api/ping', (req: Request, res: Response) => {
  res.send('pong');
});

// Security headers
app.use((req: Request, res: Response, next: NextFunction) => {
  // Prevent XSS attacks
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains',
  );
  next();
});

// Health check endpoint (before other routes, no auth required)
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// API Routes with rate limiting
app.use('/api/auth', authLimiter, authRoutes);

// Public geocoding endpoint (no authentication required)
app.get('/api/profiles/geocode/reverse', reverseGeocode);
app.get('/api/profiles/geocode/search', searchGeocode);

// Подключаем authenticateToken и updateLastSeen для защищённых маршрутов
app.use('/api/profiles', authenticateToken, updateLastSeen, profileRoutes);
app.use('/api/upload', authenticateToken, updateLastSeen, uploadRoutes);
app.use('/api/activity', authenticateToken, updateLastSeen, activityRoutes);
app.use(
  '/api/notifications',
  authenticateToken,
  updateLastSeen,
  notificationRoutes,
);

// Serve frontend in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../../frontend/dist')));

  app.get('*', (req: Request, res: Response) => {
    res.sendFile(path.join(__dirname, '../../frontend/dist/index.html'));
  });
}

// Error handling middleware
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err);

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res
        .status(400)
        .json({ error: 'File too large. Maximum size is 5MB.' });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res
        .status(400)
        .json({ error: 'Too many files. Maximum is 5 files.' });
    }
  }

  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

// Start server
const server = app.listen(Number(PORT), () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);

  // Optionally apply DB schema on startup. Enabled in development or when
  // RUN_SCHEMA_ON_START=true is set. This avoids failing startup in production
  // and keeps the action explicit.
  const shouldRunSchema =
    process.env.RUN_SCHEMA_ON_START === 'true' ||
    process.env.NODE_ENV !== 'production';

  if (shouldRunSchema) {
    (async () => {
      try {
        const schemaPath = path.join(__dirname, '../schema.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');
        await pool.query(schema);
        console.log('Database schema applied on startup');
      } catch (err) {
        console.error('Failed to apply database schema on startup:', err);
      }
    })();
  }
});

export default app;
