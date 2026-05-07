import React, { useState } from 'react';
import { validateEmail, sanitizeInput } from '../utils/validation';
import api from '../services/api';
import './ForgotPassword.css';

interface Props {
  onDone?: () => void;
}

const ForgotPassword: React.FC<Props> = ({ onDone }) => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');

    const emailError = validateEmail(email);
    if (emailError) {
      setError(emailError);
      return;
    }

    setLoading(true);
    try {
      const trimmedEmail = sanitizeInput(email.trim());
      const data = await api.requestPasswordReset(trimmedEmail);

      setMessage(
        data.message || 'If an account exists, a reset email will be sent.',
      );
      if (onDone) onDone();
    } catch (err: any) {
      setError(err.message || 'Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <h2>Forgot Password</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="fp-email">Email</label>
          <input
            id="fp-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
          />
          {error && <div className="error">{error}</div>}
          {message && <div className="success">{message}</div>}
        </div>

        <button type="submit" className="btn" disabled={loading}>
          {loading ? 'Sending...' : 'Send reset email'}
        </button>
      </form>
    </div>
  );
};

export default ForgotPassword;
