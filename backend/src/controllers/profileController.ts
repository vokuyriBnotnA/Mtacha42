import { Request, Response } from 'express';
import pool from '../config/database';
import { sanitizeInput } from '../utils/validation';
import { findNearestCity, FRENCH_CITIES } from '../utils/geo';

/**
 * @openapi
 * /api/profiles/{userId}:
 *   put:
 *     summary: Create user profile
 *     tags:
 *       - Profile
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               gender:
 *                 type: string
 *               sexualPreference:
 *                 type: string
 *               biography:
 *                 type: string
 *               age:
 *                 type: integer
 *               latitude:
 *                 type: number
 *               longitude:
 *                 type: number
 *               interests:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Profile created successfully
 *       404:
 *         description: Profile not found
 */
export async function createProfile(req: Request, res: Response) {
  const userId = parseInt(req.params.userId as string);
  const {
    gender,
    sexualPreference,
    biography,
    age,
    latitude,
    longitude,
    interests,
  } = req.body;

  try {
    // Sanitize inputs
    const sanitizedBiography = biography ? sanitizeInput(biography) : null;
    const sanitizedGender = gender ? sanitizeInput(gender) : null;
    const sanitizedSexualPreference = sexualPreference
      ? sanitizeInput(sexualPreference)
      : null;

    // Create profile (using prepared statement)
    const result = await pool.query(
      `INSERT INTO profiles (user_id, gender, sexual_preference, biography, age, latitude, longitude, interests, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       RETURNING *`,
      [
        userId,
        sanitizedGender,
        sanitizedSexualPreference,
        sanitizedBiography,
        age,
        latitude,
        longitude,
        interests,
      ],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    res.json({
      message: 'Profile created successfully',
      profile: result.rows[0],
    });
  } catch (error) {
    console.error('Create profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/profiles/{userId}:
 *   put:
 *     summary: Update user profile
 *     tags:
 *       - Profiles
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               gender:
 *                 type: string
 *               sexualPreference:
 *                 type: string
 *               biography:
 *                 type: string
 *               age:
 *                 type: integer
 *               latitude:
 *                 type: number
 *               longitude:
 *                 type: number
 *               interests:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Profile updated successfully
 *       404:
 *         description: Profile not found
 */
export async function updateProfile(req: Request, res: Response) {
  const userId = parseInt(req.params.userId as string);
  const {
    first_name,
    last_name,
    gender,
    sexualPreference,
    sexual_preference,
    biography,
    age,
    latitude,
    longitude,
    interests,
    email,
  } = req.body;

  try {
    // Sanitize inputs
    const sanitizedFirstName = first_name ? sanitizeInput(first_name) : null;
    const sanitizedLastName = last_name ? sanitizeInput(last_name) : null;
    const sanitizedBiography = biography ? sanitizeInput(biography) : null;
    const sanitizedGender = gender ? sanitizeInput(gender) : null;
    const sanitizedSexualPreference =
      sexual_preference || sexualPreference
        ? sanitizeInput(sexual_preference || sexualPreference)
        : null;
    const sanitizedEmail = email ? sanitizeInput(email.toLowerCase()) : null;

    // Check email uniqueness if changed
    if (sanitizedEmail) {
      const existingEmail = await pool.query(
        'SELECT id FROM users WHERE email = $1 AND id != $2',
        [sanitizedEmail, userId],
      );

      if (existingEmail.rows.length > 0) {
        return res.status(400).json({ error: 'Email already in use' });
      }
    }

    // Update users table (first_name, last_name, email)
    if (sanitizedFirstName || sanitizedLastName || sanitizedEmail) {
      await pool.query(
        `UPDATE users 
         SET first_name = COALESCE($1, first_name),
             last_name = COALESCE($2, last_name),
             email = COALESCE($3, email)
         WHERE id = $4`,
        [sanitizedFirstName, sanitizedLastName, sanitizedEmail, userId],
      );
    }

    // Update profile (using prepared statement)
    const result = await pool.query(
      `UPDATE profiles 
       SET 
          gender = COALESCE($1, gender),
          sexual_preference = COALESCE($2, sexual_preference),
          biography = COALESCE($3, biography),
          age = COALESCE($4, age),
          latitude = COALESCE($5, latitude),
          longitude = COALESCE($6, longitude),
          interests = COALESCE($7, interests),
          updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $8
       RETURNING *`,
      [
        sanitizedGender,
        sanitizedSexualPreference,
        sanitizedBiography,
        age,
        latitude,
        longitude,
        interests,
        userId,
      ],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    res.json({
      message: 'Profile updated successfully',
      profile: result.rows[0],
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * @openapi
 * /api/profiles:
 *   get:
 *     summary: Get all profiles (for browsing)
 *     tags:
 *       - Profiles
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: List of profiles
 */
export async function getProfiles(req: Request, res: Response) {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const offset = (page - 1) * limit;
  const excludeUserId = req.query.excludeUserId
    ? parseInt(req.query.excludeUserId as string)
    : null;

  try {
    // Get current user's profile data for filtering and sorting
    let currentUserProfile = null;
    if (excludeUserId) {
      const currentUserResult = await pool.query(
        `SELECT latitude, longitude, age, interests, sexual_preference FROM profiles WHERE user_id = $1`,
        [excludeUserId],
      );
      if (currentUserResult.rows.length > 0) {
        currentUserProfile = currentUserResult.rows[0];
      }
    }

    // Build WHERE clause and query params
    const whereConditions = ['p.age IS NOT NULL'];
    const queryParams: any[] = [];
    let paramIndex = 1;

    if (excludeUserId) {
      whereConditions.push(`u.id != $${paramIndex}`);
      queryParams.push(excludeUserId);
      paramIndex++;
    }

    // Exclude profiles that current user has reported as fake
    if (excludeUserId) {
      whereConditions.push(
        `u.id NOT IN (SELECT reported_id FROM fake_reports WHERE reporter_id = $${paramIndex})`,
      );
      queryParams.push(excludeUserId);
      paramIndex++;
    }

    // Exclude profiles marked as fake by any user
    whereConditions.push(
      `u.id NOT IN (SELECT reported_id FROM fake_reports GROUP BY reported_id HAVING COUNT(*) >= 3)`,
    );

    // Exclude blocked users (both directions)
    if (excludeUserId) {
      whereConditions.push(
        `u.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = $${paramIndex})`,
      );
      queryParams.push(excludeUserId);
      paramIndex++;

      whereConditions.push(
        `u.id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = $${paramIndex})`,
      );
      queryParams.push(excludeUserId);
      paramIndex++;
    }

    // Filter by sexual preference
    if (currentUserProfile && currentUserProfile.sexual_preference) {
      const sexualPreference =
        currentUserProfile.sexual_preference.toLowerCase();
      if (sexualPreference === 'male' || sexualPreference === 'female') {
        whereConditions.push(`LOWER(p.gender) = $${paramIndex}`);
        queryParams.push(sexualPreference);
        paramIndex++;
      }
      // If 'both' or any other value, don't add gender filter
    }

    const whereClause = whereConditions.join(' AND ');

    // Add LIMIT and OFFSET params at the end
    const limitParam = paramIndex;
    const offsetParam = paramIndex + 1;
    queryParams.push(limit, offset);

    // Build ORDER BY clause with weighted scoring
    let orderByClause = 'ORDER BY p.fame_rating DESC, u.id';

    if (
      currentUserProfile &&
      currentUserProfile.latitude &&
      currentUserProfile.longitude
    ) {
      const {
        latitude: userLat,
        longitude: userLon,
        interests: userInterests,
      } = currentUserProfile;

      // Build interests matching score
      const interestsArray =
        userInterests &&
        Array.isArray(userInterests) &&
        userInterests.length > 0
          ? userInterests
              .map((t: string) => `'${t.replace(/'/g, "''")}'`)
              .join(',')
          : null;

      const interestsScore = interestsArray
        ? `(CASE 
            WHEN p.interests IS NOT NULL AND ARRAY_LENGTH(p.interests, 1) > 0 THEN
              (SELECT COUNT(*)::float FROM UNNEST(p.interests) AS tag 
               WHERE tag = ANY(ARRAY[${interestsArray}]::text[])) / ARRAY_LENGTH(p.interests, 1)
            ELSE 0 
          END)`
        : '0';

      orderByClause = `ORDER BY (
        CASE 
          WHEN p.latitude IS NOT NULL AND p.longitude IS NOT NULL THEN
            (10000 - LEAST(6371 * 2 * asin(sqrt(
              power(sin((radians(p.latitude) - radians(${userLat})) / 2), 2) + 
              cos(radians(${userLat})) * cos(radians(p.latitude)) * 
              power(sin((radians(p.longitude) - radians(${userLon})) / 2), 2)
            )), 10000)) * 0.5
          ELSE 0 
        END +
        ${interestsScore} * 100 * 0.3 +
        COALESCE(p.fame_rating, 0) * 0.2
      ) DESC, u.id`;
    }

    // Get profiles with basic user info and photos
    const result = await pool.query(
      `SELECT 
        u.id, u.username, u.first_name, u.last_name,
        u.last_seen_at,
        p.gender, p.sexual_preference, p.age, p.latitude, p.longitude,
        p.city, p.country,
        p.interests, p.fame_rating, p.biography,
        ARRAY_AGG(ph.filename ORDER BY ph.is_profile_picture DESC, ph.id) FILTER (WHERE ph.filename IS NOT NULL) as photos
       FROM users u
       INNER JOIN profiles p ON u.id = p.user_id
       LEFT JOIN photos ph ON u.id = ph.user_id
       WHERE ${whereClause}
       GROUP BY u.id, u.username, u.first_name, u.last_name, u.last_seen_at,
                p.gender, p.sexual_preference, p.age, p.latitude, p.longitude,
                p.city, p.country,
                p.interests, p.fame_rating, p.biography
       ${orderByClause}
       LIMIT $${limitParam} OFFSET $${offsetParam}`,
      queryParams,
    );

    // Get total count with same filters
    let countQuery = `SELECT COUNT(*) FROM profiles p 
                     INNER JOIN users u ON p.user_id = u.id 
                     WHERE p.age IS NOT NULL`;
    let countParams: any[] = [];
    let countParamIndex = 1;

    if (excludeUserId) {
      countQuery += ` AND u.id != $${countParamIndex}`;
      countParams.push(excludeUserId);
      countParamIndex++;

      countQuery += ` AND u.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = $${countParamIndex})`;
      countParams.push(excludeUserId);
      countParamIndex++;

      countQuery += ` AND u.id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = $${countParamIndex})`;
      countParams.push(excludeUserId);
      countParamIndex++;
    }

    countQuery += ` AND u.id NOT IN (SELECT reported_id FROM fake_reports GROUP BY reported_id HAVING COUNT(*) >= 3)`;

    const countResult = await pool.query(countQuery, countParams);

    const totalProfiles = parseInt(countResult.rows[0].count);
    const totalPages = Math.ceil(totalProfiles / limit);

    res.json({
      profiles: result.rows,
      pagination: {
        currentPage: page,
        totalPages,
        totalProfiles,
        limit,
      },
    });
  } catch (error) {
    console.error('Get profiles error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Reverse geocode coordinates to get city and country
 */
export async function reverseGeocode(req: Request, res: Response) {
  const { latitude, longitude } = req.query;

  if (!latitude || !longitude) {
    return res
      .status(400)
      .json({ error: 'Latitude and longitude are required' });
  }

  const lat = Number(latitude);
  const lon = Number(longitude);

  const fallbackLocation = () => {
    const nearest = findNearestCity(lat, lon);
    if (nearest) {
      return { city: nearest.name, country: nearest.country };
    }
    return { city: 'Unknown', country: 'Unknown' };
  };

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&addressdetails=1`,
      {
        headers: {
          'User-Agent': 'Matcha-Dating-App/1.0',
        },
      },
    );

    if (!response.ok) {
      throw new Error(`Geocoding failed: ${response.status}`);
    }

    const data: any = await response.json();

    if (!data || !data.address) {
      // Попробуем с другим zoom уровнем
      const response2 = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=5&addressdetails=1`,
        {
          headers: {
            'User-Agent': 'Matcha-Dating-App/1.0',
          },
        },
      );

      if (response2.ok) {
        const data2: any = await response2.json();
        if (data2 && data2.address) {
          const address = data2.address;
          const city =
            address.state || address.region || address.country || 'Unknown';
          const country = address.country || 'Unknown';
          return res.json({ city, country });
        }
      }

      return res.json(fallbackLocation());
    }

    const address = data.address;

    // Extract city (can be in different fields)
    const city =
      address.city ||
      address.town ||
      address.village ||
      address.municipality ||
      address.county ||
      address.state ||
      address.region ||
      'Unknown';
    const country = address.country || 'Unknown';

    if (city === 'Unknown' && country === 'Unknown') {
      return res.json(fallbackLocation());
    }

    res.json({ city, country });
  } catch (error) {
    console.error(
      `Reverse geocoding error for ${latitude},${longitude}:`,
      error,
    );
    res.json(fallbackLocation());
  }
}

// Public search endpoint for autocomplete
export async function searchGeocode(req: Request, res: Response) {
  const { q } = req.query;
  if (!q || typeof q !== 'string' || q.length < 2) {
    return res.status(400).json({ error: 'Query is required' });
  }

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&accept-language=en&addressdetails=1`,
      {
        headers: {
          'User-Agent': 'Matcha-Server/1.0',
        },
      },
    );

    if (response.ok) {
      const data: any = await response.json();
      if (Array.isArray(data) && data.length > 0) {
        return res.json(data);
      }
    }
  } catch (error) {
    console.error('Geocode search error:', error);
  }

  // Fallback: simple substring match over known cities
  const term = q.toLowerCase();
  const fallback = FRENCH_CITIES.filter((c) =>
    c.name.toLowerCase().includes(term),
  )
    .slice(0, 5)
    .map((c) => ({
      display_name: `${c.name}, ${c.country}`,
      lat: c.lat,
      lon: c.lon,
      address: { city: c.name, country: c.country },
    }));

  return res.json(fallback);
}

/**
 * @openapi
 * /api/profiles/check-complete:
 *   get:
 *     summary: Check if user profile is complete
 *     tags:
 *       - Profile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profile completion status
 */
export async function checkProfileComplete(req: Request, res: Response) {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await pool.query(
      `SELECT 
        u.first_name, 
        u.last_name,
        p.gender, 
        p.sexual_preference, 
        p.biography, 
        p.age,
        p.latitude,
        p.longitude,
        p.interests,
        (SELECT COUNT(*) FROM photos WHERE user_id = $1) as photo_count
       FROM users u
       LEFT JOIN profiles p ON u.id = p.user_id
       WHERE u.id = $1`,
      [userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const profile = result.rows[0];

    // Check if all required fields are filled
    const isComplete = !!(
      profile.first_name &&
      profile.last_name &&
      profile.gender &&
      profile.sexual_preference &&
      profile.biography &&
      profile.age &&
      profile.latitude &&
      profile.longitude &&
      profile.interests &&
      profile.interests.length > 0 &&
      profile.photo_count > 0
    );

    res.json({
      isComplete,
      missingFields: !isComplete
        ? {
            hasName: !!(profile.first_name && profile.last_name),
            hasGender: !!profile.gender,
            hasSexualPreference: !!profile.sexual_preference,
            hasBiography: !!profile.biography,
            hasAge: !!profile.age,
            hasLocation: !!(profile.latitude && profile.longitude),
            hasInterests: !!(profile.interests && profile.interests.length > 0),
            hasPhotos: profile.photo_count > 0,
          }
        : undefined,
    });
  } catch (error) {
    console.error('Check profile complete error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
