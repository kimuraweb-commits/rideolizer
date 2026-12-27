# Velonizer – Rackhost telepítés

A MySQL **csak a Rackhost szerveren** érhető el (`localhost:3306`).  
Itt fut az API + a buildelt frontend **egy Node.js appban** – nincs szükség SSH tunnelre.

---

## Előfeltételek

| Adat | Érték |
|------|--------|
| SSH | `c6675velonizer@wh06.rackhost.hu` |
| MySQL user / DB | `c6675velonizer` |
| MySQL host (szerveren) | `localhost` |
| Domain (válassz egyet) | pl. `velonizer.ride4life.hu` vagy almappa |

cPanelben keresd: **Setup Node.js App** (Node.js Selector).

---

## 1. lépés – Fájlok feltöltése

### A) Macről (ajánlott) – build + feltöltés

```bash
cd /Users/nagyzsolt/Documents/Weboldalak/velonizer
npm run build                    # dist/ mappa
rsync -avz --progress \
  --exclude node_modules \
  --exclude .git \
  --exclude electron \
  --exclude mentes \
  ./ c6675velonizer@wh06.rackhost.hu:~/velonizer/
```

### B) Git a szerveren

```bash
ssh c6675velonizer@wh06.rackhost.hu
cd ~
git clone https://github.com/kimuraweb-commits/laktate.git velonizer
cd velonizer
```

---

## 2. lépés – Környezeti változók a szerveren

SSH-n vagy cPanel Node.js **Environment**:

```bash
nano ~/velonizer/.env.local
```

Tartalom:

```env
DATABASE_URL="mysql://c6675velonizer:JELSZO@localhost:3306/c6675velonizer"
AUTH_JWT_SECRET="ERŐS-RANDOM-STRING"
ADMIN_EMAIL="kimuraweb@gmail.com"
ADMIN_PASSWORD="ADMIN_JELSZO"
GEMINI_API_KEY="a-gemini-kulcsod"
NODE_ENV="production"
```

`AUTH_JWT_SECRET` generálás Macen: `openssl rand -base64 32`

---

## 3. lépés – Függőségek + Prisma (SSH)

```bash
ssh c6675velonizer@wh06.rackhost.hu
cd ~/velonizer

npm install --omit=dev
npx prisma generate
```

Ha **nem** töltötted fel a `dist/` mappát Macről:

```bash
npm run build
```

(Erősebb szerveren / SSH-n; ha memória hiba, buildeld Macen és rsync-eld a `dist/`-et.)

Ellenőrzés:

```bash
node scripts/test-db-connection.js
# User: 13+, Athlete: 17+
```

---

## 4. lépés – cPanel Node.js app

1. cPanel → **Setup Node.js App** → **Create Application**
2. Beállítások:

| Mező | Érték |
|------|--------|
| Node.js version | 18+ vagy 20 (ami elérhető) |
| Application mode | Production |
| Application root | `velonizer` (ahova feltöltötted) |
| Application URL | pl. `velonizer.ride4life.hu` vagy `/velonizer` |
| Application startup file | `server/api-server.js` |

3. **Environment variables** (ugyanaz, mint `.env.local`):
   - `DATABASE_URL`
   - `AUTH_JWT_SECRET`
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`
   - `GEMINI_API_KEY`
   - `NODE_ENV=production`

4. **Run NPM Install** (ha még nem futott SSH-n)
5. **Start Application** / Restart

> A Passenger/cPanel a `PORT` változót adja – a kód ezt használja (`process.env.PORT`).

---

## 5. lépés – Teszt

```bash
curl https://TE-DOMAIN/api/health
```

Várt válasz:

```json
{"status":"ok","database":"connected","athleteCount":18,...}
```

Böngészőben: bejelentkezés `kimuraweb@gmail.com` / admin jelszó.

---

## Frissítés (új verzió)

Macen:

```bash
npm run build
rsync -avz --exclude node_modules --exclude .git ./ c6675velonizer@wh06.rackhost.hu:~/velonizer/
```

Szerveren / cPanel: **Restart** Node.js app.

---

## Gyakori hibák

| Hiba | Megoldás |
|------|----------|
| `DATABASE_URL not set` | `.env.local` vagy cPanel env |
| `pool timeout` / disconnected | `localhost` legyen a host, ne `mysql.rackhost.hu` |
| Üres sportolók lista | Bejelentkezés + health `athleteCount` > 0 |
| 503 Frontend build hiányzik | `npm run build` → legyen `dist/index.html` |
| Memória hiba buildnél | Build Macen, csak `dist/` + `rsync` |

---

## Render helyett

A Render **nem** éri el a Rackhost MySQL-t. Élesben használd a Rackhost Node appot; a Render szolgáltatást kapcsold ki vagy csak statikus tükörnek.

---

## Gyors parancsok (Mac)

```bash
npm run rackhost:upload   # build + rsync (jelszó kérés)
```

Lásd: `scripts/rackhost-upload.sh`
