import React, { useState, useEffect } from 'react';
import axios from 'axios';
import api from '../services/api';
import type { Profile } from '../types';
import './History.css';
import ProfileModal from './ProfileModal';

interface HistoryProps {
  currentUserId: number;
}

interface ViewedUser {
  viewed_id?: number;
  viewer_id?: number;
  first_name: string;
  last_name: string;
  age?: number;
  gender?: string;
  biography?: string;
  interests?: string[];
  fame_rating?: number;
  profile_photo?: string;
  city?: string;
  country?: string;
  created_at: string;
  last_seen_at?: string;
}

type TabType = 'viewed' | 'visitors';

const History: React.FC<HistoryProps> = ({ currentUserId }) => {
  const [activeTab, setActiveTab] = useState<TabType>('viewed');
  const [myViews, setMyViews] = useState<ViewedUser[]>([]);
  const [myVisitors, setMyVisitors] = useState<ViewedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<ViewedUser | null>(null);

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  };

  const formatDistance = (km: number): string => {
    if (km < 1) return '< 1km';
    if (km < 1000) return `${km}km`;
    return `${Math.round(km / 100) / 10}k km`;
  };

  const formatOnlineStatus = (lastSeenAt?: string): { text: string; isOnline: boolean } => {
    if (!lastSeenAt) return { text: 'Offline', isOnline: false };
    
    const lastSeen = new Date(lastSeenAt);
    const now = new Date();
    const diffMs = now.getTime() - lastSeen.getTime();
    const diffMinutes = Math.floor(diffMs / 60000);
    
    if (diffMinutes < 5) {
      return { text: 'Online', isOnline: true };
    }
    
    if (diffMinutes < 60) {
      return { text: `Last seen ${diffMinutes}m ago`, isOnline: false };
    }
    
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) {
      return { text: `Last seen ${diffHours}h ago`, isOnline: false };
    }
    
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) {
      return { text: `Last seen ${diffDays}d ago`, isOnline: false };
    }
    
    return { text: `Last seen ${lastSeen.toLocaleDateString()}`, isOnline: false };
  };

  useEffect(() => {
    fetchViews();
  }, [currentUserId]);

  // Silent refresh every 30 seconds to update online statuses without showing loading
  useEffect(() => {
    const interval = setInterval(() => {
      fetchViews(true); // Silent refresh
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, [currentUserId]);

  const fetchViews = async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const config = {
        headers: { Authorization: `Bearer ${token}` },
      };

      // Получить просмотры, которые сделал пользователь
      const myViewsResponse = await axios.get(
        `http://localhost:3001/api/activity/${currentUserId}/getMyViews`,
        config
      );

      // Получить просмотры от других пользователей
      const myVisitorsResponse = await axios.get(
        `http://localhost:3001/api/activity/${currentUserId}/views`,
        config
      );

      setMyViews(myViewsResponse.data.views || []);
      setMyVisitors(myVisitorsResponse.data.views || []);
    } catch (err: any) {
      console.error('Error fetching views:', err);
      if (err.response?.status === 404) {
        setMyViews([]);
        setMyVisitors([]);
      } else {
        setError('Failed to load history');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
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

  const currentProfiles = activeTab === 'viewed' ? myViews : myVisitors;

  if (loading) {
    return (
      <div className="history-container">
        <div className="loading">Loading history...</div>
      </div>
    );
  }

  return (
    <div className="history-container">
      <div className="history-header">
        <h2>Profile History</h2>
      </div>

      <div className="history-tabs">
        <button
          className={`tab-button ${activeTab === 'viewed' ? 'active' : ''}`}
          onClick={() => setActiveTab('viewed')}
        >
          👁️ Viewed by Me
          <span className="tab-count">{myViews.length}</span>
        </button>
        <button
          className={`tab-button ${activeTab === 'visitors' ? 'active' : ''}`}
          onClick={() => setActiveTab('visitors')}
        >
          👤 My Visitors
          <span className="tab-count">{myVisitors.length}</span>
        </button>
      </div>

      {error && (
        <div className="error-message">
          {error}
          <button onClick={fetchViews} className="retry-button">Retry</button>
        </div>
      )}

      <div className="history-list">
        {currentProfiles.length === 0 ? (
          <div className="no-history">
            <p>
              {activeTab === 'viewed'
                ? 'You haven\'t viewed any profiles yet'
                : 'No one has visited your profile yet'}
            </p>
          </div>
        ) : (
          currentProfiles.map((user, index) => {
            const userId = activeTab === 'viewed' ? user.viewed_id : user.viewer_id;
            const photoUrl = user.profile_photo 
              ? `http://localhost:3001/uploads/${user.profile_photo}` 
              : '/example_image.jpeg';
            
            return (
              <div 
                key={`${userId}-${index}`} 
                className="history-item"
                onClick={() => setSelectedUser(user)}
              >
                <div className="history-item-avatar">
                  <img src={photoUrl} alt={`${user.first_name} ${user.last_name}`} />
                </div>
                <div className="history-item-content">
                  <div className="history-item-name">
                    {user.first_name} {user.last_name}
                    {user.age && <span className="history-item-age">, {user.age}</span>}
                  </div>
                  {(user.city || user.country) && (
                    <div className="history-item-location">
                      📍 {user.city}{user.city && user.country && ', '}{user.country}
                    </div>
                  )}
                  {user.interests && user.interests.length > 0 && (
                    <div className="history-item-interests">
                      {user.interests.slice(0, 3).map((interest, idx) => (
                        <span key={idx} className="interest-badge">{interest}</span>
                      ))}
                    </div>
                  )}
                  <div className="history-item-time">
                    👁️ {formatTime(user.created_at)}
                  </div>
                </div>
                <div className="history-item-rating">
                  <span className="rating-value">⭐ {user.fame_rating || 0}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {selectedUser && (
        <ProfileModal
          profile={selectedUser}
          currentUserId={currentUserId}
          onClose={() => setSelectedUser(null)}
        />
      )}
    </div>
  );
};

export default History;
