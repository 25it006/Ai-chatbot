# Deployment Guide - JD Varshan Chat Bot

This guide covers deployment paths for Docker, Vercel, Render, Fly.io, and AWS.

---

## 1. Local / Self-Hosted with Docker Compose

Running all services together locally:

```bash
docker compose up -d --build
```

Services exposed:
- **Frontend Web UI:** `http://localhost:80` (or `http://localhost:3000`)
- **Backend API:** `http://localhost:4000`
- **PostgreSQL:** `localhost:5432`
- **Redis:** `localhost:6379`

---

## 2. Frontend Deployment (Vercel or Netlify)

1. **Vercel CLI / Dashboard:**
   - Root directory: `./frontend`
   - Framework preset: `Vite`
   - Build command: `npm run build`
   - Output directory: `dist`
2. **Environment Variables:**
   - Set `VITE_API_URL` to your production backend URL (e.g. `https://api.jdvarshan.ai`).
3. In `vite.config.ts`, ensure CORS allows your Vercel domain.

---

## 3. Backend Deployment (Render or Fly.io)

### Render
1. Create a **Web Service** pointing to `./backend`.
2. Build command: `npm install && npm run build`
3. Start command: `npm start`
4. Attach a managed **PostgreSQL** database and managed **Redis** instance from Render.
5. Set environment variables:
   ```env
   NODE_ENV=production
   PORT=4000
   DATABASE_URL=postgres://...
   REDIS_URL=redis://...
   JWT_ACCESS_SECRET=your-random-secret
   JWT_REFRESH_SECRET=your-random-secret
   CORS_ORIGIN=https://your-frontend.vercel.app
   ```

### Fly.io
1. In `./backend`, run:
   ```bash
   fly launch
   ```
2. Attach Fly Postgres:
   ```bash
   fly postgres attach <postgres-app-name>
   ```
3. Set secrets:
   ```bash
   fly secrets set JWT_ACCESS_SECRET="..." JWT_REFRESH_SECRET="..."
   ```

---

## 4. Cloud Databases & Caching Recommendations

- **PostgreSQL:** Neon Serverless Postgres, Supabase, or AWS RDS Postgres.
- **Redis:** Upstash Serverless Redis or Redis Cloud.
- **Object Storage:** AWS S3, Cloudflare R2, or Supabase Storage for media uploads.
