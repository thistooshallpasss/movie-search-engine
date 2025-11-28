// backend/src/services/queue.service.ts (UPDATED CODE)

import { Queue } from 'bullmq';
import { logger } from '../middleware/logger';

const connection = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379')
};

export const indexingQueue = new Queue('indexingQueue', { connection });

/**
 * Indexing job ko queue mein daalta hai.
 */
export const addIndexingJob = async () => {
    // Fix: ':' hata kar '-' use kiya (ya phir sirf Date.now() use kar sakte ho)
    const jobId = `sync-${Date.now()}`;

    const job = await indexingQueue.add('fullIndexSync', {
        message: 'Starting full re-index requested by API'
    }, {
        jobId: jobId, // <-- Updated Job ID here
        removeOnComplete: true,
        attempts: 3,
    });

    logger.info(`Job added to queue: ID ${job.id}`);
    return job.id;
};