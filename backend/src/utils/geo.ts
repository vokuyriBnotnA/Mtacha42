export type CityLocation = {
  name: string;
  lat: number;
  lon: number;
  country: string;
};

// Французские города с реальными координатами (для fallback геокодирования)
export const FRENCH_CITIES: CityLocation[] = [
  { name: 'Paris', lat: 48.8566, lon: 2.3522, country: 'France' },
  { name: 'Marseille', lat: 43.2965, lon: 5.3698, country: 'France' },
  { name: 'Lyon', lat: 45.764, lon: 4.8357, country: 'France' },
  { name: 'Toulouse', lat: 43.6047, lon: 1.4442, country: 'France' },
  { name: 'Nice', lat: 43.7102, lon: 7.262, country: 'France' },
  { name: 'Nantes', lat: 47.2184, lon: -1.5536, country: 'France' },
  { name: 'Strasbourg', lat: 48.5734, lon: 7.7521, country: 'France' },
  { name: 'Montpellier', lat: 43.6108, lon: 3.8767, country: 'France' },
  { name: 'Bordeaux', lat: 44.8378, lon: -0.5792, country: 'France' },
  { name: 'Lille', lat: 50.6292, lon: 3.0573, country: 'France' },
  { name: 'Rennes', lat: 48.1173, lon: -1.6778, country: 'France' },
  { name: 'Reims', lat: 49.2583, lon: 4.0317, country: 'France' },
  { name: 'Le Havre', lat: 49.4944, lon: 0.1079, country: 'France' },
  { name: 'Saint-Étienne', lat: 45.4397, lon: 4.3872, country: 'France' },
  { name: 'Toulon', lat: 43.1242, lon: 5.928, country: 'France' },
  { name: 'Angers', lat: 47.4784, lon: -0.5632, country: 'France' },
  { name: 'Grenoble', lat: 45.1885, lon: 5.7245, country: 'France' },
  { name: 'Dijon', lat: 47.322, lon: 5.0415, country: 'France' },
  { name: 'Nîmes', lat: 43.8367, lon: 4.3601, country: 'France' },
  { name: 'Aix-en-Provence', lat: 43.5297, lon: 5.4474, country: 'France' },
  { name: 'Le Mans', lat: 48.0077, lon: 0.1984, country: 'France' },
  { name: 'Brest', lat: 48.3904, lon: -4.4861, country: 'France' },
  { name: 'Tours', lat: 47.3941, lon: 0.6848, country: 'France' },
  { name: 'Amiens', lat: 49.8941, lon: 2.2958, country: 'France' },
  { name: 'Limoges', lat: 45.8336, lon: 1.2611, country: 'France' },
  { name: 'Annecy', lat: 45.8992, lon: 6.1294, country: 'France' },
  { name: 'Perpignan', lat: 42.6886, lon: 2.8948, country: 'France' },
  { name: 'Besançon', lat: 47.238, lon: 6.0243, country: 'France' },
  { name: 'Orléans', lat: 47.9029, lon: 1.9039, country: 'France' },
  { name: 'Rouen', lat: 49.4432, lon: 1.0993, country: 'France' },
  { name: 'Mulhouse', lat: 47.7508, lon: 7.3359, country: 'France' },
  { name: 'Caen', lat: 49.1829, lon: -0.3707, country: 'France' },
  { name: 'Nancy', lat: 48.6921, lon: 6.1844, country: 'France' },
  { name: 'Saint-Denis', lat: 48.9362, lon: 2.3574, country: 'France' },
  { name: 'Argenteuil', lat: 48.9474, lon: 2.2466, country: 'France' },
  { name: 'Montreuil', lat: 48.8634, lon: 2.4411, country: 'France' },
  { name: 'Avignon', lat: 43.9493, lon: 4.8055, country: 'France' },
  { name: 'Cannes', lat: 43.5528, lon: 7.0174, country: 'France' },
  { name: 'La Rochelle', lat: 46.1591, lon: -1.152, country: 'France' },
  { name: 'Versailles', lat: 48.8049, lon: 2.1204, country: 'France' },
];

const toRadians = (deg: number) => (deg * Math.PI) / 180;

const haversineDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

export const findNearestCity = (lat: number, lon: number): CityLocation | null => {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let best: CityLocation | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const city of FRENCH_CITIES) {
    const dist = haversineDistanceKm(lat, lon, city.lat, city.lon);
    if (dist < bestDist) {
      bestDist = dist;
      best = city;
    }
  }

  return best;
};
