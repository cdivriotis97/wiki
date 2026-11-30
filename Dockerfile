# Stage 1: build the static site
FROM node:26-alpine AS build
# git: Starlight reads each page's last commit date (lastUpdated), so .git is part of the build context
RUN apk add --no-cache git
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .
ENV ASTRO_TELEMETRY_DISABLED=1
RUN npm run build

# Stage 2: serve it with an unprivileged nginx (runs as UID 101, port 8080)
FROM nginxinc/nginx-unprivileged:1.30-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
