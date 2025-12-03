

<details>
<summary>Interview Questions 1</summary>

### **📌 Section 1: Project Overview & Data Engineering**

**Q1: Tell me about the Dataset used. What was the size and structure?**
* **Source:** Kaggle Movie Dataset.
* **Raw Size:** ~1.67 GB (CSVs combined).
* **Volume:** Initially 33 Million ratings and 200k+ raw movie rows.
* **Processed Data:** Cleaned and aggregated down to **~58,098 High-Quality Movie Documents**.
* **Columns Used:** `movieId`, `title`, `genres` (pipe-separated), `avgRating` (calculated), `voteCount` (calculated), `releaseYear` (extracted from title).

**Q2: Why did you choose this Tech Stack? What were the alternatives?**
* **Node.js Express:**
    * *Why:* Non-blocking I/O model is perfect for I/O heavy apps (Search & Database reads). High concurrency handle kar sakta hai.
    * *Alternative:* **Python (Django/FastAPI)**. Python CPU intensive tasks (ML) ke liye better hai, lekin high-concurrency API requests ke liye Node.js usually faster response time deta hai due to Event Loop.
* **TypeScript:**
    * *Why:* Strict typing prevents runtime errors (e.g., `undefined` access). Large projects mein maintainability badhata hai.
    * *Alternative:* **JavaScript**. Faster to write initially, but scales poorly as codebase grows due to lack of type safety.
* **MongoDB:**
    * *Why:* Flexible Schema. Movies ka metadata (cast, crew, variable fields) relational tables (SQL) mein fit karna mushkil hota hai. JSON documents natural fit hain.
    * *Alternative:* **PostgreSQL**. Better for rigid relationships, but slower for writing unstructured data.
* **Elasticsearch:**
    * *Why:* Iska **Inverted Index** mechanism Fuzzy Search aur Auto-complete ko milliseconds mein karta hai. SQL `LIKE %query%` bahut slow hota hai large data pe.

**Q3: How did you handle Data Ingestion (ETL)?**
* **Process:** I wrote a custom **Node.js Stream Script** (`ingestData.ts`).
* **Logic:**
    1.  Read 33M ratings line-by-line (Streaming) to avoid RAM crash.
    2.  Aggregated `avgRating` in-memory using a Map.
    3.  Merged with `movies.csv`.
    4.  Bulk inserted into MongoDB.
    * *Result:* Processed 1GB+ data without freezing the laptop.

---

### **📌 Section 2: System Design & Architecture (Crucial)**

**Q4: Explain the System Architecture and Data Flow.**
* **Read Path (User Searches):**
    1.  Frontend hits `GET /search`.
    2.  Backend checks **Redis Cache** (Key: `search:query`).
    3.  *If Hit:* Return data immediately (< 5ms).
    4.  *If Miss:* Query **Elasticsearch**, store result in Redis (TTL: 1 hour), return data (~100ms).
* **Write Path (Data Updates):**
    1.  Admin triggers `POST /reindex`.
    2.  API pushes a job to **BullMQ** (Redis-based Queue). API returns `202 Accepted` immediately.
    3.  **Worker Service** picks up the job, fetches data from Mongo, and Bulk Indexes it into Elasticsearch.

**Q5: Why did you use a Background Worker (BullMQ)? What happens without it?**
* **Without Worker:** Agar main directly API request pe 58k movies ko re-index karta, toh Node.js ka **Main Thread block** ho jata. Server hang ho jata aur naye users ko timeout milta.
* **With Worker:** Heavy processing (Indexing) is decoupled. Main server remains free to serve search queries instantly. This is **Asynchronous Processing**.

**Q6: Stress & Scalability Calculation (Rough Estimate).**
* **Traffic Capacity:**
    * Currently running on single Node instance.
    * Redis handles ~10k Ops/sec. Elasticsearch handles ~2k Ops/sec.
    * With this setup, the system can easily handle **500 - 1,000 Concurrent Users** or **100k Daily Active Users (DAU)** assuming aggressive caching logic.
* **Compute:**
    * Most load is on Elasticsearch (RAM heavy for Indexing) and Redis (RAM for Cache). The Node.js container is lightweight (CPU bound).

---

### **📌 Section 3: Performance & Optimization**

**Q7: Why is the Search so fast? (Search Optimization)**
1.  **Redis Caching:** Eliminates database hits for popular queries (e.g., "Avengers").
2.  **Elasticsearch Inverted Index:** Instead of scanning every row (O(N)), it looks up tokens (O(1) or O(log N)).
3.  **Edge N-Grams:** We used a custom analyzer to break "Batman" into `[b, ba, bat, batm...]`. This makes Autocomplete instant.

**Q8: Explain the Caching Strategy.**
* **Pattern:** Cache-Aside (Lazy Loading).
* **Code Logic:** `search.controller.ts`.
    * Before Query -> `redis.get(key)`
    * After Query -> `redis.set(key, data, 'EX', 3600)`
* **TTL:** 1 Hour. Because movie metadata rarely changes, we can afford longer cache times.

**Q9: How did you solve the Recommendation Engine bottleneck?**
* **Bottleneck:** Generating a $58,000 \times 58,000$ Cosine Similarity matrix required ~13GB RAM, causing crashes (`OOM`).
* **Solution:** I implemented **Dimensionality Reduction** by grouping movies by **Genre**. Instead of comparing 1 movie against 58k, I compare it only against movies in its own genre (e.g., 2k). This drastically reduced RAM usage.

---

### **📌 Section 4: Code Walkthrough (File by File)**

**Q10: Walk me through your backend directory structure.**
* `src/app.ts`: Entry point. Initializes Express, DB connections, and Middlewares.
* `src/config/`: Configuration for Redis, Mongo, Elastic (Separation of Concern).
* `src/controllers/`: Handles Request/Response logic (e.g., `search.controller.ts`).
* `src/services/`: Business logic.
    * `search.service.ts`: Builds complex Elastic DSL queries.
    * `queue.service.ts`: Manages BullMQ job addition.
* `src/jobs/`: The Worker logic (`indexer.job.ts`) that runs in the background.
* `src/middleware/`:
    * `rateLimiter.ts`: Prevents DDoS/Spam.
    * `errorHandler.ts`: Centralized error catching.
    * `logger.ts`: Winston logging setup.
* `src/scripts/`: ETL scripts (`ingestData.ts`).

**Q11: What does the `Movie.ts` model do?**
* It defines the Mongoose Schema (Structure) for MongoDB. It ensures consistency (types) before data enters the database.

**Q12: How does `search.controller.ts` work?**
* It uses `catchAsync` to handle errors.
* It checks Redis first.
* It calls `search.service.ts` to get data from Elastic.
* It sends a JSON response with metadata (pagination info).

**Q13: Why Swagger (`swagger.yaml`)?**
* It provides **API Documentation**. It creates a standardized UI (`/docs`) so frontend developers or third parties know exactly how to use the API without reading the code.

---

### **📌 Section 5: DevOps & Deployment**

**Q14: Why Docker?**
* **Consistency:** "It works on my machine" problem solve karne ke liye. Docker ensures that Node version, Mongo version, and Redis version are exactly same in Dev and Production.
* **Isolation:** API runs in one container, Worker in another. If Worker crashes, API stays alive.

**Q15: How would you deploy this so normal people can use it?**
* **Frontend:** Deploy on **Vercel** (Free, Global CDN).
* **Backend:** Since we have multiple containers (Redis, Elastic, Mongo, Node), we need a container orchestrator.
    * *Option A (Easy):* **Render.com** (Supports Docker Compose / Blueprints).
    * *Option B (AWS):* Use **ECS (Elastic Container Service)**.
    * *Option C (Databases):* Use Managed Services (MongoDB Atlas, Elastic Cloud, Upstash Redis) instead of self-hosting in Docker for production stability.

**Q16: Can I use your Docker containers directly for deployment?**
* Yes. The `docker-compose.yml` file allows anyone to run `docker-compose up` and have the entire Google-like search engine running locally on their machine instantly.

---

### **📌 Section 6: Frontend (React)**

**Q17: Why Tailwind CSS? Why not Bootstrap?**
* **Pros:** Utility-first class (`flex`, `p-4`) means I write less custom CSS. It generates smaller bundle sizes (removes unused CSS) compared to Bootstrap.
* **Dark Mode:** Tailwind makes implementing Dark Mode (`dark:bg-black`) extremely easy using classes.

**Q18: How does the Frontend implement "Search"?**
* **Debouncing:** In `App.tsx`, I used a `useEffect` with `setTimeout` (300ms). This prevents API calls on every single keystroke (e.g., typing "Bat" sends 1 request instead of 3).
* **State Management:** Used React `useState` for query, results, and filters. No Redux needed because the state is local to the Search page.

---

### **📌 Bonus: Improvements & Bottlenecks**

**Q19: What are the current bottlenecks? How to improve?**
1.  **Cold Start:** First search is slow (Redis empty). *Fix:* Cache warming scripts.
2.  **Elasticsearch Cost:** Running ES requires heavy RAM. *Fix:* Use **Meilisearch** (lighter alternative) for smaller projects.
3.  **Rate Limiting:** Currently uses memory. If server restarts, limits reset. *Fix:* Use **Redis Store** for Rate Limiting.

**Q20: Beginner Friendly improvements?**
* Use **SQLite** instead of Mongo for simpler setup.
* Use **Meilisearch** instead of Elasticsearch (easier config).

---

### 📝 **Interview Cheat Sheet (Key Terms to Drop)**
Interview mein yeh words use karna impact daalne ke liye:
* **"Decoupled Architecture"** (Worker vs API)
* **"Inverted Indexing"** (Elasticsearch Logic)
* **"Dimensionality Reduction"** (Matrix Optimization)
* **"Event Loop Blocking"** (Why we used Workers)
* **"Source of Truth"** (MongoDB) vs **"Read Replica"** (Elasticsearch)
</details>

<details>
<summary>Interview Questions 2</summary>

### I. Data Model & ETL Strategy

**Q1: Dataset Deep Dive: 33 Million rows ko 58,098 documents mein kaise reduce kiya aur aggregation ki complexity kya thi?**

* **Reduction Logic:** Humara goal sirf movie metadata aur uski **aggregated stats** ko use karna tha. Maine **Raw Ratings** (33M rows) ko **Movie ID** par group karke **pre-computation** kiya. Har `movieId` ke liye total rating aur total count calculate kiya gaya.
* **Aggregation Complexity:** Sabse badi complexity **Memory Management (RAM)** ki thi. 33 Million rows ko memory mein load karna system crash kar deta. Isliye, `ingestData.ts` script mein **Node.js Streams** use kiya gaya. Data line-by-line read hua, aur sirf do values (`totalRating` aur `count`) ko ek in-memory `Map` mein store kiya gaya. Isse **Event Loop block** nahi hua, aur low-memory environment mein bhi processing successful rahi.

**Q2: Schema Design: `Movie.ts` model kya hai? `avgRating` aur `voteCount` ko MongoDB document mein kyun include kiya?**

* **`Movie.ts` Model Structure:** Yeh Mongoose schema define karta hai, jismein fields jaise `movieId`, `title`, `genres` (Array of Strings), `avgRating` (Number), `voteCount` (Number), aur `releaseYear` hain.
* **Why Include Stats? (Denormalization):** Humne **Denormalization** technique use ki. Agar hum har bar `avgRating` nikalne ke liye 33 Million `ratings` collection ko query karte, toh latency bahut high hoti. Yeh statistics **pre-compute** karke main document mein rakhne se, search results ko **instantaneously (O(1))** rating aur score mil jaate hain. Yeh **Read Performance** ke liye zaroori hai.

**Q3: Data Flow & ETL: `ingestData.ts` aur `syncElastic.ts` ka exact difference aur working flow kya hai? Why are they two separate scripts?**

* **`ingestData.ts` (ETL/Initial Load):**
    * **Role:** Extract, Transform, Load (ETL). Yeh **one-time script** hai.
    * **Flow:** Raw CSV $\to$ Aggregate Stats (Transform) $\to$ MongoDB (Load).
    * **Purpose:** **Source of Truth (MongoDB)** ko populate karna.
* **`syncElastic.ts` (Index Synchronization):**
    * **Role:** Indexing. Yeh **on-demand** worker script hai (BullMQ se trigger hota hai).
    * **Flow:** MongoDB $\to$ Extract Year (Transform) $\to$ Elasticsearch (Index).
    * **Purpose:** Search engine ko **fast indexing** ke liye data provide karna.
* **Why Separate?** Responsibilities clear hain. `ingestData` data cleaning aur aggregation karta hai, jo heavy hai. `syncElastic` sirf indexing karta hai, jise **asynchronously** run karna zaroori hai.

**Q4: Database Choice: Why MongoDB over PostgreSQL for a search-heavy application? What are the pros/cons?**

* **MongoDB (Chosen):**
    * **Pros:** **Flexible Schema** (Dynamic metadata handling), and high **Write Scalability** (easy sharding). Fast Document Access.
    * **Cons:** Poor performance on complex joins and rigid ACID requirements. (Which we avoided by using Elasticsearch for search).
* **PostgreSQL (Alternative):**
    * **Pros:** Strong ACID compliance, better for relational integrity.
    * **Cons:** Rigid schema (hard to adapt to cast/crew lists), aur native text search Elasticsearch jitna powerful nahi hota.
* **Final Decision:** MongoDB best tha **Source of Truth** aur **flexible metadata storage** ke liye, aur humne uski search weakness ko **Elasticsearch** se compensate kiya.

**Q5: Primary Key/Foreign Key: Tumhare dataset mein relationships kaise handle hue, especially jab data MongoDB mein store ho raha tha?**

* **Handling:** MongoDB mein humne traditional **Primary/Foreign Keys** use nahi kiye.
* **In Aggregation:** Aggregation stage mein `movieId` ko **key** ki tarah use karke `ratings` data ko `movies` data se **join (map)** kiya gaya.
* **Final Model:** `Movie.ts` mein `movieId` ko Mongoose ke through **unique** rakha gaya, jo ek logical primary key ki tarah act karta hai. Relationships (jaise user ratings) ko humne **Pre-computed stats** (`avgRating`, `voteCount`) mein **embed** kar diya, jisse **query time joins avoid** ho gaye.

