# ACP Chase — Caught Modi & Caught Sunny

One Next.js app combining both games. The home page shows two options —
**Modiji** or **Sunny Leone** — pick one and the game starts right there:
Monster ACP chases your runner through ancient temples in a 3-lane
endless runner.

## Features

- Home screen character select: Modiji / Sunny Leone
- Real 3D (Three.js) endless runner matching the reference game: stone
  road through temples, trees, mountains and clouds, animated running
  sprites seen from behind
- Monster ACP chases from behind — he starts out of sight, and the moment
  you touch an obstacle he lunges in close behind you and stays there
- Dodge brick walls, jump boulders, collect coins (+50 each)
- 3 lives, red damage flash + screen shake + 2-second blink on a hit,
  escalating speed, distance score in metres
- Reference voice system: start voice, jump voice, and ACP hit voices
  ("Ruk ruk!" on the first crash) — audio files in `public/audio/`,
  character sprites in `public/sprites/`
- At 0 lives the caught cinematic plays (ACP grabs the runner), then the
  game-over screen shows distance and coins
- Keyboard (← → ↑ ↓ / Space), swipe, and on-screen touch buttons

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000

## Deploy on Vercel

Option A — Vercel dashboard (easiest):

1. Push this folder to a GitHub repo (or drag-and-drop deploy).
2. On [vercel.com](https://vercel.com) click **Add New → Project** and import the repo.
3. Framework preset: **Next.js** (auto-detected). No environment variables needed.
4. Click **Deploy**. Done.

Option B — Vercel CLI:

```bash
npm i -g vercel
vercel --prod
```

No configuration needed — it's a standard Next.js App Router project
(`app/page.js` is the menu, `components/Game.js` is the game engine).

## Controls

| Action | Keyboard | Mobile |
| --- | --- | --- |
| Switch lane | ← / → (or A / D) | Swipe left/right or ← → buttons |
| Jump | ↑ / Space / W | Swipe up, tap, or JUMP button |
| Fast fall | ↓ / S | Swipe down or ↓ button |
"# modigame1" 
