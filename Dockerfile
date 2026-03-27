# Build Frontend
FROM node:20-alpine AS builder

WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend .
RUN npm run build

# Setup Backend & Serve
FROM node:20-alpine

WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm install --production
COPY backend .

# Copy built frontend
COPY --from=builder /app/frontend/dist /app/frontend/dist

# Create uploads directory
RUN mkdir -p uploads
# Note: database.sqlite will be created automatically in /app/backend

# Need environment variables or volumes for persistence
ENV PORT=3000

EXPOSE 3000

CMD ["npm", "start"]
