import crypto from "crypto";

// The studio itself stays open (no sign-in), but anything that touches real accounts — connecting
// channels, publishing, the scheduler — needs STUDIO_PASSCODE. The phone stores it after the first
// time it is typed. Without STUDIO_PASSCODE set in Vercel, publishing stays switched off, so a public
// URL can never post to Niraamaya's accounts.

export function passcodeSet() {
  return Boolean(process.env.STUDIO_PASSCODE);
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function checkPasscode(req: Request): Response | null {
  const want = process.env.STUDIO_PASSCODE;
  if (!want) {
    return Response.json(
      { error: "Publishing is switched off until STUDIO_PASSCODE is set in Vercel (Settings → Environment Variables).", code: "no_passcode" },
      { status: 403 },
    );
  }
  const url = new URL(req.url);
  const got = req.headers.get("x-studio-key") || url.searchParams.get("key") || "";
  if (!same(got, want)) return Response.json({ error: "Wrong or missing studio passcode.", code: "bad_passcode" }, { status: 401 });
  return null;
}

/** Scheduler calls: Vercel Cron sends CRON_SECRET as a bearer token; external pingers can use ?key=. */
export function checkCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const url = new URL(req.url);
  const auth = req.headers.get("authorization") || "";
  if (secret && (same(auth, `Bearer ${secret}`) || same(url.searchParams.get("key") || "", secret))) return true;
  const pass = process.env.STUDIO_PASSCODE;
  return Boolean(pass && same(req.headers.get("x-studio-key") || "", pass));
}

export function appUrl(req?: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (req) return new URL(req.url).origin;
  return "https://niyo-creations-content-manager.vercel.app";
}
