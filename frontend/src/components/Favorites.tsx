import React, { useState, useEffect } from 'react';
import axios from 'axios';
import api from '../services/api';
import './Favorites.css';
import ProfileModal from './ProfileModal';

interface LikedUser {
  liked_id?: number;
  liker_id?: number;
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

interface FavoritesProps {
  currentUserId: number;
}

const Favorites: React.FC<FavoritesProps> = ({ currentUserId }) => {
  const [myLikes, setMyLikes] = useState<LikedUser[]>([]);
  const [likedByOthers, setLikedByOthers] = useState<LikedUser[]>([]);
  const [activeTab, setActiveTab] = useState<'myLikes' | 'likedMe'>('myLikes');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<LikedUser | null>(null);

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
    fetchLikes();
  }, [currentUserId]);

  // Silent refresh every 30 seconds to update online statuses without showing loading
  useEffect(() => {
    const interval = setInterval(() => {
      fetchLikes(true); // Silent refresh
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, [currentUserId]);

  const fetchLikes = async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const config = {
        headers: { Authorization: `Bearer ${token}` },
      };

      // Получить лайки, которые поставил пользователь
      const myLikesResponse = await axios.get(
        `http://localhost:3001/api/activity/${currentUserId}/likes`,
        config
      );

      // Получить лайки, которые поставили пользователю
      const likedMeResponse = await axios.get(
        `http://localhost:3001/api/activity/${currentUserId}/likedByOthers`,
        config
      );

      setMyLikes(myLikesResponse.data.likes || []);
      setLikedByOthers(likedMeResponse.data.likes || []);
    } catch (err: any) {
      console.error('Error fetching likes:', err);
      if (err.response?.status === 404) {
        setMyLikes([]);
        setLikedByOthers([]);
      } else {
        setError('Failed to load favorites');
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

  const renderUserList = (users: LikedUser[], isMyLikes: boolean) => {
    if (users.length === 0) {
      return (
        <div className="no-favorites">
          <p>{isMyLikes ? 'You haven\'t liked anyone yet' : 'No one has liked you yet'}</p>
        </div>
      );
    }

    return (
      <div className="favorites-list">
        {users.map((user, index) => {
          const userId = isMyLikes ? user.liked_id : user.liker_id;
          const photoUrl = user.profile_photo 
            ? `http://localhost:3001/uploads/${user.profile_photo}` 
            : '/example_image.jpeg';
          
          return (
            <div 
              key={`${userId}-${index}`} 
              className="favorite-item"
              onClick={() => setSelectedUser(user)}
            >
              <div className="favorite-avatar">
                <img src={photoUrl} alt={`${user.first_name} ${user.last_name}`} />
              </div>
              <div className="favorite-content">
                <div className="favorite-name">
                  {user.first_name} {user.last_name}
                </div>
                <div className="favorite-time">
                  ❤️ {formatTime(user.created_at)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="favorites-container">
        <div className="loading">Loading favorites...</div>
      </div>
    );
  }

  return (
    <div className="favorites-container">
      <div className="favorites-header">
        <h2>Favorites</h2>
        <div className="favorites-tabs">
          <button
            className={`tab-button ${activeTab === 'myLikes' ? 'active' : ''}`}
            onClick={() => setActiveTab('myLikes')}
          >
            I Liked ({myLikes.length})
          </button>
          <button
            className={`tab-button ${activeTab === 'likedMe' ? 'active' : ''}`}
            onClick={() => setActiveTab('likedMe')}
          >
            Liked Me ({likedByOthers.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="error-message">
          {error}
          <button onClick={fetchLikes} className="retry-button">Retry</button>
        </div>
      )}

      {activeTab === 'myLikes' && renderUserList(myLikes, true)}
      {activeTab === 'likedMe' && renderUserList(likedByOthers, false)}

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

export default Favorites;
