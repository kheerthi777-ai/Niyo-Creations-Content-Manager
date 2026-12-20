# Niraamaya Studio (Niyo Creations Content Manager v2)

Plan, create, animate and publish Niraamaya's content on every channel from one phone-first studio. Built for Niyo Creations.

## Screens
- **Today**: greeting, next big moment, the Muhurat dial (best time to post today, drag along the sun's path), the 3-week panchang ribbon, Lotus's post ideas with one-tap "Make it", up next, moments ahead.
- **Plan**: month calendar with festivals, drag posts between days, day sheets, Excel / Google Sheets import (every row and format, not only IG posts), "Fill the next 2 weeks".
- **Create**: one idea → every channel. Brand looks, four image runs per click with seeds, rerun a seed, lock a seed, heart/reject runs (hearts train the look), four layouts, native copy per channel ("Write for each channel"), best-slot chips per channel, live device previews, schedule at best times, post now.
- **Motion**: still → seamless 6–15s loop (camera moves, 15 particle layers, kinetic type, gold frame, CTA end card, music); storyboard mode (Lotus writes 4 scenes, generates each frame in the brand look, cuts a 12s film); song → reels (finds the loudest 15s windows and schedules one reel a day). Exports H.264 MP4 in the browser with WebCodecs. Optional real AI motion via fal.ai (Wan 2.2).
- **Pulse**: best-time heatmap per channel (research baseline that learns from published posts), Google Trends India, YouTube niche trends, an AI field report (what the audience wants, formats working / not, white space, competitors).
- **Brand**: looks (style recipe, keep-out, moods, palette, locked seed, layout, kept references), Distill (Gemini reads kept images and rewrites the recipe), LoRA training on fal.ai, voice sliders, pillars, watch list.
- **Channels**: per-channel status and exact setup steps, one-tap OAuth for Instagram + Facebook, LinkedIn, X and YouTube; Threads and Pinterest by token; YouTube Community in assisted mode (no public API).

## Launch week (v2.1)
- **Post by hand**: until Instagram and Facebook are connected, Today lists every post due in the next 24 hours under "Ready to post". Copy the caption, share the image, slides or reel straight to the app (or download them), then tap Posted. The scheduler skips anything marked posted, so nothing goes out twice. The same buttons sit under each channel in Create.
- **Carousels**: pick Carousel in Create, then add slides or make them from the caption's numbered list. Instagram publishes them as a carousel (up to 10), Facebook as a photo album.
- **Launch-week import**: in Plan's import, pick a tab, how many days, the date Day 1 falls on, Instagram + Facebook, and schedule each post at its channel's best time that day.
- Includes the Lotus timeout fix (PR 7) and the Song to Reels sound fix (PR 9).

## Safety
The studio is public, but connecting accounts, publishing and the scheduler need `STUDIO_PASSCODE`. Without it nothing can post. Tokens are stored AES-256-GCM encrypted with `STUDIO_SECRET`.

## Scheduling on Vercel Hobby
Hobby crons run once a day, so point a free pinger (cron-job.org) at `/api/cron/publish?key=CRON_SECRET` every 5 minutes. The daily Vercel cron in `vercel.json` stays as a safety net.

## Environment
See `.env.example` for every variable and what it unlocks.

## Layout
- `lib/`: `channels` (limits, sizes, setup), `festivals` (India-first calendar), `besttime` (Muhurat model), `ai` (Lotus text chain), `imagegen` (looks, seeds, fal/Cloudflare/Pollinations/Gemini), `publish` (channel APIs), `oauth` + `vault` (connect + encrypted tokens), `trends`, `motion/engine` + `motion/export` (canvas motion + MP4).
- `app/api/`: posts, runs, images, brand (+ distill, train), lotus (suggest, adapt, storyboard, field), pulse, besttime, publish, cron, connect, channels, video (upload, attach, ai), render, proxy.
- `components/`: Shell (rail, dock, Ask Lotus palette), Composer, MotionStudio, MuhuratDial, glyphs.

Fonts: Cormorant Garamond and Instrument Sans / Inter (SIL Open Font License).
