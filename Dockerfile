# admin: Vite builds the app and the page for guests of a shared trip; nginx serves the files, each on a port of its own.
FROM node:26.15.0-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/adventure-kit/package.json packages/adventure-kit/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.31.11-alpine
COPY nginx/default.conf.template nginx/security-headers.inc.template nginx/wornways-headers.inc.template nginx/guest-headers.inc.template /etc/nginx/templates/
# optional: without a value here nginx would not start, as it takes ${SITE_HOST} for a variable of its own
ENV SITE_HOST=""
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/dist-guest /usr/share/nginx/guest
EXPOSE 8080 8081
HEALTHCHECK --interval=5s --retries=20 CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
