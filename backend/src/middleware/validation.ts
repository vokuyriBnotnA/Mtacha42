import { Request, Response, NextFunction } from 'express';
import {
  isValidEmail,
  isValidPassword,
  isValidUsername,
  isValidAge,
  isCommonPassword,
} from '../utils/validation';

/**
 * Manual validation middleware for registration
 */
export async function validateRegistration(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const errors: string[] = [];

  try {
    const { email, username, password, firstName, lastName } = req.body;

    // Email validation
    if (!email || typeof email !== 'string' || email.trim().length === 0) {
      errors.push('Email is required');
    } else if (!isValidEmail(email.trim())) {
      errors.push('Invalid email format');
    }

    // Username validation
    if (
      !username ||
      typeof username !== 'string' ||
      username.trim().length === 0
    ) {
      errors.push('Username is required');
    } else if (!isValidUsername(username.trim())) {
      errors.push('Username must be 3-50 alphanumeric characters');
    }

    // Password validation
    if (!password || typeof password !== 'string') {
      errors.push('Password is required');
    } else if (!isValidPassword(password)) {
      errors.push('Password must be at least 8 characters');
    } else if (await isCommonPassword(password)) {
      errors.push('Password is too common or insecure.');
    }

    // First name validation
    if (
      !firstName ||
      typeof firstName !== 'string' ||
      firstName.trim().length === 0
    ) {
      errors.push('First name is required');
    }

    // Last name validation
    if (
      !lastName ||
      typeof lastName !== 'string' ||
      lastName.trim().length === 0
    ) {
      errors.push('Last name is required');
    }

    if (errors.length > 0) {
      return res.status(400).json({ errors });
    }

    next();
  } catch (error) {
    res.status(500).json({ error: 'Validation error' });
  }
}

/**
 * Manual validation middleware for login
 */
export function validateLogin(req: Request, res: Response, next: NextFunction) {
  const errors: string[] = [];
  const { email, password } = req.body;

  // Email validation
  if (!email || typeof email !== 'string' || email.trim().length === 0) {
    errors.push('Email is required');
  }

  // Password validation
  if (!password || typeof password !== 'string') {
    errors.push('Password is required');
  }

  if (errors.length > 0) {
    return res.status(400).json({ errors });
  }

  next();
}

/**
 * Manual validation middleware for profile update
 */
export function validateProfile(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const errors: string[] = [];
  const { gender, sexualPreference, biography, age, interests } = req.body;

  // Gender validation
  if (gender && !['male', 'female', 'other'].includes(gender)) {
    errors.push('Invalid gender');
  }

  // Sexual preference validation
  if (
    sexualPreference &&
    !['male', 'female', 'both'].includes(sexualPreference)
  ) {
    errors.push('Invalid sexual preference');
  }

  // Biography validation
  if (biography && typeof biography === 'string' && biography.length > 500) {
    errors.push('Biography too long (max 500 characters)');
  }

  // Age validation
  if (age && !isValidAge(age)) {
    errors.push('Age must be between 18 and 100');
  }

  // Interests validation
  if (interests && !Array.isArray(interests)) {
    errors.push('Interests must be an array');
  }

  if (errors.length > 0) {
    return res.status(400).json({ errors });
  }

  next();
}

/**
 * Alias for compatibility - used in routes
 */
export const checkValidation = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  // Already validated by earlier middleware, so just pass through
  next();
};

/**
 * Export validation arrays for route imports (for compatibility)
 */
export const registerValidation = [validateRegistration];
export const loginValidation = [validateLogin];
export const profileValidation = [validateProfile];