---

### II. Search Engine (Elasticsearch) & Performance

**Q6: Search Core Rationale: Why did you choose Elasticsearch? What key features provide ki woh MongoDB mein missing hain?**

* **Elasticsearch (Chosen):** Elasticsearch ek **specialized Search Engine** hai jo **Inverted Index** use karta hai.
* **Key Missing Features in MongoDB:**
    1.  **Fuzzy Search/Typo Tolerance:** MongoDB regular text search mein Levenshtein distance ya **typo tolerance** natively support nahi karta.
    2.  **Relevance Scoring:** Elasticsearch automatically har result ko **BM25 score** deta hai (jo humne boost kiya). MongoDB simple boolean matches deta hai, jo relevant results ko top par nahi laata.
    3.  **Advanced Analysis:** `Edge N-Grams` ya `Synonym` analyzers jaise advanced text processing tools MongoDB mein available nahi hain.

**Q7: Search Fast Kyun Hua? Explain the primary technical reason why your search API provides results in sub-150ms.**

* **Primary Reason:** **Inverted Index** aur **Redis Caching**.
    1.  **Inverted Index:** Elasticsearch table rows ko scan nahi karta. Instead, yeh har **word** ko index karta hai aur us word se related **documents ki list** directly store karta hai. Jaise hi user 'Avenger' search karta hai, Elastic directly us word ke index se documents nikalta hai, na ki 58,000 documents ko scan karta hai. Yeh speed **O(1) (constant time)** lookup ke kareeb hoti hai.
    2.  **Redis Caching:** Popular queries Redis mein store ho jaate hain. **Cache Hit** hone par response time **<5ms** tak drop ho jata hai.

**Q8: N-Gram Mechanism: Autocomplete (`/suggest`) ko itna fast banane ke liye tumne Elasticsearch mein kya specific Index Mapping change kiya? Explain Edge N-Grams.**

* **Mapping Change:** Maine `title` field ko Elasticsearch mapping mein do tareeke se define kiya:
    1.  **Search:** Standard Analyzer (`search_analyzer_standard`).
    2.  **Indexing:** **`autocomplete_analyzer`** (Custom Analyzer).
* **Edge N-Grams:** Yeh technique indexing ke waqt kaam karti hai. Jab hum "Avengers" word index karte hain, toh Edge N-Gram usko break karke yeh tokens banata hai: `[a, av, ave, aven, aveng, ...]` aur in sab tokens ko index karta hai. Jab user **'Ave'** type karta hai, toh Elastic ko turant pata chal jata hai ki **'Ave'** token se 'Avengers' linked hai.

**Q9: Relevance Scoring: `search.service.ts` mein tumhara default ranking logic kya hai? How do you implement "boosting" for fields like `title^3`?**

* **Default Ranking Logic:** Elasticsearch ka default scoring algorithm **BM25** (Best Match 25) use hota hai. Yeh frequency, inverse document frequency, aur field length par score deta hai.
* **Boosting (`title^3`):** Maine `search.service.ts` mein **`multi_match`** query use ki, jahan `fields: ['title^3', 'genres^1.5', 'overview']` likha hai. **`^3`** ka matlab hai ki agar search term **Movie Title** mein mila, toh us match ka score **3 times zyada** count hoga. Isse users ko sabse relevant (title matched) results hamesha top par milte hain.

**Q10: Mapping Configuration: Why did you define `genres` as a `keyword` field but `title` as a `text` field in Elasticsearch?**

* **`title` as `text`:**
    * **Purpose:** Search karna. `text` fields tokenization, stemming (words ko todna), aur **fuzzy search** allow karte hain.
* **`genres` as `keyword`:**
    * **Purpose:** **Filtering** karna. `keyword` fields tokenization nahi karte; woh value ko ek single, atomic string ki tarah treat karte hain. Filters (jaise `Genre: Action` chunna) ko exact match chahiye, na ki fuzzy match.

**Q11: Fuzzy Search Logic: `fuzziness: 'AUTO'` ka kya matlab hai? How does it handle a 1-character typo versus a 3-character typo?**

* **`fuzziness: 'AUTO'`:** Yeh ek dynamic setting hai. Elasticsearch khud decide karta hai ki kitne typos (edit distance) allow karne hain, based on the **length of the search term**.
* **Typo Handling (Default Rule):**
    * Length 1-2: 0 edits (No typo allowed).
    * Length 3-5: 1 edit (e.g., "Intersteller" $\to$ "Interstellar" allowed).
    * Length > 5: 2 edits (e.g., "Oppenhimer" $\to$ "Oppenheimer" allowed).
    * *Benefit:* Yeh setting **fast** hai, kyunki yeh har bar maximum 2 edits se zyada search nahi karta.

**Q12: Search API Complexity: `/search` endpoint ke andar tumne kin teen alag-alag search clauses (Must, Filter, Should) ko combine kiya hai aur unka purpose kya hai?**

* **Combined Clause:** `Bool Query` (Boolean Query) use ki.
* **1. Must:** (Mandatory Match) $\to$ Used for the primary text search (`multi_match` query). Results ko **score** milta hai.
* **2. Filter:** (Non-Scoring Condition) $\to$ Used for **Genre, Year Range, aur Rating Range**. Yeh results ko narrow karta hai, lekin result ke **score/relevance ko affect nahi karta**. Fastest clause hai.
* **3. Should (Implicit):** Humne `Should` use nahi kiya, lekin `multi_match` mein alag-alag fields ko alag-alag **boost values** dekar (`title^3`) **Should** ki tarah scoring effect achieve kiya.


### III. Scalability & Asynchronous Processing

**Q13: Worker Rationale: `indexer.job.ts` (Worker) ke bina tumhara system chalta toh kya hota? What major architectural problem does the Worker solve?**

* **Without Worker (The Problem):** Agar `indexer.job.ts` nahi hota, toh jab bhi admin re-indexing trigger karta, woh logic main **Express API thread** par chalta. Kyunki Node.js **Single-Threaded** hai, woh thread 58,000 documents ko process karne mein busy ho jata. Is dauraan, agar koi user search request bhejta, toh uska request **Queue** mein atka rehta jab tak indexing khatam nahi hoti. Isse **Server Freeze/Hang** ho jata.
* **Architectural Solution (Decoupling):** Worker pattern ne **Heavy Computation (Write)** ko **Request Handling (Read)** se alag kar diya. API server sirf lightweight requests handle karta hai, aur heavy lifting background worker karta hai. Isse system ki **Availability** 100% rehti hai even under heavy write load.

**Q14: BullMQ Workflow: Explain the flow: `POST /admin/reindex` hit hone se lekar Elasticsearch mein data update hone tak ki poori train.**

1.  **Trigger:** Client hit karta hai `POST /api/v1/admin/reindex`.
2.  **Producer (API):** Controller `queue.service.ts` ko call karta hai. Yeh service **BullMQ (Redis)** mein ek job add karti hai (`queue.add('fullIndexSync')`).
3.  **Ack:** API turant `202 Accepted` response return karta hai. User wait nahi karta.
4.  **Queue:** Job Redis mein "Waiting" state mein rehti hai.
5.  **Consumer (Worker):** Alag process (`indexer.job.ts`) jo background mein chal raha hai, woh BullMQ ko listen kar raha hai. Jaise hi job aati hai, worker active hota hai.
6.  **Execution:** Worker `syncElastic.ts` logic chalata hai $\to$ MongoDB se data fetch karta hai $\to$ Aggregation/Transform karta hai $\to$ Elasticsearch mein Bulk Insert karta hai.
7.  **Completion:** Job finish hone par Worker Redis ko "Completed" signal bhejta hai.

**Q15: Event Loop Non-Blocking: `ingestData.ts` mein Node.js Streams ka use kyun kiya gaya? How does that prevent the event loop from blocking?**

* **Memory Constraint:** 1.6GB file ko agar hum `fs.readFile` (normal method) se padhte, toh Node.js poori file ko **RAM (Heap)** mein load karne ki koshish karta. Node.js ka default heap limit ~1.5GB hota hai, toh yeh **"Heap Out of Memory"** crash kar deta.
* **Streams Solution:** Streams file ko **Chunks** (tukdon) mein padhte hain (e.g., 64KB at a time).
* **Non-Blocking Logic:** Har chunk read hone ke baad, Event Loop free ho jata hai dusre tasks ke liye. Humne data process kiya aur memory release kar di. Isliye, memory usage kabhi bhi spike nahi hui, chahe file 100GB ki kyun na ho.

**Q16: Load Type: Tumhara system Read-Heavy hai ya Write-Heavy? Aur tumne architecture mein iske liye kya mechanism use kiya hai?**

* **Load Type:** Yeh system **Read-Heavy** hai (Search engines mein ratio typically 99:1 hota hai users vs admins ka).
* **Mechanism:**
    * **Read Scalability:** Maine **Redis** aur **Elasticsearch** use kiya jo fast reads ke liye optimized hain.
    * **Write Handling:** Maine writes (indexing) ko **BullMQ** ke through asynchronous bana diya taaki occasional heavy writes (re-indexing) read performance ko impact na karein.

**Q17: Concurrency Estimate: Considering Node.js's strengths, initially tumne kitne concurrent users (RPS) ke liye design kiya tha?**

* **Initial Estimate:** Approx **500 - 1,000 Requests Per Second (RPS)** on a single instance.
* **Reasoning:** Node.js ka Event Loop I/O operations (Redis/Elastic queries) ko efficiently handle karta hai kyunki woh thread ko block nahi karte. Redis ka response time <5ms hai. Agar hum maanein ki har request 10ms CPU time leti hai parsing mein, toh single core theory mein 100 requests/sec easily handle kar lega. With caching (90% hits), yeh number exponentially badh jata hai.

**Q18: Scaling Compute: Agar tumhari API par load badhta hai (Horizontal Scaling), toh tumhari recommendation matrix ko kaise scale karoge?**

* **Current Limitation:** Abhi Recommendation Matrix (`json` file) har Node.js instance ki **local memory (RAM)** mein load hoti hai. Agar hum 10 servers chalayenge, toh 10 baar RAM consume hogi.
* **Scaling Solution:** Main Matrix ko application memory se nikaal kar ek **Shared Storage** mein daal dunga.
    1.  **Vector Database:** Pinecone ya Milvus use karunga vectors store karne ke liye.
    2.  **Redis Store:** Matrix ko Redis mein store karunga aur zaroorat padne par specific movie ID ke recommendations fetch karunga, bajaye poori file load karne ke.

---

### IV. Caching & Performance Optimization

**Q19: Redis Purpose: Caching ke bina aur caching ke saath search response time mein kya practical difference aaya?**

* **Without Cache:** Har search query Elasticsearch tak jaati hai. Elastic ko Inverted Index lookup aur Score Calculation karna padta hai.
    * *Latency:* ~100ms - 200ms.
    * *Load:* Elasticsearch CPU spikes under load.
* **With Redis:** Pehli request ke baad result memory mein store ho jata hai. Agli requests seedha RAM se serve hoti hain.
    * *Latency:* **< 5ms** (Network overhead only).
    * *Impact:* Database load 90% kam ho gaya aur User Experience "Instant" feel hone laga.

**Q20: Caching Implementation: `search.controller.ts` mein Cache-Aside pattern kaise implement kiya?**

* **Concept:** Application code cache logic manage karta hai.
* **Flow:**
    1.  **Key Generation:** Request parameters (query + filters) ka hash banakar unique key banayi (e.g., `search:batman:page1`).
    2.  **Check Cache:** `await redisClient.get(key)`. Agar data mila (Hit), toh `JSON.parse()` karke return kar diya. Execution wahin stop.
    3.  **Fetch & Set:** Agar data nahi mila (Miss), toh Elasticsearch query run ki. Result aate hi `redisClient.set(key, JSON.stringify(result), 'EX', 3600)` call kiya taaki future ke liye save ho jaye, aur phir response return kiya.

**Q21: Cache TTL: `CACHE_EXPIRATION_SECONDS` ko 3600 seconds (1 hour) kyun rakha? Would you change it?**

* **Rationale:** Movie metadata (Title, Year, Cast) **Static Data** hai. Yeh roz change nahi hota. Isliye 1 hour (ya 24 hours bhi) safe hai.
* **When to change:**
    * *Decrease:* Agar yeh ek "Live Voting" system hota jahan ratings har second badal rahi hain, toh main TTL ko **30-60 seconds** rakhta.
    * *Increase:* Agar yeh archival data hota (old movies), toh main TTL **24 hours** rakhta.

**Q22: Read/Write Split: Tumhara architecture Read-heavy operations ko direct database hits se kaise bacha raha hai?**

* **Layered Defense:**
    1.  **Layer 1 (Redis):** Most traffic yahi handle ho jata hai.
    2.  **Layer 2 (Elasticsearch):** Complex queries yahan aati hain. Yeh MongoDB se fast hai for search.
    3.  **Layer 3 (MongoDB):** Direct user read traffic MongoDB par **zero** hai. MongoDB sirf "Source of Truth" hai jise sirf Worker access karta hai write operations ke liye. Isse DB locking issues khatam ho gaye.

**Q23: Data Freshness: Tumhari system mein data stale hone ka maximum time kya hai (Lag)? Aur tum ise kaise kam kar sakte ho?**

* **Current Lag:** Maximum lag **Cache TTL (1 hour)** hai. Agar Elastic update ho gaya par Redis mein purani key padi hai, toh user ko 1 ghante tak purana data dikhega.
* **Solution (Cache Invalidation):** Isse kam karne ke liye, `indexer.job.ts` (Worker) mein logic add karna padega ki jab bhi indexing complete ho, woh related Redis keys ko **delete/invalidate** kar de. Isse agli request fresh data fetch karegi.



### V. Code Structure & Logic Implementation

