# 🚀 Quick Start Guide

## Your Backend Already Exists! ✅

You have a **complete Express + Prisma backend** at `server/api-server.js` running on **port 3001**.

## How to Run Everything

### Single Command (Recommended)
```bash
npm run dev
```

This will:
1. Start backend API server on `http://localhost:3001`
2. Wait for backend to be ready
3. Start Vite frontend on `http://localhost:5173` (or 5174 if 5173 is busy)
4. Vite proxy automatically forwards `/api/*` requests to backend

### Separate Terminals (Alternative)

**Terminal 1 - Backend:**
```bash
npm run api
```

**Terminal 2 - Frontend:**
```bash
npm start
```

## Verify Backend is Running

### Quick Check
```bash
npm run check-backend
```

This script tests all API routes and tells you if backend is accessible.

### Manual Check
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

## Frontend → Backend Connection

The frontend uses **relative URLs** (`/api/...`) which automatically go through Vite's proxy:

```
Frontend (5173/5174)
  ↓ fetch('/api/auth/login')
Vite Proxy (vite.config.ts)
  ↓ forwards to http://localhost:3001/api/auth/login
Backend (3001)
  ↓ Prisma query
Supabase PostgreSQL
```

**No hardcoded ports needed!** The proxy handles everything.

## Environment Variables

### Development (Default - Uses Proxy)
**No env vars needed!** Frontend uses relative URLs, Vite proxy handles routing.

### Production or Direct Connection
If you want frontend to call backend directly (bypassing proxy), create `.env.local`:

```env
VITE_API_BASE_URL=http://localhost:3001
```

## Troubleshooting 404 Errors

### Problem: `POST /api/auth/login` returns 404

**Check 1: Is backend running?**
```bash
curl http://localhost:3001/api/health
```
- ✅ Returns JSON → Backend is running
- ❌ Connection refused → Backend not running → Run `npm run api`

**Check 2: Is backend up-to-date?**
Look at backend terminal logs. You should see:
```
✅ API Server running on http://localhost:3001

📋 Available API Routes:
   Auth:        POST /api/auth/login, GET /api/auth/me
   Users:       GET/POST /api/users/coaches, DELETE /api/users/:id
   ...
```

If you **don't see** "Auth" and "Users" routes → Backend is old version → **Restart backend**.

**Check 3: Is Vite proxy working?**
Open browser console, look for:
```
[Proxy] POST /api/auth/login -> http://localhost:3001/api/auth/login
```

If you don't see this → Vite proxy not working → **Restart Vite**.

### Solution Steps

1. **Stop everything:** Press Ctrl+C in all terminals
2. **Start fresh:**
   ```bash
   npm run dev
   ```
3. **Wait for logs:** Backend should show "API Server running" and route list
4. **Test:** Open `http://localhost:5173/api/health` in browser
5. **Login:** Try the admin email and `ADMIN_PASSWORD` from `.env.local`

## Backend Configuration

### Port
Backend runs on port **3001** by default. To change:
```bash
PORT=3000 npm run api
```

### Database
Backend connects to Supabase via Prisma. Set `DATABASE_URL` in `.env.local`:
```env
DATABASE_URL="postgresql://postgres:PASSWORD@db.PROJECT.supabase.co:5432/postgres"
```

### CORS
CORS is enabled for all origins (development). Backend accepts requests from any port.

## Available API Routes

All routes use **Prisma only** (no JSON files):

**Authentication:**
- `POST /api/auth/login` - Login with email/password
- `GET /api/auth/me` - Get current user (requires Bearer token)

**User Management (Admin only):**
- `GET /api/users/coaches` - List all coaches
- `POST /api/users/coaches` - Create new coach
- `DELETE /api/users/:id` - Delete user

**Athletes:**
- `GET /api/athletes` - List all athletes
- `POST /api/athletes` - Create athlete
- `GET /api/athletes/by-share-token?token=...` - Get athlete by share token
- `POST /api/athletes/:id/share-token` - Save share token

**Tests:**
- `GET /api/tests` - List tests
- `POST /api/tests` - Create test

**Measurements:**
- `GET /api/measurements` - List measurements
- `POST /api/measurements` - Create measurement

## Login Credentials

**Dev Admin (works without database):**
- Email: the `ADMIN_EMAIL` value from `.env.local`
- Password: the `ADMIN_PASSWORD` value from `.env.local`

**Database Users:**
- Any user created via `POST /api/users/coaches` or registered via invite

## Next Steps

1. ✅ Backend exists and is configured
2. ✅ Frontend uses relative URLs (no hardcoded ports)
3. ✅ Vite proxy configured
4. ⏭️ **Run `npm run dev` and test!**

If you still get 404s after restarting, run `npm run check-backend` to diagnose.
