import React, { useState } from 'react';
import type { RegisterData } from '../types';
import {
  validateEmail,
  validatePassword,
  validateUsername,
  validateRequired,
  sanitizeInput,
} from '../utils/validation';
import api from '../services/api';
import { Eye, EyeOff } from 'lucide-react';

interface RegisterProps {
  onSuccess: () => void;
  onSwitchToLogin: () => void;
}

const Register: React.FC<RegisterProps> = ({ onSuccess, onSwitchToLogin }) => {
  const [formData, setFormData] = useState<RegisterData>({
    email: '',
    username: '',
    password: '',
    firstName: '',
    lastName: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [showVerification, setShowVerification] = useState(false);
  const [userCode, setUserCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear error for this field
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    const emailError = validateEmail(formData.email);
    if (emailError) newErrors.email = emailError;

    const usernameError = validateUsername(formData.username);
    if (usernameError) newErrors.username = usernameError;

    const passwordError = validatePassword(formData.password);
    if (passwordError) newErrors.password = passwordError;

    const firstNameError = validateRequired(formData.firstName, 'First name');
    if (firstNameError) newErrors.firstName = firstNameError;

    const lastNameError = validateRequired(formData.lastName, 'Last name');
    if (lastNameError) newErrors.lastName = lastNameError;

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Validate an explicit data object (useful for trimmed copies)
  const validateWithData = (data: RegisterData): boolean => {
    const newErrors: Record<string, string> = {};

    const emailError = validateEmail(data.email);
    if (emailError) newErrors.email = emailError;

    const usernameError = validateUsername(data.username);
    if (usernameError) newErrors.username = usernameError;

    const passwordError = validatePassword(data.password);
    if (passwordError) newErrors.password = passwordError;

    const firstNameError = validateRequired(data.firstName, 'First name');
    if (firstNameError) newErrors.firstName = firstNameError;

    const lastNameError = validateRequired(data.lastName, 'Last name');
    if (lastNameError) newErrors.lastName = lastNameError;

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');

    // Trim inputs left/right before validating/submitting
    const trimmedData: RegisterData = {
      email: (formData.email || '').trim(),
      username: (formData.username || '').trim(),
      password: (formData.password || '').trim(),
      firstName: (formData.firstName || '').trim(),
      lastName: (formData.lastName || '').trim(),
    };

    if (!validateWithData(trimmedData)) return;

    setLoading(true);

    try {
      // Sanitize trimmed inputs
      const sanitizedData = {
        ...trimmedData,
        email: sanitizeInput(trimmedData.email),
        username: sanitizeInput(trimmedData.username),
        firstName: sanitizeInput(trimmedData.firstName),
        lastName: sanitizeInput(trimmedData.lastName),
      };

      const response = await api.register(sanitizedData);

      // Only show verification if registration succeeded and server returned expected data
      if (!response || (!('user' in response) && !('message' in response))) {
        setErrors({ submit: 'Registration failed. Please try again.' });
      } else {
        setShowVerification(true);
        setRegisteredEmail(sanitizedData.email);
        setMessage(
          response.message ||
            'Registration successful! Please check your email and follow the link to verify your account.',
        );
      }
    } catch (error: any) {
      setErrors({ submit: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <h2>Create Account</h2>

      {!showVerification ? (
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.email && <div className="error">{errors.email}</div>}
          </div>

          <div className="form-group">
            <label htmlFor="username">Username</label>
            <input
              type="text"
              id="username"
              name="username"
              value={formData.username}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.username && <div className="error">{errors.username}</div>}
          </div>

          <div className="form-group">
            <label htmlFor="firstName">First Name</label>
            <input
              type="text"
              id="firstName"
              name="firstName"
              value={formData.firstName}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.firstName && (
              <div className="error">{errors.firstName}</div>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="lastName">Last Name</label>
            <input
              type="text"
              id="lastName"
              name="lastName"
              value={formData.lastName}
              onChange={handleChange}
              disabled={loading}
            />
            {errors.lastName && <div className="error">{errors.lastName}</div>}
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="password-wrapper">
              <input
                className="password-input"
                type={showPassword ? 'text' : 'password'}
                id="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="password-toggle"
              >
                {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
              </button>
            </div>
            {errors.password && <div className="error">{errors.password}</div>}
          </div>

          {errors.submit && <div className="error">{errors.submit}</div>}

          <button type="submit" className="btn" disabled={loading}>
            {loading ? 'Creating account...' : 'Sign Up'}
          </button>
        </form>
      ) : (
        <div className="verification-section">
          <div className="success" style={{ marginBottom: '20px' }}>
            {message}
          </div>

          <p
            style={{ textAlign: 'center', color: '#666', marginBottom: '20px' }}
          >
            We've sent a unique link to verify your email to{' '}
            <strong>{registeredEmail}</strong>
          </p>
        </div>
      )}

      {!showVerification && (
        <div className="link">
          Already have an account? <a onClick={onSwitchToLogin}>Sign In</a>
        </div>
      )}
    </div>
  );
};

export default Register;
