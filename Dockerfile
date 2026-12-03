# Imagen de producción: usa Postgres real (DATABASE_URL) o PGlite en un volumen (PGLITE_DIR).
FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npx nuxt prepare && npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 PGLITE_DIR=/data/pglite
COPY --from=build /app/.output ./.output
# Las migraciones se leen al arrancar desde server/db/migrations (relativo al directorio de trabajo)
COPY --from=build /app/server/db/migrations ./server/db/migrations
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
