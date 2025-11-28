// backend/src/app.ts

import * as dotenv from 'dotenv';
dotenv.config({ path: '../.env' });

import express, { Application, Request, Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import mongoose from 'mongoose';
import { connectDB } from './config/mongo';
import { router as searchRoutes } from './routes/search.routes';
import { morganMiddleware, logger } from './middleware/logger';
import { errorHandler } from './middleware/errorHandler'; // Global Error Handler

// Load the Swagger documentation file (assuming it's in the backend folder)
// app.ts
const swaggerDocument = YAML.load('./swagger.yaml');


// ------------------------------------------
// 1. App Initialization
// ------------------------------------------
const app: Application = express();
const PORT = process.env.PORT || 3000;

// ------------------------------------------
// 2. Middleware
// ------------------------------------------
app.use(express.json());
app.use(morganMiddleware); // HTTP Request Logging

// CORS Configuration (Frontend access ke liye)
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', 'http://localhost:5173'); // Frontend URL
    res.header('Access-Control-Allow-Methods', 'GET,POST');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    next();
});

// Health Check Endpoint
app.get('/', (req: Request, res: Response) => {
    res.status(200).json({
        message: "Movie Search Engine API is running!",
        status: "ok",
        database: mongoose.STATES[mongoose.connection.readyState]
    });
});

// Swagger Documentation Route
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// ------------------------------------------
// 3. Routes
// ------------------------------------------
app.use('/api/v1', searchRoutes);


// ------------------------------------------
// 4. Global Error Handler (Must be last middleware)
// ------------------------------------------
app.use(errorHandler);


// ------------------------------------------
// 5. Server Start
// ------------------------------------------
const startServer = async () => {
    await connectDB();
    app.listen(PORT, () => {
        logger.info(`⚡ Server is running on http://localhost:${PORT}`);
    });
};

startServer();