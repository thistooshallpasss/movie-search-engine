// backend/src/controllers/search.controller.ts (UPDATED CODE)

import { Request, Response, NextFunction } from 'express';
import { searchMovies, suggestMovies, getSimilarMovies } from '../services/search.service';
import redisClient from '../config/redis';
import { addIndexingJob } from '../services/queue.service';
import { logger } from '../middleware/logger';
import { catchAsync } from '../utils/catchAsync'; // <-- Import catchAsync
import { ApiError } from '../utils/ApiError'; // <-- Import ApiError

const CACHE_EXPIRATION_SECONDS = 3600; // 1 hour

// ----------------------------------------------------
// handleSearch: Wrap with catchAsync
// ----------------------------------------------------
export const handleSearch = catchAsync(async (req: Request, res: Response) => {
    // try...catch block hata diya, catchAsync use ho raha hai

    const { q, genres, minRating, minYear, maxYear, page = '1', size = '10' } = req.query;

    const cacheKey = `search:${JSON.stringify(req.query)}`;

    // 1. Check Cache
    const cachedData = await redisClient.get(cacheKey);
    if (cachedData) {
        logger.info('⚡ Cache HIT for:', q || 'filtered search');
        return res.status(200).json(JSON.parse(cachedData));
    }

    // Helper to parse numeric query params
    const parseNumber = (value: any) => value ? parseInt(value as string, 10) : undefined;

    // 2. Cache MISS (Proceed to Elastic)
    const queryParams = {
        query: (q as string) || '',
        genres: genres ? (genres as string).split(',') : [],
        minRating: minRating ? parseFloat(minRating as string) : undefined,
        minYear: parseNumber(minYear),
        maxYear: parseNumber(maxYear),
        page: parseInt(page as string, 10),
        size: parseInt(size as string, 10),
    };

    const results = await searchMovies(queryParams);

    const finalResponse = {
        success: true,
        data: results.hits,
        metadata: {
            total: results.total,
            page: queryParams.page,
            size: queryParams.size,
            query: queryParams.query
        }
    };

    // 3. Store results in Cache (background mein)
    await redisClient.set(cacheKey, JSON.stringify(finalResponse), 'EX', CACHE_EXPIRATION_SECONDS);
    logger.info('💾 Cache SET for:', q || 'filtered search');

    res.status(200).json(finalResponse);
});


// ----------------------------------------------------
// handleSuggest: Wrap with catchAsync and add Rate Limiter logic (in router)
// ----------------------------------------------------
export const handleSuggest = catchAsync(async (req: Request, res: Response) => {
    const { q } = req.query;

    if (!q || (q as string).length < 2) {
        // Return 400 Bad Request if query is too short
        throw new ApiError(400, "Query parameter 'q' must be at least 2 characters long.");
    }

    const suggestions = await suggestMovies(q as string);

    res.status(200).json({
        success: true,
        data: suggestions
    });
});


// ----------------------------------------------------
// handleReindex: Wrap with catchAsync
// ----------------------------------------------------
export const handleReindex = catchAsync(async (req: Request, res: Response) => {
    // Note: Production mein yahan pehle Auth/Admin check hona chahiye
    const jobId = await addIndexingJob();

    res.status(202).json({
        success: true,
        message: 'Full re-indexing job queued successfully.',
        jobId: jobId,
        statusEndpoint: `/admin/job/${jobId}`
    });
});


// ----------------------------------------------------
// handleRecommend: Wrap with catchAsync
// ----------------------------------------------------
export const handleRecommend = catchAsync(async (req: Request, res: Response) => {
    const movieId = parseInt(req.params.id);
    if (isNaN(movieId)) {
        throw new ApiError(400, "Invalid Movie ID provided in path.");
    }

    const recommendedIds = getSimilarMovies(movieId);

    // Optional: Agar recommendations nahi mile toh 404 de sakte hain
    if (recommendedIds.length === 0) {
        throw new ApiError(404, `No recommendations found for movie ID ${movieId}.`);
    }

    res.status(200).json({
        success: true,
        movieId: movieId,
        recommendations: recommendedIds
    });
});