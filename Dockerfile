FROM node:20-alpine

# Set environment to production
ENV NODE_ENV=production
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# Install Chromium & FFmpeg for autonomous HD Poster + Reels MP4 generation
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont \
    ffmpeg

# Create app directory
WORKDIR /app

# Copy package files for backend first to leverage Docker cache
COPY backend/package*.json ./backend/

# Install backend dependencies
WORKDIR /app/backend
RUN npm ci --only=production

# Copy the rest of the application
WORKDIR /app
COPY backend ./backend
COPY public ./public

# Ensure uploads/social directory exists
RUN mkdir -p /app/public/uploads/social

# Expose port (express runs on PORT environment variable, defaults to 3000)
EXPOSE 3000

# Start command
WORKDIR /app/backend
CMD ["node", "server.js"]
