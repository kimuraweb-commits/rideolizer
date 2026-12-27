#!/bin/sh
# Render production start – Rackhost MySQL séma már importálva (phpMyAdmin).
# prisma migrate deploy NEM futtatható: a migrations/ mappa PostgreSQL-hez készült.
exec node scripts/render-start.js
