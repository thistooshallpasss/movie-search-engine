// backend/src/services/search.service.ts

import elasticClient from '../config/elastic';
import * as fs from 'fs';
import * as path from 'path';

const INDEX_NAME = 'movies';

// ------------------------------
// Recommendation Matrix Loading
// ------------------------------
const RECOMMENDATION_MATRIX_PATH = path.join(__dirname, '..', 'data', 'recommendation_matrix.json');
let REC_MATRIX: { [movieId: string]: number[] } = {};

try {
    const data = fs.readFileSync(RECOMMENDATION_MATRIX_PATH, 'utf-8');
    REC_MATRIX = JSON.parse(data);
    console.log('✅ Recommendation Matrix loaded into memory.');
} catch (e) {
    console.error('❌ Failed to load Recommendation Matrix. Run python scripts/generate_recs.py first!');
}
// ------------------------------

// Recommendation Service Function
export const getSimilarMovies = (movieId: number): number[] => {
    const similarIds = REC_MATRIX[movieId.toString()];
    return similarIds || [];
};

// ------------------------------
// Search Service
// ------------------------------
interface SearchQueryParams {
    query: string;
    genres: string[];
    minYear?: number;
    maxYear?: number;
    minRating?: number;
    page: number;
    size: number;
}

export const searchMovies = async (params: SearchQueryParams) => {
    const { query, genres, minYear, maxYear, minRating, page, size } = params;
    const from = (page - 1) * size;

    const must: any[] = [];
    const filter: any[] = [];

    // Fuzzy Search
    if (query) {
        must.push({
            multi_match: {
                query: query,
                fields: ['title^3', 'genres^1.5', 'overview'],
                fuzziness: 'AUTO',
            },
        });
    } else {
        must.push({ match_all: {} });
    }

    // Filters
    if (genres.length > 0) filter.push({ terms: { genres } });
    if (minRating !== undefined) filter.push({ range: { avgRating: { gte: minRating } } });
    if (minYear !== undefined || maxYear !== undefined) {
        const range: { gte?: number; lte?: number } = {};
        if (minYear !== undefined) range.gte = minYear;
        if (maxYear !== undefined) range.lte = maxYear;
        filter.push({ range: { releaseYear: range } });
    }

    // Execute Search
    const response = await elasticClient.search({
        index: INDEX_NAME,
        from,
        size,
        body: {
            query: { bool: { must, filter } },
            sort: [{ _score: { order: 'desc' } }],
        },
    });

    return {
        hits: response.body.hits.hits.map((hit: any) => ({
            ...hit._source,
            score: hit._score,
        })),
        total: response.body.hits.total.value,
    };
};

// ------------------------------
// Autocomplete / Suggestions
// ------------------------------
export const suggestMovies = async (query: string) => {
    if (!query) return [];

    const response = await elasticClient.search({
        index: INDEX_NAME,
        size: 5,
        body: {
            query: {
                match: {
                    title: {
                        query,
                        analyzer: 'autocomplete_analyzer',
                    },
                },
            },
            sort: [{ voteCount: { order: 'desc' } }],
        },
    });

    return response.body.hits.hits.map((hit: any) => hit._source.title);
};
