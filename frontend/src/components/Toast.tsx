import React, { useEffect } from 'react';
import './Toast.css';

interface ToastProps {
  message: string;
  icon?: string;
  onClose: () => void;
  duration?: number;
}

const Toast: React.FC<ToastProps> = ({ message, icon = '🔔', onClose, duration = 5000 }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  return (
    <div className="toast-container" onClick={onClose}>
      <div className="toast-content">
        <span className="toast-icon">{icon}</span>
        <span className="toast-message">{message}</span>
        <button className="toast-close" onClick={onClose}>✕</button>
      </div>
    </div>
  );
};

export default Toast;
