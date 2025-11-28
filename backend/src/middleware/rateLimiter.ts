import rateLimit from 'express-rate-limit';

// General API Limiter (e.g., 100 requests per 15 mins)
export const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    message: {
        success: false,
        message: 'Too many requests from this IP, please try again after 15 minutes.'
    },
    standardHeaders: true,
    legacyHeaders: false,
});

// Stricter Limiter for /suggest (Autocomplete) - e.g., 50 requests per min
export const suggestLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 50,
    message: { success: false, message: 'Too many suggestion requests.' }
});