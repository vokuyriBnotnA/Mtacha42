import pool from './config/database';
import { hashPassword } from './utils/password';
import { FRENCH_CITIES } from './utils/geo';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Load environment variables from the root .env file
dotenv.config({ path: path.join(__dirname, '../../.env') });

const FIRST_NAMES = [
  'Emma',
  'Liam',
  'Olivia',
  'Noah',
  'Ava',
  'Ethan',
  'Sophia',
  'Mason',
  'Isabella',
  'William',
  'Mia',
  'James',
  'Charlotte',
  'Benjamin',
  'Amelia',
  'Lucas',
  'Harper',
  'Henry',
  'Evelyn',
  'Alexander',
  'Abigail',
  'Michael',
  'Emily',
  'Daniel',
  'Elizabeth',
  'Matthew',
  'Sofia',
  'David',
  'Avery',
  'Joseph',
  'Ella',
  'Jackson',
  'Madison',
  'Sebastian',
  'Scarlett',
  'Jack',
  'Victoria',
  'Aiden',
  'Aria',
  'Owen',
  'Grace',
  'Samuel',
  'Chloe',
  'Dylan',
  'Camila',
  'Wyatt',
  'Penelope',
  'John',
  'Riley',
  'Carter',
];

const LAST_NAMES = [
  'Smith',
  'Johnson',
  'Williams',
  'Brown',
  'Jones',
  'Garcia',
  'Miller',
  'Davis',
  'Rodriguez',
  'Martinez',
  'Hernandez',
  'Lopez',
  'Gonzalez',
  'Wilson',
  'Anderson',
  'Thomas',
  'Taylor',
  'Moore',
  'Jackson',
  'Martin',
  'Lee',
  'Perez',
  'Thompson',
  'White',
  'Harris',
  'Sanchez',
  'Clark',
  'Ramirez',
  'Lewis',
  'Robinson',
  'Walker',
  'Young',
  'Allen',
  'King',
  'Wright',
  'Scott',
  'Torres',
  'Nguyen',
  'Hill',
  'Flores',
  'Green',
  'Adams',
  'Nelson',
  'Baker',
  'Hall',
  'Rivera',
  'Campbell',
  'Mitchell',
  'Carter',
  'Roberts',
];


const INTERESTS = [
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

const BIOGRAPHIES = [
  'Love to explore new places and try new things.',
  'Passionate about life and always looking for adventure.',
  'Coffee enthusiast and book lover.',
  'Fitness junkie with a love for the outdoors.',
  'Creative soul with a passion for art and music.',
  'Tech geek who loves building cool stuff.',
  'Foodie who loves trying new restaurants.',
  'Animal lover with a big heart.',
  'Always up for a good conversation.',
  'Living life to the fullest one day at a time.',
];

function randomChoice<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomInterests(): string[] {
  const count = randomInt(1, 5); // От 1 до 5 интересов
  const selected = new Set<string>();

  while (selected.size < count) {
    selected.add(randomChoice(INTERESTS));
  }

  return Array.from(selected);
}

async function seedDatabase() {
  try {
    console.log('Starting database seeding...');

    // Read and execute schema
    const schemaPath = path.join(__dirname, '../schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(schema);
    console.log('Schema created successfully');

    // Clear existing data
    await pool.query(
      'TRUNCATE users, profiles, photos, likes, blocks RESTART IDENTITY CASCADE',
    );
    console.log('Cleared existing data');

    const NUM_PROFILES = 500;
    const defaultPassword = await hashPassword('Password123');

    console.log(`Creating ${NUM_PROFILES} profiles...`);

    for (let i = 0; i < NUM_PROFILES; i++) {
      const firstName = randomChoice(FIRST_NAMES);
      const lastName = randomChoice(LAST_NAMES);
      const username = `${firstName.toLowerCase()}${lastName.toLowerCase()}${i}`;
      const email = `${username}@example.com`;
      const gender = randomChoice(['male', 'female', 'other']);
      const sexualPreference = randomChoice(['male', 'female', 'both']);
      const age = randomInt(18, 65);
      
      // Выбираем случайный французский город с реальными координатами
      const city = randomChoice(FRENCH_CITIES);
      // Добавляем небольшое случайное смещение (~10км) для разнообразия
      const latitude = (city.lat + (Math.random() - 0.5) * 0.2).toFixed(6);
      const longitude = (city.lon + (Math.random() - 0.5) * 0.2).toFixed(6);
      
      const interests = randomInterests();
      const biography = randomChoice(BIOGRAPHIES);
      const fameRating = randomInt(0, 100);

      // Insert user
      const userResult = await pool.query(
        `INSERT INTO users (email, username, password_hash, first_name, last_name) 
         VALUES ($1, $2, $3, $4, $5) 
         RETURNING id`,
        [email, username, defaultPassword, firstName, lastName],
      );

      const userId = userResult.rows[0].id;

      // Insert profile
      await pool.query(
        `INSERT INTO profiles (user_id, gender, sexual_preference, biography, age, latitude, longitude, interests, fame_rating)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          userId,
          gender,
          sexualPreference,
          biography,
          age,
          latitude,
          longitude,
          interests,
          fameRating,
        ],
      );

      // Использовать случайную аватарку из avatars в зависимости от пола
      const avatarIndex = randomInt(1, 10);
      const genderFolder = gender === 'male' ? 'male' : 'female';
      const photoFilename = `avatars/${genderFolder}/avatar${avatarIndex}.svg`;
      await pool.query(
        `INSERT INTO photos (user_id, filename, is_profile_picture) VALUES ($1, $2, $3)`,
        [userId, photoFilename, true],
      );

      if ((i + 1) % 50 === 0) {
        console.log(`Created ${i + 1} profiles...`);
      }
    }

    // Add some random likes
    console.log('Adding random likes...');
    for (let i = 0; i < 1000; i++) {
      const likerId = randomInt(1, NUM_PROFILES);
      const likedId = randomInt(1, NUM_PROFILES);

      if (likerId !== likedId) {
        try {
          await pool.query(
            'INSERT INTO likes (liker_id, liked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [likerId, likedId],
          );
        } catch (error) {
          // Ignore duplicate key errors
        }
      }
    }

    console.log('Database seeding completed successfully!');
    console.log(`Created ${NUM_PROFILES} profiles with random data`);
    console.log('Default password for all users: Password123');

    process.exit(0);
  } catch (error) {
    console.error('Seeding error:', error);
    process.exit(1);
  }
}

seedDatabase();
