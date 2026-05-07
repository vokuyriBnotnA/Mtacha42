import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import type { Profile } from '../types';
import './Profiles.css';
import api from '../services/api';
import ProfileModal from './ProfileModal';
import { sanitizeInput } from '../utils/validation';

interface ProfilesProps {
  currentUserId: number;
}

const Profiles: React.FC<ProfilesProps> = ({ currentUserId }) => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [locationCache, setLocationCache] = useState<Map<string, string>>(
    new Map(),
  );
  const [currentUserCoords, setCurrentUserCoords] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const profilesLimit = 100;
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMoreProfiles, setHasMoreProfiles] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Filters state
  const [showFilters, setShowFilters] = useState(false);
  const [locationFilter, setLocationFilter] = useState('');
  const [locationCoords, setLocationCoords] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const [citySuggestions, setCitySuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [ageRangeFilter, setAgeRangeFilter] = useState({ min: 18, max: 99 });
  const [fameRatingFilter, setFameRatingFilter] = useState({
    min: 0,
    max: 100,
  });
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const searchTimeoutRef = useRef<number | null>(null);
  const maxAge = useMemo(
    () => Math.max(...profiles.map((p) => p.age || 0), 99),
    [profiles],
  );

  // Carousel state: index of profile currently centered
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [direction, setDirection] = useState<'left' | 'right' | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);

  // Ref for filters panel
  const filtersBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadProfiles();
    loadCurrentUserProfile();
  }, []);

  const loadCurrentUserProfile = async () => {
    try {
      const profile = await api.getProfile(currentUserId);
      const lat = (profile as any).latitude;
      const lon = (profile as any).longitude;
      if (lat && lon) {
        setCurrentUserCoords({ lat, lon });
      }
    } catch (error) {
      console.error('Failed to load current user profile:', error);
    }
  };

  // Функция расчета расстояния по формуле Haversine
  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number => {
    const R = 6371; // Радиус Земли в км
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  };

  const formatDistance = (km: number): string => {
    if (km < 1) return '< 1km';
    if (km < 1000) return `${km}km`;
    return `${Math.round(km / 100) / 10}k km`;
  };

  // Silent refresh every 30 seconds to update online statuses without showing loading
  useEffect(() => {
    const interval = setInterval(() => {
      loadProfiles(true); // Silent refresh
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, []);

  // Close filters when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        filtersBarRef.current &&
        !filtersBarRef.current.contains(event.target as Node)
      ) {
        setShowFilters(false);
      }
    };

    if (showFilters) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showFilters]);

  const applyCachedLocation = useCallback(
    (profile: Profile): Profile => {
      const lat = (profile as any).latitude;
      const lon = (profile as any).longitude;

      if (!lat || !lon) return profile;

      const cacheKey = `${lat.toFixed(1)},${lon.toFixed(1)}`;
      const cached = locationCache.get(cacheKey);

      // Calculate distance if we already know current user coords
      const distance = currentUserCoords
        ? calculateDistance(
            currentUserCoords.lat,
            currentUserCoords.lon,
            lat,
            lon,
          )
        : (profile as any).distance;

      if (cached) {
        const [city, country] = cached.split(', ');
        return { ...profile, city, country, distance } as Profile;
      }

      // If no cache, return profile with distance (city/country should already be in profile from API)
      const enriched = { ...profile } as any;
      if (distance !== undefined) {
        enriched.distance = distance;
      }
      return enriched as Profile;
    },
    [locationCache, currentUserCoords],
  );

  const loadProfiles = async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError('');

    try {
      const response = await api.getProfiles(1, profilesLimit, currentUserId);
      // Immediately enrich with cached locations/distances to avoid flicker
      setProfiles(response.profiles.map(applyCachedLocation));
      setCurrentPage(1);
      setHasMoreProfiles(response.profiles.length === profilesLimit);

      // НЕ геокодируем все профили сразу - только видимые
    } catch (error: any) {
      setError(error.message);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  // Геокодируем только видимые профили (текущий и соседние)
  useEffect(() => {
    if (profiles.length > 0) {
      geocodeVisibleProfiles();
    }
  }, [currentIndex, profiles]);

  const loadMoreProfiles = async () => {
    if (isLoadingMore || !hasMoreProfiles) return;
    setIsLoadingMore(true);
    try {
      const nextPage = currentPage + 1;
      const response = await api.getProfiles(
        nextPage,
        profilesLimit,
        currentUserId,
      );
      const newProfiles = response.profiles.map(applyCachedLocation);
      setProfiles((prev) => [...prev, ...newProfiles]);
      setCurrentPage(nextPage);
      setHasMoreProfiles(response.profiles.length === profilesLimit);
    } catch (error) {
      console.error('Failed to load more profiles:', error);
    } finally {
      setIsLoadingMore(false);
    }
  };

  useEffect(() => {
    const remaining = profiles.length - (currentIndex + 1);
    if (remaining <= 5) {
      loadMoreProfiles();
    }
  }, [currentIndex, profiles.length, hasMoreProfiles]);

  const geocodeVisibleProfiles = async () => {
    const indicesToGeocode = [
      currentIndex - 2,
      currentIndex - 1,
      currentIndex,
      currentIndex + 1,
      currentIndex + 2,
      currentIndex + 3,
    ].filter((i) => i >= 0 && i < filteredProfiles.length);

    // Build a list of profiles that actually need geocoding
    const profilesToGeocode = indicesToGeocode
      .map((index) => filteredProfiles[index])
      .filter((profile) => {
        if (!profile) return false;
        // Geocode if missing OR if set to "Unknown"
        const needsGeocoding =
          !profile.city ||
          profile.city === 'Unknown' ||
          !profile.country ||
          profile.country === 'Unknown';
        return needsGeocoding;
      });

    // Limit concurrent geocoding requests to avoid blocking UI/network
    for (let i = 0; i < profilesToGeocode.length; i += 3) {
      const batch = profilesToGeocode.slice(i, i + 3);
      await Promise.all(batch.map((profile) => geocodeProfile(profile)));
    }
  };

  const geocodeProfile = async (profile: Profile) => {
    const lat = (profile as any).latitude;
    const lon = (profile as any).longitude;

    if (!lat || !lon) return;

    // Рассчитываем расстояние если есть координаты текущего пользователя
    let distance: number | undefined;
    if (currentUserCoords) {
      distance = calculateDistance(
        currentUserCoords.lat,
        currentUserCoords.lon,
        lat,
        lon,
      );
    }

    // Если уже все есть (город, страна - но не "Unknown" - и расстояние), ничего не делаем
    if (
      profile.city &&
      profile.city !== 'Unknown' &&
      profile.country &&
      profile.country !== 'Unknown' &&
      (profile as any).distance !== undefined
    ) {
      return;
    }

    // Округляем до 1 знака для лучшего попадания в кеш (~11км точность)
    const cacheKey = `${lat.toFixed(1)},${lon.toFixed(1)}`;

    // Проверяем кеш
    if (locationCache.has(cacheKey)) {
      const cachedLocation = locationCache.get(cacheKey)!;
      const [city, country] = cachedLocation.split(', ');

      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id ? { ...p, city, country, distance } : p,
        ),
      );
      return;
    }

    try {
      const result = await api.reverseGeocode(lat, lon);
      const location = `${result.city}, ${result.country}`;

      setLocationCache((prev) => new Map(prev).set(cacheKey, location));

      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id
            ? { ...p, city: result.city, country: result.country, distance }
            : p,
        ),
      );
    } catch (error) {
      console.error('Geocoding error:', error);
      const unknownLocation = 'Unknown, Unknown';
      setLocationCache((prev) => new Map(prev).set(cacheKey, unknownLocation));
      // Mark profile to avoid endless loading state
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id
            ? { ...p, city: 'Unknown', country: 'Unknown', distance }
            : p,
        ),
      );
    }
  };

  const handleProfileUpdate = (updatedProfile: Profile) => {
    setProfiles((prev) =>
      prev.map((p) => (p.id === updatedProfile.id ? updatedProfile : p)),
    );
  };

  // Get filtered profiles
  const filteredProfiles = useMemo(() => {
    return profiles.filter((profile) => {
      // If user picked a city suggestion with coordinates, filter by distance <= 10km
      if (locationCoords) {
        const plat = (profile as any).latitude;
        const plon = (profile as any).longitude;
        if (!plat || !plon) return false;
        const distanceToTarget = calculateDistance(
          locationCoords.lat,
          locationCoords.lon,
          plat,
          plon,
        );
        if (distanceToTarget > 10) return false; // 10km tolerance
      }

      // Location filter - check both city and country
      if (!locationCoords && locationFilter) {
        const locationLower = locationFilter.toLowerCase();

        // If location contains comma (e.g., "San Francisco, United States"), split and check parts
        if (locationLower.includes(',')) {
          const parts = locationLower.split(',').map((part) => part.trim());
          const cityPart = parts[0];
          const countryPart = parts[1];

          const cityMatch = profile.city?.toLowerCase().includes(cityPart);
          const countryMatch = countryPart
            ? profile.country?.toLowerCase().includes(countryPart)
            : true;

          if (!cityMatch || !countryMatch) {
            return false;
          }
        } else {
          // Simple search in city or country
          const cityMatch = profile.city?.toLowerCase().includes(locationLower);
          const countryMatch = profile.country
            ?.toLowerCase()
            .includes(locationLower);
          const locationMatch = profile.location
            ?.toLowerCase()
            .includes(locationLower);

          if (!cityMatch && !countryMatch && !locationMatch) {
            return false;
          }
        }
      }

      // Age filter
      if (profile.age) {
        if (
          profile.age < ageRangeFilter.min ||
          profile.age > ageRangeFilter.max
        ) {
          return false;
        }
      }

      // Fame rating filter
      const fameRating =
        (profile as any).fame_rating ?? profile.fameRating ?? 0;
      if (
        fameRating < fameRatingFilter.min ||
        fameRating > fameRatingFilter.max
      ) {
        return false;
      }

      // Interest filter - profile must have ALL selected interests
      if (selectedInterests.length > 0 && profile.interests) {
        const hasAllInterests = selectedInterests.every((selectedInterest) =>
          profile.interests!.some(
            (interest) =>
              interest.toLowerCase() === selectedInterest.toLowerCase(),
          ),
        );
        if (!hasAllInterests) {
          return false;
        }
      }

      return true;
    });
  }, [
    profiles,
    locationCoords,
    locationFilter,
    ageRangeFilter,
    fameRatingFilter,
    selectedInterests,
  ]);

  // Get unique interests from all profiles
  const allInterests = Array.from(
    new Set(profiles.flatMap((p) => p.interests || [])),
  ).sort();

  const clearFilters = () => {
    setLocationFilter('');
    setLocationCoords(null);
    setAgeRangeFilter({ min: 18, max: maxAge });
    setFameRatingFilter({ min: 0, max: 100 });
    setSelectedInterests([]);
    setCitySuggestions([]);
    setShowSuggestions(false);
  };

  const toggleInterest = (interest: string) => {
    setSelectedInterests((prev) => {
      if (prev.includes(interest)) {
        return prev.filter((i) => i !== interest);
      } else {
        return [...prev, interest];
      }
    });
  };

  const handleLocationInputChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const value = e.target.value;
    setLocationFilter(value);
    setLocationCoords(null); // reset coordinates until user picks a suggestion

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
        const sanitizedValue = sanitizeInput(value.trim());
        const data = await api.searchGeocode(sanitizedValue);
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
  };

  const selectCity = (suggestion: any) => {
    const address = suggestion.address || {};
    const city =
      address.city ||
      address.town ||
      address.village ||
      address.state ||
      suggestion.name;
    const country = address.country || '';
    const locationDisplay = country ? `${city}, ${country}` : city;
    const lat = suggestion.lat ? parseFloat(suggestion.lat) : null;
    const lon = suggestion.lon ? parseFloat(suggestion.lon) : null;

    setLocationFilter(locationDisplay);
    if (
      lat !== null &&
      lon !== null &&
      !Number.isNaN(lat) &&
      !Number.isNaN(lon)
    ) {
      setLocationCoords({ lat, lon });
    } else {
      setLocationCoords(null);
    }
    setCitySuggestions([]);
    setShowSuggestions(false);
  };

  // Ensure index stays in bounds
  const modIndex = useCallback(
    (i: number) => {
      const len = filteredProfiles.length || 1;
      return ((i % len) + len) % len;
    },
    [filteredProfiles.length],
  );

  useEffect(() => {
    // reset currentIndex if profiles change
    if (filteredProfiles.length > 0) setCurrentIndex(0);
  }, [filteredProfiles.length]);

  const goToIndex = (index: number, dir: 'left' | 'right') => {
    if (isAnimating) return;
    setIsAnimating(true);
    setDirection(dir);

    requestAnimationFrame(() => {
      setCurrentIndex(modIndex(index));
      setTimeout(() => {
        setIsAnimating(false);
        setDirection(null);
      }, 500);
    });
  };

  const goLeft = () => goToIndex(currentIndex - 1, 'right');
  const goRight = () => goToIndex(currentIndex + 1, 'left');

  // keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') goLeft();
      if (e.key === 'ArrowRight') goRight();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentIndex, filteredProfiles.length]);

  // Helper to render a card for a given offset (-1 left, 0 center, 1 right)
  const renderCard = (offset: number) => {
    if (filteredProfiles.length === 0) return null;
    const idx = modIndex(currentIndex + offset);
    const profile = filteredProfiles[idx];
    console.log('Profile data:', profile);
    const position =
      offset === 0
        ? 'center'
        : offset === -1
          ? 'left'
          : offset === 1
            ? 'right'
            : offset < -1
              ? 'far-left'
              : 'far-right';

    return (
      <div
        key={`${profile.id}-offset-${offset}`}
        data-position={position}
        data-direction={direction}
        className={`carousel-card ${position}`}
        onClick={() => {
          if (position === 'left') goLeft();
          else if (position === 'right') goRight();
          else if (position === 'center') setSelectedProfile(profile);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (position === 'left') goLeft();
            else if (position === 'right') goRight();
            else if (position === 'center') setSelectedProfile(profile);
          }
        }}
        role="button"
        aria-label={`Open ${profile.firstName} ${profile.lastName}`}
        tabIndex={0}
      >
        <img
          src={
            profile.photos?.[0]
              ? `http://localhost:3001/uploads/${profile.photos[0]}`
              : '/example_image.jpeg'
          }
          alt={`${(profile as any).first_name} ${(profile as any).last_name}`}
        />
        <div className="card-info">
          <div className="card-name-age">
            {(profile as any).first_name}
            {profile.age && `, ${profile.age}`}
          </div>
          {profile.city || profile.country ? (
            <div className="card-location">
              📍 {profile.city}
              {profile.city && profile.country && ', '}
              {profile.country}
              {(profile as any).distance !== undefined && (
                <span className="distance">
                  {' '}
                  • {formatDistance((profile as any).distance)}
                </span>
              )}
            </div>
          ) : (profile as any).latitude && (profile as any).longitude ? (
            <div className="card-location loading-location">📍 Loading...</div>
          ) : null}
        </div>
      </div>
    );
  };

  if (loading) {
    return <div className="loading">Loading profiles...</div>;
  }

  if (error) {
    return <div className="error">{error}</div>;
  }

  return (
    <div className="container">
      {/* Filters Bar */}
      <div className="filters-bar" ref={filtersBarRef}>
        <button
          className="filters-toggle"
          onClick={() => setShowFilters(!showFilters)}
        >
          🔍 Filters{' '}
          {(locationFilter ||
            selectedInterests.length > 0 ||
            ageRangeFilter.min !== 18 ||
            ageRangeFilter.max !== maxAge ||
            fameRatingFilter.min !== 0 ||
            fameRatingFilter.max !== 100) && (
            <span className="filter-active-indicator">●</span>
          )}
        </button>

        {showFilters && (
          <div className="filters-panel">
            <div className="filter-group">
              <label>Location</label>
              <div className="city-autocomplete-filter">
                <input
                  type="text"
                  placeholder="Search by location..."
                  value={locationFilter}
                  onChange={handleLocationInputChange}
                  onFocus={() =>
                    citySuggestions.length > 0 && setShowSuggestions(true)
                  }
                  onBlur={() =>
                    setTimeout(() => setShowSuggestions(false), 200)
                  }
                />
                {showSuggestions && citySuggestions.length > 0 && (
                  <div className="city-suggestions-filter">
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
                        : city;

                      return (
                        <div
                          key={index}
                          className="city-suggestion-item-filter"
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

            <div className="filter-group">
              <label>
                Age Range: {ageRangeFilter.min} - {ageRangeFilter.max}
              </label>
              <div className="range-slider-container">
                <input
                  type="range"
                  min="18"
                  max={maxAge}
                  value={ageRangeFilter.min}
                  onChange={(e) => {
                    const newMin = parseInt(e.target.value);
                    if (newMin <= ageRangeFilter.max) {
                      setAgeRangeFilter((prev) => ({ ...prev, min: newMin }));
                    }
                  }}
                  className="range-slider range-slider-min"
                />
                <input
                  type="range"
                  min="18"
                  max={maxAge}
                  value={ageRangeFilter.max}
                  onChange={(e) => {
                    const newMax = parseInt(e.target.value);
                    if (newMax >= ageRangeFilter.min) {
                      setAgeRangeFilter((prev) => ({ ...prev, max: newMax }));
                    }
                  }}
                  className="range-slider range-slider-max"
                />
              </div>
            </div>

            <div className="filter-group">
              <label>
                Fame Rating: {fameRatingFilter.min} - {fameRatingFilter.max}
              </label>
              <div className="range-slider-container">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={fameRatingFilter.min}
                  onChange={(e) => {
                    const newMin = parseInt(e.target.value);
                    if (newMin <= fameRatingFilter.max) {
                      setFameRatingFilter((prev) => ({ ...prev, min: newMin }));
                    }
                  }}
                  className="range-slider range-slider-min"
                />
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={fameRatingFilter.max}
                  onChange={(e) => {
                    const newMax = parseInt(e.target.value);
                    if (newMax >= fameRatingFilter.min) {
                      setFameRatingFilter((prev) => ({ ...prev, max: newMax }));
                    }
                  }}
                  className="range-slider range-slider-max"
                />
              </div>
            </div>

            <div className="filter-group">
              <label>
                Interests{' '}
                {selectedInterests.length > 0 &&
                  `(${selectedInterests.length} selected)`}
              </label>
              {selectedInterests.length > 0 && (
                <div className="selected-interests">
                  {selectedInterests.map((interest, idx) => (
                    <span key={idx} className="selected-interest-tag">
                      {interest}
                      <button
                        onClick={() => toggleInterest(interest)}
                        className="remove-interest"
                        aria-label="Remove interest"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {allInterests.length > 0 && (
                <div className="interests-suggestions">
                  {allInterests.map((interest, idx) => (
                    <button
                      key={idx}
                      className={`interest-suggestion ${selectedInterests.includes(interest) ? 'selected' : ''}`}
                      onClick={() => toggleInterest(interest)}
                    >
                      {interest}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="filter-actions">
              <button className="clear-filters" onClick={clearFilters}>
                Clear All
              </button>
              <span className="results-count">
                {filteredProfiles.length} profile
                {filteredProfiles.length !== 1 ? 's' : ''} found
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="carousel-wrapper">
        <div className="carousel">
          {renderCard(-2)} {/* far-left */}
          {renderCard(-1)} {/* left */}
          {renderCard(0)} {/* center */}
          {renderCard(1)} {/* right */}
          {renderCard(2)} {/* far-right */}
        </div>
      </div>

      {selectedProfile && (
        <ProfileModal
          profile={selectedProfile}
          currentUserId={currentUserId}
          onClose={() => setSelectedProfile(null)}
          onProfileUpdate={handleProfileUpdate}
        />
      )}
    </div>
  );
};

export default Profiles;
