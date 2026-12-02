// Niraamaya style guide, from "Niraamaya - Master Internal Requirements & PR Document".
// Changing a value here changes every rendered post.
export const brand = {
  name: "Niraamaya",
  handle: "@niraamaya_wellbeing",
  tagline: "Journey to Holistic Wellbeing",
  defaultCta: "Book your Discovery Session",
  colors: {
    purple: "#3A1E52", // Deep Royal Purple (primary, grounding)
    indigo: "#582C83", // Spiritual Indigo (primary)
    yellow: "#FFD200", // Sunny Yellow (secondary, clarity)
    gold: "#D4AF37", // Warm Gold (secondary)
    cream: "#FFFDF6", // Organic Soft Cream (background)
    white: "#FFFFFF",
    charcoal: "#2E282A", // Natural Charcoal (text)
  },
  // Added to every image prompt so backgrounds stay on-brand and leave room for text.
  imageStyle:
    "Editorial, calm, premium wellness photography. Palette of deep royal purple #3A1E52, spiritual indigo #582C83, sunny yellow #FFD200, warm gold #D4AF37 and organic soft cream #FFFDF6. Soft natural light. Absolutely no text, letters, numbers, logos or watermarks in the image.",
  post: { width: 1080, height: 1350 },
} as const;
