# Matcha

A modern dating web application built with React + TypeScript for the frontend and Node.js + Express + PostgreSQL for the backend.

## Features

- **Secure Authentication**: User registration and login with bcrypt password hashing
- **Profile Management**: Create and update user profiles with personal information
- **Browse Profiles**: View and interact with other users' profiles
- **Like System**: Like other users and increase their fame rating
- **Secure File Uploads**: Upload profile photos with security validation
- **Mobile-Friendly**: Responsive design for all devices
- **Security**: SQL injection prevention, XSS protection, input validation

## Tech Stack

### Frontend

- React 18 with TypeScript
- Vite for fast development
- CSS for styling
- Client-side validation

### Backend

- Node.js with Express
- TypeScript
- PostgreSQL with `pg` client (no ORM)
- bcrypt for password hashing
- Custom input validation middleware
- multer for file uploads

## Security Features

- Password hashing with bcrypt
- SQL injection prevention using prepared statements
- XSS protection with input sanitization
- File upload validation (type, size, magic numbers)
- Client and server-side input validation
- Security headers

## Prerequisites

- Node.js (v18 or higher)
- PostgreSQL (v12 or higher)
- npm or yarn

## Installation

0. Install PostgreSQL

brew install postgresql
brew services start postgresql

1. Clone the repository:

```bash
git clone <repository-url>
cd Matcha
```

2. Install dependencies:

```bash
npm install
cd frontend && npm install
cd ..
```

3. (Recommended) Start PostgreSQL with Docker Compose:

```bash
docker compose up -d
```

This will automatically create a persistent database container named `matcha-db` and a volume for data storage. Default credentials are set in `docker-compose.yml` and match the `.env.example` file.

To remove all data and start fresh:

```bash
docker compose down
docker volume rm matcha_matcha-data
docker compose up -d
```

To check running containers:

```bash
docker ps
```

To view all databases inside the container:

```bash
docker exec -it matcha-db psql -U postgres -c "\l"
```

If you prefer a local Postgres install, see below.

---

**Alternative: Local PostgreSQL install**

```bash
# Create a database named 'matcha'
createdb matcha

# Or using psql
psql -U postgres
CREATE DATABASE matcha;
```

4. Configure environment variables:

```bash
cp .env.example .env
# Edit .env with your database credentials
```

5. Initialize database schema and seed data:

```bash
npm run seed
```

This will create the database schema and seed 500 profiles with sample data.

## Running the Application

### Development Mode

Run both frontend and backend concurrently:

```bash
npm run dev:all
```

Or run them separately:

Backend (runs on port 3001):

```bash
npm run dev
```

Frontend (runs on port 5173):

```bash
npm run client
```

### Production Mode

1. Build the backend:

```bash
npm run build
```

2. Build the frontend:

```bash
cd frontend && npm run build
```

3. Start the server:

```bash
npm start
```

for geting user's email -
'''
npx ts-node -e "import pool from './backend/src/config/database'; pool.query('SELECT email FROM users LIMIT 10').then(result => { console.log(result.rows.map(r => r.email).join('\n')); process.exit(0); });"
'''

The application will be available at http://localhost:3001

## API Endpoints

### Authentication

- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/profile/:userId` - Get user profile

### Profiles

- `GET /api/profiles` - Get all profiles (paginated)
- `PUT /api/profiles/:userId` - Update user profile
- `POST /api/profiles/:userId/like` - Like a profile
- `POST /api/profiles/:userId/unlike` - Unlike a profile
- `POST /api/profiles/:userId/block` - Block a user

### Uploads

- `POST /api/upload/:userId/photo` - Upload a photo
- `DELETE /api/upload/:userId/photo/:photoId` - Delete a photo

## Database Schema

- **users**: User authentication and basic info
- **profiles**: Extended user profile information
- **photos**: User uploaded photos
- **likes**: User likes/matches
- **blocks**: Blocked users

## Default Test Credentials

After seeding, you can log in with any of the generated profiles. Default password for all seeded users:

- Password: `Password123`
- Email: Use any generated email (e.g., `victoriabrown0@example.com`)

## Security Considerations

- All passwords are hashed using bcrypt with salt rounds
- All database queries use prepared statements to prevent SQL injection
- All user inputs are sanitized on both client and server
- File uploads are validated for type, size, and magic numbers
- Security headers are set on all responses
- No sensitive data is exposed in error messages

## Project Structure

```
Matcha/
├── backend/
│   ├── src/
│   │   ├── config/         # Database configuration
│   │   ├── controllers/    # Request handlers
│   │   ├── middleware/     # Express middleware
│   │   ├── routes/         # API routes
│   │   ├── utils/          # Utility functions
│   │   ├── server.ts       # Express server
│   │   └── seed.ts         # Database seeder
│   ├── uploads/            # Uploaded files
│   └── schema.sql          # Database schema
├── frontend/
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── pages/          # Page components
│   │   ├── services/       # API services
│   │   ├── types/          # TypeScript types
│   │   ├── utils/          # Utility functions
│   │   └── App.tsx         # Main app component
│   └── vite.config.ts      # Vite configuration
├── package.json
├── tsconfig.json
└── README.md
```

## License

ISC
