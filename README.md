# Niyo Creations Content Manager

Turns Niraamaya's monthly content calendar into on-brand Instagram single-image posts that you can review and approve from a phone. Built for Niyo Creations.

## What it does

1. **Load a calendar.** Upload the month's Excel (.xlsx) or CSV file, or paste a Google Sheets link shared as "anyone with the link". Columns are matched by name, so the Niyo playbook layout (Day, Phase, Platform, Format, Concept & Hook, Content (Caption), Hashtags, Script (VO/Text), Image Prompt) works as it is. By default only Instagram rows with Format "Post" are loaded.
2. **Generate backgrounds.** Each post's Image Prompt, plus the brand palette and a "no text in the image" rule, goes to the first image service that works: Cloudflare Workers AI (fast, free daily allowance, needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`), then Pollinations (free, no key, slow), then Google Gemini ("Nano Banana", needs billing). Change the order with `IMAGE_PROVIDERS`.
3. **Render the post.** `app/api/render/[id]` draws the 1080×1350 post: brand frame, wordmark, label, headline (last words in italic indigo), supporting line, CTA button, tagline and handle. Colors and defaults live in `lib/brand.ts`.
4. **Review.** Each post has a page where you can edit any text, get a new image, approve it, download the PNG and copy the caption with hashtags. Edits are never overwritten by re-uploading the calendar.

Instagram scheduling is the next step (Meta Graph API plus a Vercel cron job). The `scheduledAt` field is already stored for it.

## Run it in the cloud (Vercel)

1. Import this GitHub repo at vercel.com/new. The defaults are fine.
2. In the Vercel project, open **Storage**, create a **Blob** store and connect it. This sets `BLOB_READ_WRITE_TOKEN`.
3. Under **Settings → Environment Variables**, add `GEMINI_API_KEY`: from aistudio.google.com/apikey. Without it, posts show a branded placeholder instead of an AI image.
4. Redeploy, then open the site on your phone and use "Add to Home Screen" for an app-like icon.

## Run it locally

```bash
npm install
cp .env.example .env.local   # fill in what you have
npm run dev                  # http://localhost:3000
```

Without `BLOB_READ_WRITE_TOKEN`, data is saved in `./.data`.

## Layout

- `lib/calendar.ts`: reads the spreadsheet and maps rows to posts
- `lib/imagegen.ts`: Gemini image generation
- `lib/store.ts`: storage (Vercel Blob or local folder)
- `lib/brand.ts`: style guide values
- `app/api/render/[id]/route.tsx`: the post template
- `app/page.tsx`, `app/post/[id]/page.tsx`: the review screens

Fonts: Cormorant Garamond and Inter (SIL Open Font License).
