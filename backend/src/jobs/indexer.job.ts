// backend/src/jobs/indexer.job.ts (UPDATED CODE)

import * as dotenv from 'dotenv'; // <-- Must be imported to load .env vars
dotenv.config({ path: '../.env' });

import { Worker } from 'bullmq';
import { syncData as runElasticSync } from '../scripts/syncElastic'; // <-- Error fixed: syncData ab exported hai
import { logger } from '../middleware/logger'; // <-- Error fixed: logger import kiya

// Redis connection jo BullMQ use karega
const connection = {
    host: process.env.REDIS_HOST || 'localhost', // .env se values lee
    port: parseInt(process.env.REDIS_PORT || '6379')
};

const worker = new Worker('indexingQueue', async (job) => {
    logger.info(`Starting job: ${job.id} for type: ${job.name}`);

    // Actual heavy lifting (Elasticsearch sync) yahan run hoga
    await runElasticSync();

    logger.info(`Job ${job.id} completed successfully.`);
}, { connection });


worker.on('failed', (job, err) => {
    logger.error(`Job ${job?.id} failed with error: ${err.message}`);
});

logger.info('BullMQ Worker is ready to process jobs.');