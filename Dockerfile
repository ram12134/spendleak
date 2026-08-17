# ---- build dashboard ----
FROM node:20-bookworm-slim AS dashboard-build
WORKDIR /app/dashboard
COPY apps/dashboard/package.json apps/dashboard/package-lock.json ./
RUN npm ci
COPY apps/dashboard/ ./
RUN npm run build

# ---- build API ----
FROM node:20-bookworm-slim AS api-build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app/api
COPY apps/api/package.json apps/api/package-lock.json ./
RUN npm ci
COPY apps/api/ ./
RUN npx prisma generate && npm run build

# ---- runtime ----
FROM node:20-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app/api
ENV NODE_ENV=production
COPY apps/api/package.json apps/api/package-lock.json ./
RUN npm ci --omit=dev && npm install prisma@5.22.0 --no-save
COPY --from=api-build /app/api/dist ./dist
COPY --from=api-build /app/api/prisma ./prisma
COPY --from=api-build /app/api/node_modules/.prisma ./node_modules/.prisma
COPY --from=api-build /app/api/node_modules/@prisma ./node_modules/@prisma
COPY --from=dashboard-build /app/dashboard/dist /app/dashboard/dist
EXPOSE 4000
CMD ["sh", "-c", "npx prisma db push --accept-data-loss && node dist/main.js"]
