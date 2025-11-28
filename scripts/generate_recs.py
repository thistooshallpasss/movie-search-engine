# scripts/generate_recs.py

import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
import json
import os

# --- Configuration ---
# Data files root folder se (../data) milenge
DATA_PATH = 'data/movies.csv'  # <-- Path updated!
OUTPUT_PATH = 'backend/src/data/recommendation_matrix.json' # <-- Output path bhi update kiya

def generate_recommendations():
    print("🎬 Starting Recommendation Matrix generation...")
    
    # 1. Load Data
    try:
        # File reading
        movies_df = pd.read_csv(DATA_PATH)
        # NaN values ko empty string se replace karo
        movies_df['genres'] = movies_df['genres'].fillna('')
        
    except FileNotFoundError:
        print(f"❌ Error: {DATA_PATH} not found. Ensure you have the movies.csv file.")
        return
    
    # 2. TF-IDF Vectorization (Documents ko Vectors mein convert karna)
    # genres ko list of words (tokens) mein split karne ke liye spaces se replace kiya
    movies_df['soup'] = movies_df['genres'].str.replace('|', ' ', regex=False)
    
    # TfidfVectorizer: words ki importance nikalta hai
    tfidf = TfidfVectorizer(stop_words='english')
    tfidf_matrix = tfidf.fit_transform(movies_df['soup'])
    
    print(f"   Vectors created. Shape: {tfidf_matrix.shape}")
    
    # 3. Cosine Similarity (Similarity Matrix)
    # Har vector (movie) ki doosre har vector se similarity nikalna (0=not similar, 1=identical)
    cosine_sim = cosine_similarity(tfidf_matrix, tfidf_matrix)
    print(f"   Cosine Similarity Matrix created. Shape: {cosine_sim.shape}")
    
    # 4. Save Matrix to JSON
    
    # Dictionary of movieId to its row index mapping
    indices = pd.Series(movies_df.index, index=movies_df['movieId']).drop_duplicates()
    
    recommendation_matrix = {}
    
    for idx, movie_id in enumerate(movies_df['movieId']):
        # Current movie ki saari doosri movies se similarity scores
        sim_scores = list(enumerate(cosine_sim[idx]))
        
        # Scores ko sort karo descending order mein
        sim_scores = sorted(sim_scores, key=lambda x: x[1], reverse=True)
        
        # Top 10 similar movies lo (index 0 current movie khud hogi, isliye usko skip karna zaroori hai)
        sim_scores = sim_scores[1:11] 
        
        # Top 10 indices ko movie IDs mein convert karo
        movie_indices = [i[0] for i in sim_scores]
        similar_movie_ids = movies_df['movieId'].iloc[movie_indices].tolist()
        
        recommendation_matrix[str(movie_id)] = similar_movie_ids
        
    # JSON file banao
    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(OUTPUT_PATH, 'w') as f:
        json.dump(recommendation_matrix, f)
        
    print(f"✅ Recommendation Matrix saved to {OUTPUT_PATH}. Ready for API use!")

if __name__ == '__main__':
    generate_recommendations()