**Q24: File Structure Role: Tumhare `backend/src/` folder mein har sub-folder (config, middleware, services, controllers, jobs, utils) ka primary responsibility kya hai?**

* **`config/`:** Yahan external services (Redis, Mongo, Elastic) ke connection logic aur environment variables (`process.env`) handle hote hain. Separation of concern ke liye zaroori hai.
* **`middleware/`:** Yeh request aur response ke beech ka bridge hai. Yahan cross-cutting concerns jaise Logging (`morgan`), Rate Limiting, aur Error Handling logic rehta hai jo har route par apply ho sakta hai.
* **`controllers/`:** Yeh entry point hai business logic ka. Yeh request parse karta hai, validate karta hai, service layer ko call karta hai aur response bhejta hai.
* **`services/`:** Core business logic yahan hai (e.g., Elasticsearch query builder, BullMQ producer logic). Controller patla (thin) rehta hai aur service mota (fat).
* **`jobs/`:** Background tasks (Worker logic) yahan define hote hain jo main thread se alag chalte hain.
* **`utils/`:** Reusable helper functions jaise `ApiError` class aur `catchAsync` wrapper.

**Q25: `movie.ts` Model: Mongoose model sirf schema define karta hai. What is its main advantage in a production-style repository?**

* **Data Integrity:** NoSQL databases (MongoDB) schema-less hote hain, jo risky ho sakta hai. Mongoose model data validation (e.g., `movieId` required hai, `genres` array hona chahiye) ensure karta hai database mein enter hone se pehle.
* **Type Safety:** TypeScript interface (`IMovie`) ke saath milkar, yeh development time par hi errors pakad leta hai agar humne galti se `title` ko number pass kar diya.

**Q26: Middleware Workflow: `app.ts` mein `morganMiddleware`, `apiLimiter`, aur `errorHandler` ka order kya hai, aur order matter kyun karta hai?**

* **Order:** 1. `morganMiddleware` (Logger) $\to$ 2. `express.json` (Body Parser) $\to$ 3. Routes (`/api/v1`) $\to$ 4. `errorHandler` (Last).
* **Why it matters:** Logger sabse pehle hona chahiye taaki har request log ho, chahe woh fail ho. Error Handler **sabse last** mein hona chahiye kyunki jab bhi koi route `next(error)` call karega, Express stack mein neeche dhoondhta hai ki error handler kahan hai. Agar woh upar hota, toh error pakda nahi jata.

**Q27: Rate Limiting: `rateLimiting.ts` mein tumne rate limiting kahan lagaya hai (`search` vs `suggest`) aur unki limits mein difference kyun hai?**

* **Placement:** Maine router level par (`search.routes.ts`) specific endpoints par limit lagayi hai.
* **Difference:**
    * **`/suggest` (Autocomplete):** Limit **Strict (50/min)** hai kyunki frontend par debounce hone ke bawajood, yeh API bohot frequent calls receive karti hai. Isse abuse hone ka chance zyada hai.
    * **`/search` (Listing):** Limit **Lenient (100/15min)** hai kyunki user search button kam baar dabata hai.

**Q28: Error Handling Logic: `ApiError.ts` aur `errorHandler.ts` ka interaction explain karo. `catchAsync.ts` ka purpose kya hai?**

* **Interaction:** `ApiError` ek custom class hai jo standard `Error` ko extend karti hai taaki hum `statusCode` (e.g., 404, 400) attach kar sakein. Jab controller `throw new ApiError(404, "Not Found")` karta hai, toh `errorHandler` middleware usse catch karke consistent JSON response `{ success: false, message: "Not Found" }` bhejta hai.
* **`catchAsync.ts`:** Yeh ek Higher-Order Function hai jo har async controller function ko wrap karta hai. Iska kaam hai `try-catch` block ko replace karna. Agar promise reject hoti hai, toh yeh automatically `next(error)` call kar deta hai, jisse code clean aur readable rehta hai.

**Q29: API Train Flow: Jab user `/recommend/1` hit karta hai, toh poora flow detail mein batao.**

1.  **Request:** User hits `GET /recommend/1`.
2.  **Router:** `search.routes.ts` match karta hai aur `search.controller.ts` ke `handleRecommend` ko call karta hai.
3.  **Controller:** `req.params.id` se ID nikalta hai aur `search.service.ts` ke `getSimilarMovies(id)` ko call karta hai.
4.  **Service:** `getSimilarMovies` function memory mein loaded `REC_MATRIX` JSON object se us ID ke corresponding array (e.g., `[2, 5, 10]`) ko lookup karta hai (O(1) complexity).
5.  **Response:** Controller ko IDs milte hain, aur woh JSON response return karta hai.

**Q30: Recommendation Logic: Python script (`generate_recs.py`) ka exact role kya tha? Node.js ne is script ke output (matrix) ko kaise use kiya?**

* **Python Role (Offline Computation):** Python (Pandas/Scikit-Learn) ka use heavy mathematical calculation (TF-IDF Vectorization aur Cosine Similarity) ke liye kiya gaya kyunki woh isme Node.js se efficient hai. Isne poori processing karke ek static mapping file (`recommendation_matrix.json`) generate ki.
* **Node.js Role (Online Serving):** Node.js ne bas us pre-computed JSON file ko startup par memory mein load (`fs.readFileSync`) kiya. Jab request aayi, toh usne live calculation nahi kiya, bas memory se lookup kiya. Yeh "Pre-computation Pattern" hai.

---

### VI. Frontend, DevOps & Future Scaling

**Q31: Frontend Tech Stack: Why React/Vite/Tailwind CSS? What are the specific pros and cons compared to vanilla CSS or Bootstrap?**

* **Vite:** Webpack se bohot fast dev server aur build time deta hai (ES Modules use karta hai).
* **Tailwind vs Bootstrap:**
    * *Pros:* Custom design banana easy hai without overriding default Bootstrap styles. File size chhota hota hai (PurgeCSS unused styles hata deta hai).
    * *Cons:* HTML class names bohot lambe ho jate hain ("Class soup").
* **React:** Component-based architecture (`MovieCard` reusable component) large apps ko manage karna easy banati hai.

**Q32: Theme Toggle Bug: `useTheme.ts` hook mein `document.documentElement` manipulation ka logic kya hai aur yeh hardcoded classes se kaise interact karta hai?**

* **Logic:** Tailwind v4 (aur v3 dark mode strategy) `html` tag par `class="dark"` hone par active hota hai. Mera hook local storage check karta hai aur `html` tag par class add/remove karta hai.
* **Interaction:** Agar maine component mein hardcoded `bg-black` likh diya, toh theme switch hone par woh change nahi hoga. Isliye `dark:bg-black` likhna padta hai, jo sirf tab apply hota hai jab parent (`html`) par `dark` class ho.

**Q33: Search UX Logic: `App.tsx` mein Debouncing aur Autocomplete handling ka flow explain karo. Debounce time (300ms) kyun chuna?**

* **Debouncing:** Jab user type karta hai, `useEffect` 300ms ka timer set karta hai. Agar user 300ms ke andar phir se type karta hai (`cleanup function`), purana timer cancel ho jata hai. API call sirf tab jaati hai jab user 300ms tak rukta hai.
* **Why 300ms?** Yeh human typing speed ka sweet spot hai. Isse kam (e.g., 100ms) server par load badhayega, aur isse zyada (e.g., 1000ms) user ko lag feel hoga.

**Q34: Deployment Strategy: Tumhara final Dockerized solution Vercel par kyun deploy nahi ho sakta? What alternative platforms would you use?**

* **Vercel Limitation:** Vercel "Serverless" platform hai. Woh stateless functions run karta hai. Mera backend (Elasticsearch, Mongo, Redis, Worker) **Stateful** aur **Long-running processes** hain jo persistent RAM/Disk mangte hain.
* **Alternatives:**
    * **Frontend:** Vercel/Netlify.
    * **Backend (API/Worker):** Render, Railway, ya AWS EC2/ECS (Container orchestration).
    * **Databases:** Managed Cloud Services (MongoDB Atlas, Elastic Cloud).

**Q35: Docker Use Case: Tumne Docker ka use sirf DBs ke liye nahi, balki `movie_api` aur `movie_worker` services ke liye bhi kiya. Iska architectural benefit kya hai?**

* **Environment Parity:** Jo code mere laptop par chal raha hai, wahi exact environment production mein bhi hoga. "It works on my machine" issue khatam.
* **Isolation:** Worker aur API alag containers hain. Agar Worker memory leak ki wajah se crash ho jaye, toh API chalti rahegi. Hum API ke 5 containers aur Worker ke 1 container ko alag-alag scale kar sakte hain.

**Q36: Future Improvement 1 (Search): Tumhari search ko aur zyada "smart" banane ke liye tum Semantic Search ya Vector Databases (ANN) kaise implement karoge?**

* **Current Limitation:** Keyword matching (e.g., "Space" search karne par "Interstellar" tabhi aayega agar usme "Space" word likha ho).
* **Semantic Search:** Main OpenAI/HuggingFace embeddings use karke description ko Vector mein badal dunga. Phir **Elasticsearch k-NN (k-Nearest Neighbors)** ya **Pinecone** use karke meaning-based search karunga. User "Movies about time travel" likhega toh "Interstellar" aayega bhale hi title match na ho.

**Q37: Future Improvement 2 (ETL): MongoDB Change Streams ka use karke tum real-time indexing kaise achieve karoge?**

* **Current:** Admin ko manually `/reindex` call karna padta hai.
* **Improvement:** Main `indexer.job.ts` mein **MongoDB Change Stream (`watch()`)** laga dunga. Jaise hi MongoDB mein koi document insert/update hoga, Change Stream event trigger karega, aur Worker turant sirf us **single document** ko Elasticsearch mein update kar dega. Full re-index ki zaroorat khatam ho jayegi.

**Q38: CDN and Images: Tumne project mein images ke liye CDN use nahi kiya. Explain karo ki images aur assets ko CDN se serve karne ka benefit kya hai.**

* **Current:** Images external URL (placeholder) se aa rahi hain. Agar hum local images serve karte API se, toh server bandwidth consume hoti.
* **CDN Benefit:** AWS CloudFront ya Cloudinary use karne se images user ke nearest edge location se serve hoti hain. Isse load time fast hota hai aur main server ka load kam hota hai.

---

**Q1: Elasticsearch Hot Nodes Problem: Agar tum multiple shards use karte ho aur ek node "hot" ban jaata hai, tum is imbalance ko kaise solve karoge?**
**Answer:** "Hot Node" tab banta hai jab data unevenly distribute ho ya kisi specific shard par zyada traffic aaye. Agar main custom routing (`_routing` field) use kar raha hoon aur ek specific routing key (jaise `genre:Action`) par saara data ja raha hai, toh woh shard overload ho jayega. Isse solve karne ke liye main **Adaptive Replica Selection (ARS)** enable karunga taaki traffic less busy nodes par jaaye. Agar data skew issue hai, toh main index ko **Re-shard** karunga with more shards ya routing key strategy change karunga taaki data uniformly hash ho. Emergency mein, main `index.routing.allocation` settings change karke heavy shards ko powerful nodes par move kar sakta hoon.

**Q2: Index Lifecycle Policies (ILM): Agar tumhare dataset badhta rahe, tum index rotation (rollover) kaise setup karoge? Tumhe ILM kyon chahiye?**
**Answer:** Mere current movie project mein data static hai, lekin agar yeh logs ya time-series data hota, toh index ka size bahut bada ho jata jisse search slow ho jati. ILM (Index Lifecycle Management) setup karke main rules define karunga: Jaise hi index size 50GB ho ya 30 din purana ho, ek naya index create ho jaaye (Rollover). ILM purane data ko **Hot (Fast SSD)** se **Warm/Cold (Cheaper HDD)** nodes par move kar deta hai aur purane data ko delete bhi kar sakta hai. Yeh storage cost aur performance optimize karne ke liye zaroori hai.

**Q3: Deep Pagination Problem: ES mein `from` + `size` pagination slow kyon hota hai? Tum isko kaise avoid karoge?**
**Answer:** `from + size` isliye slow hai kyunki agar user 1000th page mangta hai (`from: 10000, size: 10`), toh har shard ko top 10,010 documents fetch karke memory mein sort karna padta hai, phir coordinator node in sabko merge karke finally 10 results deta hai. Isse CPU aur Memory exponentially waste hoti hai. Isse avoid karne ke liye main **`search_after`** use karunga. Yeh pichle result ke `sort value` (cursor) ko use karke agli search wahi se shuru karta hai, poora data scan nahi karta. Yeh infinite scroll ke liye best hai.

**Q4: Scrolling Search Issue: Scroll API kab use hoti hai? Tumhare use-case mein kyun nahi?**
**Answer:** Scroll API tab use hoti hai jab humein huge amount of data extract karna ho, jaise reindexing ya data export (ETL tasks). Yeh search context ko server ki memory mein zinda rakhta hai. Maine user search ke liye ise use nahi kiya kyunki yeh stateful hai aur resources lock karta hai. Agar hazaaron users scroll API use karenge, toh Elasticsearch ki RAM full ho jayegi aur cluster crash ho sakta hai. User-facing search ke liye `search_after` behtar stateless option hai.

**Q5: Highlighting & Snippets: Agar user search karta hai "dark knight", highlight kaise enable karte? Query kaise change hogi?**
**Answer:** Highlighting enable karne ke liye main search query body mein `highlight` object add karunga aur usme fields specify karunga (jaise `overview` ya `title`). Elasticsearch matching terms ko default `<em>` tags mein wrap karke return karega (e.g., `<em>Dark</em> <em>Knight</em>`). Frontend par main HTML parser use karke in tags ko bold styling de sakta hoon. Query change nahi hoti, bas response structure mein ek naya `highlight` field add ho jata hai.

