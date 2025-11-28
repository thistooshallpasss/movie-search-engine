import { Client } from '@elastic/elasticsearch';
import * as dotenv from 'dotenv';
dotenv.config({ path: '../.env' });

const elasticClient = new Client({
    node: process.env.ELASTIC_NODE || 'http://localhost:9200',
    auth: {
        username: '',
        password: ''
    }
});
export default elasticClient;