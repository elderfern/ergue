FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN chown node:node /app && npm run build && npm prune --omit=dev
ENV NODE_ENV=production CHROMIUM_PATH=/usr/bin/chromium
USER node
EXPOSE 3000
CMD ["sh", "-c", "node scripts/migrar.ts && exec npx next start"]
