# backend/Dockerfile

# --- Stage 1: Builder ---
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files (from backend folder in the context)
COPY backend/package*.json ./
RUN npm install

# Copy the entire backend source code
COPY backend/. .

# --- FINAL FIX: Copy raw data (now relative to the root context) ---
# Copy raw data from the root folder (data/) into the container's /app/data
COPY data ./data 
# ------------------------------------------------------------------

# Build TypeScript to JavaScript
RUN npm run build

# --- Stage 2: Production Runner ---
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY backend/package*.json ./
RUN npm install --only=production

# Copy built code and runtime files
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/swagger.yaml ./swagger.yaml
COPY ./data ./data 

# Create logs directory
RUN mkdir -p logs

EXPOSE 3000

CMD ["node", "dist/app.js"]