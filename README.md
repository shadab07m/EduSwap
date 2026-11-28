# EduSwap

A platform for exchanging textbooks, study guides, notes, and gadgets within your college.

## Architecture
- **Frontend (`index.html`, `styles.css`, `app.js`, `config.js`)**: Static web app ready for **GitHub Pages**.
- **Backend (`backend/`)**: Node.js + Express REST API ready for **Railway**, using **PostgreSQL** (`DATABASE_URL`) in production and Node's built-in **SQLite** locally when `DATABASE_URL` is not set.

## Run Locally
1. Start the backend API:
   ```bash
   cd backend
   npm install
   npm start
   ```
   The API starts on `http://localhost:3000` using a local SQLite database at `backend/data/eduswap.db`.

2. Serve the frontend (`index.html`) using VS Code Live Server (e.g., `http://127.0.0.1:5500`) or any static server.
   - `config.js` automatically points to `http://localhost:3000` when running locally.

## Deploy Backend to Railway + PostgreSQL
1. Push this repo to GitHub.
2. In [Railway](https://railway.app/), create a **New Project** -> **Deploy from GitHub repo** -> select `EduSwap`.
3. Open the service **Settings** -> set **Root Directory** to `backend`.
4. Add a **PostgreSQL** database to the same Railway project (`+ New` -> `Database` -> `PostgreSQL`), and link `DATABASE_URL` in your backend service **Variables**.
5. Add these environment variables in your Railway backend service:
   - `JWT_SECRET`: a long random secret string
   - `ALLOWED_ORIGINS`: `https://shadab07m.github.io`
6. Generate a public domain in Railway (e.g., `https://eduswap-production.up.railway.app`).

## Deploy Frontend to GitHub Pages
1. Copy your Railway public URL into `config.js` (`RAILWAY_BACKEND_URL`).
2. Commit and push to GitHub (`main` branch).
3. In your GitHub repository: **Settings** -> **Pages** -> **Deploy from a branch** -> select `main` / `/ (root)`.
4. Open your GitHub Pages URL (`https://shadab07m.github.io/EduSwap/`). Student profiles, listings, and messages will now persist in Railway PostgreSQL!
