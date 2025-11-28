import { Redis } from 'ioredis';
import * as dotenv from 'dotenv';
dotenv.config({ path: '../.env' });

const redisClient = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    maxRetriesPerRequest: 2
});

redisClient.on('connect', () => {
    console.log('✅ Redis connected.');
});

redisClient.on('error', (err) => {
    console.error('❌ Redis Connection Error:', err);
});

export default redisClient;