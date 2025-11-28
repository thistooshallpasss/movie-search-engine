import mongoose from 'mongoose';
import * as dotenv from 'dotenv'; // Load dotenv here too just in case
dotenv.config({ path: '../.env' });

const MONGODB_URI = process.env.MONGO_URI || 'mongodb://mongouser:mongopass@localhost:27017/movie_search_db?authSource=admin';

export const connectDB = async () => {
    try {
        await mongoose.connect(MONGODB_URI, { dbName: 'movie_search_db' });
        console.log('✅ MongoDB connected successfully.');
    } catch (error) {
        console.error('❌ MongoDB connection FAILED:', error);
        process.exit(1); // Agar DB connect na ho toh server band kar do
    }
};