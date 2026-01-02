#!/bin/sh
set -e

# Wait for Postgres (depends_on healthcheck should already help, but this makes it robust)
if [ -n "$DATABASE_URL" ]; then
  echo "DATABASE_URL set; running migrations"
fi

# Generate client (safe to run repeatedly)
./node_modules/.bin/prisma generate >/dev/null 2>&1 || npx prisma generate

# Apply migrations
npx prisma migrate deploy

# Seed (idempotent upserts)
echo "Seeding initial data (idempotent)"
npx tsx prisma/seed.ts
echo "Seed complete"

# Start server
node dist/index.js
