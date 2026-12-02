#!/usr/bin/env sh
set -e

# Ensure persistent upload paths exist (especially when Railway Volume is mounted on storage/app/public)
mkdir -p storage/app/public/evidence/photos
mkdir -p storage/app/public/evidence/videos
mkdir -p storage/app/public/stations/custom
mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs

php artisan config:clear || true
php artisan route:clear || true
php artisan storage:link || true

# Wait briefly for Railway MySQL/Postgres service startup and run migrations
ATTEMPTS=0
until php artisan migrate --force; do
  ATTEMPTS=$((ATTEMPTS + 1))
  if [ "$ATTEMPTS" -ge 10 ]; then
    echo "Database migration failed after 10 attempts."
    exit 1
  fi
  echo "Waiting for database connection (attempt $ATTEMPTS/10)..."
  sleep 3
done

if [ "$AUTO_SEED" = "true" ]; then
  php artisan db:seed --force || true
fi

export PHP_CLI_SERVER_WORKERS="${PHP_CLI_SERVER_WORKERS:-4}"
exec php artisan serve --host=0.0.0.0 --port="${PORT:-8000}" --no-reload
