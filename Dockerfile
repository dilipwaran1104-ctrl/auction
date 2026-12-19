# Production image for Coolify / any Docker host. Build: docker build -t yauction .
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build
ENV NODE_ENV=production PORT=3000 UPLOAD_DIR=/data/uploads
EXPOSE 3000
# applies any new database migrations, then starts the web server
CMD ["sh", "-c", "npx prisma migrate deploy && exec npm start"]
