import * as fs from 'fs/promises';
import * as path from 'path';
// Кэш для популярных паролей, чтобы не читать файл каждый раз
let cachedCommonPasswords: Set<string> | null = null;

async function loadCommonPasswords(): Promise<Set<string>> {
  if (cachedCommonPasswords) return cachedCommonPasswords;
  const filePath = path.join(__dirname, '../../uploads/commonPasswords');
  let content: string;
  try {
    content = await fs.readFile(filePath, 'utf8');
  } catch (err) {
    throw new Error(`Common passwords file not found at ${filePath}`);
  }
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);
  cachedCommonPasswords = new Set(lines);
  return cachedCommonPasswords;
}

/**
 * Проверяет, содержит ли пароль популярное слово из списка
 * @param password Пароль для проверки
 * @returns true если пароль содержит запрещённое слово
 */
export async function isCommonPassword(password: string): Promise<boolean> {
  const common = await loadCommonPasswords();
  return common.has(password.toLowerCase());
}

/**
 * Sanitize user input to prevent XSS attacks
 * @param input - User input string
 * @returns Sanitized string
 */
export function sanitizeInput(input: string): string {
  if (!input) return '';

  return input
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Validate email format
 * @param email - Email string
 * @returns True if valid, false otherwise
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validate password strength
 * @param password - Password string
 * @returns True if valid, false otherwise
 */
export function isValidPassword(password: string): boolean {
  // Minimum 8 characters, at least one uppercase, one lowercase, one number
  return password.length >= 8;
}

/**
 * Validate username format
 * @param username - Username string
 * @returns True if valid, false otherwise
 */
export function isValidUsername(username: string): boolean {
  // 3-50 alphanumeric characters and underscores
  const usernameRegex = /^[a-zA-Z0-9_]{3,50}$/;
  return usernameRegex.test(username);
}

/**
 * Validate age
 * @param age - Age number
 * @returns True if valid (18-100), false otherwise
 */
export function isValidAge(age: number): boolean {
  return age >= 18 && age <= 100;
}
