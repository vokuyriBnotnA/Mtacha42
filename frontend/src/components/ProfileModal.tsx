import React, { useState, useEffect } from 'react';
import api from '../services/api';
import './ProfileModal.css';

interface ProfileModalProps {
  profile: any;
  currentUserId: number;
  onClose: () => void;
  onProfileUpdate?: (updatedProfile: any) => void;
}

const ProfileModal: React.FC<ProfileModalProps> = ({ 
  profile, 
  currentUserId, 
  onClose,
  onProfileUpdate 
}) => {
  const [isLiked, setIsLiked] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const [reportingFake, setReportingFake] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  const [fullProfile, setFullProfile] = useState<any>(null);

  useEffect(() => {
    if (profile) {
      loadFullProfile();
      checkIfLiked(getProfileId());
      checkIfBlocked(getProfileId());
      recordView(getProfileId());
      setCurrentPhotoIndex(0);
    }
  }, [profile]);

  const getProfileId = () => {
    return profile.id || profile.liked_id || profile.liker_id || profile.viewed_id || profile.viewer_id;
  };

  const loadFullProfile = async () => {
    try {
      const profileId = getProfileId();
      const full = await api.getProfile(profileId, currentUserId);
      
      // If city and country are empty, try to get them from reverse geocoding
      let finalProfile = {
        ...full,
        city: full.city || (profile as any).city,
        country: full.country || (profile as any).country,
        distance: (full as any).distance !== undefined ? (full as any).distance : (profile as any).distance,
        last_seen_at: (full as any).last_seen_at || (profile as any).last_seen_at,
      };

      // If still no city/country (or "Unknown") but have coordinates, try reverse geocoding
      if ((!finalProfile.city || finalProfile.city === 'Unknown' || 
           !finalProfile.country || finalProfile.country === 'Unknown') && 
          (full as any).latitude && (full as any).longitude) {
        try {
          const location = await api.reverseGeocode((full as any).latitude, (full as any).longitude);
          finalProfile = {
            ...finalProfile,
            city: (finalProfile.city && finalProfile.city !== 'Unknown') ? finalProfile.city : location.city,
            country: (finalProfile.country && finalProfile.country !== 'Unknown') ? finalProfile.country : location.country,
          };
        } catch (error) {
          console.error('Reverse geocoding error:', error);
        }
      }

      setFullProfile(finalProfile);
    } catch (error) {
      console.error('Failed to load full profile:', error);
      setFullProfile(profile);
    }
  };

  const checkIfLiked = async (profileId: number) => {
    try {
      const result = await api.checkLike(currentUserId, profileId);
      setIsLiked(result.liked);
    } catch (error: any) {
      console.error('Check like error:', error);
      setIsLiked(false);
    }
  };

  const checkIfBlocked = async (profileId: number) => {
    try {
      const result = await api.checkBlock(currentUserId, profileId);
      setIsBlocked(result.blocked);
    } catch (error: any) {
      console.error('Check block error:', error);
      setIsBlocked(false);
    }
  };

  const recordView = async (viewedId: number) => {
    try {
      const token = localStorage.getItem('token');
      await fetch(`http://localhost:3001/api/activity/${currentUserId}/view`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ viewedId }),
      });
    } catch (error: any) {
      console.error('Record view error:', error);
    }
  };

  const handleLike = async () => {
    const profileId = getProfileId();
    try {
      if (isLiked) {
        await api.unlikeProfile(currentUserId, profileId);
        setIsLiked(false);
        if (onProfileUpdate) {
          onProfileUpdate({ ...profile, fameRating: Math.max((profile.fameRating || profile.fame_rating || 0) - 1, 0) });
        }
      } else {
        await api.likeProfile(currentUserId, profileId);
        setIsLiked(true);
        if (onProfileUpdate) {
          onProfileUpdate({ ...profile, fameRating: (profile.fameRating || profile.fame_rating || 0) + 1 });
        }
      }
    } catch (error: any) {
      console.error('Like/Unlike error:', error);
      showToast('Failed to like/unlike profile', 'error');
    }
  };

  const handleBlock = async () => {
    const profileId = getProfileId();
    try {
      if (isBlocked) {
        await api.unblockUser(currentUserId, profileId);
        setIsBlocked(false);
        showToast('User unblocked successfully', 'success');
      } else {
        await api.blockUser(currentUserId, profileId);
        setIsBlocked(true);
        showToast('User blocked successfully', 'success');
      }
    } catch (error: any) {
      showToast(error.message || 'Failed to block/unblock user', 'error');
    }
  };

  const handleMarkFake = async () => {
    if (reportingFake) return;
    const profileId = getProfileId();
    setReportingFake(true);
    try {
      await api.markFakeProfile(currentUserId, profileId);
      showToast('Profile hidden as fake', 'success');
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (error: any) {
      showToast(error.message || 'Failed to mark profile as fake', 'error');
    } finally {
      setReportingFake(false);
    }
  };

  const showToast = (message: string, type: 'success' | 'error') => {
    setToastMessage(message);
    setToastType(type);
    setTimeout(() => {
      setToastMessage('');
    }, 2500);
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

  const formatDistance = (km: number): string => {
    if (km < 1) return '< 1km';
    if (km < 1000) return `${km}km`;
    return `${Math.round(km / 100) / 10}k km`;
  };

  const displayProfile = fullProfile || profile;
  
  // Handle photos - they can be in different formats:
  // 1. Array of photo objects with filename: [{id: 1, filename: 'photo.jpg', is_profile_picture: true}]
  // 2. Array of filename strings: ['photo1.jpg', 'photo2.jpg']
  // 3. Single profile_photo string: 'photo.jpg'
  const rawPhotos = displayProfile.photos || [];
  const photos = Array.isArray(rawPhotos) 
    ? rawPhotos.map((photo: any) => typeof photo === 'string' ? photo : photo.filename).filter(Boolean)
    : (displayProfile.profile_photo ? [displayProfile.profile_photo] : []);
  
  const firstName = displayProfile.first_name || displayProfile.firstName || '';
  const lastName = displayProfile.last_name || displayProfile.lastName || '';
  const age = displayProfile.age;
  const gender = displayProfile.gender;
  const biography = displayProfile.biography;
  const interests = displayProfile.interests || [];
  const fameRating = displayProfile.fame_rating ?? displayProfile.fameRating ?? 0;
  const city = displayProfile.city;
  const country = displayProfile.country;
  const distance = displayProfile.distance;
  const lastSeenAt = displayProfile.last_seen_at || displayProfile.lastSeenAt;

  return (
    <>
      {toastMessage && (
        <div className={`toast-banner ${toastType}`}>
          {toastMessage}
        </div>
      )}
      <div className="profile-modal-overlay" onClick={onClose}>
        <div className="profile-modal" onClick={(e) => e.stopPropagation()}>
          <button className="modal-close" onClick={onClose}>✕</button>
          
          <div className="modal-image">
            <img 
              src={photos[currentPhotoIndex] ? `http://localhost:3001/uploads/${photos[currentPhotoIndex]}` : '/example_image.jpeg'} 
              alt={firstName} 
            />
            {photos.length > 1 && (
              <>
                <button 
                  className="photo-nav photo-prev" 
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentPhotoIndex(prev => prev === 0 ? photos.length - 1 : prev - 1);
                  }}
                >
                  ‹
                </button>
                <button 
                  className="photo-nav photo-next" 
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentPhotoIndex(prev => prev === photos.length - 1 ? 0 : prev + 1);
                  }}
                >
                  ›
                </button>
                <div className="photo-indicators">
                  {photos.map((_: any, idx: number) => (
                    <span 
                      key={idx} 
                      className={`photo-indicator ${idx === currentPhotoIndex ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentPhotoIndex(idx);
                      }}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="modal-content">
            <h2>{firstName} {lastName}</h2>
            <div className="modal-info">
              {(() => {
                const status = formatOnlineStatus(lastSeenAt);
                return (
                  <p className="online-status">
                    <span className={`status-indicator ${status.isOnline ? 'online' : 'offline'}`}></span>
                    {status.text}
                  </p>
                );
              })()}
              {age && <p><strong>Age:</strong> {age}</p>}
              {gender && <p><strong>Gender:</strong> {gender}</p>}
              {(city || country || distance !== undefined) && (
                <p>
                  {(city || country) && (
                    <>
                      <strong>📍 Location:</strong> {city || country || 'Loading...'}{city && country && ', '}{country || ''}
                    </>
                  )}
                  {distance !== undefined && distance !== null && (
                    <span> • {formatDistance(distance)}</span>
                  )}
                </p>
              )}
              <p><strong>⭐ Fame Rating:</strong> {fameRating}</p>
            </div>
            
            {biography && (
              <div className="modal-bio">
                <h3>About</h3>
                <p>{biography}</p>
              </div>
            )}

            {interests && interests.length > 0 && (
              <div className="modal-interests">
                <h3>Interests</h3>
                <div className="interests-tags">
                  {interests.map((interest: string, idx: number) => (
                    <span key={idx} className="interest-tag">{interest}</span>
                  ))}
                </div>
              </div>
            )}

            {getProfileId() !== currentUserId && (
              <>
                <div className="modal-actions">
                  <button 
                    className={`modal-like-btn ${isLiked ? 'liked' : ''}`}
                    onClick={handleLike}
                  >
                    {isLiked ? '💔 Unlike' : '❤️ Like'}
                  </button>
                </div>
                <div className="modal-actions-secondary">
                  <button 
                    className={`modal-block-btn ${isBlocked ? 'blocked' : ''}`}
                    onClick={handleBlock}
                  >
                    {isBlocked ? '✓ Unblock' : '🚫 Block'}
                  </button>
                  <button 
                    className="modal-fake-btn"
                    onClick={handleMarkFake}
                    disabled={reportingFake}
                  >
                    🚩 Mark as Fake
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default ProfileModal;
