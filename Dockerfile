# syntax=docker/dockerfile:1
FROM node:26-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Node 25+ no longer bundles corepack, so install the exact pnpm pinned in package.json.
RUN npm install -g "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]")" \
 && pnpm install --frozen-lockfile

# Full toolchain image: used for `pnpm db:seed` and other one-off maintenance commands.
FROM deps AS tools
COPY . .
# A fresh named volume takes this directory's owner, so the seed (running as the app's uid) can write it.
RUN mkdir -p /app/data && chown 10001:10001 /app/data

FROM tools AS build
# A per-build ID makes pages left open across a deploy reload themselves instead of calling
# server actions that no longer exist. Empty means Next's default (no skew protection).
ARG NEXT_DEPLOYMENT_ID=""
ENV NEXT_DEPLOYMENT_ID=${NEXT_DEPLOYMENT_ID}
# Route modules open the SQLite client on import while Next collects page data; give it a scratch
# directory here. Only the build output is copied into the runner, never this database.
RUN mkdir -p data && pnpm build

FROM litestream/litestream:0.5.20 AS litestream

FROM node:26-slim AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
# Fixed ids so the seed container (see docker-compose.yml) writes the database as the same user.
RUN groupadd --system --gid 10001 app && useradd --system --uid 10001 --gid app app \
 && mkdir -p /app/data /app/.next/cache /backup && chown app:app /app/data /app/.next/cache /backup
COPY --from=litestream /usr/local/bin/litestream /usr/local/bin/litestream
COPY docker/litestream.yml /etc/litestream.yml
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/drizzle ./drizzle
USER app
EXPOSE 3000
VOLUME ["/app/data", "/backup"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
