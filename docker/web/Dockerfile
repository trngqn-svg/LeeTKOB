# The web image (task L17): Caddy with the built pages of web/ inside, served at /app/.
# Build it from the repository root; .dockerignore keeps node_modules and any .env out:
#   docker build --file docker/web/Dockerfile --tag leetkob-web .
# deploy/compose.yaml starts it as `caddy`, with deploy/Caddyfile mounted.
FROM node:22-bookworm-slim AS build
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web ./
RUN npm run build

FROM caddy:2.10
COPY --from=build /web/dist /srv/app
