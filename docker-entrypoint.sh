#!/bin/sh
set -e

# Creates or upgrades the database (backing it up first), then starts the app
node migrate.mjs "${DATABASE_URL:-file:/app/data/db/prod.db}"

echo "Starting server..."
exec node server.js