**Q6: Partial Updates: Agar ek movie ki rating update hui, tum Elasticsearch mein partial update kaise karoge without full document reindex?**
**Answer:** Main Elasticsearch ka **Update API (`_update`)** use karunga. Main endpoint `POST /movies/_update/<id>` par payload `{ "doc": { "avgRating": 8.5 } }` bhejunga. Internally, Elasticsearch purane document ko retrieve karta hai, field change karta hai, aur naya version re-index karta hai (Immutable segments concept). Lekin application side se mujhe pura document dobara bhejne ki zarurat nahi padti, jo network bandwidth bachata hai.

**Q7: Index Versioning: Index corruption hota hai → tum zero downtime reindexing kaise karoge? (Blue-Green Indexing)**
**Answer:** Main kabhi bhi application code mein direct index name (`movies`) use nahi karunga, balki ek **Alias** use karunga. Maan lo `movies_alias` point kar raha hai `movies_v1` index par. Jab mujhe re-indexing karni hogi (due to corruption or schema change), main background mein `movies_v2` index banaunga aur data sync karunga. Jab `v2` ready ho jayega, main ek atomic operation se alias ko `v1` se hata kar `v2` par point kar dunga. Application ko downtime feel nahi hoga.

**Q8: Document ID Design: Tumne ES doc ID `movieId` rakha — agar duplication aur future conflicts aaye toh kya?**
**Answer:** Maine `movieId` ko Elasticsearch ka `_id` banaya hai taaki **Idempotency** bani rahe. Agar main same movie dobara index karunga, toh woh overwrite hogi, duplicate create nahi hogi. Agar future mein multiple data sources se conflicts aate hain, toh main ID format change karke `source_id` (e.g., `imdb_123`, `tmdb_456`) kar sakta hoon. Auto-generated IDs (`_id` ko blank chodna) se bacha hoon kyunki usse update aur delete operations slow aur complex ho jate hain (kyunki pehle ID dhoondhna padta hai).

**Q9: Time-based Fields Analysis: `releaseYear` ko `keyword` vs `integer` field — which is correct and why?**
**Answer:** `integer` (ya `date`) correct hai. Agar main `releaseYear` ko `keyword` rakhta, toh main sirf exact match search kar paata (e.g., "2010"). Lekin `integer` rakhne se main **Range Queries** laga sakta hoon (e.g., `releaseYear: { gte: 2010, lte: 2020 }`) aur numeric sorting efficiently kar sakta hoon. Keyword field range queries ke liye optimize nahi hota.

**Q10: Synonym Handling: "Marvel Cinematic Universe" vs "MCU" — Isko handle karne ka correct ES analyzer kya hoga?**
**Answer:** Iske liye main ek custom analyzer banaunga jisme **Synonym Graph Token Filter** use hoga. Main mapping mein define karunga: `"mcu, marvel cinematic universe"`. Jab indexing ya search hogi, Elasticsearch "MCU" ko expand karke dono terms ke liye match karega. Yeh filter mujhe `search_analyzer` mein lagana chahiye taaki index size na badhe, sirf search time par synonyms resolve hon.

**Q11: Cluster Failure Scenario: Agar Elasticsearch crash ho jaaye mid-query execution, tumhare API ko kya response dena chahiye?**
**Answer:** Mere API mein error handling (`catchAsync`) laga hai. Agar Elasticsearch timeout ya connection error deta hai, toh main user ko `500 Internal Server Error` dene ke bajaye **Graceful Degradation** implement kar sakta hoon. Agar Redis mein data hai toh wahan se serve karunga, nahi toh ek user-friendly message "Search is currently unavailable" return karunga. Ideally, production mein Circuit Breaker pattern use hona chahiye taaki baar-baar fail hone wali calls system ko choke na karein.

**Q12: Replicas & Fault Tolerance: Tumne replicas = 1 kyun nahi rakh diye? Tradeoff kya hai?**
**Answer:** Local development (Docker single node) ke liye replicas `0` rakhe hain kyunki replicas ke liye **minimum 2 nodes** chahiye hote hain. Agar main single node pe replica enable karta, toh cluster health "Yellow" rehti. Production mein main definitely `replicas: 1` ya `2` rakhunga. Tradeoff yeh hai ki Replicas **Read Throughput** aur **Fault Tolerance** badhate hain (agar ek node mara toh data safe hai), lekin **Write Speed** kam karte hain (kyunki data do jagah write hona padta hai) aur **Storage Cost** double ho jati hai.

**Q13: Fuzzy vs Phonetic Search: Fuzzy search slow ho, toh tum "sound-alike" search kaise implement karoge?**
**Answer:** Fuzzy search (Edit Distance) computational heavy hoti hai. Agar speed issue hai, toh main **Phonetic Analysis** plugin use karunga jo words ko unke pronunciation (sound) ke hisaab se encode karta hai (e.g., "Smith" aur "Smyth" ka code same hoga). Iske liye main `phonetic` token filter use karunga. Yeh fuzzy se fast hai kyunki yeh match exact token par karta hai (encoded value), calculation time par nahi.

**Q14: Index Warming: Instance restart hone par tum warm-up strategies kaise configure karoge?**
**Answer:** Elasticsearch restart hone par caches (Field Data cache, Request cache) empty hote hain, jisse pehli kuch queries slow hoti hain. Main **Index Warming** ke liye `index.warmer` API use kar sakta hoon, ya fir manually ek script chala sakta hoon jo top 100 popular queries ko hit kare (e.g., "Avengers", "Action Movies") taaki OS file system cache aur ES internal caches populate ho jayein users ke aane se pehle.

**Q15: Analyzer Debugging: `_analyze` API ka output kaise debug karte ho jab autocomplete unexpectedly fail ho jaye?**
**Answer:** Jab autocomplete fail hota hai (e.g., "Bat" search karne par "Batman" nahi aaya), main `GET /_analyze` endpoint use karta hoon. Main text "Batman" aur apna custom analyzer `edge_ngram_analyzer` pass karta hoon to dekhne ke liye ki tokens kya ban rahe hain (`[b, ba, bat, batm...]`). Aksar issue yeh hota hai ki tokenizer sahi configured nahi hai ya `min_gram` size query length se bada hai.

**Q16: Write Concern & Read Concern: Tumne MongoDB me kya read/write concern use kiya? Why?**
**Answer:** Mere project mein MongoDB "Source of Truth" hai. Isliye Write Concern `w: "majority"` hona chahiye production mein taaki data loss na ho agar primary node crash ho jaye. Read Concern `local` (default) theek hai speed ke liye, lekin agar consistency critical hoti toh `majority` use karta. Kyunki mera system Read-Heavy elasticsearch se hai, Mongo par heavy read load nahi hai, isliye default settings kaam kar jati hain.

**Q17: Large Collection Compaction: 1.6GB → 58k docs conversion ke baad compaction kyun important hai?**
**Answer:** Jab hum MongoDB mein heavy writes, updates, ya deletions karte hain (jaise initial ingestion ke waqt aggregation), toh disk par data fragmented ho jata hai aur space free nahi hoti. Collection size unnecessarily bada rehta hai. **Compaction** (via `compact` command or resyncing secondary) disk space reclaim karta hai aur data ko contiguous blocks mein rakhta hai, jisse future read operations fast ho jati hain (IOPS kam lagte hain).

**Q18: Index Cardinality: `genres: keyword[]` list → high cardinality issue create karti? Kyun?**
**Answer:** `genres` (Action, Comedy) ki cardinality low hai (~20 unique values), isliye koi issue nahi hai. High Cardinality issue tab hota hai jab hum kisi field par aggregation karein jisme millions of unique values hon (jaise `userId` ya `timestamp`). Elasticsearch mein high cardinality fields par `terms` aggregation karne se **Global Ordinals** build hote hain jo heap memory consume karte hain aur memory circuit breaker trip karwa sakte hain.

**Q19: Covered Queries: Tumhari system me kaun si query fully "covered" ho sakti hai?**
**Answer:** MongoDB mein "Covered Query" woh hoti hai jiska jawab index se hi mil jaye, document read karne ki zarurat na pade. Mere case mein, `movieId` par index hai. Agar main query karun `db.movies.find({ movieId: 1 }, { _id: 0, movieId: 1 })`, toh yeh fully covered hogi. Yeh queries extremely fast hoti hain kyunki sirf RAM (Index) access hota hai, Disk I/O nahi.

**Q20: Schema Evolution: Kal ko languages, awards, imdb_votes add ho gaye — tum schema migrations kaise handle karoge?**
**Answer:** MongoDB flexible hai, toh main naye fields bina downtime ke add kar sakta hoon.
1.  **Code Update:** `Movie.ts` model update karunga (fields optional `?` rakhunga).
2.  **Data Migration:** Ek migration script likhunga jo background mein purane documents ko update karega (`updateMany` with `$set`).
3.  **Elasticsearch Sync:** `syncElastic.ts` ko update karunga taaki woh naye fields ko bhi fetch aur index kare. Phir `POST /admin/reindex` trigger karunga taaki naya data search ke liye available ho jaye.




### **V. Advanced Scalability & Resilience**

**Q21: Memory Pressure Scenario: Agar ingestion ke time par MongoDB OOM ho jaye toh recovery strategy kya hogi?**

* **Scenario:** MongoDB consumes excessive RAM during heavy write operations (like inserting 58k documents) or large aggregation pipelines, leading to the OOM killer terminating the process.
* **Recovery Strategy:**
    1.  **Immediate:** Docker restart policy (`restart: on-failure`) will bring the container back up.
    2.  **Mitigation:** Configure MongoDB `wiredTigerCacheSizeGB` to limit RAM usage (e.g., 50% of container limit) so it doesn't fight the OS for memory.
    3.  **Process Fix:** Ingestion script should use smaller batch sizes (e.g., insert 1000 docs at a time instead of 10,000) to reduce memory pressure on the database.

**Q22: Backpressure Handling: Worker → Mongo → ES stream pipeline me backpressure kaise handle hui?**

* **Problem:** If the Worker reads from MongoDB faster than Elasticsearch can index, the memory buffer fills up, potentially crashing the worker.
* **Handling:**
    1.  **Node.js Streams:** The ingestion script uses streams (`fs.createReadStream().pipe()`), which naturally handle backpressure. If the destination (DB) is slow, the source (file read) pauses automatically.
    2.  **Batching:** In `syncElastic.ts`, we don't send documents one by one. We buffer them into a batch (e.g., 2000 docs) and wait for the `bulk` insert to complete (`await elasticClient.bulk()`) before fetching the next batch. This ensures Elasticsearch dictates the speed, preventing overload.

**Q23: Document Size Limits: Mongo document size limit (16MB). Tumhari dataset me koi risk hai?**

* **Risk Analysis:** My `Movie` document structure is lightweight (title, genres array, simple stats). Even with a long cast list or overview, a single document would be a few kilobytes (KB).
* **Edge Case:** The only risk is if I tried to embed *all* user reviews inside the Movie document. That array could grow indefinitely (Unbounded Array Anti-pattern) and hit the 16MB limit.
* **Solution:** I avoided embedding reviews. User ratings are aggregated into numbers (`avgRating`, `voteCount`), keeping the document size constant and tiny.

**Q24: Aggregation Pipeline Optimization: Aggregation me `$facet` use karne ke kya drawbacks hain?**

* **Drawback:** `$facet` processes multiple aggregation pipelines within a single stage on the same set of input documents. However, it forces all documents into memory (no index usage for sorting within facets) and is subject to the **100MB RAM limit** for aggregation stages.
* **Impact:** If I used `$facet` to calculate counts for all genres simultaneously on 58k docs, it might hit the memory limit and fail.
* **Alternative:** Use separate, indexed queries for counts or use `$group` with `allowDiskUse: true` if strictly necessary, though separate queries are often faster for simple counts.

**Q25: Change Streams: Tum real-time indexing kaise enable karoge using Change Streams?**

* **Implementation:**
    1.  **Watch:** Use `const changeStream = Movie.watch();` in a background service.
    2.  **Event Listener:** `changeStream.on('change', (next) => { ... })`.
    3.  **Action:**
        * If `operationType` is 'insert' or 'update' $\to$ Extract the full document $\to$ Index specifically that ID into Elasticsearch.
        * If `operationType` is 'delete' $\to$ Remove that ID from Elasticsearch.
    4.  **Benefit:** Eliminates the need for the `POST /reindex` button. Updates happen instantly as data changes in MongoDB.

---

### **VI. Caching, Concurrency & Security**

**Q26: Cache Stampede: Agar ek hi query par simultaneous 1000 requests aaye aur cache miss ho, tum stampede kaise prevent karoge?**

* **The Problem:** Cache expires. 1000 users hit `/search?q=avatar`. All 1000 see a cache miss. All 1000 hit Elasticsearch simultaneously. Elastic crashes.
* **Solution (Probabilistic Early Expiration / Jitter):** Instead of expiring exactly at 3600s, I can treat it as expired a few seconds *earlier* for a single random request to re-fetch the data while others are still served the "stale" cache.
* **Solution (Locking):** Using a "Mutex Lock" (e.g., `redlock`). When a cache miss happens, acquire a lock for that key. Only the process holding the lock queries Elastic; others wait or are served stale data.

**Q27: Redis Eviction Policy: Kya tumne eviction policy (`allkeys-lru`, `volatile-ttl`) tune ki? Kyun?**

* **My Policy:** `allkeys-lru` (Least Recently Used).
* **Reason:** My Redis is used for caching search results. If memory fills up, I want to delete the *search queries that haven't been asked in a long time* to make space for new, popular queries. I don't care about preserving old, rarely accessed search results.

**Q28: Race Condition in Expiring Cache: Agar cache expire ho aur 2 requests ek sath DB hit kare, tum consistency kaise ensure karoge?**

* **Consistency vs Availability:** For a movie search engine, strict consistency (ensuring both get the *exact* same millisecond version of data) isn't critical.
* **Handling:** If 2 requests hit DB, both will write to Redis. The last write wins. Since the data source (Elasticsearch) is the same, the data is identical. The only "race" is wasted CPU cycles, which is acceptable compared to complex locking overhead for a read-heavy app.

**Q29: Redis Connection Spike: Redis client exhaustion scenario me tum Node.js connections kaise limit karoge?**

