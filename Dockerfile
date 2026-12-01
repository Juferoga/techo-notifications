FROM node:22.23.5-alpine3.24 AS base
WORKDIR /app

FROM base AS lock-build
COPY package.json ./
RUN npm install --package-lock-only --ignore-scripts --no-audit --no-fund

FROM scratch AS lock
COPY --from=lock-build /app/package-lock.json /

FROM base AS dependencies
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM dependencies AS test
COPY src ./src
COPY tests ./tests
RUN npm test

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
USER node
EXPOSE 8302
CMD ["node", "src/main.js"]
