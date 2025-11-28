// backend/src/middleware/logger.ts

import winston from 'winston';
import morgan from 'morgan';
import { Request, Response, NextFunction } from 'express';

// 1. Winston Logger Configuration
const logger = winston.createLogger({
    level: 'info', // Kis level se upar ke logs record karne hain
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json() // JSON format mein logs, jo monitoring tools (Elastic APM) ke liye badiya hai
    ),
    transports: [
        // Console mein logs dikhao
        new winston.transports.Console({
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.simple()
            )
        }),
        // Error logs ko alag file mein save karo
        new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
        // Sab logs ko combine file mein save karo
        new winston.transports.File({ filename: 'logs/combined.log' })
    ],
});

// 2. Morgan Middleware Setup
// Apache combined format mein requests log karega
const morganMiddleware = morgan(':method :url :status :res[content-length] - :response-time ms', {
    stream: {
        // Morgan logs ko Winston ke zariye pipe karo
        write: (message) => logger.info(message.trim()),
    },
});

export { logger, morganMiddleware };