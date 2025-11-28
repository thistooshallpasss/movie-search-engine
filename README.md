# 🎬 Advanced Movie Search Engine (Amazon-Grade)

![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?logo=typescript\&logoColor=white\&style=for-the-badge)
![Node.js](https://img.shields.io/badge/Node.js-43853D?logo=node.js\&logoColor=white\&style=for-the-badge)
![Express](https://img.shields.io/badge/Express.js-000000?logo=express\&logoColor=white\&style=for-the-badge)
![ElasticSearch](https://img.shields.io/badge/ElasticSearch-005571?style=for-the-badge\&logo=elasticsearch\&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=for-the-badge\&logo=redis\&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-4EA94B?style=for-the-badge\&logo=mongodb\&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge\&logo=docker\&logoColor=white)
![BullMQ](https://img.shields.io/badge/BullMQ-FF0000?style=for-the-badge\&logo=redis\&logoColor=white)

A **production-grade movie search engine** featuring fuzzy search, autocomplete, intelligent ranking, Redis caching, and ML-based recommendations — designed like a real Amazon search backend.

---

## 📌 Problem Statement

Most search systems fail to deliver:

* Accurate fuzzy matching
* Fast autocomplete
* Relevant ranked results
* Personalized recommendations

**Goal:** Build a high-performance backend capable of:

* Full-text search
* Typo tolerance
* Genre/year/rating filtering
* Pagination
* Real-time suggestions
* Content-based recommendations
* Async indexing
* Redis caching
* <50ms hot-cache performance

Dataset used: **58,000+ cleaned movie metadata records**.

---

## 🏗️ System Architecture

```
┌─────────────┐       ┌───────────┐        ┌───────────────┐
│   Frontend  │ --->  │  Express  │ -----> │    Redis       │
└─────────────┘       │  (API)    │        │ (Cache Layer)  │
                      └─────┬─────┘        └──────┬────────┘
                            │                    (Cache Hit?)
                            ▼
                      ┌──────────┐
                      │ElasticSearch│  <──────────────┐
                      │  (Search)  │                  │
                      └─────┬─────┘                  │
                            │                        │
                          (Miss)                     │
                            ▼                        │
                      ┌──────────┐                  │
                      │ MongoDB  │  <── BullMQ ─────┘
                      │ (Source) │
                      └──────────┘
```

---

## 🔥 Key Features

### 🔍 Advanced Search

* Fuzzy matching (`avnger` → `avengers`)
* Multi-field search (title, overview, actors, keywords)
* Score boosting (popularity, rating)
* Genre, year, rating filters
* Pagination (offset / size)

### ⚡ Autocomplete

* Edge-N-gram tokenization
* Sub-10ms response time

### 🚀 Performance

* Redis caching → repeated query latency drops **120ms → <4ms**
* Optimized ES DSL queries
* Async bulk indexing through BullMQ workers

### 🧠 Recommendation Engine

* TF-IDF vectorization
* Cosine-similarity scoring
* Movie-to-movie similarity graph

### 🛡️ Backend Reliability

* BullMQ worker queue
* Winston logging
* Global error middleware
* Rate limiting
* `/health` endpoint
* Structured indexing workflow

---

## 🛠️ Tech Stack

| Layer         | Technology        | Reason                                    |
| ------------- | ----------------- | ----------------------------------------- |
| API           | Node.js + Express | High-concurrency, scalable                |
| Language      | TypeScript        | Robust, maintainable                      |
| Search Engine | Elasticsearch     | Best for full-text, fuzzy, ranked queries |
| DB            | MongoDB           | Flexible source-of-truth store            |
| Cache         | Redis             | Ultra-fast cache                          |
| Queue         | BullMQ            | Parallel async indexing                   |
| ML            | Python (TF-IDF)   | Efficient similarity model                |
| DevOps        | Docker Compose    | Fully reproducible environment            |

---

## 📂 Project Structure

```
movie-engine/
│
├── backend/
│   ├── src/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── routes/
│   │   ├── workers/
│   │   ├── scripts/       # CSV → Mongo → Elasticsearch ingestion
│   │   ├── models/
│   │   ├── utils/
│   │   └── app.ts
│   ├── Dockerfile
│   └── tsconfig.json
│
├── frontend/              # React + Tailwind UI
│
└── docker-compose.yml
```

---

# 🐳 Running with Docker (Backend + DBs + Worker)

### 1️⃣ Start full infrastructure

```bash
docker-compose up -d
```

### Verify running containers

```bash
docker ps
```

Expected:

* `movie_es`
* `movie_kibana`
* `movie_redis`
* `movie_mongo`
* `index_worker`

---

# ▶️ Running Backend (Development)

```bash
cd backend
npm install
npm run dev
```

---

# ▶️ Running Frontend (Development)

```bash
cd frontend
npm install
npm run dev
```

Visit:

```
http://localhost:5173
```

---

# 📥 Data Ingestion Workflow

### Load CSV → clean → push to MongoDB

```bash
npm run ingest
```

### Sync MongoDB → Elasticsearch

```bash
npm run sync:elastic
```

---

# 📌 API Endpoints

### 🔍 Search

```
GET /api/v1/search?q=avengers&page=1&size=20&minYear=2010&minRating=7
```

### ✨ Autocomplete

```
GET /api/v1/suggest?q=bat
```

### 🎦 Movie Details

```
GET /api/v1/movie/:id
```

### 🤖 Recommendations

```
GET /api/v1/recommend/:movieId
```

---

# 🧪 Health Check

```
GET /health
```

Response:

```json
{ "status": "ok" }
```

---

# 🧠 Future Enhancements

* ANN (Approximate Nearest Neighbor) vector search
* Semantic search using sentence-transformers
* Reverse image → movie identification
* Multi-lingual search ranking
* Personalized ranking per user

---

# 🤝 Contributions

PRs and improvements are welcome.
Perfect project for **Backend / Search / ML / System-Design** portfolios.

---
