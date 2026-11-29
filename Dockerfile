# Stage 1: build the static site
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .
ENV ASTRO_TELEMETRY_DISABLED=1
RUN npm run build

# Stage 2: serve it with an unprivileged nginx (runs as UID 101, port 8080)
FROM nginxinc/nginx-unprivileged:1.28-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
