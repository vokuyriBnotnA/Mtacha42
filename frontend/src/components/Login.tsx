import React, { useState } from 'react';
import type { LoginData, User } from '../types';
import {
  validateEmail,
  validateRequired,
  sanitizeInput,
} from '../utils/validation';
import api from '../services/api';
import { Eye, EyeOff } from 'lucide-react';
import './Login.css';

interface LoginProps {
  onSuccess: (user: User) => void;
  onSwitchToRegister: () => void;
  onForgotPassword?: () => void;
}

const Login: React.FC<LoginProps> = ({
  onSuccess,
  onSwitchToRegister,
  onForgotPassword,
}) => {
  const [formData, setFormData] = useState<LoginData>({
    email: '',
    password: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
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

    const passwordError = validateRequired(formData.password, 'Password');
    if (passwordError) newErrors.password = passwordError;

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Validate an explicit data object (useful for trimmed copies)
  const validateWithData = (data: LoginData): boolean => {
    const newErrors: Record<string, string> = {};

    const emailError = validateEmail(data.email);
    if (emailError) newErrors.email = emailError;

    const passwordError = validateRequired(data.password, 'Password');
    if (passwordError) newErrors.password = passwordError;

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Trim inputs left/right before validating/submitting
    const trimmedData: LoginData = {
      email: (formData.email || '').trim(),
      password: (formData.password || '').trim(),
    };

    if (!validateWithData(trimmedData)) return;

    setLoading(true);

    try {
      // Sanitize trimmed email (other fields already trimmed above)
      const sanitizedData = {
        ...trimmedData,
        email: sanitizeInput(trimmedData.email),
      };

      const response = await api.login(sanitizedData);
      // Сохраняем токен в localStorage
      if (response.token) {
        localStorage.setItem('token', response.token);
      }
      onSuccess(response.user);
    } catch (error: any) {
      setErrors({ submit: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <h2>Sign In</h2>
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
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      <div className="link">
        Don't have an account? <a onClick={onSwitchToRegister}>Sign Up</a> |{' '}
        <a onClick={() => onForgotPassword?.()}>Forgot password?</a>
      </div>
    </div>
  );
};

export default Login;
