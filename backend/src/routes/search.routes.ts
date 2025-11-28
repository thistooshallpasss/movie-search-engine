// backend/src/routes/search.routes.ts (UPDATED CODE)

import { Router } from 'express';
import { handleSearch, handleSuggest, handleReindex, handleRecommend } from '../controllers/search.controller';
import { apiLimiter, suggestLimiter } from '../middleware/rateLimiter'; // <-- Import limiters

export const router = Router();

// Main Search APIs
router.get('/search', apiLimiter, handleSearch); // <-- General API Limiter
router.get('/suggest', suggestLimiter, handleSuggest); // <-- Stricter Limiter

// Admin / Internal Endpoints
router.post('/admin/reindex', apiLimiter, handleReindex);

// Recommendation Endpoint
router.get('/recommend/:id', apiLimiter, handleRecommend);