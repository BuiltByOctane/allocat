# Play Store graphics, v2 design

Real v2 app screens with made-up demo data (no real account). Upload in file order.

- `phone/01..08-*.png`: phone screenshots, 1080x1920
- `feature-graphic.png`: 1024x500

The images in `../marketing` and `../store` are the old lime design.

## Regenerate
Needs Google Chrome and Playwright (path at the top of `capture.mjs` and `compose.mjs`).

1. Copy the repo to a scratch folder and give the copy its own `.env.local`:
   `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399`, and any placeholder for
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY`. Never point this at production.
2. `node tools/mock.mjs` (fake Supabase, serves `seed.mjs`; restart it after editing the seed)
3. In the copy: `next dev -p 3111`
4. `node tools/capture.mjs [name,name]`, then `node tools/compose.mjs <repo root>`

Captions live in `compose.mjs`. The clock is fixed to 8 Jan 2027 so the cycle reads Dec 25 to Jan 24.
Voice log and Bill log use canned AI replies in `capture.mjs`.
