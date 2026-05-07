import { useState, useEffect, useRef } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import './App.css';
import Login from './components/Login';
import Register from './components/Register';
import ForgotPassword from './components/ForgotPassword';
import ResetPassword from './components/ResetPassword';
import VerifyEmail from './components/VerifyEmail';
import Profiles from './components/Profiles';
import EditProfile from './components/EditProfile';
import Notifications from './components/Notifications';
import History from './components/History';
import Chat from './components/Chat';
import Favorites from './components/Favorites';
import Toast from './components/Toast';
import api from './services/api';
import type { User, Notification as NotificationType } from './types';

type View =
  | 'login'
  | 'register'
  | 'forgotPassword'
  | 'profiles'
  | 'editProfile'
  | 'notifications'
  | 'history'
  | 'chat'
  | 'favorites';

function App() {
  const [view, setView] = useState<View>('login');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [toast, setToast] = useState<{ message: string; icon: string } | null>(
    null,
  );
  const lastNotificationIdRef = useRef<number | null>(null);
  const [profileComplete, setProfileComplete] = useState<boolean>(true);
  const [checkingProfile, setCheckingProfile] = useState<boolean>(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [isCompactNav, setIsCompactNav] = useState(() => window.innerWidth < 930);
  const navigate = useNavigate();
  const location = useLocation();

  const checkProfileCompletion = async () => {
    setCheckingProfile(true);
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        return;
      }

      const response = await fetch('/api/profiles/check-complete', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setProfileComplete(data.isComplete);

        if (data.isComplete) {
          setView('profiles');
          localStorage.setItem('currentView', 'profiles');
          navigate('/');
        } else {
          setView('editProfile');
          localStorage.setItem('currentView', 'editProfile');
          navigate('/');
        }
      } else if (response.status === 401) {
        // Токен невалидный - разлогиниваем
        localStorage.removeItem('token');
        localStorage.removeItem('currentUser');
        localStorage.removeItem('currentView');
        setCurrentUser(null);
        setView('login');
        navigate('/');
      }
    } catch (error) {
      console.error('Failed to check profile completion:', error);
      setView('editProfile');
      navigate('/');
    } finally {
      setCheckingProfile(false);
    }
  };

  // Восстановление пользователя из localStorage при загрузке
  useEffect(() => {
    const savedUser = localStorage.getItem('currentUser');

    if (savedUser) {
      try {
        const user = JSON.parse(savedUser);
        setCurrentUser(user);
        // Всегда открываем Edit Profile после входа
        // Компонент сам проверит заполненность и вызовет onProfileCheck
        setView('editProfile');
        setProfileComplete(false); // По умолчанию считаем неполным
      } catch (error) {
        console.error('Failed to restore user:', error);
        localStorage.removeItem('currentUser');
        localStorage.removeItem('currentView');
      }
    }
  }, []);

  // Heartbeat to update last_seen_at every 2 minutes
  useEffect(() => {
    if (!currentUser) return;

    const sendHeartbeat = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) return;

        await fetch('/api/auth/heartbeat', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
      } catch (error) {
        console.error('Heartbeat error:', error);
      }
    };

    // Send immediately on mount
    sendHeartbeat();

    // Send every 2 minutes
    const interval = setInterval(sendHeartbeat, 2 * 60 * 1000);

    return () => clearInterval(interval);
  }, [currentUser]);

  // Загрузка количества непрочитанных уведомлений и проверка новых
  useEffect(() => {
    if (!currentUser) return;

    const loadUnreadCount = async () => {
      try {
        const data = await api.getUnreadCount();
        setUnreadCount(data.count);
      } catch (error) {
        console.error('Failed to load unread count:', error);
      }
    };

    const checkNewNotifications = async () => {
      try {
        const data = await api.getNotifications();
        const notifications: NotificationType[] = data.notifications;

        if (notifications.length > 0) {
          const latestNotification = notifications[0];

          // Показываем тост только если это новое уведомление
          if (
            lastNotificationIdRef.current !== null &&
            latestNotification.id > lastNotificationIdRef.current &&
            view !== 'notifications'
          ) {
            const icon = getNotificationIcon(latestNotification.type);
            const name =
              latestNotification.from_first_name ||
              latestNotification.from_username ||
              'Someone';
            let message = '';

            switch (latestNotification.type) {
              case 'like':
                message = `${name} liked your profile`;
                break;
              case 'view':
                message = `${name} viewed your profile`;
                break;
              case 'message':
                message = `New message from ${name}`;
                break;
              case 'unlike':
                message = `${name} unliked your profile`;
                break;
              case 'match':
                message = `You matched with ${name}!`;
                break;
            }

            setToast({ message, icon });
          }

          lastNotificationIdRef.current = latestNotification.id;
        }
      } catch (error) {
        console.error('Failed to check notifications:', error);
      }
    };

    // Загружаем сразу
    loadUnreadCount();
    checkNewNotifications();

    // Обновляем каждые 10 секунд
    const interval = setInterval(() => {
      loadUnreadCount();
      checkNewNotifications();
    }, 10000);

    return () => clearInterval(interval);
  }, [currentUser, view]);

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

  const isAuth =
    !currentUser &&
    (view === 'login' || view === 'register' || view === 'forgotPassword');

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    // Сохраняем пользователя в localStorage
    localStorage.setItem('currentUser', JSON.stringify(user));

    // Проверяем заполненность профиля - просто ставим false по умолчанию
    // Проверку сделаем позже на основе данных профиля
    setProfileComplete(false);
    setView('editProfile');
    localStorage.setItem('currentView', 'editProfile');
    navigate('/');
  };

  const handleRegisterSuccess = () => {
    setView('login');
    navigate('/');
  };

  const handleVerificationSuccess = (token: string) => {
    // Token is already saved in VerifyEmail component
    // Just fetch user data and login
    const loadUser = async () => {
      try {
        const response = await fetch('/api/auth/me', {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });

        if (response.ok) {
          const userData = await response.json();
          handleLoginSuccess(userData);
        } else {
          console.error('Failed to load user after verification');
          navigate('/');
        }
      } catch (error) {
        console.error('Failed to load user after verification:', error);
        navigate('/');
      }
    };
    loadUser();
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setView('login');
    // Очищаем localStorage
    localStorage.removeItem('currentUser');
    localStorage.removeItem('currentView');
    localStorage.removeItem('token');
    navigate('/');
  };

  // Track viewport width to force nav into compact mode below 930px
  useEffect(() => {
    const onResize = () => {
      const compact = window.innerWidth < 930;
      setIsCompactNav(compact);
      if (!compact) {
        setShowMobileMenu(false);
      }
    };

    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleViewChange = (newView: View) => {
    // Если профиль не заполнен, разрешаем только editProfile
    if (!profileComplete && newView !== 'editProfile') {
      setToast({
        message: 'Please complete your profile first!',
        icon: '⚠️',
      });
      return;
    }

    setView(newView);
    // Если открываем уведомления, сбрасываем счетчик
    if (newView === 'notifications') {
      setUnreadCount(0);
    }
  };

  // Check if on verification or reset routes
  if (location.pathname === '/verify-email') {
    return (
      <Routes>
        <Route
          path="/verify-email"
          element={<VerifyEmail onSuccess={handleVerificationSuccess} />}
        />
      </Routes>
    );
  }

  if (location.pathname === '/reset-password') {
    return (
      <Routes>
        <Route
          path="/reset-password"
          element={
            <div className="auth-root">
              <ResetPassword />
            </div>
          }
        />
      </Routes>
    );
  }

  if (isAuth) {
    return (
      <div className="auth-root">
        {view === 'login' && (
          <Login
            onSuccess={handleLoginSuccess}
            onSwitchToRegister={() => setView('register')}
            onForgotPassword={() => setView('forgotPassword')}
          />
        )}

        {view === 'register' && (
          <Register
            onSuccess={handleRegisterSuccess}
            onSwitchToLogin={() => setView('login')}
          />
        )}

        {view === 'forgotPassword' && (
          <ForgotPassword onDone={() => setView('login')} />
        )}
      </div>
    );
  }

  return (
    <div className="app">
      {currentUser && (
        <nav className="navbar">
          <h1>💕 Matcha</h1>
          <div className="nav-actions">
            <button
              className="hamburger-menu"
              onClick={() => setShowMobileMenu(!showMobileMenu)}
              aria-label="Toggle menu"
            >
              ☰
            </button>
            <div className={`nav-right ${showMobileMenu ? 'mobile-open' : ''} ${isCompactNav ? 'compact' : ''}`}>
              <button
                onClick={() => {
                  handleViewChange('editProfile');
                  setShowMobileMenu(false);
                }}
                className="nav-button"
              >
                Profile
              </button>
              <button
                onClick={() => {
                  handleViewChange('profiles');
                  setShowMobileMenu(false);
                }}
                className={`nav-button ${!profileComplete ? 'disabled' : ''}`}
                disabled={!profileComplete}
              >
                Browse
              </button>
              <button
                onClick={() => {
                  handleViewChange('notifications');
                  setShowMobileMenu(false);
                }}
                className={`nav-button ${!profileComplete ? 'disabled' : ''}`}
                disabled={!profileComplete}
              >
                Notifications
                {unreadCount > 0 && (
                  <span className="notification-badge">{unreadCount}</span>
                )}
              </button>
              <button
                onClick={() => {
                  handleViewChange('favorites');
                  setShowMobileMenu(false);
                }}
                className={`nav-button ${!profileComplete ? 'disabled' : ''}`}
                disabled={!profileComplete}
              >
                Favorites
              </button>
              <button
                onClick={() => {
                  handleViewChange('history');
                  setShowMobileMenu(false);
                }}
                className={`nav-button ${!profileComplete ? 'disabled' : ''}`}
                disabled={!profileComplete}
              >
                History
              </button>
              <button
                onClick={() => {
                  handleViewChange('chat');
                  setShowMobileMenu(false);
                }}
                className={`nav-button ${!profileComplete ? 'disabled' : ''}`}
                disabled={!profileComplete}
              >
                Chat
              </button>
            </div>
            <button onClick={handleLogout} className="nav-button logout-button">
              Logout
            </button>
          </div>
        </nav>
      )}

      {view === 'profiles' && currentUser && (
        <Profiles currentUserId={currentUser.id} />
      )}

      {view === 'editProfile' && currentUser && (
        <>
          {!profileComplete && (
            <div
              style={{
                backgroundColor: '#fff3cd',
                padding: '15px',
                margin: '20px',
                borderRadius: '8px',
                border: '1px solid #ffc107',
                textAlign: 'center',
              }}
            >
              <strong>
                ⚠️ Please complete your profile to access all features
              </strong>
              <p style={{ margin: '5px 0 0 0', fontSize: '14px' }}>
                Fill in all fields and upload at least one photo
              </p>
            </div>
          )}
          <EditProfile
            userId={currentUser.id}
            onBack={() => {
              if (profileComplete) {
                setView('profiles');
              }
            }}
            onSave={() => {
              setProfileComplete(true);
              setView('profiles');
              localStorage.setItem('currentView', 'profiles');
              setToast({ message: 'Profile saved', icon: '✅' });
            }}
            onProfileCheck={(isComplete) => {
              const wasIncomplete = !profileComplete;
              setProfileComplete(isComplete);
              // Переключаемся на Browse только если профиль был неполным и стал полным
              if (wasIncomplete && isComplete) {
                setView('profiles');
              }
            }}
            onToast={(message, icon) => setToast({ message, icon })}
          />
        </>
      )}

      {view === 'notifications' && currentUser && <Notifications />}

      {view === 'favorites' && currentUser && (
        <Favorites currentUserId={currentUser.id} />
      )}

      {view === 'history' && currentUser && (
        <History currentUserId={currentUser.id} />
      )}

      {view === 'chat' && currentUser && (
        <Chat currentUserId={currentUser.id} />
      )}

      {toast && (
        <Toast
          message={toast.message}
          icon={toast.icon}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}

export default App;
