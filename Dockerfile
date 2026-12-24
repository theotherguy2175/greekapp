# Stage 1: Install dependencies
FROM node:22-alpine AS deps
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Stage 2: Build the application
FROM node:22-alpine AS builder
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate the Prisma client (the database itself is created at startup by migrate.mjs)
ENV DATABASE_URL="file:./build.db"
RUN npx prisma generate

# Build Next.js
RUN npm run build

# Stage 3: Production image
FROM node:22-alpine AS runner
RUN apk add --no-cache tini
WORKDIR /app

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy standalone output
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Schema migrations, applied by the entrypoint. Outside /app/data, which the volume mounts over.
COPY --from=builder /app/scripts/migrate.mjs ./migrate.mjs
COPY --from=builder /app/prisma/migrations ./prisma/migrations

# Copy lexicon data
COPY --from=builder /app/data ./data

# Create data directory for SQLite and set permissions
RUN mkdir -p /app/data/db && chown -R nextjs:nodejs /app

COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

USER nextjs

EXPOSE 3000

ENTRYPOINT ["tini", "--"]
CMD ["./docker-entrypoint.sh"]

#docker buildx build --platform linux/amd64 -t git.casteel.pw/ccasteel/koine-search:latest --push .
