# Adtrakr — production Docker image.
#
# Build:
#   docker build -t adtrakr .
#
# Run:
#   docker run -d --name adtrakr -p 8080:8080 \
#     -v adtrakr-data:/app/data \
#     -e ADMIN_EMAIL=you@example.com \
#     -e ADMIN_PASSWORD='change-me' \
#     -e SESSION_SECRET='$(openssl rand -hex 32)' \
#     -e BASE_URL=https://tracker.example.com \
#     adtrakr
#
# Or with compose:
#   docker compose up -d
#
# Mount adtrakr-data so the JSON store persists across container restarts.
# Set COOKIE_SECURE=true once HTTPS is terminated at your load balancer/proxy.

FROM node:22-slim

WORKDIR /app

# Install production dependencies first (better layer caching).
COPY package.json package-lock.json ./
RUN npm install --omit=optional

# Copy the application source.
COPY . .

ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/app/data

EXPOSE 8080

# Run as a non-root user for defense in depth.
RUN chown -R node:node /app
USER node

CMD ["npm", "start"]
