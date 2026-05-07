import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import './VerifyEmail.css';

interface VerifyEmailProps {
  onSuccess: (token: string) => void;
}

const VerifyEmail: React.FC<VerifyEmailProps> = ({ onSuccess }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(
    'verifying',
  );
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [resending, setResending] = useState(false);
  const verifiedRef = useRef(false);

  useEffect(() => {
    if (verifiedRef.current) return; // Prevent running verification twice

    const token = searchParams.get('token');
    if (token) {
      verifiedRef.current = true;
      verifyEmail(token);
    } else {
      setStatus('error');
      setMessage('Verification token is missing');
    }
  }, []);

  const verifyEmail = async (token: string) => {
    try {
      const response = await fetch(
        'http://localhost:3001/api/auth/verify-email',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ token }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setStatus('success');
        setMessage('Email verified successfully! Redirecting...');

        // Save token and user data, then redirect
        localStorage.setItem('token', data.token);
        setTimeout(() => {
          onSuccess(data.token);
        }, 2000);
      } else {
        setStatus('error');
        setMessage(data.error || 'Email verification failed');
      }
    } catch (error) {
      console.error('Verification error:', error);
      setStatus('error');
      setMessage('An error occurred during verification');
    }
  };

  const handleResendVerification = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email) {
      setMessage('Please enter your email');
      return;
    }

    setResending(true);
    try {
      const response = await fetch(
        'http://localhost:3001/api/auth/resend-verification',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email }),
        },
      );

      const data = await response.json();

      if (response.ok) {
        setMessage('Verification email resent. Please check your inbox.');
      } else {
        setMessage(data.error || 'Failed to send verification email');
      }
    } catch (error) {
      console.error('Resend error:', error);
      setMessage('An error occurred while sending the verification email');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="verify-email-container">
      <div className="verify-email-card">
        {status === 'verifying' && (
          <>
            <div className="verify-spinner"></div>
            <h2>Verifying email...</h2>
            <p>Please wait</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="verify-success-icon">✓</div>
            <h2>Email verified!</h2>
            <p>{message}</p>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="verify-error-icon">✗</div>
            <h2>Verification error</h2>
            <p className="error-message">{message}</p>

            <div className="resend-section">
              <p>Didn't receive the email?</p>
              <form onSubmit={handleResendVerification}>
                <input
                  type="email"
                  placeholder="Your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <button type="submit" disabled={resending}>
                  {resending ? 'Sending...' : 'Resend'}
                </button>
              </form>
            </div>

            <button className="back-button" onClick={() => navigate('/')}>
              Return to home
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyEmail;