* **Scenario:** If Node.js scales to 100 containers, and each opens 10 Redis connections, we hit 1000 connections. Redis might choke.
* **Limit:** Use a **Singleton Pattern** for the Redis client in Node.js (which I did in `config/redis.ts`). This ensures one Node process uses only *one* Redis connection (multiplexing), regardless of how many concurrent requests it handles.

**Q30: Queue Backlog Scenario: Agar BullMQ queue pe 100k jobs pending ho jaye → tum slow worker issue kaise debug karoge?**

* **Debugging:**
    1.  **Check Metrics:** Is the worker CPU/RAM maxed out? (If yes $\to$ Scale Worker Vertically).
    2.  **Concurrency:** Increase the `concurrency` setting in the Worker definition (e.g., process 5 jobs at once instead of 1).
    3.  **Job Duration:** Inspect logs to see if a single job is taking abnormally long (stuck processing).
    4.  **Scale Out:** Spin up more Worker Containers (`docker-compose scale worker=3`). All workers will consume from the same Redis queue, tripling the processing speed.

**Q31: Dead Letter Queue (DLQ): Tumne DLQ configure kiya? Failed indexing jobs ka kya hota hai?**

* **Configuration:** BullMQ supports this natively. When adding a job, we set `attempts: 3`.
* **Behavior:** If a job fails 3 times (e.g., Mongo timeout), it is moved to a special "Failed" set (DLQ).
* **Handling:** I would setup a dashboard (Bull-Board) or a cron script to alert me if the DLQ size grows, so I can manually inspect why indexing is failing (e.g., bad data format).

**Q32: Redis Clustering: Future scaling ke liye tum Redis cluster kaise setup karoge?**

* **Current:** Single Node Redis.
* **Cluster:** I would enable Redis Cluster mode, which **Shards** data across multiple nodes (automatically splitting keys).
* **Why:** This allows the cache size to grow beyond the RAM limit of a single server and increases read/write throughput by distributing traffic.

**Q33: Write Amplification: Redis append-only mode (`AOF`) → write amplification issues — tum kaise optimize karoge?**

* **Issue:** `appendonly yes` writes every single operation to disk. High write traffic (e.g., caching every search) generates huge disk I/O.
* **Optimization:**
    1.  **Change Policy:** Switch `appendfsync` from `always` to `everysec` (buffers writes for 1 second). This is a good trade-off between performance and data safety.
    2.  **RDB Snapshot:** For a cache (where data loss is acceptable since it can be re-fetched), I might disable AOF entirely and rely on periodic RDB snapshots to save disk I/O.

**Q34: Cache Invalidation Strategy: Agar movie updated ho — tum cache invalidation kaise guarantee karoge?**

* **Strategy:**
    1.  **Wildcard Delete:** When a movie updates, I can't know exactly which search queries included it (e.g., "action", "2024", "tom cruise").
    2.  **Tagging (Advanced):** Store a version tag with searches.
    3.  **Simple Approach (My Choice):** Just let the cache expire (TTL). For a movie search app, showing slightly stale data (e.g., old rating) for 15 minutes is acceptable. Explicit invalidation is complex and expensive here.

**Q35: Connection Pooling: Redis ke saath Node.js pooling kyun zaruri hai?**

* **Correction:** Unlike Postgres/MySQL, Redis is single-threaded and handles multiplexing very well. In Node.js (also single-threaded event loop), **we typically do NOT use a connection pool for Redis**. We use a single persistent client instance per Node process. Pooling adds unnecessary overhead for Redis in Node.

**Q36: Event Loop Lag: Large ingestion during runtime → tum Node event loop lag kaise detect karte ho?**

* **Detection:** I would use the `perf_hooks` module or a library like `clinic.js`.
* **Metric:** Measure the time difference between scheduling a `setTimeout` for 0ms and its actual execution. If the difference is high (e.g., >100ms), the Event Loop is blocked (lagging), likely due to synchronous CPU tasks (like parsing a huge CSV chunk).

**Q37: Horizontal Scaling Issues: Multiple Node instances → shared cache / queue me consistency kaise maintain hota hai?**

* **State:** My Node API is **Stateless**. It doesn't store user sessions or data in local variable memory.
* **Shared Resources:** All instances connect to the **same** external Redis and MongoDB.
* **Consistency:** BullMQ (on Redis) ensures that even if 10 Workers are running, a specific job is given to **only one** worker at a time (Atomic Locking). This prevents two workers from indexing the same data simultaneously.

**Q38: Controller-Service Separation: Tumne business logic controllers me kyu nahi daala?**

* **Reason 1 (Testing):** Services can be unit tested easily without mocking `req` and `res` objects.
* **Reason 2 (Reusability):** The logic to "Search Movies" might be needed by the API controller *and* maybe a future GraphQL resolver or a CLI script. Keeping it in a Service makes it reusable everywhere.
* **Reason 3 (Clean Code):** Controllers should only handle "HTTP stuff" (Status codes, headers, body parsing). Services handle "Domain stuff".

**Q39: Circuit Breaker Pattern: Agar Elasticsearch repeatedly fail ho, circuit breaker implement karte? How?**

* **Scenario:** Elasticsearch goes down. My API keeps trying to connect, timing out after 30s. 1000 requests pile up, all waiting 30s. Server runs out of connections and crashes.
* **Implementation:** Use a library like `opossum`.
    * *State Closed:* Normal operation.
    * *State Open:* If 50% of requests fail in 10s, "Trip" the breaker.
    * *Action:* Immediately return "Service Unavailable" (Fail Fast) without even trying to call Elastic. This saves resources.
    * *State Half-Open:* After 1 min, let 1 request through to check if Elastic is back.

**Q40: Rate Limit Bypass Attempt: IP spoofing se rate limit bypass — tum isko kaise handle karoge?**

* **Problem:** Rate limiting by `req.ip` is weak because IPs can be spoofed or shared (behind NAT/Proxy).
* **Solution:**
    1.  **Authenticated Users:** Rate limit by `UserId` or `API Key`, not IP.
    2.  **Anonymous Users:** Use **Device Fingerprinting** (headers, canvas hash) or CAPTCHA if abuse is detected.
    3.  **Infrastructure:** Rely on Cloudflare/AWS WAF (Web Application Firewall) to handle IP spoofing at the network edge, as they are better equipped than my Node.js middleware.


**41. Partial Failures: Elastic up but Mongo down → tum fallback strategy kya use karoge?**
* **Scenario:** User searches for a movie. Elasticsearch returns results (e.g., Movie IDs and Titles), but fetching full details from MongoDB fails.
* **Fallback Strategy:** My search service is designed to return data directly from Elasticsearch. I indexed all necessary display fields (`title`, `genres`, `avgRating`, `releaseYear`, `posterUrl`) into Elasticsearch.
* **Result:** The user sees the search results and listing perfectly fine. Only if they click on a "Deep Detail" page that requires live comments/reviews (stored only in Mongo) would they see an error or partial content. The core search experience remains 100% functional.

**42. Typed Error Classes: `ApiError` inheritance tree maintain karne ka long-term fayda?**
* **Granular Handling:** Instead of catching a generic `Error`, I can catch specific errors like `PaymentError`, `ValidationError`, or `DatabaseConnectionError`.
* **Clean Controller Code:** Controllers don't need `if (err.message === 'Not Found') res.status(404)`. They just throw `new NotFoundError()`, and the middleware automatically knows to send 404.
* **Monitoring:** Logs become cleaner. I can filter logs by error type (e.g., "Show me all `ValidationError`s to see if users are confused by a form field").

**43. Logging Correlation IDs: Distributed logs me correlation ID kaise use kiye?**
* **The Problem:** In a microservices architecture (API $\to$ Worker $\to$ Elastic), a single user request jumps between services. If an error occurs in the Worker, how do I know which API request caused it?
* **Solution:**
    1.  **Generate:** In `app.ts` middleware, generate a UUID (`correlation-id`) for every incoming request and attach it to `req.headers`.
    2.  **Propagate:** When adding a job to BullMQ, pass this ID in the job payload.
    3.  **Log:** Ensure Winston logger includes this ID in every log line (`[UUID] Processing...`).
    4.  **Trace:** I can now grep the logs for this UUID and see the entire journey of that specific request across all containers.

**44. Search Timeouts: Tumne timeout for ES queries configure kiya? Default behavior kya?**
* **Default Behavior:** Elasticsearch clients often have long defaults (e.g., 30s). If Elastic hangs, my Node.js request hangs, consuming memory and a connection.
* **Configuration:** I configured a strict **request timeout** (e.g., `2000ms` or 2s) in the Elasticsearch client setup (`requestTimeout: 2000`).
* **Why:** It's better to fail fast and show "Search is busy" than to hang 1000 users' browsers for 30 seconds, causing a domino effect of failures.

**45. Global Middlewares Ordering: If middleware order changes → which failures may occur?**
* **Scenario 1 (Logger after Route):** If `morgan` is placed after `app.use('/api', routes)`, then any request that hits a route and returns a response will **never be logged**, because the request cycle ends before reaching the logger.
* **Scenario 2 (Error Handler before Route):** `errorHandler` middleware has 4 arguments `(err, req, res, next)`. Express only triggers it if `next(err)` is called. If placed *before* routes, it will never be reached by route errors.
* **Scenario 3 (Body Parser after Route):** `req.body` will be `undefined` inside the controller, causing crashes when accessing `req.body.email`.

**46. Suspense + React Query: Tumne React Query kyu nahi use kiya? What benefit deta?**
* **Reason for Skipping:** For this specific project scope, I wanted to demonstrate raw understanding of `useEffect`, `useState`, and `axios` handling. Adding React Query would abstract away the "hard parts" (loading states, error handling logic) that I wanted to show I can build from scratch.
* **Benefit of React Query:** In a production app, I *would* use it. It provides:
    * **Automatic Caching & Stale-while-revalidate:** Instant back/forward navigation without re-fetching.
    * **Deduping:** If two components ask for "User Data", only one network request is sent.
    * **Window Focus Refetching:** Auto-update data when the user switches tabs back to the app.

**47. Autocomplete Race Condition: Typing fast → outdated suggestions overwrite new results. Tumne avoid kaise kiya?**
* **The Problem:** User types "Av" (Request A) $\to$ "Ave" (Request B). Request A takes 500ms (slow network). Request B takes 100ms.
* **Result:** Response B arrives first (Suggestions for "Ave"). User sees correct data. Then Response A arrives (Suggestions for "Av"). User interface suddenly reverts to old, wrong suggestions.
* **Solution (AbortController):** In the `useEffect` for autocomplete, I used the `cleanup` function. Before firing a new request, I cancel the previous one using `AbortController`. This ensures only the response from the *latest* keystroke is ever processed.

**48. Infinite Scroll vs Load More: Kyunn tumne infinite scroll use nahi kiya? ES queries par kya effect hota?**
* **UX Decision:** "Load More" button is more accessible and allows users to reach the footer. Infinite scroll can be annoying if the user is trying to find contact links at the bottom.
* **ES Effect:** Infinite Scroll triggers queries rapidly as the user scrolls. If a user scrolls fast, they might fire 5 "Next Page" requests in 2 seconds. This spikes the load on Elasticsearch. "Load More" is an intentional user action, naturally rate-limiting the pagination requests.

**49. Tailwind Dark Mode Composition: Global CSS vs Tailwind dark classes — tumne dono ko kaise reconcile kiya?**
* **The Conflict:** Tailwind v4 (and v3 `class` strategy) relies on the presence of a class on a parent element. My custom CSS in `index.css` was trying to apply background colors based on `.dark` class, while Tailwind utilities (`dark:bg-slate-900`) were also trying to do the same.
* **Reconciliation:** I moved my global theme variables (`--color-bg-dark`) into the `@layer base` directive in CSS. This tells Tailwind: "These are the base styles. Apply your utility classes *on top* of these." This ensures Tailwind's specific `dark:` overrides work correctly without fighting the global CSS reset.

**50. Network Error UI: Elasticsearch down ho toh frontend user ko kya fallback dikhaata?**
* **Current UI:** The frontend catches the 500 error and sets `results: []`. The user sees "No Results Found". This is suboptimal UX.
* **Better Fallback:** I should inspect the error status. If it's a 500 (Server Error) or network timeout, show a specific "Service Unavailable" banner or a "Retry" button, distinct from a "No Results" (404/Empty) state. This tells the user "It's not you, it's us."

**51. Docker Layer Caching: Tumne Docker image size optimize kiya? MULTI-STAGE ka kya benefit aaya?**
* **Optimization:** My `Dockerfile` uses **Multi-Stage Builds**.
    * **Stage 1 (Builder):** Uses `node:20` image, installs ALL dependencies (including dev tools like TypeScript compiler), builds the code. This image is huge (>1GB).
    * **Stage 2 (Runner):** Uses `node:20-alpine` (tiny 5MB base). I copy *only* the `dist/` folder and `package.json` from Stage 1. I run `npm install --only=production`.
* **Benefit:** The final image doesn't contain source code, TypeScript compiler, or dev dependencies. The size dropped from ~1GB to ~150MB. Faster deployments, less security risk.

**52. Zero Downtime Deploy: Kya tumhara system rolling deploy handle karta?**
* **Current State:** No. `docker-compose up -d` recreates containers, causing a few seconds of downtime.
* **Requirement:** To achieve zero downtime, I would need an orchestrator like **Kubernetes** or a platform like **Render**.
* **Strategy:** Use a **Rolling Update** strategy. Spin up the new version (v2) container. Wait for its Health Check (`/health`) to pass. Only then, switch the Load Balancer traffic from v1 to v2 and shut down v1.

**53. Memory Limits: Elasticsearch ko 512MB RAM kyun diya? Risk kya hai?**
* **Reason:** I am running this on a local machine/free-tier cloud. Elasticsearch checks for available heap on startup. If I don't cap it (`ES_JAVA_OPTS=-Xms512m -Xmx512m`), it tries to grab 50% of available RAM (e.g., 8GB on a 16GB laptop), choking other containers.
* **Risk:** 512MB is very low for production. If I perform a heavy aggregation or bulk index a large batch, Elasticsearch will hit `OutOfMemoryError` and crash the container (OOM Kill). For production with 58k docs, at least 2GB-4GB Heap is recommended.

