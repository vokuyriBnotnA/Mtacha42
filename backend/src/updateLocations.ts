import pool from './config/database';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

async function reverseGeocode(latitude: number, longitude: number): Promise<{ city: string; country: string }> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&addressdetails=1`,
      {
        headers: {
          'User-Agent': 'Matcha-Dating-App/1.0'
        }
      }
    );

    if (!response.ok) {
      throw new Error(`Geocoding failed: ${response.status}`);
    }

    const data: any = await response.json();
    const address = data.address || {};

    const city = address.city || address.town || address.village || address.municipality || address.county || 'Unknown';
    const country = address.country || 'Unknown';

    return { city, country };
  } catch (error) {
    console.error(`Geocoding error for ${latitude}, ${longitude}:`, error);
    return { city: 'Unknown', country: 'Unknown' };
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function updateLocations() {
  try {
    console.log('🌍 Starting location update for all profiles...');

    // Get all profiles with coordinates
    const result = await pool.query(
      'SELECT id, user_id, latitude, longitude, city, country FROM profiles WHERE latitude IS NOT NULL AND longitude IS NOT NULL'
    );

    const profiles = result.rows;
    console.log(`Found ${profiles.length} profiles with coordinates`);

    let updated = 0;
    let skipped = 0;

    for (let i = 0; i < profiles.length; i++) {
      const profile = profiles[i];
      
      // Skip if already has city and country
      if (profile.city && profile.country && profile.city !== 'Unknown' && profile.country !== 'Unknown') {
        skipped++;
        if ((i + 1) % 50 === 0) {
          console.log(`Progress: ${i + 1}/${profiles.length} (${updated} updated, ${skipped} skipped)`);
        }
        continue;
      }

      const { city, country } = await reverseGeocode(
        parseFloat(profile.latitude),
        parseFloat(profile.longitude)
      );

      await pool.query(
        'UPDATE profiles SET city = $1, country = $2 WHERE id = $3',
        [city, country, profile.id]
      );

      updated++;

      if ((i + 1) % 10 === 0) {
        console.log(`Progress: ${i + 1}/${profiles.length} (${updated} updated, ${skipped} skipped)`);
      }

      // Delay to respect API rate limits (1 request per second for Nominatim)
      await delay(1000);
    }

    console.log(' Location update completed!');
    console.log(`Total profiles: ${profiles.length}`);
    console.log(`Updated: ${updated}`);
    console.log(`Skipped: ${skipped}`);

    process.exit(0);
  } catch (error) {
    console.error(' Error updating locations:', error);
    process.exit(1);
  }
}

updateLocations();
