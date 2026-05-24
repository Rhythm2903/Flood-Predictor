# FloodWatch — Vercel deployment

## Deploy via GitHub

1. Push this folder to a GitHub repository (do **not** commit `node_modules/`, `fenv/`, or `dist/` — they are in `.gitignore`).
2. In [Vercel](https://vercel.com), import the repository.
3. Vercel should auto-detect **Vite** with:
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
4. Deploy. No environment variables are required (Open-Meteo APIs are public).

## Project layout

| Path | Role |
|------|------|
| `src/` | React frontend (calls Open-Meteo directly from the browser) |
| `api/index.py` | Optional FastAPI backend (`/api/predict`, `/api/health`) |
| `vercel.json` | Build settings, SPA fallback, API rewrites |

## Local development

```bash
npm install
npm run dev
```

Optional API (separate terminal):

```bash
cd api
pip install -r requirements.txt
uvicorn index:app --reload --port 8000
```
