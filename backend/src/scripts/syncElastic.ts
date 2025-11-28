// backend/src/scripts/syncElastic.ts

import mongoose from 'mongoose';
import elasticClient from '../config/elastic';
import Movie from '../models/Movie';
import { logger } from '../middleware/logger'; // Winston logger import

const MONGODB_URI =
    process.env.MONGO_URI ||
    'mongodb://mongouser:mongopass@localhost:27017/movie_search_db?authSource=admin';
const INDEX_NAME = process.env.ELASTIC_INDEX_NAME || 'movies';

/**
 * Utility function to extract year from title string like "Movie Name (2021)"
 */
function extractYear(title: string): number | undefined {
    const match = title.match(/\((\d{4})\)$/); // Last (YYYY) pattern
    return match ? parseInt(match[1], 10) : undefined;
}

/**
 * 1. Define Elasticsearch Index Settings & Mappings
 * Includes "N-Gram" analyzer for autocomplete and releaseYear field.
 */
async function createIndex() {
    try {
        logger.info('🗑️  Attempting to delete old index (if it exists)...');

        // Ignore 404 if index doesn't exist
        await elasticClient.indices.delete({ index: INDEX_NAME }, { ignore: [404] });

        logger.info('✅ Old index deleted or did not exist.');
    } catch (error) {
        logger.error('⚠️ Could not delete index, continuing to create new one.', error);
    }

    logger.info('🛠️  Creating new index with Smart Analyzers...');

    await elasticClient.indices.create({
        index: INDEX_NAME,
        body: {
            settings: {
                analysis: {
                    tokenizer: {
                        edge_ngram_tokenizer: {
                            type: 'edge_ngram',
                            min_gram: 2,
                            max_gram: 20,
                            token_chars: ['letter', 'digit'],
                        },
                    },
                    analyzer: {
                        autocomplete_analyzer: {
                            type: 'custom',
                            tokenizer: 'edge_ngram_tokenizer',
                            filter: ['lowercase'],
                        },
                        search_analyzer_standard: {
                            type: 'custom',
                            tokenizer: 'standard',
                            filter: ['lowercase'],
                        },
                    },
                },
            },
            mappings: {
                properties: {
                    title: {
                        type: 'text',
                        analyzer: 'autocomplete_analyzer',
                        search_analyzer: 'search_analyzer_standard',
                    },
                    genres: { type: 'keyword' },
                    avgRating: { type: 'float' },
                    voteCount: { type: 'integer' },
                    movieId: { type: 'integer' },
                    releaseYear: { type: 'integer' }, // <-- New field for extracted year
                },
            },
        },
    });

    logger.info('✅ Index created successfully.');
}

/**
 * 2. Sync Data from Mongo to Elasticsearch
 */
export async function syncData() {
    await mongoose.connect(MONGODB_URI);
    logger.info('🔌 Connected to MongoDB for sync.');

    await createIndex();

    logger.info('🚀 Starting Bulk Sync...');

    const cursor = Movie.find().cursor();
    let bulkOperations: any[] = [];
    let processed = 0;
    const batchSize = 2000;

    for (let doc = await cursor.next(); doc != null; doc = await cursor.next()) {
        const year = extractYear(doc.title); // <-- Extract release year

        // Elastic format including releaseYear
        const movieData = {
            movieId: doc.movieId,
            title: doc.title,
            genres: doc.genres,
            avgRating: doc.avgRating,
            voteCount: doc.voteCount,
            releaseYear: year,
        };

        // Bulk operation: action + data
        bulkOperations.push({ index: { _index: INDEX_NAME, _id: doc.movieId.toString() } });
        bulkOperations.push(movieData);

        // Flush batch to Elasticsearch
        if (bulkOperations.length >= batchSize * 2) {
            await elasticClient.bulk({ body: bulkOperations });
            processed += batchSize;
            process.stdout.write(`\r📦 Synced: ${processed.toLocaleString()} movies...`);
            bulkOperations = [];
        }
    }

    // Flush remaining documents
    if (bulkOperations.length > 0) {
        await elasticClient.bulk({ body: bulkOperations });
        logger.info(`\r📦 Synced: ${processed + bulkOperations.length / 2} movies...`);
    }

    logger.info('🎉 Synchronization Complete! Elasticsearch is ready.');
    await mongoose.disconnect();
    logger.info('🔌 MongoDB connection closed after sync.');
}

// Note: Main run line removed for use via worker or manual invocation
// Example usage:
// import { syncData } from './scripts/syncElastic';
// await syncData();
