import React, { useState, useEffect, useCallback } from 'react';
import './EditProfile.css';
import api from '../services/api';
import { sanitizeInput } from '../utils/validation';

interface EditProfileProps {
  userId: number;
  onBack: () => void;
  onSave?: () => void;
  onProfileCheck?: (isComplete: boolean) => void;
  onToast?: (message: string, icon: string) => void;
}

const EditProfile: React.FC<EditProfileProps> = ({
  userId,
  onBack,
  onSave,
  onProfileCheck,
  onToast,
}) => {
  const [formData, setFormData] = useState({
    email: '',
    first_name: '',
    last_name: '',
    age: '',
    gender: '',
    sexual_preference: '',
    biography: '',
    interests: [] as string[],
    latitude: null as number | null,
    longitude: null as number | null,
  });
  const [photos, setPhotos] = useState<any[]>([]);
  const [cityInput, setCityInput] = useState('');
  const [locationName, setLocationName] = useState('');
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [citySuggestions, setCitySuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchTimeoutRef = React.useRef<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const availableInterests = [
    'Music',
    'Art',
    'Dancing',
    'Meditation',
    'Yoga',
    'Sports',
    'Cooking',
    'Reading',
    'Travel',
    'Photography',
    'Gaming',
    'Movies',
    'Theater',
    'Learning',
    'Cycling',
  ];

  useEffect(() => {
    loadProfile();
  }, [userId]);

  const loadProfile = async () => {
    try {
      setLoading(true);

      // Check if we have cached profile data in localStorage for current user
      // Only use cache if it's less than 5 minutes old
      const cacheKey = `profile_cache_${userId}`;
      const cached = localStorage.getItem(cacheKey);

      let userProfile;
      if (cached) {
        const parsed = JSON.parse(cached);
        const cacheAge = Date.now() - parsed.timestamp;
        if (cacheAge < 5 * 60 * 1000) {
          userProfile = parsed.data;
        } else {
          userProfile = await api.getProfile(userId);
          localStorage.setItem(
            cacheKey,
            JSON.stringify({ data: userProfile, timestamp: Date.now() }),
          );
        }
      } else {
        userProfile = await api.getProfile(userId);
        localStorage.setItem(
          cacheKey,
          JSON.stringify({ data: userProfile, timestamp: Date.now() }),
        );
      }

      if (userProfile) {
        const email = (userProfile as any).email || '';
        const lat = (userProfile as any).latitude;
        const lon = (userProfile as any).longitude;
        const city = (userProfile as any).city;
        const country = (userProfile as any).country;

        setFormData({
          email,
          first_name:
            (userProfile as any).first_name ||
            (userProfile as any).firstName ||
            '',
          last_name:
            (userProfile as any).last_name ||
            (userProfile as any).lastName ||
            '',
          age: userProfile.age?.toString() || '',
          gender: userProfile.gender || '',
          sexual_preference:
            (userProfile as any).sexual_preference ||
            (userProfile as any).sexualPreference ||
            '',
          biography: userProfile.biography || '',
          interests: userProfile.interests || [],
          latitude: lat || null,
          longitude: lon || null,
        });

        // Load photos
        if ((userProfile as any).photos) {
          setPhotos((userProfile as any).photos);
        }

        // Prefer server-provided city/country to avoid extra reverse geocode call
        if (city && country) {
          setLocationName(`${city}, ${country}`);
        } else if (lat && lon) {
          const location = await reverseGeocode(lat, lon);
          if (location) {
            setLocationName(location);
          }
        }

        // Проверяем заполненность профиля на основе загруженных данных
        const firstName =
          (userProfile as any).first_name || (userProfile as any).firstName;
        const lastName =
          (userProfile as any).last_name || (userProfile as any).lastName;
        const gender = userProfile.gender;
        const sexualPref =
          (userProfile as any).sexual_preference ||
          (userProfile as any).sexualPreference;
        const bio = userProfile.biography;
        const age = userProfile.age;
        const interests = userProfile.interests || [];
        const photoCount =
          ((userProfile as any).photos && (userProfile as any).photos.length) ||
          0;

        const isComplete = !!(
          firstName &&
          lastName &&
          gender &&
          sexualPref &&
          bio &&
          age &&
          lat &&
          lon &&
          interests.length > 0 &&
          photoCount > 0
        );

        if (onProfileCheck) {
          onProfileCheck(isComplete);
        }
      }
    } catch (err: any) {
      setError('Failed to load profile: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const toggleInterest = useCallback((interest: string) => {
    setFormData((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((i) => i !== interest)
        : [...prev.interests, interest],
    }));
  }, []);

  const reverseGeocode = async (lat: number, lon: number) => {
    try {
      const result = await api.reverseGeocode(lat, lon);
      return result.city && result.country
        ? `${result.city}, ${result.country}`
        : null;
    } catch (error) {
      console.error('Reverse geocoding error:', error);
      return null;
    }
  };

  const handleAutoDetectLocation = async () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser');
      return;
    }

    setLoadingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;

        setFormData((prev) => ({
          ...prev,
          latitude: lat,
          longitude: lon,
        }));

        const location = await reverseGeocode(lat, lon);
        if (location) {
          setLocationName(location);
          setSuccess(`Location set to ${location}`);
        } else {
          setSuccess('Location detected successfully!');
        }

        setLoadingLocation(false);
        setTimeout(() => setSuccess(''), 3000);
      },
      (error) => {
        setLoadingLocation(false);
        setError('Failed to detect location. Please enter city manually.');
        setTimeout(() => setError(''), 3000);
      },
    );
  };

  const handleCitySubmit = async () => {
    const sanitizedCityInput = sanitizeInput(cityInput.trim());
    if (!sanitizedCityInput) {
      setError('Please enter a city name');
      return;
    }

    setLoadingLocation(true);
    setShowSuggestions(false);
    try {
      // Using Nominatim (OpenStreetMap) API for geocoding
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(sanitizedCityInput)}&format=json&limit=1&accept-language=en`,
      );
      const data = await response.json();

      if (data && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lon = parseFloat(data[0].lon);

        setFormData((prev) => ({
          ...prev,
          latitude: lat,
          longitude: lon,
        }));

        // Extract city and country from display_name or address
        const address = data[0].address || {};
        const city =
          address.city ||
          address.town ||
          address.village ||
          address.state ||
          data[0].name;
        const country = address.country || '';
        const locationDisplay = country
          ? `${city}, ${country}`
          : data[0].display_name;

        setLocationName(locationDisplay);
        setSuccess(`Location set to ${locationDisplay}`);
        setCityInput('');
        setTimeout(() => setSuccess(''), 3000);
      } else {
        setError('City not found. Please try another name.');
      }
    } catch (error) {
      setError('Failed to geocode city. Please try again.');
    } finally {
      setLoadingLocation(false);
    }
  };

  const handleCityInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setCityInput(value);

      // Clear previous timeout
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }

      if (value.length < 2) {
        setCitySuggestions([]);
        setShowSuggestions(false);
        return;
      }

      // Debounce: wait 500ms after user stops typing
      searchTimeoutRef.current = setTimeout(async () => {
        try {
          const data = await api.searchGeocode(value);
          if (data && data.length > 0) {
            setCitySuggestions(data);
            setShowSuggestions(true);
          } else {
            setCitySuggestions([]);
            setShowSuggestions(false);
          }
        } catch (error) {
          console.error('Failed to fetch city suggestions:', error);
          setCitySuggestions([]);
          setShowSuggestions(false);
        }
      }, 500);
    },
    [],
  );

  const selectCity = (suggestion: any) => {
    const lat = parseFloat(suggestion.lat);
    const lon = parseFloat(suggestion.lon);

    setFormData((prev) => ({
      ...prev,
      latitude: lat,
      longitude: lon,
    }));

    const address = suggestion.address || {};
    const city =
      address.city ||
      address.town ||
      address.village ||
      address.state ||
      suggestion.name;
    const country = address.country || '';
    const locationDisplay = country
      ? `${city}, ${country}`
      : suggestion.display_name;

    setLocationName(locationDisplay);
    setCityInput('');
    setCitySuggestions([]);
    setShowSuggestions(false);
    setSuccess(`Location set to ${locationDisplay}`);
    setTimeout(() => setSuccess(''), 3000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      const updateData = {
        email: sanitizeInput((formData.email || '').trim()),
        first_name: sanitizeInput((formData.first_name || '').trim()),
        last_name: sanitizeInput((formData.last_name || '').trim()),
        age: parseInt(formData.age),
        gender: sanitizeInput((formData.gender || '').trim()),
        sexual_preference: sanitizeInput(
          (formData.sexual_preference || '').trim(),
        ),
        biography: sanitizeInput((formData.biography || '').trim()),
        interests: formData.interests.map((i) => sanitizeInput(i.trim())),
        latitude: formData.latitude,
        longitude: formData.longitude,
      };

      await api.updateProfile(userId, updateData);

      // Invalidate profile cache after successful update
      localStorage.removeItem(`profile_cache_${userId}`);

      // Show toast notification if callback provided, otherwise use inline message
      if (onToast) {
        onToast('Profile updated successfully!', '✅');
      } else {
        setSuccess('Profile updated successfully!');
        setTimeout(() => setSuccess(''), 3000);
      }

      // Вызываем callback для перепроверки профиля
      if (onProfileCheck) {
        onProfileCheck(true);
      }
      if (onSave) {
        onSave();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (photos.length >= 5) {
      setError('Maximum 5 photos allowed');
      setTimeout(() => setError(''), 3000);
      return;
    }

    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file');
      setTimeout(() => setError(''), 3000);
      return;
    }

    try {
      setUploadingPhoto(true);
      setError('');
      const isFirst = photos.length === 0;
      const response = await api.uploadPhoto(userId, file, isFirst);
      setSuccess('Photo uploaded successfully!');
      setTimeout(() => setSuccess(''), 3000);

      // Add new photo to local state instead of full reload
      if (response && response.photo) {
        setPhotos((prev) => [...prev, response.photo]);
      } else {
        // Fallback: reload if response doesn't have photo data
        await loadProfile();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to upload photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDeletePhoto = async (photoId: number) => {
    if (!confirm('Are you sure you want to delete this photo?')) return;

    try {
      await api.deletePhoto(userId, photoId);
      setSuccess('Photo deleted successfully!');
      setTimeout(() => setSuccess(''), 3000);

      // Update local state instead of full reload
      setPhotos((prev) => prev.filter((photo) => photo.id !== photoId));
    } catch (err: any) {
      setError(err.message || 'Failed to delete photo');
    }
  };

  const handleSetProfilePicture = async (photoId: number) => {
    try {
      await api.setProfilePicture(userId, photoId);
      setSuccess('Profile picture updated!');
      setTimeout(() => setSuccess(''), 3000);

      // Update local state instead of full reload
      setPhotos((prev) =>
        prev.map((photo) => ({
          ...photo,
          is_profile_picture: photo.id === photoId,
        })),
      );
    } catch (err: any) {
      setError(err.message || 'Failed to set profile picture');
    }
  };

  if (loading) {
    return <div className="loading">Loading profile...</div>;
  }

  return (
    <div className="edit-profile-container">
      <div className="edit-profile-header">
        <button onClick={onBack} className="back-button">
          ← Back to Profiles
        </button>
        <h2>Edit Profile</h2>
      </div>

      <form onSubmit={handleSubmit} className="edit-profile-form">
        {error && <div className="error-message">{error}</div>}
        {success && <div className="success-message">{success}</div>}

        <div className="form-group">
          <label htmlFor="email">Email *</label>
          <input
            type="email"
            id="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            required
          />
        </div>

        {/* Photo Gallery Section */}
        <div className="form-section">
          <h3>Photos ({photos.length}/5)</h3>
          <div className="photo-gallery">
            {photos.map((photo: any) => (
              <div
                key={photo.id}
                className={`photo-item ${photo.is_profile_picture ? 'profile-picture' : ''}`}
              >
                <img
                  src={`http://localhost:3001/uploads/${photo.filename}`}
                  alt="Profile"
                />
                {photo.is_profile_picture && (
                  <span className="profile-badge">Main</span>
                )}
                <div className="photo-actions">
                  {!photo.is_profile_picture && (
                    <button
                      type="button"
                      onClick={() => handleSetProfilePicture(photo.id)}
                      className="btn-set-main"
                      title="Set as main photo"
                    >
                      ⭐ Set Main
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeletePhoto(photo.id)}
                    className="btn-delete"
                    title="Delete photo"
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            ))}
            {photos.length < 5 && (
              <div className="photo-item photo-upload">
                <label htmlFor="photo-upload" className="upload-label">
                  <span className="upload-icon">+</span>
                  <span>Add Photo</span>
                  <input
                    type="file"
                    id="photo-upload"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                    style={{ display: 'none' }}
                  />
                </label>
                {uploadingPhoto && (
                  <div className="uploading">Uploading...</div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="first_name">First Name *</label>
            <input
              type="text"
              id="first_name"
              name="first_name"
              value={formData.first_name}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="last_name">Last Name *</label>
            <input
              type="text"
              id="last_name"
              name="last_name"
              value={formData.last_name}
              onChange={handleChange}
              required
            />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="age">Age *</label>
            <input
              type="number"
              id="age"
              name="age"
              value={formData.age}
              onChange={handleChange}
              min="18"
              max="120"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="gender">Gender *</label>
            <select
              id="gender"
              name="gender"
              value={formData.gender}
              onChange={handleChange}
              required
            >
              <option value="">Select gender</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="sexual_preference">Sexual Preference *</label>
          <select
            id="sexual_preference"
            name="sexual_preference"
            value={formData.sexual_preference}
            onChange={handleChange}
            required
          >
            <option value="">Select preference</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="both">Both</option>
          </select>
        </div>

        <div className="form-group">
          <label>Location</label>
          <div className="location-controls">
            <button
              type="button"
              className="location-button"
              onClick={handleAutoDetectLocation}
              disabled={loadingLocation}
            >
              {loadingLocation ? '📍 Detecting...' : '📍 Auto-detect Location'}
            </button>

            <div className="city-input-group">
              <div className="city-autocomplete">
                <input
                  type="text"
                  placeholder="Or enter city name..."
                  value={cityInput}
                  onChange={handleCityInputChange}
                  onKeyPress={(e) =>
                    e.key === 'Enter' &&
                    (e.preventDefault(), handleCitySubmit())
                  }
                  onFocus={() =>
                    citySuggestions.length > 0 && setShowSuggestions(true)
                  }
                  onBlur={() =>
                    setTimeout(() => setShowSuggestions(false), 200)
                  }
                  disabled={loadingLocation}
                />
                {showSuggestions && citySuggestions.length > 0 && (
                  <div className="city-suggestions">
                    {citySuggestions.map((suggestion, index) => {
                      const address = suggestion.address || {};
                      const city =
                        address.city ||
                        address.town ||
                        address.village ||
                        address.state ||
                        suggestion.name;
                      const country = address.country || '';
                      const displayText = country
                        ? `${city}, ${country}`
                        : suggestion.display_name;

                      return (
                        <div
                          key={index}
                          className="city-suggestion-item"
                          onClick={() => selectCity(suggestion)}
                        >
                          📍 {displayText}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
          {locationName && (
            <div className="location-display">
              📍 <strong>{locationName}</strong>
            </div>
          )}
        </div>

        <div className="form-group">
          <label htmlFor="biography">Biography</label>
          <textarea
            id="biography"
            name="biography"
            value={formData.biography}
            onChange={handleChange}
            rows={4}
            placeholder="Tell us about yourself..."
            maxLength={500}
          />
          <small>{formData.biography.length}/500 characters</small>
        </div>

        <div className="form-group">
          <label>Interests (select up to 5)</label>
          <div className="interests-grid">
            {availableInterests.map((interest) => (
              <button
                key={interest}
                type="button"
                className={`interest-button ${formData.interests.includes(interest) ? 'selected' : ''}`}
                onClick={() => toggleInterest(interest)}
                disabled={
                  formData.interests.length >= 5 &&
                  !formData.interests.includes(interest)
                }
              >
                {interest}
              </button>
            ))}
          </div>
          <small>{formData.interests.length}/5 selected</small>
        </div>

        <button type="submit" className="submit-button">
          Save Profile
        </button>
      </form>
    </div>
  );
};

export default EditProfile;
