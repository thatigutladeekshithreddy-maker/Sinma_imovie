import dotenv from 'dotenv';
import app from './app.js';
import connectDB from './config/db.js';
import { migrateLegacyTheatres } from './utils/migrateTheatres.js';

// Load Environment Variables
dotenv.config();

// Fail fast on startup if JWT_SECRET is missing
if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
  console.error('FATAL ERROR: JWT_SECRET environment variable is not defined.');
  process.exit(1);
}

const PORT = process.env.PORT || 5000;

// Connect to MongoDB, run safe legacy theatre migration, then start server
connectDB().then(async () => {
  await migrateLegacyTheatres();
  app.listen(PORT, () => {
    console.log(`Server is running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  });
}).catch((err) => {
  console.error(`Database connection failed: ${err.message}`);
  process.exit(1);
});
