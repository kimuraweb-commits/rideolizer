# Rackhost MySQL – migráció (Supabase helyett)

**Állapot:** az app Prisma + Rackhost MySQL-t használ. A Supabase leállt; az adatok a `c6675velonizer` DB-ben vannak.

A `mysql.rackhost.hu` DNS **127.0.0.1** – kívülről csak **SSH tunnel** (Mac) vagy **localhost** (szerver) működik.

## Automatikus lépés (egyszer)

1. phpMyAdmin → adatbázis: **c6675velonizer**
2. **Importálás** fül
3. Válaszd: `velonizer-rackhost-import.sql`
4. Futtatás

## Napi fejlesztés (Mac)

```bash
npm run db:tunnel         # SSH → wh06.rackhost.hu (jelszó: Rackhost SSH)
npm run db:verify         # táblák + opcionális API health
npm run dev               # API :3001 + UI :5173
```

Első beállítás / env frissítés: `npm run db:use-rackhost`

### API a Rackhost szerveren

Töltsd fel a projektet, majd ugyanaz:

```bash
npm install
npm run db:use-rackhost
npm run db:test
npm run api
```

`localhost:3306` itt a phpMyAdmin adatbázist éri el.

### API a Macen (SSH tunnel – működik)

A `mysql.rackhost.hu` DNS-ben **127.0.0.1** – kívülről nem elérhető. Macen:

```bash
npm run db:tunnel    # SSH: wh06.rackhost.hu, user: c6675velonizer
npm run db:test      # User/Athlete sorok ellenőrzése
npm run api          # backend
```

`.env.local`: `127.0.0.1:3307` (tunnel). Leállítás: `npm run db:tunnel:stop`

## Újragenerálás

```bash
npm run db:build-rackhost-sql
# majd a fenti import fájl összeállítása (01-schema + 02-data)
```
