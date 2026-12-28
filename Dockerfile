# Stage 1: Build React + Vite Admin Panel (/admin)
FROM node:20-alpine AS admin-builder

WORKDIR /build/admin

COPY admin/package.json admin/package-lock.json ./
RUN npm ci

COPY admin/ ./
RUN npm run build

# Stage 2: Production Server (SOULL TEAM Portfolio + Store + Admin API)
FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY assets ./assets
COPY css ./css
COPY db ./db
COPY js ./js
COPY pages ./pages
COPY server ./server
COPY index.html ./
COPY --from=admin-builder /build/admin/dist ./admin/dist

RUN mkdir -p /app/storage/uploads/media /app/storage/uploads/packages \
    && chown -R node:node /app

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget -qO- http://127.0.0.1:3000/api/health > /dev/null || exit 1

CMD ["node", "server/index.js"]
