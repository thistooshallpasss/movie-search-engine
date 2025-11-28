// backend/src/scripts/ingestData.ts

import * as fs from 'fs';
import { resolve } from 'path';
import csv from 'csv-parser';
import mongoose from 'mongoose';

// --- Configuration (FINAL FIX: Use relative paths inside container) ---
const CSV_PATHS = {
    // Inside Docker, current working directory (/app) mein 'data/' folder hai.
    MOVIES: resolve(process.cwd(), './data/movies.csv'),
    RATINGS: resolve(process.cwd(), './data/ratings.csv'),
};
// FIX: Use 'mongodb' service name for container-to-container connection
const MONGODB_URI = 'mongodb://mongouser:mongopass@mongodb:27017/movie_search_db?authSource=admin';
// ---------------------------------------------

// Rating Aggregation Interface
interface RatingAgg {
    totalRating: number;
    count: number;
}

// Global Aggregation Map: Key = movieId, Value = RatingAgg
const ratingMap: Map<number, RatingAgg> = new Map();


/**
 * 33 Million Rows ko stream karke aggregate karta hai.
 */
async function aggregateRatings(): Promise<void> {
    console.log('📊 Starting RATING aggregation...');

    // Promise jo tab resolve hoga jab stream end ho jayegi
    return new Promise((resolve, reject) => {
        let rowsProcessed = 0;

        fs.createReadStream(CSV_PATHS.RATINGS)
            .pipe(csv())
            .on('data', (row) => {
                const movieId = parseInt(row.movieId);
                const rating = parseFloat(row.rating);

                if (!movieId || isNaN(rating)) return;

                rowsProcessed++;

                // Map mein check karo aur update ya initialize karo
                const currentAgg = ratingMap.get(movieId) || { totalRating: 0, count: 0 };
                currentAgg.totalRating += rating;
                currentAgg.count++;
                ratingMap.set(movieId, currentAgg);

                if (rowsProcessed % 1000000 === 0) {
                    process.stdout.write(`\r[Ratings] Processed: ${rowsProcessed.toLocaleString()} rows...`);
                }
            })
            .on('end', () => {
                console.log('\n✅ RATING aggregation complete.');
                console.log(`Total unique movies rated: ${ratingMap.size.toLocaleString()}`);
                resolve();
            })
            .on('error', (error) => {
                console.error('\n❌ Error reading ratings CSV:', error);
                reject(error);
            });
    });
}

/**
 * Movies data ko read karta hai, rating se merge karta hai, aur MongoDB mein daalta hai.
 */
async function ingestMovies(db: mongoose.Connection): Promise<void> {
    console.log('\n🎥 Starting MOVIE data ingestion...');

    // Pehle rating aggregation complete ho chuka hai
    const MovieModel = db.model('Movie', new mongoose.Schema({
        movieId: { type: Number, unique: true },
        title: String,
        genres: [String],
        avgRating: Number,
        voteCount: Number,
        // Aur fields jaise tmdbId, imdbId later add honge
    }, { collection: 'movies' }));

    const documentsToInsert: any[] = [];
    let moviesProcessed = 0;

    return new Promise((resolve, reject) => {
        fs.createReadStream(CSV_PATHS.MOVIES)
            .pipe(csv())
            .on('data', (row) => {
                const movieId = parseInt(row.movieId);

                // Ratings data se merge karo
                const agg = ratingMap.get(movieId) || { totalRating: 0, count: 0 };

                const avgRating = agg.count > 0 ? (agg.totalRating / agg.count) : 0;

                documentsToInsert.push({
                    movieId: movieId,
                    title: row.title,
                    genres: row.genres ? row.genres.split('|') : [],
                    avgRating: parseFloat(avgRating.toFixed(2)),
                    voteCount: agg.count,
                });

                moviesProcessed++;
                if (moviesProcessed % 10000 === 0) {
                    process.stdout.write(`\r[Movies] Processed: ${moviesProcessed.toLocaleString()} movies...`);
                }
            })
            .on('end', async () => {
                console.log('\n✅ MOVIE data streaming complete. Inserting into MongoDB...');

                try {
                    // Bulk insert operation
                    await MovieModel.insertMany(documentsToInsert, { ordered: false });
                    console.log(`🎉 Successfully inserted ${documentsToInsert.length.toLocaleString()} rich movie documents.`);
                    resolve();
                } catch (e) {
                    console.error('\n❌ Error during bulk insert. Check MongoDB logs.');
                    // console.error(e); 
                    resolve(); // Resolve to close connection even if some fail
                }
            })
            .on('error', (error) => {
                console.error('\n❌ Error reading movies CSV:', error);
                reject(error);
            });
    });
}


/**
 * Main execution function
 */
async function main() {
    // 1. MongoDB Connection Setup
    await mongoose.connect(MONGODB_URI, { dbName: 'movie_search_db' });
    const db = mongoose.connection;

    db.on('error', (err) => console.error('MongoDB connection error:', err));
    db.once('open', () => console.log('✅ MongoDB connected successfully for ingestion.'));

    try {
        // 2. Clear previous data
        console.log('🧹 Clearing old data...');
        await db.collection('movies').deleteMany({});

        // 3. Aggregate Ratings (33M rows processing)
        await aggregateRatings();

        // 4. Ingest and Merge Movies (86k documents)
        await ingestMovies(db);

    } catch (e) {
        console.error('🛑 Ingestion Process Failed:', e);
    } finally {
        // 5. Close DB connection
        await mongoose.disconnect();
        console.log('🔌 MongoDB connection closed.');
    }
}

// Check if run directly, then execute. (Crucial for Docker exec command)
if (require.main === module) {
    main();
}