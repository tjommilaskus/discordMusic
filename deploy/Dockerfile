FROM node:22-bookworm-slim AS build
WORKDIR /app
# yt-dlp (an optional fallback inside discord-player-youtubei) wants Python at
# install time; the default youtubei.js streaming path never uses it.
ENV YOUTUBE_DL_SKIP_PYTHON_CHECK=1
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
ENV YOUTUBE_DL_SKIP_PYTHON_CHECK=1
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
CMD ["node", "dist/index.js"]
