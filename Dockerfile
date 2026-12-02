# Unified Single-Service Dockerfile for PNP EmergencyLink (Admin Web + Laravel API)
# Stage 1: Build the React/Vite Admin & Station Command Center SPA
FROM node:20-alpine AS frontend-builder

WORKDIR /app/admin-web

COPY admin-web/package.json admin-web/package-lock.json ./
RUN npm ci

COPY admin-web/ ./
# Empty VITE_API_URL configures same-origin /api requests on the unified domain
ENV VITE_API_URL=
RUN npm run build

# Stage 2: PHP 8.3 Laravel API + built Admin Web static bundle
FROM php:8.3-cli

WORKDIR /var/www/html

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    unzip \
    libpng-dev \
    libjpeg62-turbo-dev \
    libwebp-dev \
    libfreetype6-dev \
    libzip-dev \
    libonig-dev \
    libxml2-dev \
    libpq-dev \
    libsqlite3-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j$(nproc) \
        pdo_mysql \
        pdo_pgsql \
        pdo_sqlite \
        gd \
        mbstring \
        bcmath \
        pcntl \
        exif \
        zip \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# Allow citizen photo/video uploads and base64 station logo updates
RUN printf "upload_max_filesize=32M\npost_max_size=32M\nmemory_limit=256M\n" > /usr/local/etc/php/conf.d/uploads.ini

COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --optimize-autoloader --no-interaction --no-scripts

COPY backend/ .

# Bundle compiled Admin Web assets into Laravel public/ without replacing public/index.php
COPY --from=frontend-builder /app/admin-web/dist /tmp/admin-dist
RUN cp /tmp/admin-dist/index.html public/spa.html \
    && rm -f /tmp/admin-dist/index.html \
    && cp -rf /tmp/admin-dist/* public/ \
    && rm -rf /tmp/admin-dist \
    && composer dump-autoload --optimize --no-dev \
    && mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs \
    && mkdir -p storage/app/public/evidence/photos storage/app/public/evidence/videos storage/app/public/stations/custom \
    && chmod -R 775 storage bootstrap/cache \
    && sed -i 's/\r$//' start.sh \
    && chmod +x start.sh

CMD ["sh", "start.sh"]
