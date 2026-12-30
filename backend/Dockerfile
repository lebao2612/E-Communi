# 1. Base image (aligned with GitHub Actions CI Node 20)
FROM node:20-alpine

# 2. Working directory
WORKDIR /app

# 3. Copy package manifests first for Docker layer caching
COPY package*.json ./

# 4. Install production dependencies reproducibly
RUN npm ci --omit=dev

# 5. Copy application source
COPY . .

# 6. Expose API port
EXPOSE 5000

# 7. Container liveness check
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:5000/health || exit 1

# 8. Start server
CMD ["npm", "start"]