**54. Health Checks: Tumhare container health check kya return karte? Liveness vs readiness?**
* **Liveness:** "Is the process running?" $\to$ Returns 200 OK if the Express server responds. If this fails, Docker restarts the container.
* **Readiness:** "Can I serve traffic?" $\to$ Checks if MongoDB *and* Redis connections are active.
* **My Implementation:** My `/` route currently checks `mongoose.connection.readyState`. This is a **Readiness** check. If Mongo is down, my API returns 200 but with status "disconnected", which is technically wrong for a load balancer (it should return 503 so traffic isn't sent).

**55. Monitoring Stack: Agar production me hota toh tum kya use karte?**
* **Logs:** **ELK Stack (Elasticsearch, Logstash, Kibana)** is overkill for this size. I'd use **Datadog** or **Grafana Loki** for log aggregation.
* **Metrics:** **Prometheus** to scrape metrics (CPU, RAM, Request Count) and **Grafana** to visualize dashboards.
* **APM:** **Elastic APM** or **Sentry** to trace transactions (e.g., "Why did search take 2s? Ah, the Redis step took 1.9s").

**56. Logging Rate: High traffic par log volume explode ho jaye toh? Rotating logs?**
* **Issue:** `combined.log` grows indefinitely. 1 million requests = 1 million lines. Disk fills up, server crashes.
* **Solution:** I used `winston-daily-rotate-file` (or would in prod). It creates a new log file every day (`app-2023-10-01.log`). It also automatically deletes logs older than 14 days (`maxFiles: '14d'`) or if total size exceeds 1GB. This ensures logs never consume all disk space.

**57. Container Networking: Why use service names (`redis_movie`) instead of localhost inside containers?**
* **Concept:** In Docker Compose, every service gets its own IP address.
* **Localhost:** Inside the `movie_api` container, `localhost` refers to *itself* (the API container). Redis is running in a *different* container.
* **Service Discovery:** Docker includes an internal DNS server. When I connect to `redis_movie`, Docker DNS resolves it to the internal IP address of the running Redis container (e.g., `172.18.0.4`). This allows containers to talk to each other dynamically without hardcoding IPs.

**58. Data Loss Scenario: Redis ephemeral memory wipe ho jaye → tum kaise recover karoge?**
* **Scenario:** Redis container restarts. All cached keys are gone. Queue jobs in BullMQ are lost.
* **Impact:** Search becomes slow (all misses). Re-indexing jobs queued but not processed are lost forever.
* **Recovery (Persistence):** I configured Redis with `appendonly yes` (AOF - Append Only File). This logs every write operation to disk. When Redis restarts, it replays this log to reconstruct the memory state. I lose practically zero data.

**59. Elasticsearch Snapshot Strategy: Index backups kaise configure karte?**
* **Strategy:** I cannot rely on Docker volumes alone for backups.
* **Implementation:** I would register a **Snapshot Repository** (e.g., AWS S3 bucket). Then, I'd set up a **Snapshot Lifecycle Management (SLM)** policy in Kibana/Elasticsearch to automatically take a snapshot of the `movies` index every night at 3 AM.
* **Restore:** If data is corrupted, I can use the Restore API to bring back the index state from yesterday's snapshot.

**60. Disaster Recovery: Agar poora Elastic cluster crash ho jaye — tumhara system still kaise operational rahega? (fallback to Mongo search?)**
* **The Failure:** Elasticsearch is dead. `/search` API is throwing 500s.
* **Fallback Strategy:**
    1.  **Circuit Breaker Trips:** Detects Elastic is down.
    2.  **Failover to MongoDB:** The search service switches to a basic MongoDB text search (`$text` search on title).
    3.  **Trade-off:** Fuzzy matching, advanced ranking, and autocomplete will stop working or become very basic. Performance will drop. But the *site will remain usable*. Users can still find movies by exact title. Availability > Perfection.

</details>

<details>
<summary>Execution details</summary>

-----

### 🚀 Part 1: Project Run Kaise Karein (Start to End)

Tumhara project Dockerized hai, isliye ise chalana ab bahut aasaan hai. Bas yeh **4 Steps** sequence mein follow karo:

#### **Step 1: Pura Infrastructure Start Karo**

Sabse pehle Database (Mongo), Search Engine (Elastic), Cache (Redis), API aur Worker ko start karte hain.

```bash
docker compose up -d --build
```

  * **Kya hoga:** 5 containers background mein start ho jayenge.

#### **Step 2: Data MongoDB mein Daalo (One-Time Seeding)**

Abhi database khali hai. Humein CSV files se data padh kar MongoDB mein daalna hai.

```bash
docker exec -it movie_api sh -c "node dist/scripts/ingestData.js"
```

  * **Kya hoga:** Terminal mein `Successfully inserted 58,098 rich movie documents` dikhega. Ab MongoDB ready hai.

#### **Step 3: Elasticsearch ko Sync Karo (Indexing)**

Data Mongo mein hai par Search Engine (Elastic) mein nahi. Humein Worker ko kaam par lagana hai.

```bash
# Apne local terminal se yeh curl command chalao
curl -X POST http://localhost:3000/api/v1/admin/reindex
```

  * **Kya hoga:** `Full re-indexing job queued` message aayega. Background mein Worker MongoDB se data utha kar Elasticsearch mein daal dega.

#### **Step 4: Frontend Chalao (UI)**

Ab backend ready hai, UI ko start karo.

```bash
cd frontend
npm run dev
```

  * **Result:** Browser mein `http://localhost:5173` kholo. Tumhara Netflix-style UI dikhega.

-----

### 🔍 Part 2: API Breakdown (Konsa URL Kya Kar Raha Hai)

Tumne jo list di hai, uska technical breakdown yeh raha:

#### **1. System & Admin APIs (Setup Ke Liye)**

  * **`POST http://localhost:3000/api/v1/admin/reindex`**

      * **Kya hai:** Yeh "Start Button" hai.
      * **Karan:** Jab tak yeh hit nahi karoge, Elasticsearch khali rahega aur search kaam nahi karega. Yeh BullMQ mein job add karta hai.
      * **Importance:** 🚨 **Critical** (Initial setup ke liye).

  * **`GET http://localhost:3000/`**

      * **Kya hai:** Health Check.
      * **Karan:** Yeh check karta hai ki server zinda hai ya nahi aur kya DB connection juda hua hai (`mongoose.connection.readyState`).
      * **Importance:** Basic monitoring.

  * **`GET http://localhost:3000/docs/`**

      * **Kya hai:** Swagger Documentation.
      * **Karan:** Yeh developers ke liye manual hai. Bina code padhe API ko test karne ke liye UI provide karta hai.
      * **Importance:** **High** (Interview mein professional impression ke liye).

-----

#### **2. Search APIs (Core Functionality)**

  * **`GET .../search?q=batman&genres=Action,Thriller&minRating=8.0`**

      * **Kya hai:** **Full Power Search**.
      * **Karan:** Yeh dikhata hai ki tumhara system complex queries handle kar sakta hai:
        1.  **Fuzzy Search:** "batman" dhoondo.
        2.  **Filter:** Sirf wahi movies jo 'Action' YA 'Thriller' hon.
        3.  **Range:** Jinki rating 8.0 se zyada ho.
      * **Log:** Redis Cache check hoga $\to$ Miss hua toh Elastic hit hoga $\to$ Redis mein save hoga.

  * **`GET .../search?q=intersteller`**

      * **Kya hai:** **Typo Tolerance (Fuzzy Logic)**.
      * **Karan:** User ne spelling galat likhi ("er" instead of "ar"), lekin Elasticsearch ka `fuzziness: 'AUTO'` feature isse sahi identify karke "Interstellar" return karega.
      * **Importance:** 🌟 **Mukhya** (User Experience ke liye).

  * **`GET .../search?q=star&minYear=2010&maxYear=2020`**

      * **Kya hai:** **Range Filtering**.
      * **Karan:** Yeh proof hai ki tumhara `releaseYear` field Elasticsearch mein `integer` ki tarah store hai, text ki tarah nahi (tabhi range query chali).

  * **`GET .../search`** (Empty Query)

      * **Kya hai:** **Trending/Default View**.
      * **Karan:** Jab user page load karta hai aur kuch type nahi karta, toh hum `match_all` query chala kar top-rated movies dikhate hain taaki page khali na dikhe.

-----

#### **3. Suggestion & Autocomplete (Fast Experience)**

  * **`GET .../suggest?q=ave`**
      * **Kya hai:** **Real-time Autocomplete**.
      * **Karan:** Jaise hi user type karta hai, yeh API millisecond latency (\<50ms) mein results deti hai. Yeh `Edge-N-Gram` indexing ka kamaal hai (e.g., 'Ave' matches 'Avengers').
      * **Importance:** 🌟 **Mukhya** (Speed dikhane ke liye).

-----

#### **4. Intelligence (Machine Learning)**

  * **`GET .../recommend/1`**
      * **Kya hai:** **Recommendation Engine**.
      * **Karan:** Yeh ID `1` (Toy Story) leta hai aur tumhare Python script dwara banayi gayi **Matrix** se lookup karke similar movies (e.g., Toy Story 2, Antz) return karta hai.
      * **Importance:** 🌟 **Mukhya** (System Design ka X-Factor).

-----

### 🌟 Part 3: Inmein Se "Mukhya" (Most Important) Kaun Se Hain?

Interview mein agar tumhe demo dena ho, toh bas inn 3 APIs par focus karna:

1.  **`GET /search?q=avngr` (Typo Search):**
      * *Kyun:* Yeh proof hai ki tumne **Elasticsearch** sahi se configure kiya hai aur fuzzy logic kaam kar raha hai.
2.  **`GET /suggest?q=bat` (Autocomplete):**
      * *Kyun:* Yeh proof hai ki tumne **Performance optimization** (N-grams) aur **Speed** par kaam kiya hai.
3.  **`GET /recommend/1` (ML Feature):**
      * *Kyun:* Yeh dikhata hai ki tum sirf CRUD developer nahi ho, tumhe **Data Engineering** aur **Algorithms** (Cosine Similarity) ki samajh hai.


</details>


<details>
<summary>Miscelaneous</summary>



## I. SOLID Principles in Java (Detailed Explanation)

### 1. S - Single Responsibility Principle (SRP)

* **Matlab:** Ek class ka **sirf ek hi reason** hona chahiye change hone ka. Ek class ko ek hi job karni chahiye.
* **Aasaan Bhasha Mein:** Ek insaan ko ek hi kaam do. Accountant ko coding mat do.
* **Java Example (Violation):** Agar tumhari `Employee` class mein employees ki details, salary calculate karne ka logic, aur data ko database mein save karne ka logic, teeno ek saath hai, toh yeh SRP violate karta hai.
* **Correct Way:**
    * `Employee` Class: Sirf data (name, id, position) rakhegi.
    * `SalaryCalculator` Class: Sirf salary calculation logic rakhegi.
    * `EmployeeRepository` Class: Sirf database operations (`save`, `load`) handle karegi.

---

### 2. O - Open/Closed Principle (OCP)

* **Matlab:** Software entities (Classes, Modules) **extension ke liye open** hone chahiye, lekin **modification ke liye closed** hone chahiye.
* **Aasaan Bhasha Mein:** Naye features add karne ke liye purani, working code file ko **mat chhedo**. Nayi class banao aur extend karo.
* **Java Example (Correct Way):** Maan lo tumhare paas ek `Shape` interface hai aur ek `AreaCalculator` class hai. Agar tumhe naya `Triangle` shape add karna hai:
    * Tum `AreaCalculator` class ko **modify** nahi karoge (jo violate karega).
    * Tum ek nayi `Triangle` class banaoge jo `Shape` interface ko **extend** karegi, aur `AreaCalculator` sirf `Shape` interface ko process karega.

---

### 3. L - Liskov Substitution Principle (LSP)

* **Matlab:** Subtypes (child classes) ko unki base types (parent classes) se **substitute** kiya ja sake bina program ki functionality tode.
* **Aasaan Bhasha Mein:** Agar koi function `Parent` class expect karta hai, toh tum wahan `Child` class ka object safely pass kar sako aur code theek se chale.
* **Java Example (Violation):** Agar tumhari `Bird` class mein `fly()` method hai, aur tum `Penguin` class banao jo `Bird` ko extend kare, lekin `Penguin` ka `fly()` method error throw kare ("Cannot fly"), toh yeh LSP violate karta hai. User ko pata nahi hona chahiye ki woh `Penguin` use kar raha hai.
* **Correct Way:** `Penguin` ko `Bird` se nahi, `Swimable` interface se inherit karna chahiye.

---

### 4. I - Interface Segregation Principle (ISP)

* **Matlab:** Clients ko aise interfaces par depend nahi karna chahiye jise woh use nahi karte. Fat (bade) interfaces ko chote, specific interfaces mein tod do.
* **Aasaan Bhasha Mein:** Ek hi bade contract par sabko sign mat karwao. Jisko jitni zarurat ho, utna hi contract do.
* **Java Example (Violation):** Agar tumhari `Worker` class ek bada `Robot` interface implement karti hai jismein `code()`, `manage()`, aur `clean()` teeno methods hain, toh `Intern` class ko bhi `clean()` method implement karna padega bhale hi uski zarurat na ho.
* **Correct Way:** Teen chote interfaces banao: `Codable`, `Manageable`, aur `Cleanable`. Har class sirf apni zarurat ke interfaces implement karegi.

---

### 5. D - Dependency Inversion Principle (DIP)

* **Matlab:** Classes ko **abstractions (interfaces)** par depend karna chahiye, **concrete implementations (actual classes)** par nahi. High-level modules ko low-level modules se decouple karna.
* **Aasaan Bhasha Mein:** Tum agreement (interface) par bharosa karo, actual employee (class) par nahi.
* **Java Example (Violation):** Agar tumhari `Car` class directly `new HondaEngine()` banati hai.
* **Correct Way:** `Car` class `Engine` interface expect karegi. Tum `Car` ke constructor mein `HondaEngine` ya `TataEngine` inject karoge. Yeh dependency inversion hai. Isse **Dependency Injection (DI)** frameworks (Spring/Guice) use karte hain.

***

## II. Low-Level Design (LLD) Ke Liye Taiyaari

LLD interview mein tumhari core **OOPS, SOLID, aur Design Patterns** ki knowledge check ki jaati hai. Tumhe system ki classes, unke methods, aur relationships ko design karna hota hai.

### 1. Fundamentals Ko Strong Karein (OOPS & SOLID)

* **OOPS Concepts:** Inheritance, Polymorphism, Abstraction, Encapsulation. Har ek ka practical use case pata hona chahiye.
* **SOLID:** Tumhe har principle ko design scenario mein apply karne ki practice honi chahiye. Agar koi design violate karta hai, toh use fix karna aana chahiye.

### 2. UML Class Diagram Practice Karein

* LLD ka result aksar ek **UML Class Diagram** hota hai.
* Practice karo ki classes, interfaces, aur unke beech ke relationships (Association, Aggregation, Composition, Inheritance) ko symbols mein kaise dikhate hain.

### 3. Core Design Patterns Seekhein

Yeh 5 patterns LLD ke liye sabse zyada important hain:

| Pattern              | Category   | Use Case (Example)                                                                                                                         |
| :------------------- | :--------- | :----------------------------------------------------------------------------------------------------------------------------------------- |
| **Factory Method**   | Creational | Jab tumhe alag-alag types ke objects banane ho, lekin creation logic ko client se hide karna ho (e.g., alag-alag payment gateways banana). |
| **Strategy Pattern** | Behavioral | Jab ek hi problem ko solve karne ke liye multiple algorithms ho (e.g., sorting: quick sort vs merge sort, ya payment: credit card vs UPI). |
| **Singleton**        | Creational | Jab tumhe sure karna ho ki ek class ka pure application mein sirf ek hi instance ho (e.g., Database Connection Pool, Logger).              |
| **Observer**         | Behavioral | One-to-many dependency (e.g., Notification system, Price update hone par sabko inform karna).                                              |
| **Decorator**        | Structural | Bina purani class chhede naya feature add karna (e.g., basic Coffee mein Milk, Sugar, Cream add karna).                                    |

### 4. LLD Practice Scenarios

Interview mein yeh common questions aate hain. Tumhe inki classes, interfaces, aur SOLID principles ka use karke design karna hoga:

* Design a **Vending Machine** (Strategy Pattern ka use karke product dispensing/payment).
* Design a **Traffic Light System** (State Pattern).
* Design a **Logger Library** (Decorator/Factory Pattern).
* Design a **Deck of Cards** (Inheritance/Composition).

**Taiyaari Tip:** Jab bhi koi design banao, har decision ke baad khud se poocho: **"Kya yeh SOLID principle follow karta hai?"** (E.g., Agar maine naya `PayPalPayment` add kiya, toh kya mujhe `PaymentProcessor` interface chhedna pada? Agar haan, toh OCP fail ho gaya).


----


-----

## 💾 1. MongoDB (The Source of Truth)

MongoDB ka content dekhne ke liye humein **`mongosh` CLI** use karna padega.

  * **Access:** Docker container ke andar `mongosh` CLI se.

  * **Command:**

    ```bash
    # 1. MongoDB container ke andar jao
    docker exec -it mongodb_movie mongosh -u mongouser -p mongopass --authenticationDatabase admin

    # 2. Database select karo
    use movie_search_db

    # 3. Content dekho (limit 1 for sample)
    db.movies.find().limit(1).pretty()
    ```

  * **Format:** **BSON** (Binary JSON), jo tumhare terminal par **Clean JSON** ki tarah dikhega.

  * **Karan:** Yeh dekhne ke liye ki tumhari **Ingestion Script** (`ingestData.ts`) ne 33 Million rows ko aggregate karke final **58,098 Rich Movie Documents** sahi se daale hain ya nahi.

-----

## 🔍 2. Elasticsearch (The Search Engine)

Elasticsearch ka data tum **direct HTTP API call** se dekh sakte ho, ya fir Kibana (agar tumne set kiya ho) se.

  * **Access:** Direct HTTP GET request (Browser, Postman, ya `curl`).

  * **Command:**

    ```bash
    # Movie index ke andar kuch bhi search karo (Match all)
    curl -X GET 'http://localhost:9200/movies/_search?size=1' -H 'Content-Type: application/json' 
    ```

  * **Format:** **JSON**.

  * **Karan:** Yeh verify karne ke liye ki **Worker Service** ne data MongoDB se utha kar **Elasticsearch** mein **Indexing** sahi se ki hai. Tum yahan par `title` aur `releaseYear` fields ki existence check kar sakte ho.

-----

## 💨 3. Redis (The Cache & Queue)

Redis mein data dekhne ke liye **CLI** use karna padta hai, kyunki yeh ek simple Key-Value store hai.

  * **Access:** Docker container ke andar `redis-cli` se.

  * **Command:**

    ```bash
    # 1. Redis container ke andar jao
    docker exec -it redis_movie redis-cli

    # 2. Saari keys dekho (search results, bullmq jobs)
    KEYS *

    # 3. Koi bhi ek key ka value dekho (e.g., search result)
    GET search:"{\"q\":\"avatar\",\"genres\":\"Action\",\"minRating\":\"7\"}"
    ```

  * **Format:** **String** (values JSON strings mein serialized hain).

  * **Karan:**

    1.  **Caching:** Yeh check karne ke liye ki jab tum `/search` API do baar chalao, toh **Redis** mein `search:key` save hua ya nahi.
    2.  **BullMQ:** `KEYS *` mein tumhein `bull:indexingQueue:id:...` jaise keys dikhenge, jo tumhare **Worker jobs** hain.


-----

Bhai, tension mat lo. Interviewer yeh expect nahi karta ki tum Elasticsearch (ES) ke creator ho. Woh bas yeh dekhna chahta hai ki **"Tumne jo code likha hai, kya tumhein pata hai woh kyun likha hai?"**

Main tumhe wahi **specific concepts** bataunga jo tumhare project mein use huye hain. Agar tum yeh **5 Points** samajh lo, toh interview nikal jayega.

-----

### **1. Elasticsearch Asal Mein Hai Kya? (The Basic Concept)**

**Sawaal:** "Elasticsearch hi kyun? MongoDB se search kyun nahi kiya?"
**Jawab:**

  * **Concept:** Elasticsearch ek **"Search Engine"** hai, Database nahi. Yeh data ko **"Inverted Index"** ke format mein save karta hai.
  * **Analogy:**
      * **MongoDB/SQL:** Ek kitaab jismein tum page-by-page (row-by-row) dhoondh rahe ho.
      * **Elasticsearch:** Kitaab ke peeche wala **Index Page**. Wahan likha hota hai "Harry Potter: Page 10, 15, 90". Tumhein seedha page number mil jata hai. Isliye yeh fast hai.

-----

### **2. Autocomplete Kaise Kaam Kar Raha Hai? (The N-Gram Logic)**

Yeh tumhare project ka sabse complex part hai, par sabse interesting bhi.

  * **File:** `backend/src/scripts/syncElastic.ts`
  * **Code Block:** `createIndex` function ke andar `settings`.

**Humne kya kiya:**
Humne ek **Custom Analyzer** banaya jiska naam `autocomplete_analyzer` rakha. Ismein humne **"Edge N-Gram Tokenizer"** use kiya.

**Formula/Logic:**
Agar movie ka naam **"BATMAN"** hai, toh Edge N-Gram usse todkar aise save karega:

  * `b`
  * `ba`
  * `bat`
  * `batm`
  * `batma`
  * `batman`

**Interview Answer:**

> "Sir, autocomplete ke liye maine **Edge N-Gram Tokenizer** use kiya hai. Yeh word ko tukdon (tokens) mein tod deta hai indexing ke time par. Jaise hi user 'Bat' type karta hai, Elasticsearch turant match dhoond leta hai kyunki 'bat' already index mein existing token hai."

-----

### **3. Search Query Logic (Fuzzy + Boosting)**

Jab user search karta hai, toh backend kya bhejta hai?

  * **File:** `backend/src/services/search.service.ts`
  * **Code Block:** `searchMovies` function.

**Humne kya command use kiya:**

```typescript
must.push({
    multi_match: {
        query: query,
        fields: ['title^3', 'genres^1.5', 'overview'], // <-- Boosting
        fuzziness: 'AUTO' // <-- Fuzzy Logic
    }
});
```

**Iska Matlab (Interview ke liye):**

1.  **`multi_match`:** Hum ek saath multiple fields (Title, Genre, Description) mein dhoondh rahe hain.
2.  **`title^3` (Boosting):** Hum ES ko bol rahe hain: "Agar word 'Title' mein mile, toh uska score **3 guna** badha do." Matlab agar user "Iron Man" search kare, toh jis movie ka title "Iron Man" hai woh upar aayegi, na ki woh movie jiske description mein "Iron Man" likha ho.
3.  **`fuzziness: 'AUTO'`:** Yeh **Typos** handle karta hai. Agar user "Avnger" likhega, toh ES dekhega ki "Avengers" sirf 1-2 character door hai, toh woh usse match kar dega.

-----

### **4. Filters vs Search (Bool Query)**

Elasticsearch mein do tarah ki queries hoti hain: **Scoring (Must)** aur **Non-Scoring (Filter)**.

  * **File:** `backend/src/services/search.service.ts`

**Code:**

```typescript
query: {
    bool: {
        must: must,   // <-- Score calculate karta hai (Relevance)
        filter: filter // <-- Sirf Yes/No check karta hai (Fast)
    }
}
```

**Interview Answer:**

> "Maine **Bool Query** use ki hai. Text search ke liye `must` clause use kiya taaki relevance score mile. Lekin Filters (Genre, Year) ke liye maine `filter` clause use kiya. `Filter` clause fast hota hai aur result ko cache kar leta hai kyunki usmein scoring calculate nahi hoti."

-----

### **5. Data Types: Text vs Keyword**

Tumne `syncElastic.ts` mein mapping define ki hai. Yeh bahut zaroori sawal hai.

  * **File:** `backend/src/scripts/syncElastic.ts`

**Code:**

```typescript
mappings: {
    properties: {
        title: { type: 'text', ... },
        genres: { type: 'keyword' } // <-- Notice the difference
    }
}
```

**Interview Answer:**

> "Maine **Title** ko `text` rakha hai kyunki mujhe uspar full-text search aur partial matching karni thi.
> Maine **Genres** ko `keyword` rakha hai kyunki mujhe uspar **Exact Match Filtering** karni thi. Agar main 'Action' filter lagata hoon, toh mujhe exact 'Action' movies chahiye, 'Action-Packed' nahi."

-----

### **Summary: Interview Cheat Sheet**

Agar interviewer pooche **"Elasticsearch mein kya kiya?"**, toh bas yeh bolna:

1.  **Index Mapping:** Maine custom **Edge N-Gram analyzer** banaya autocomplete ke liye (`syncElastic.ts`).
2.  **Querying:** Maine **Bool Query** use ki jisme `multi_match` (fuzzy search ke liye) aur `filter` (year/genre ke liye) combine kiye (`search.service.ts`).
3.  **Boosting:** Title field ko **boost (`^3`)** diya taaki relevant results top par aayein.
4.  **Performance:** Maine data ko **Bulk API** use karke batch mein index kiya taaki ingestion fast ho.

Bas itna kaafi hai\! Tumne code copy-paste kiya ho ya likha ho, agar tum yeh logic samjha paaye, toh tum select ho. Confidence rakho\! 🚀

-----


Bhai, bilkul\! Jaise Elasticsearch "Search" ka king hai, waise hi **Redis "Speed" ka king** hai.

Interview mein agar tumne Redis ko **"Cache"** aur **"Queue"** dono roles mein samjha diya, toh interviewer maan jayega ki tumhe System Design ki gehri samajh hai.

Yeh rahi Redis ki puri kahani tumhare project ke context mein.

-----

### **1. Redis Asal Mein Hai Kya? (The Concept)**

**Sawaal:** "Redis kya hai aur kyun use kiya?"
**Jawab:**

  * **Concept:** Redis ek **In-Memory Data Store** hai. Matlab yeh data ko **Disk (Hard Drive)** pe nahi, balki **RAM** mein rakhta hai.
  * **Analogy:**
      * **MongoDB/Elasticsearch:** Library ki Bookshelf. (Data dhoondhne mein thoda time lagta hai).
      * **Redis:** Tumhare haath mein pakdi hui **Cheat Sheet**. (Data turant mil jata hai, millisecond bhi nahi lagte).

-----

### **2. Role 1: Caching (Search Fast Kaise Hua?)**

Yeh tumhare project ka sabse important use case hai.

  * **File:** `backend/src/controllers/search.controller.ts`
  * **Function:** `handleSearch`

**Humne kya logic lagaya (Cache-Aside Pattern):**
Jab user kuch search karta hai (e.g., "Avatar"), hum ye step follow karte hain:

1.  **Pehle Redis Check Karo:** "Kya kisi ne thodi der pehle 'Avatar' search kiya tha?"
2.  **Agar Haan (Cache Hit):** Redis se data uthao aur turant return kar do. **(Speed: \< 5ms)**. Elasticsearch ko pareshan hi mat karo.
3.  **Agar Na (Cache Miss):** Elasticsearch ke paas jao, data laao, aur phir user ko dene se pehle **Redis mein copy save kar lo** agle user ke liye.

**Code mein Commands:**

```typescript
// 1. GET Command: Data maangna
const cachedData = await redisClient.get(cacheKey);

// ... agar data nahi mila toh Elastic se laao ...

// 2. SET Command: Data save karna with Expiry
// 'EX' = Expire, 3600 = 1 Hour (seconds)
await redisClient.set(cacheKey, JSON.stringify(finalResponse), 'EX', 3600);
```

**Interview Answer:**

> "Sir, maine **Redis** ko as a **Caching Layer** use kiya hai.
> Jab user search karta hai, main pehle Redis check karta hoon (`GET`). Agar wahan data hai, toh response **instantly** return hota hai bina Database hit kiye.
> Agar nahi hai, toh main DB se laata hoon aur Redis mein `SET` karta hoon with **1 hour TTL (Time To Live)** taaki agli baar fast ho."

-----

### **3. Role 2: Message Queue (BullMQ)**

Yeh part dikhta nahi hai par system ko **Crash hone se bachata hai**. BullMQ (jo background worker chala raha hai) asal mein **Redis** ke upar bana hai.

  * **File:** `backend/src/services/queue.service.ts`

**Logic:**
Jab tum Admin Panel se "Re-index" dabate ho, toh woh data seedha process nahi hota. Woh ek **"Job"** bankar Redis ki list mein jaata hai.

**Redis ka role yahan:**
Redis ek **Temporary Holder (Buffer)** banta hai.

  * **API (Producer):** Job ko Redis mein `PUSH` karta hai.
  * **Worker (Consumer):** Job ko Redis se `POP` karta hai aur kaam shuru karta hai.

**Interview Answer:**

> "Sir, heavy tasks (jaise Indexing) ke liye maine **BullMQ** use kiya hai jo **Redis** par based hai.
> Redis yahan ek **Message Broker** ka kaam karta hai. Woh ensure karta hai ki agar Worker busy hai, toh Jobs Redis mein safe rahein aur loss na hon."

-----

### **4. Redis vs Global Variable (Kyun?)**

**Sawaal:** "Tumne data ko ek simple Global Variable (JavaScript Array) mein cache kyun nahi kiya? Redis kyun lagaya?"

**Jawab (Pro Level):**

1.  **Persistence:** Agar main server restart karunga (`npm run start`), toh global variable ka data udd jayega. Redis ka data server restart hone par bhi bacha rehta hai (agar configured ho).
2.  **Scalability:** Agar kal ko main **2 Node.js Servers** chalaun (Load Balancing), toh Server A ka variable Server B ko nahi dikhega. Redis ek **Shared Memory** hai jo sabhi servers access kar sakte hain.

-----

### **5. Summary: Interview Cheat Sheet (Redis)**

Agar woh puchein **"Redis mein kya kiya?"**:

1.  **Caching:** Search API ko super-fast (\<5ms) banane ke liye.
2.  **Expiration (TTL):** Data ko 1 ghante baad delete karne ke liye (`'EX', 3600`), taaki purana data na dikhe.
3.  **Queueing:** Background jobs (BullMQ) ko manage karne ke liye.
4.  **Key-Value Store:** Maine data ko JSON string bana kar store kiya (`JSON.stringify`), aur padhte waqt wapas object banaya (`JSON.parse`).

Bas yehi logic hai bhai\! Redis tumhare project ka "Turbo Charger" hai. 🚀

----

Bhai, tension mat lo. Tumhara sawal bilkul valid hai. Jab hum "System Design" mein enter karte hain, toh **Queues** aur **Async Processing** sabse important concepts hote hain.

Main tumhe bilkul zero se samjhata hoon, **Real Life Example** ke saath.

---

### 1. Queue Kya Hai? (The Basic Concept)

**Real Life Example: McDonald's / Restaurant**

Imagine karo tum McDonald's ke counter pe gaye.

1.  **Direct (Synchronous) Tareeka (Bina Queue ke):**
    * Tumne Cashier ko order diya: "Ek Burger."
    * Cashier kitchen mein gaya, burger banaya, fry kiya, pack kiya, aur tumhe laake diya.
    * Is pure time (10 min) tak, **peeche khade log wait kar rahe hain**. Cashier blocked hai.
    * *Result:* Bahut slow system. Log gussa hoke chale jayenge.

2.  **Queue Wala (Asynchronous) Tareeka (Jo hum use karte hain):**
    * Tumne Cashier (Node.js API) ko order diya.
    * Cashier ne order computer mein punch kiya aur tumhe **Token Number** (Job ID) de diya.
    * Cashier ne bola: *"Sir, aap wait kijiye, number aayega."* Aur turant agle customer ko attend karne laga.
    * Kitchen mein **Cooks (Workers)** hain. Unhone screen (Redis Queue) par order dekha, burger banaya, aur ready kiya.

**Tech Terms mein:**
* **Cashier:** Tumhara Backend API (Node.js).
* **Token/Order:** "Job" (Data).
* **Screen/List:** "Queue" (BullMQ/Redis).
* **Cook:** "Worker" (Background Process).



[Image of Message Queue Architecture Diagram]


---

### 2. BullMQ Kya Hai?

**BullMQ** bas ek **Manager** hai jo Node.js mein Queue ko sambhalta hai. Yeh **Redis** ka use karta hai data store karne ke liye.

BullMQ ka kaam hai ensure karna ki:
1.  Koi job kho na jaye (Persistence).
2.  Agar Worker busy hai, toh job line mein lagi rahe.
3.  Agar Worker fail ho jaye (Burger jal jaye), toh job dobara try ho (Retries).

---

### 3. Iss Project Mein Queue Kyun Chahiye?

Tumhare project mein, jab Admin bolta hai **"Data Re-index karo"** (MongoDB se Elasticsearch mein daalo), toh yeh bahut **bhaari kaam** (Heavy Task) hai. Ismein 58,000 movies hain.

**Agar Queue nahi hoti:**
1.  Admin button dabata.
2.  Browser ghoomta rehta (Loading...).
3.  Backend server 2-3 minute tak busy ho jata.
4.  Koi aur user "Avengers" search karta, toh uska request fail ho jata kyunki server busy tha.

**Queue (BullMQ) ke saath:**
1.  Admin button dabata hai.
2.  API bas ek choti si **Job** banati hai: `{ task: "sync_all_movies" }` aur BullMQ mein daal deti hai.
3.  API Admin ko turant bolti hai: *"Kaam shuru ho gaya, aap jao."* (`202 Accepted`).
4.  Background mein, **Worker** (jo chupchap baitha tha) jaagta hai, job uthata hai, aur dheere-dheere MongoDB se data Elastic mein copy karta hai.
5.  Main server free rehta hai search users ke liye.

---

### 4. Basics Jo Pata Hone Chahiye (Interview/Project ke liye)

Project shuru karne se pehle, bas yeh terms samajh lo:

| Term                  | Matlab (Simple)                          | Project Example                                 |
| :-------------------- | :--------------------------------------- | :---------------------------------------------- |
| **Producer**          | Jo kaam deta hai.                        | Tumhara `search.controller.ts` (API).           |
| **Consumer / Worker** | Jo kaam karta hai.                       | Tumhara `indexer.job.ts` file.                  |
| **Queue**             | Jahan kaam ki list rakhi hai.            | Redis ke andar bani hui list.                   |
| **Job**               | Ek specific kaam ka packet.              | `{ type: "full_index" }`                        |
| **Redis**             | Woh memory jahan ye list store hoti hai. | Docker wala Redis Container.                    |
| **Asynchronous**      | "Main baad mein karunga, abhi tum jao."  | API response turant dena, kaam baad mein karna. |

---

### 5. Summary: Tumhare Project ka Flow

1.  **Frontend:** User button dabata hai.
2.  **API (Backend):** BullMQ ko bolta hai "Ye lo kaam".
3.  **Redis:** Kaam ko hold karta hai.
4.  **Worker:** Kaam uthata hai -> Mongo se data padhta hai -> Elastic mein daalta hai.

Isliye humne **BullMQ** aur **Redis** install kiya hai taaki tumhara search engine kabhi **hang** na ho, chahe kitna bhi bada data process karna pade.

-----
Bilkul, System Design (khas taur par Low-Level Design ya LLD) interviews mein ye chaaron patterns **hot topics** hain. Interviewer yeh nahi puchta ki "Singleton kya hai?", woh ek scenario dega aur dekhega ki tum kaunsa pattern lagate ho.

Chalo in chaaron ko **Real-world examples** aur **System Design use-cases** ke saath detail mein samajhte hain.

---

### 1. Singleton Pattern (Creational)
**Concept:**
Iska rule simple hai: **Ek Class ka pure system mein sirf EK hi Instance (Object) hona chahiye.** Aur ussi instance ko sab log use karenge.

* **Real Life Example:** Desh ka Prime Minister. Pure desh mein PM ki position ek hi hai. Agar kisi ko PM se milna hai, toh woh usi ek insaan se milega, naya PM create nahi karega.

* **System Design Use Case:**
    1.  **Database Connection Pool:** DB connection banana expensive (bhaari) kaam hai. Hum nahi chahte ki har user request ke liye naya DB connection bane. Hum ek **Singleton** connection pool banate hain jise sab share karte hain.
    2.  **Configuration Settings:** `application.properties` ya `.env` file ko load karne wali class. Config settings change nahi hoti, toh har baar naya object kyun banana?
    3.  **Logger:** Pure application ke logs ek hi file mein likhne hote hain, isliye Logger class aksar singleton hoti hai.

* **Interview Question:** "Design a Logging Framework." (Yahan Singleton use hoga).

---

### 2. Factory Pattern (Creational)
**Concept:**
Object banane ki zimmedari **Client (User)** ki nahi, balki ek **Factory Class** ki hoti hai. Client bas bolta hai "Mujhe X chahiye", aur Factory bana ke deti hai. Client ko nahi pata ki object kaise bana (`new` keyword client use nahi karta).

* **Real Life Example:** Restaurant Kitchen. Tum waiter ko bolte ho "Ek Paneer Pizza lao". Tumhe nahi pata chef ne kaise banaya, kaunsa atta use kiya. Kitchen (Factory) ne tumhe ready object (Pizza) de diya.

* **System Design Use Case:**
    1.  **Notification System:** Maan lo tumhe user ko notify karna hai. User ki settings ke hisaab se Email, SMS, ya Push Notification jaana chahiye.
        * Tum ek `NotificationFactory` banaoge.
        * Input: "SMS" -> Output: `SMSNotification` object.
        * Input: "Email" -> Output: `EmailNotification` object.
    2.  **Payment Gateways:** Uber/Ola mein payment karte waqt:
        * Factory decide karegi ki `Stripe`, `PayPal`, ya `UPI` ka object banana hai based on user selection.

* **Interview Question:** "Design a Notification Service handling Email, SMS, and Push." (Factory Pattern fit hoga).

---

### 3. Adapter Pattern (Structural)
**Concept:**
Jab do alag-alag interfaces (jo aapas mein baat nahi kar sakte) ko jodna ho, toh hum beech mein ek **Adapter** lagate hain. Yeh "Translator" ka kaam karta hai.

* **Real Life Example:**
    * **Travel Adapter:** Tumhara Indian laptop plug (3-pin) US wall socket (2-pin flat) mein nahi ghusta. Tum beech mein ek Travel Adapter lagate ho. Laptop wahi hai, Socket wahi hai, bas Adapter ne beech mein compatibility bana di.
    * **Type-C to 3.5mm Jack:** Phone mein headphone jack nahi hai, toh dongle (adapter) use karte ho.

* **System Design Use Case:**
    1.  **Third-Party API Integration:** Maan lo tumhara code `XML` format data expect karta hai, lekin tumne ek naya Weather API khareeda jo sirf `JSON` deta hai. Tum purana code change nahi karoge. Tum ek `JsonToXmlAdapter` likhoge jo JSON le kar XML return karega.
    2.  **Legacy Code Migration:** Jab hum purane system se naye system par move karte hain, toh naye code ko purane ke saath baat karne ke liye Adapter lagta hai.

* **Interview Question:** "Humare paas ek purana Payment System hai, ab hume naya Modern API integrate karna hai bina purana code tode. Kaise karoge?" (Adapter Pattern).

---

### 4. Observer Pattern (Behavioral)
**Concept:**
Isme **One-to-Many** relationship hoti hai. Jab ek object (Subject) change hota hai, toh usko sunne wale baaki sabhi objects (Observers) ko automatic notification chala jata hai.

* **Real Life Example:**
    * **YouTube Bell Icon:** YouTuber (Subject) ne video upload ki. Jinhone subscribe + bell icon (Observers) dabaya hai, sabko notification aa gaya.
    * **Newspaper Subscription:** Newspaper office (Subject) roz subah paper bhejta hai sab subscribers (Observers) ko.

* **System Design Use Case:**
    1.  **Group Chat / WhatsApp:** Jab ek banda message bhejta hai, toh group ke baaki sab members (observers) ki screen update ho jati hai.
    2.  **E-commerce 'Notify Me':** Amazon pe product Out of Stock hai. Tumne "Notify Me" dabaya. Jaise hi stock (Subject) update hua, tumhe email (Observer) aa gaya.
    3.  **Pub/Sub Model (Kafka/RabbitMQ):** Distributed systems mein Observer pattern ka bada bhai "Publisher-Subscriber" model hota hai.

* **Interview Question:** "Design a 'Notify Me When Available' feature for Amazon." ya "Design a Stock Market Ticker." (Observer Pattern).

---

### Summary Table for Revision

| Pattern       | Type       | One Line Summary                                | Real World Analogy      | System Design Use Case                 |
| :------------ | :--------- | :---------------------------------------------- | :---------------------- | :------------------------------------- |
| **Singleton** | Creational | Pure system mein **ek hi object** rahega.       | Prime Minister          | DB Connection, Logger, Config          |
| **Factory**   | Creational | Object banane ka logic **Client se chhupa** lo. | Restaurant Kitchen      | Notification Service, Payment Gateway  |
| **Adapter**   | Structural | Do **incompatible** cheezon ko jodna.           | Travel Adapter / Dongle | 3rd Party API Integration, Legacy Code |
| **Observer**  | Behavioral | Ek badla toh **sabko khabar** mil jayegi.       | YouTube Subscribe       | Pub/Sub, Chat App, Stock Ticker        |


----
</details>

