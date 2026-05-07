import React, { useState, useEffect } from 'react';
import type { Notification } from '../types';
import api from '../services/api';
import './Notifications.css';

const Notifications: React.FC = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  useEffect(() => {
    loadNotifications(true);
    
    // Автоматическое обновление каждые 5 секунд
    const intervalId = setInterval(() => {
      loadNotifications(false);
    }, 5000);

    // Очистка интервала при размонтировании компонента
    return () => clearInterval(intervalId);
  }, []);

  const loadNotifications = async (isInitial: boolean = false) => {
    try {
      // Показываем loader только при первой загрузке
      if (isInitial) {
        setLoading(true);
      }
      
      const data = await api.getNotifications();
      
      // Обновляем только если данные изменились
      setNotifications(prevNotifications => {
        const newNotifications = data.notifications;
        
        // Проверяем, изменились ли данные (сравниваем длину и ID первых элементов)
        if (prevNotifications.length !== newNotifications.length ||
            (prevNotifications[0]?.id !== newNotifications[0]?.id)) {
          return newNotifications;
        }
        
        return prevNotifications;
      });
      
      if (isInitial) {
        setIsInitialLoad(false);
      }
    } catch (err: any) {
      if (isInitial) {
        setError(err.message);
      }
      // Игнорируем ошибки при фоновом обновлении
    } finally {
      if (isInitial) {
        setLoading(false);
      }
    }
  };

  const getNotificationIcon = (type: string): string => {
    switch (type) {
      case 'like':
        return '❤️';
      case 'view':
        return '👁️';
      case 'message':
        return '💬';
      case 'unlike':
        return '💔';
      case 'match':
        return '⭐';
      default:
        return '🔔';
    }
  };

  const getNotificationText = (notification: Notification): string => {
    const name = notification.from_first_name || notification.from_username || 'Someone';
    
    switch (notification.type) {
      case 'like':
        return `${name} liked your profile`;
      case 'view':
        return `${name} viewed your profile`;
      case 'message':
        return notification.message 
          ? `${name}: ${notification.message}` 
          : `${name} sent you a message`;
      case 'unlike':
        return `${name} unliked your profile`;
      case 'match':
        return `You matched with ${name}!`;
      default:
        return `Notification from ${name}`;
    }
  };

  const formatTime = (timestamp: string): string => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const markAsRead = async (id: number) => {
    try {
      await api.markNotificationAsRead(id);
      setNotifications(prev =>
        prev.map(notif =>
          notif.id === id ? { ...notif, is_read: true } : notif
        )
      );
    } catch (err: any) {
      console.error('Failed to mark as read:', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.markAllNotificationsAsRead();
      setNotifications(prev =>
        prev.map(notif => ({ ...notif, is_read: true }))
      );
    } catch (err: any) {
      console.error('Failed to mark all as read:', err);
    }
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;

  if (loading) {
    return (
      <div className="notifications-container">
        <div className="loading">Loading notifications...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="notifications-container">
        <div className="error">Error: {error}</div>
      </div>
    );
  }

  return (
    <div className="notifications-container">
      <div className="notifications-header">
        <h2>Notifications</h2>
        {unreadCount > 0 && (
          <button 
            className="mark-all-read-btn"
            onClick={markAllAsRead}
          >
            Mark all as read ({unreadCount})
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="no-notifications">
          <p>No notifications yet</p>
        </div>
      ) : (
        <div className="notifications-list">
          {notifications.map((notification) => (
            <div
              key={notification.id}
              className={`notification-item ${notification.is_read ? 'read' : 'unread'}`}
              onClick={() => !notification.is_read && markAsRead(notification.id)}
            >
              <div className="notification-content">
                <span className="notification-icon">
                  {getNotificationIcon(notification.type)}
                </span>
                <div className="notification-text">
                  <div className="notification-title">
                    {getNotificationText(notification)}
                  </div>
                  <div className="notification-time">
                    {formatTime(notification.created_at)}
                  </div>
                </div>
              </div>
              {!notification.is_read && <div className="unread-dot"></div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Notifications;
