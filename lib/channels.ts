import type { Channel, PostKind } from "./types";

// Everything the app knows about each channel: limits, best image size, what it can publish,
// and exactly which credentials it needs. Shared by the client (composer, Channels screen) and server.

export interface ChannelInfo {
  id: Channel;
  name: string;
  short: string;
  /** Max characters of post text. */
  limit: number;
  /** Image size the renderer uses for this channel. */
  size: { w: number; h: number; label: string };
  kinds: PostKind[];
  /** "api": can publish directly once connected. "assist": no public API, the app prepares everything and opens the app. */
  mode: "api" | "assist";
  env: string[];
  /** One-tap connect flow in the app (OAuth), once the app id/secret env vars are set. */
  oauth?: boolean;
  cost?: string;
  setup: string[];
  docs: string;
  hashtagStyle: "many" | "few" | "none";
}

export const CHANNELS: ChannelInfo[] = [
  {
    id: "instagram",
    name: "Instagram",
    short: "IG",
    limit: 2200,
    size: { w: 1080, h: 1350, label: "4:5 feed" },
    kinds: ["image", "carousel", "video", "story"],
    mode: "api",
    env: ["META_APP_ID", "META_APP_SECRET"],
    oauth: true,
    setup: [
      "Make @niraamaya_wellbeing a Professional (Business or Creator) account and link it to a Facebook Page.",
      "At developers.facebook.com create an app (type Business) and add the Instagram Graph API and Facebook Login for Business products.",
      "Add the permissions instagram_basic, instagram_content_publish, pages_show_list, pages_read_engagement, business_management.",
      "Add the redirect URL https://niyo-creations-content-manager.vercel.app/api/connect/meta/callback under Facebook Login settings.",
      "Put META_APP_ID and META_APP_SECRET in Vercel, redeploy, then tap Connect here. Facebook connects in the same step.",
    ],
    docs: "https://developers.facebook.com/docs/instagram-platform/content-publishing",
    hashtagStyle: "many",
  },
  {
    id: "facebook",
    name: "Facebook Page",
    short: "FB",
    limit: 63206,
    size: { w: 1080, h: 1350, label: "4:5 feed" },
    kinds: ["image", "carousel", "video", "text"],
    mode: "api",
    env: ["META_APP_ID", "META_APP_SECRET"],
    oauth: true,
    setup: ["Connects together with Instagram (same Meta app). Add the pages_manage_posts permission so the app can post to the Page."],
    docs: "https://developers.facebook.com/docs/pages-api/posts",
    hashtagStyle: "few",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    short: "in",
    limit: 3000,
    size: { w: 1200, h: 1200, label: "1:1" },
    kinds: ["image", "text", "video"],
    mode: "api",
    env: ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"],
    oauth: true,
    setup: [
      "At linkedin.com/developers create an app and link it to a LinkedIn Page (needed even for posting as yourself).",
      "Under Products add 'Share on LinkedIn' and 'Sign In with LinkedIn using OpenID Connect'.",
      "Under Auth add the redirect URL https://niyo-creations-content-manager.vercel.app/api/connect/linkedin/callback.",
      "Put LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in Vercel, redeploy, then tap Connect. Tokens last 60 days; the app reminds you to reconnect.",
      "To post as a company Page instead of your profile, you also need the Community Management API (LinkedIn reviews it).",
    ],
    docs: "https://learn.microsoft.com/linkedin/marketing/community-management/shares/posts-api",
    hashtagStyle: "few",
  },
  {
    id: "x",
    name: "X",
    short: "X",
    limit: 280,
    size: { w: 1600, h: 900, label: "16:9" },
    kinds: ["image", "text"],
    mode: "api",
    env: ["X_CLIENT_ID", "X_CLIENT_SECRET"],
    oauth: true,
    cost: "X charges per post (about $0.015 a post, $0.20 if it has a link), from prepaid credits.",
    setup: [
      "At console.x.com create a project and app, and buy a small amount of API credits (X has no free posting tier now).",
      "Under User authentication settings turn on OAuth 2.0, type 'Web App', with redirect https://niyo-creations-content-manager.vercel.app/api/connect/x/callback.",
      "Put X_CLIENT_ID and X_CLIENT_SECRET in Vercel, redeploy, then tap Connect.",
    ],
    docs: "https://docs.x.com/x-api/posts/create-post",
    hashtagStyle: "few",
  },
  {
    id: "threads",
    name: "Threads",
    short: "@",
    limit: 500,
    size: { w: 1080, h: 1350, label: "4:5" },
    kinds: ["image", "text", "video"],
    mode: "api",
    env: ["THREADS_ACCESS_TOKEN", "THREADS_USER_ID"],
    setup: [
      "In the same Meta app add the Threads API use case with threads_basic and threads_content_publish.",
      "Generate a long-lived Threads token for the account, then put THREADS_ACCESS_TOKEN and THREADS_USER_ID in Vercel.",
    ],
    docs: "https://developers.facebook.com/docs/threads/posts",
    hashtagStyle: "none",
  },
  {
    id: "youtube",
    name: "YouTube Shorts",
    short: "YT",
    limit: 5000,
    size: { w: 1080, h: 1920, label: "9:16" },
    kinds: ["video"],
    mode: "api",
    env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    oauth: true,
    setup: [
      "In Google Cloud Console create a project and enable 'YouTube Data API v3'.",
      "Set up the OAuth consent screen (External, add yourself as a test user) and create an OAuth client of type Web application.",
      "Add the redirect URL https://niyo-creations-content-manager.vercel.app/api/connect/google/callback.",
      "Put GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel, redeploy, then tap Connect.",
      "Until Google verifies the app, uploads from unverified apps are private; you can flip them to public in YouTube Studio.",
    ],
    docs: "https://developers.google.com/youtube/v3/docs/videos/insert",
    hashtagStyle: "few",
  },
  {
    id: "youtube_community",
    name: "YouTube Community",
    short: "YC",
    limit: 1500,
    size: { w: 1080, h: 1080, label: "1:1" },
    kinds: ["image", "text"],
    mode: "assist",
    env: [],
    setup: [
      "YouTube has no public API for Community posts, so nothing can post them automatically.",
      "When one is due, the app notifies you with the text copied and the image ready to save, and opens YouTube Studio's Community tab.",
    ],
    docs: "https://support.google.com/youtube/answer/7124474",
    hashtagStyle: "few",
  },
  {
    id: "pinterest",
    name: "Pinterest",
    short: "P",
    limit: 500,
    size: { w: 1000, h: 1500, label: "2:3" },
    kinds: ["image", "video"],
    mode: "api",
    env: ["PINTEREST_ACCESS_TOKEN", "PINTEREST_BOARD_ID"],
    setup: [
      "Make the Pinterest account a business account and create an app at developers.pinterest.com (pins:write, boards:read).",
      "Generate an access token, and copy the board id to pin to, then put PINTEREST_ACCESS_TOKEN and PINTEREST_BOARD_ID in Vercel.",
    ],
    docs: "https://developers.pinterest.com/docs/api/v5/pins-create",
    hashtagStyle: "none",
  },
];

export const channel = (id: Channel) => CHANNELS.find((c) => c.id === id)!;
export const CHANNEL_IDS = CHANNELS.map((c) => c.id);
