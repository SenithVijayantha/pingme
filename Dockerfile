FROM node:22.23.4-bookworm-slim@sha256:5ec23b7c622b00547753bc6ffd78085dd868a68aeb41c8e0a1418f033e13d96d AS base
WORKDIR /app

FROM base AS client-dependencies
COPY client/package*.json ./
RUN npm ci --include=dev --no-audit --no-fund

FROM client-dependencies AS client-development
COPY client/ ./
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]

FROM client-development AS client-build
# Next.js inlines this public origin into the browser bundle.
ARG NEXT_PUBLIC_BACKEND_URL
ENV DOCKER_STANDALONE=1
RUN npm run build

FROM base AS client-production
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=5173
COPY --from=client-build --chown=node:node /app/.next/standalone ./
COPY --from=client-build /app/.next/static ./.next/static
COPY --from=client-build /app/public ./public
USER node
CMD ["node", "server.js"]

FROM base AS server-dependencies
COPY server/package*.json ./
RUN npm ci --include=dev --no-audit --no-fund

FROM server-dependencies AS server-development
COPY server/ ./
CMD ["npm", "run", "server"]

FROM server-development AS server-build
RUN npm run build

FROM server-dependencies AS server-runtime-dependencies
RUN npm prune --omit=dev --no-audit --no-fund

FROM base AS server-production
ENV NODE_ENV=production PORT=5000
COPY --from=server-runtime-dependencies /app/node_modules ./node_modules
COPY --from=server-build /app/package.json ./
COPY --from=server-build /app/dist ./dist
USER node
CMD ["node", "dist/server.js"]
