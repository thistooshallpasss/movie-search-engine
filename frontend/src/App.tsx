import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { Search, Moon, Sun, Filter, Star, Clock } from "lucide-react";
import { useTheme } from "./hooks/useTheme";

/* ---------------------------------------------------
   CONSTANTS
--------------------------------------------------- */
const API_URL = "http://localhost:3000/api/v1";

const AVAILABLE_GENRES = [
  "Action",
  "Comedy",
  "Drama",
  "Sci-Fi",
  "Thriller",
  "Horror",
  "Adventure",
  "Animation",
  "Crime",
  "Fantasy",
];

interface Movie {
  movieId: number;
  title: string;
  genres: string[];
  avgRating: number;
  voteCount: number;
  releaseYear?: number;
}

/* ---------------------------------------------------
   MOVIE CARD COMPONENT
--------------------------------------------------- */
const MovieCard: React.FC<{ movie: Movie; onSelect: (id: number) => void }> = ({
  movie,
  onSelect,
}) => {
  const posterUrl = `https://placehold.co/400x600/1e293b/FFFFFF?text=${movie.title.split(" ")[0]
    }`;

  return (
    <div
      onClick={() => onSelect(movie.movieId)}
      className="bg-white dark:bg-[#161B22] rounded-xl shadow-xl overflow-hidden cursor-pointer 
      hover:scale-[1.03] transition duration-300 group ring-1 ring-gray-200 dark:ring-gray-800"
    >
      <div
        className="h-48 bg-cover bg-center flex items-end justify-between p-3 relative"
        style={{ backgroundImage: `url(${posterUrl})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-[#161B22]/90 to-transparent" />

        <div className="flex items-center gap-1 z-10 text-yellow-400">
          <Star size={18} fill="currentColor" />
          <span className="font-extrabold text-xl">
            {movie.avgRating?.toFixed(1) || "N/A"}
          </span>
        </div>

        <div className="z-10 text-gray-400 text-sm">
          {movie.voteCount?.toLocaleString()} votes
        </div>
      </div>

      <div className="p-4">
        <h3 className="font-bold text-lg leading-tight truncate group-hover:text-red-500 transition">
          {movie.title}
        </h3>
        <p className="text-sm text-gray-500 mt-1">
          {movie.releaseYear ? `(${movie.releaseYear})` : "Year N/A"}
        </p>

        <div className="flex flex-wrap gap-1 mt-3">
          {movie.genres?.slice(0, 3).map((genre) => (
            <span
              key={genre}
              className="text-xs bg-red-100 dark:bg-red-800/30 text-red-600 
              dark:text-red-400 px-2 py-0.5 rounded-full font-medium"
            >
              {genre}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ---------------------------------------------------
   MAIN APP
--------------------------------------------------- */
const App = () => {
  const { theme, toggleTheme } = useTheme();

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [results, setResults] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalResults, setTotalResults] = useState(0);

  // filters start empty => no accidental auto-filtering
  const [filters, setFilters] = useState({
    genres: "",
    minYear: "" as number | "",
    minRating: "" as number | "",
    size: 12,
  });

  const [recommendedMovies, setRecommendedMovies] = useState<Movie[]>([]);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);

  /* ---------------------------------------------------
     AUTOCOMPLETE
  --------------------------------------------------- */
  useEffect(() => {
    if (query.trim().length < 2) return setSuggestions([]);

    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(`${API_URL}/suggest?q=${query}`);
        setSuggestions(res.data.data || []);
      } catch {
        setSuggestions([]);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  /* ---------------------------------------------------
     MAIN SEARCH FUNCTION
  --------------------------------------------------- */
  const handleSearch = useCallback(
    async (searchQuery: string, newPage: number) => {
      setLoading(true);
      setSuggestions([]);

      const q = searchQuery || query;
      let url = `${API_URL}/search?q=${q}&page=${newPage}&size=${filters.size}`;

      if (filters.minYear) url += `&minYear=${filters.minYear}`;
      if (filters.genres) url += `&genres=${filters.genres}`;
      if (filters.minRating) url += `&minRating=${filters.minRating}`;

      try {
        const res = await axios.get(url);

        if (newPage === 1) setResults(res.data.data || []);
        else setResults((prev) => [...prev, ...(res.data.data || [])]);

        setTotalResults(res.data.metadata.total || 0);
        setPage(newPage);
      } catch {
        setResults([]);
        setTotalResults(0);
      } finally {
        setLoading(false);
      }
    },
    [query, filters]
  );

  /* 🔥 INITIAL LOAD — show "Trending Movies" with real data */
  useEffect(() => {
    // On first mount, load default/trending set
    handleSearch("", 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Auto-search when filters change */
  useEffect(() => {
    if (query || filters.genres || filters.minYear || filters.minRating) {
      handleSearch(query, 1);
    }
  }, [filters, handleSearch, query]);

  const handleSubmitSearch = (submittedQuery = query) => {
    setQuery(submittedQuery);
    handleSearch(submittedQuery, 1);
  };

  const handleFilterChange = (name: keyof typeof filters, value: any) =>
    setFilters((prev) => ({ ...prev, [name]: value }));

  /* ---------------------------------------------------
     RECOMMENDATIONS
  --------------------------------------------------- */
  const fetchRecommendations = useCallback(
    async (movieId: number) => {
      setLoading(true);
      setSelectedMovie(results.find((m) => m.movieId === movieId) || null);
      setRecommendedMovies([]);

      try {
        const rec = await axios.get(`${API_URL}/recommend/${movieId}`);
        const ids: number[] = rec.data.recommendations || [];

        if (ids.length === 0) return;

        const recData = await axios.get(
          `${API_URL}/search?q=${ids.join(" OR ")}&size=10`
        );

        setRecommendedMovies(recData.data.data || []);
      } catch {
      } finally {
        setLoading(false);
      }
    },
    [results]
  );

  const handleMovieSelect = (id: number) => fetchRecommendations(id);

  /* ---------------------------------------------------
     UI
  --------------------------------------------------- */
  return (
    <div className="min-h-screen bg-white dark:bg-[#0D1117] text-black dark:text-white p-4 md:p-8">
      {/* HEADER */}
      <header className="flex justify-between items-center mb-10 max-w-7xl mx-auto">
        <h1 className="text-3xl font-extrabold text-red-500 tracking-wider">
          MovieEngine Pro
        </h1>

        <button
          onClick={toggleTheme}
          className="p-2 rounded-full bg-gray-100 dark:bg-gray-800 hover:ring-2 ring-red-500 transition"
        >
          {theme === "dark" ? (
            <Sun size={24} className="text-yellow-400" />
          ) : (
            <Moon size={24} className="text-gray-700" />
          )}
        </button>
      </header>

      {/* SEARCH + FILTERS */}
      <div className="max-w-4xl mx-auto relative">
        <div className="flex gap-3">
          <div className="relative flex-grow">
            <input
              type="text"
              className="w-full p-4 pl-12 rounded-xl bg-white dark:bg-[#161B22] 
                border border-gray-300 dark:border-gray-700 focus:ring-4 focus:ring-red-500/50 
                text-lg shadow-lg"
              placeholder="Search movies..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmitSearch()}
            />
            <Search className="absolute left-4 top-4 text-gray-400" />

            {suggestions.length > 0 && (
              <ul
                className="absolute w-full mt-2 bg-white dark:bg-[#161B22] rounded-xl shadow-xl 
                border border-gray-200 dark:border-gray-700 max-h-60 overflow-y-auto z-20"
              >
                {suggestions.map((s, i) => (
                  <li
                    key={i}
                    onClick={() => handleSubmitSearch(s)}
                    className="p-3 hover:bg-red-50 dark:hover:bg-red-900/20 cursor-pointer truncate"
                  >
                    {s}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            onClick={() => handleSubmitSearch()}
            className="bg-red-600 hover:bg-red-700 text-white px-6 rounded-xl font-bold shadow-lg"
            disabled={loading}
          >
            {loading ? "..." : "Go"}
          </button>
        </div>

        {/* FILTERS */}
        <div className="flex flex-wrap gap-3 mt-4 bg-white dark:bg-[#161B22] p-3 rounded-xl shadow-md">
          <Filter size={18} className="text-red-500 hidden sm:block mt-1" />

          {/* Genre */}
          <select
            value={filters.genres}
            onChange={(e) => handleFilterChange("genres", e.target.value)}
            className="bg-gray-100 dark:bg-gray-700/40 p-2 rounded-lg"
          >
            <option value="">All Genres</option>
            {AVAILABLE_GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          {/* Rating */}
          <div className="flex items-center bg-gray-100 dark:bg-gray-700/40 p-2 rounded-lg text-sm">
            <Star size={16} className="text-yellow-400 mr-1" />
            <span>Rating ≥</span>
            <input
              type="number"
              value={filters.minRating}
              min="0"
              max="10"
              step="0.1"
              onChange={(e) =>
                handleFilterChange(
                  "minRating",
                  e.target.value === "" ? "" : parseFloat(e.target.value)
                )
              }
              className="ml-2 w-12 bg-transparent border-b text-center"
            />
          </div>

          {/* Year */}
          <div className="flex items-center bg-gray-100 dark:bg-gray-700/40 p-2 rounded-lg text-sm">
            <Clock size={16} className="text-blue-400 mr-1" />
            <span>Year ≥</span>
            <input
              type="number"
              value={filters.minYear}
              onChange={(e) =>
                handleFilterChange(
                  "minYear",
                  e.target.value === "" ? "" : parseInt(e.target.value)
                )
              }
              className="ml-2 w-16 bg-transparent border-b text-center"
            />
          </div>
        </div>
      </div>

      {/* RECOMMENDATIONS */}
      {selectedMovie && recommendedMovies.length > 0 && (
        <div className="max-w-7xl mx-auto mt-16 bg-white dark:bg-[#161B22] p-6 rounded-xl shadow-xl">
          <h2 className="text-2xl font-bold mb-4 border-b border-gray-200 dark:border-gray-700">
            Recommendations for:{" "}
            <span className="text-red-500">{selectedMovie.title}</span>
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {recommendedMovies.map((movie) => (
              <MovieCard
                key={movie.movieId}
                movie={movie}
                onSelect={handleMovieSelect}
              />
            ))}
          </div>

          <button
            onClick={() => {
              setSelectedMovie(null);
              setRecommendedMovies([]);
            }}
            className="mt-6 text-sm text-gray-400 hover:text-red-500 underline"
          >
            ← Back to Search
          </button>
        </div>
      )}

      {/* MAIN RESULTS */}
      {!selectedMovie && (
        <div className="max-w-7xl mx-auto mt-16">
          <h2 className="text-2xl font-bold mb-4 border-b border-gray-200 dark:border-gray-700">
            {loading
              ? "Searching..."
              : results.length > 0
                ? `Results: ${results.length}/${totalResults.toLocaleString()}`
                : query || filters.genres
                  ? "No Results"
                  : "Trending Movies"}
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-6">
            {loading
              ? Array(filters.size)
                .fill(0)
                .map((_, idx) => (
                  <div
                    key={idx}
                    className="animate-pulse bg-gray-200 dark:bg-[#161B22] h-80 rounded-xl"
                  />
                ))
              : results.map((movie) => (
                <MovieCard
                  key={movie.movieId}
                  movie={movie}
                  onSelect={handleMovieSelect}
                />
              ))}
          </div>

          {!loading && results.length < totalResults && (
            <div className="text-center mt-10">
              <button
                onClick={() => handleSearch(query, page + 1)}
                className="bg-red-600 hover:bg-red-700 text-white px-8 py-3 rounded-full font-bold shadow-lg"
              >
                Load More ({totalResults - results.length} left)
              </button>
            </div>
          )}
        </div>
      )}

      {/* FOOTER */}
      <footer className="mt-20 text-center text-xs text-gray-500">
        Node.js · TypeScript · Elasticsearch · Redis · BullMQ · React · TailwindCSS
      </footer>
    </div>
  );
};

export default App;