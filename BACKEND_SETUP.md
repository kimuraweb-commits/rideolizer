# Backend Server Setup & Verification

## Current Setup ✅

You **already have** a complete Express + Prisma backend:

- **File:** `server/api-server.js`
- **Port:** `3001` (configurable via `PORT` env var)
- **Database:** Prisma + Supabase PostgreSQL
- **CORS:** Enabled (allows frontend on any port)

## How to Run

### Option 1: Run Both Together (Recommended)
```bash
npm run dev
```

This runs:
1. `npm run api` → Starts backend on port 3001
2. Waits for backend health check
3. `npm start` → Starts Vite frontend on port 5173

### Option 2: Run Separately

**Terminal 1 (Backend):**
```bash
npm run api
# Should see: "API Server running on http://localhost:3001"
```

**Terminal 2 (Frontend):**
```bash
npm start
# Vite will start on port 5173 (or 5174 if 5173 is busy)
```

## Frontend → Backend Connection

The frontend uses **relative URLs** (`/api/...`) which go through Vite's proxy:

1. Frontend calls: `fetch('/api/auth/login')`
2. Vite proxy (in `vite.config.ts`) forwards to: `http://localhost:3001/api/auth/login`
3. Backend handles the request

**No hardcoded ports needed!** The proxy handles routing automatically.

## Environment Variables

### For Development (using proxy - default)
No env vars needed. Frontend uses relative URLs, Vite proxy handles routing.

### For Production or Direct Connection
Create `.env.local`:
```env
VITE_API_BASE_URL=http://localhost:3001
```

Then frontend will call `http://localhost:3001/api/...` directly (bypassing proxy).

## Verify Backend is Running

### Check 1: Health Endpoint
```bash
curl http://localhost:3001/api/health
```

Should return:
```json
{
  "status": "ok",
  "database": "connected",
  "athleteCount": 12,
  "shareTokenSupport": true
}
```

### Check 2: Backend Logs
When you run `npm run api`, you should see:
```
API Server running on http://localhost:3001
Share link: GET /api/athletes/by-share-token, POST /api/athletes/:id/share-token
User management: GET/POST /api/users/coaches, DELETE /api/users/:id
Auth: POST /api/auth/login, GET /api/auth/me
Using Prisma/Supabase database
```

If you **don't see** "User management" and "Auth" lines → **restart the backend**.

## Troubleshooting 404 Errors

### Problem: `POST /api/auth/login` returns 404

**Cause:** Backend not running or old version

**Solution:**
1. Stop all processes (Ctrl+C)
2. Run `npm run dev` again
3. Wait for "API Server running" log
4. Check browser console for proxy logs: `[Proxy] POST /api/auth/login -> ...`

### Problem: Proxy not forwarding

**Check:** Open browser console, look for:
```
[Proxy] POST /api/auth/login -> http://localhost:3001/api/auth/login
```

If you don't see this → Vite proxy not working → restart Vite.

### Problem: Backend running but routes missing

**Check:** Backend logs should show route registration. If missing → backend is old version.

**Solution:** Make sure you're running the latest `server/api-server.js` file.

## Backend Routes Available

All routes use Prisma (no JSON files):

- ✅ `POST /api/auth/login` - User login
- ✅ `GET /api/auth/me` - Current user (requires auth)
- ✅ `GET /api/users/coaches` - List coaches (admin only)
- ✅ `POST /api/users/coaches` - Create coach (admin only)
- ✅ `DELETE /api/users/:id` - Delete user (admin only)
- ✅ `GET /api/athletes` - List athletes
- ✅ `POST /api/athletes` - Create athlete
- ✅ `GET /api/athletes/by-share-token` - Get athlete by share token
- ✅ `POST /api/athletes/:id/share-token` - Save share token
- ✅ `GET /api/tests` - List tests
- ✅ `POST /api/tests` - Create test
- ✅ `GET /api/measurements` - List measurements
- ✅ `POST /api/measurements` - Create measurement

## Database Connection

Backend uses Prisma to connect to Supabase:

- **Config:** `server/prismaClient.js`
- **Connection:** `DATABASE_URL` from `.env` or `.env.local`
- **Adapter:** `@prisma/adapter-pg` (PostgreSQL connection pooling)

Make sure `DATABASE_URL` is set in `.env.local`:
```env
DATABASE_URL="postgresql://postgres:PASSWORD@db.PROJECT.supabase.co:5432/postgres"
```

## Next Steps

1. **Start backend:** `npm run dev` (or `npm run api` separately)
2. **Verify:** `curl http://localhost:3001/api/health`
3. **Test login:** Use the `ADMIN_EMAIL` and `ADMIN_PASSWORD` values from `.env.local`
4. **Check logs:** Backend terminal should show request logs
