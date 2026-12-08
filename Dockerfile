# Samjha: build the app with Node, run it with a small Node server.
#   docker compose up   →   http://localhost:8080
# Samjha's voice is Sarvam AI: SARVAM_API_KEY comes from .env through docker-compose.

# ---- build ----
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Install scripts are skipped on purpose: the only one the build could trip on is sharp's
# (an icon tool the build never uses). The native tools Vite needs come as prebuilt packages.
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
# vite build alone (type checks run in CI), so a stray type error can never stop the app starting
RUN npx vite build

# ---- run ----
# A small Node server (server/index.mjs, no dependencies) serves the app and the API: Sarvam's
# natural voice with the key kept here, signed records, and the lender dashboard.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data DIST_DIR=/app/dist
COPY server ./server
COPY --from=build /app/dist ./dist
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=5 CMD node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.mjs"]
