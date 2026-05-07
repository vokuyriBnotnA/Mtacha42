/**
 * Client-side validation utilities
 */

// Detailed requirements:
// - Email: required, trimmed, must follow standard email format (user@domain.tld).
// - Username: required, trimmed, 3-50 characters, only letters, numbers and underscores, no spaces.
// - Password: required, trimmed, minimum 8 characters. (Leading/trailing whitespace is removed.)
// - Required fields: trimmed and must not be empty after trimming.

export function validateEmail(email: string): string | null {
  const value = (email || '').trim();
  if (!value) return 'Email is required';

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(value)) {
    return 'Invalid email format — use user@example.com';
  }

  return null;
}

export function validatePassword(password: string): string | null {
  // Trim left/right — note: this removes accidental leading/trailing spaces
  // but preserves intentional internal spaces.
  const value = (password || '').trim();
  if (!value) return 'Password is required';

  if (value.length < 8) {
    return 'Password must be at least 8 characters';
  }

  return null;
}

export function validateUsername(username: string): string | null {
  const value = (username || '').trim();
  if (!value) return 'Username is required';

  // 3-50 characters; letters, numbers and underscore only; no spaces allowed.
  const usernameRegex = /^[a-zA-Z0-9_]{3,50}$/;
  if (!usernameRegex.test(value)) {
    return 'Username must be 3-50 characters, letters/numbers/underscore only (no spaces)';
  }

  return null;
}

export function validateRequired(
  value: string,
  fieldName: string,
): string | null {
  const v = (value || '').trim();
  if (!v) {
    return `${fieldName} is required`;
  }
  return null;
}

export function validateAge(age: number): string | null {
  if (age === null || age === undefined) return 'Age is required';

  if (age < 18 || age > 100) {
    return 'Age must be between 18 and 100';
  }

  return null;
}

export function sanitizeInput(input: string): string {
  if (!input) return '';

  const trimmed = input.trim();

  return trimmed
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

export function validateFileUpload(file: File): string | null {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
  const maxSize = 5 * 1024 * 1024; // 5MB

  if (!allowedTypes.includes(file.type)) {
    return 'Invalid file type. Only JPEG, PNG, and WebP are allowed.';
  }

  if (file.size > maxSize) {
    return 'File too large. Maximum size is 5MB.';
  }

  return null;
}
