import mongoose, { Document, Schema } from 'mongoose';

export interface IMovie extends Document {
    movieId: number;
    title: string;
    genres: string[];
    avgRating: number;
    voteCount: number;
    overview?: string;
    releaseDate?: string;
}

const MovieSchema: Schema = new Schema({
    movieId: { type: Number, required: true, unique: true },
    title: { type: String, required: true },
    genres: { type: [String], default: [] },
    avgRating: { type: Number, default: 0 },
    voteCount: { type: Number, default: 0 },
    overview: { type: String },
    releaseDate: { type: String }
});

// "movies" collection se connect karega
export default mongoose.model<IMovie>('Movie', MovieSchema, 'movies');