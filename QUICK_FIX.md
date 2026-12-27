# Quick Fix: API Routes Returning 404

## Problem
- `POST /api/auth/login` → 404
- `GET /api/users/coaches` → 404
- But `GET /api/athletes` → 200 OK (works)

This means the API server is running but **doesn't have the new routes** (old version).

## Solution

### Step 1: Stop Everything
```bash
# Press Ctrl+C in ALL terminals running:
# - npm run dev
# - npm run api  
# - npm start
```

### Step 2: Start Fresh
```bash
npm run dev
```

**Wait for these logs:**
```
[0] API Server running on http://localhost:3001
[0] Share link: GET /api/athletes/by-share-token, POST /api/athletes/:id/share-token
[0] User management: GET/POST /api/users/coaches, DELETE /api/users/:id
[0] Auth: POST /api/auth/login, GET /api/auth/me
[0] Using Prisma/Supabase database
```

If you **don't see** "User management" and "Auth" lines, the server is still old → **restart again**.

### Step 3: Verify API is Running
Open in browser: `http://localhost:5173/api/health`

Should return:
```json
{
  "status": "ok",
  "database": "connected",
  "athleteCount": 12,
  "shareTokenSupport": true
}
```

### Step 4: Test Login
- Email: `kimuraweb@gmail.com`
- Password: the `ADMIN_PASSWORD` value from `.env.local`

Should work now.

## If Still Not Working

### Check API Server Directly
```bash
# In a new terminal
curl http://localhost:3001/api/health
```

If this fails → API server not running on 3001.

### Check Vite Proxy
The proxy in `vite.config.ts` forwards `/api/*` to `localhost:3001`. If API is on different port, update the proxy target.

### Manual Start (if npm run dev fails)
```bash
# Terminal 1
npm run api

# Terminal 2 (wait for Terminal 1 to show "API Server running")
npm start
```

Then open: `http://localhost:5173` (or whatever port Vite uses)
