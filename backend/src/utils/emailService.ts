import nodemailer from 'nodemailer';
import crypto from 'crypto';

// Mailtrap API endpoint
const MAILTRAP_API_URL = 'https://send.api.mailtrap.io/api/send';
const MAILTRAP_TOKEN = process.env.MAILTRAP_TOKEN;

// Create transporter for sending emails (fallback to SMTP if no API token)
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.EMAIL_PORT || '587'),
  secure: false, // true for 465, false for other ports
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

// Generate verification token
export function generateVerificationToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

// Send email via Mailtrap API
async function sendViaMailtrapAPI(
  to: string,
  subject: string,
  html: string,
): Promise<void> {
  if (!MAILTRAP_TOKEN) {
    throw new Error('MAILTRAP_TOKEN is not configured');
  }

  const response = await fetch(MAILTRAP_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${MAILTRAP_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: {
        email: 'hello@demomailtrap.com',
        name: 'Matcha Dating',
      },
      to: [{ email: to }],
      subject: subject,
      html: html,
      category: 'Email Verification',
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Mailtrap API error: ${error}`);
  }
}

// Send verification email
export async function sendVerificationEmail(
  email: string,
  token: string,
  firstName: string,
): Promise<void> {
  const verificationUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/verify-email?token=${token}`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
          }
          .container {
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
          }
          .button {
            display: inline-block;
            padding: 12px 24px;
            background-color: #ff4458;
            color: white;
            text-decoration: none;
            border-radius: 5px;
            margin: 20px 0;
          }
          .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #eee;
            font-size: 12px;
            color: #666;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <h2>Hi, ${firstName}!</h2>
          <p>Thank you for registering with Matcha Dating! 💕</p>
          <p>To complete your registration, please confirm your email address by clicking the button below:</p>
          <a href="${verificationUrl}" class="button">Confirm Email</a>
          <p>Or copy this link into your browser:</p>
          <p style="word-break: break-all; color: #666;">${verificationUrl}</p>
          <p>This link is valid for 24 hours.</p>
          <div class="footer">
            <p>If you did not create an account on Matcha Dating, please ignore this email.</p>
            <p>© 2026 Matcha Dating. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  `;

  // Use Mailtrap API if token is available, otherwise fall back to SMTP
  if (
    MAILTRAP_TOKEN &&
    MAILTRAP_TOKEN !== '' &&
    MAILTRAP_TOKEN !== 'your-mailtrap-api-token-here'
  ) {
    await sendViaMailtrapAPI(email, 'Confirm your email - Matcha Dating', html);
  } else {
    const mailOptions = {
      from: `"Matcha Dating" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Confirm your email - Matcha Dating',
      html: html,
    };
    await transporter.sendMail(mailOptions);
  }
}

// Send password reset email (для будущего функционала)
export async function sendPasswordResetEmail(
  email: string,
  token: string,
  firstName: string,
): Promise<void> {
  const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password?token=${token}`;

  const mailOptions = {
    from: `"Matcha Dating" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: 'Reset Your Password - Matcha Dating',
    html: `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            body {
              font-family: Arial, sans-serif;
              line-height: 1.6;
              color: #333;
            }
            .container {
              max-width: 600px;
              margin: 0 auto;
              padding: 20px;
            }
            .button {
              display: inline-block;
              padding: 12px 24px;
              background-color: #ff4458;
              color: white;
              text-decoration: none;
              border-radius: 5px;
              margin: 20px 0;
            }
            .warning {
              background-color: #fff3cd;
              border: 1px solid #ffc107;
              padding: 10px;
              border-radius: 5px;
              margin: 15px 0;
            }
            .footer {
              margin-top: 30px;
              padding-top: 20px;
              border-top: 1px solid #eee;
              font-size: 12px;
              color: #666;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <h2>Hi, ${firstName}!</h2>
            <p>You requested a password reset for your Matcha Dating account.</p>
            <p>Click the button below to create a new password:</p>
            <a href="${resetUrl}" class="button">Reset Password</a>
            <p>Or copy this link into your browser:</p>
            <p style="word-break: break-all; color: #666;">${resetUrl}</p>
            <div class="warning">
              <strong>⚠️ Important:</strong> This link is valid for 1 hour.
            </div>
            <div class="footer">
              <p>If you did not request a password reset, please ignore this email. Your password will remain unchanged.</p>
              <p>© 2026 Matcha Dating. All rights reserved.</p>
            </div>
          </div>
        </body>
      </html>
    `,
  };

  await transporter.sendMail(mailOptions);
}

// Verify email configuration
export async function verifyEmailConfig(): Promise<boolean> {
  try {
    await transporter.verify();
    console.log('📧 Email service is ready');
    return true;
  } catch (error) {
    console.error(' Email service configuration error:', error);
    return false;
  }
}

// Send verification code email (6-digit code)
export async function sendVerificationCode(
  email: string,
  code: string,
  firstName: string,
): Promise<void> {
  const subject = 'Verify Your Email - Matcha Dating';

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
          }
          .container {
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
          }
          .code-box {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            padding: 30px;
            text-align: center;
            border-radius: 10px;
            margin: 20px 0;
          }
          .code {
            font-size: 48px;
            font-weight: bold;
            color: white;
            letter-spacing: 8px;
            font-family: 'Courier New', monospace;
          }
          .warning {
            background-color: #fff3cd;
            border: 1px solid #ffc107;
            padding: 10px;
            border-radius: 5px;
            margin: 15px 0;
          }
          .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #eee;
            font-size: 12px;
            color: #666;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <h2>Hi, ${firstName}! 👋</h2>
          <p>Thank you for registering on Matcha Dating!</p>
          <p>Please use the verification code below to confirm your email address:</p>
          
          <div class="code-box">
            <div class="code">${code}</div>
          </div>
          
          <p style="text-align: center; color: #666;">Enter this code on the registration page to complete your account setup.</p>
          
          <div class="warning">
            <strong>⚠️ Important:</strong> This code is valid for 15 minutes.
          </div>
          
          <div class="footer">
            <p>If you didn't create an account on Matcha Dating, please ignore this email.</p>
            <p>© 2026 Matcha Dating. All rights reserved.</p>
          </div>
        </div>
      </body>
    </html>
  `;

  try {
    // Try Mailtrap API first if token is configured
    if (
      MAILTRAP_TOKEN &&
      MAILTRAP_TOKEN !== '' &&
      MAILTRAP_TOKEN !== 'your-mailtrap-api-token-here'
    ) {
      await sendViaMailtrapAPI(email, subject, html);
    } else {
      // Fallback to SMTP
      await transporter.sendMail({
        from: `"Matcha Dating" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: subject,
        html: html,
      });
    }
    console.log(`Verification code sent to: ${email}`);
  } catch (error) {
    console.error(' Failed to send verification code:', error);
    throw error;
  }
}
