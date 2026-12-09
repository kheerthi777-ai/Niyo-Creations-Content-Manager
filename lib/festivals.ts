// India-first cultural and wellness calendar, Dec 2026 – Jan 2028.
// Lunar festival dates come from published 2027 panchang listings (HinduPad, HinduTone) and can
// shift by a day by region; entries marked approx should be checked against a local panchang.
// Each entry carries a content angle for Niraamaya and a motion theme for the video studio.

export type MotionTheme =
  | "diya"
  | "colors"
  | "petals"
  | "sun"
  | "moon"
  | "stars"
  | "snow"
  | "kite"
  | "lotus"
  | "breath"
  | "leaves"
  | "rain";

export interface Festival {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  kind: "festival" | "national" | "wellness" | "global";
  regions?: string;
  approx?: boolean;
  /** 1 (minor) .. 3 (major moment) */
  weight: 1 | 2 | 3;
  angle: string;
  motion: MotionTheme;
  /** Days ahead to start teasing. */
  lead: number;
}

const F = (
  id: string,
  name: string,
  date: string,
  kind: Festival["kind"],
  weight: Festival["weight"],
  motion: MotionTheme,
  angle: string,
  extra: Partial<Festival> = {},
): Festival => ({ id, name, date, kind, weight, motion, angle, lead: weight === 3 ? 7 : 3, ...extra });

export const FESTIVALS: Festival[] = [
  F("gita-jayanti-2026", "Gita Jayanti", "2026-12-20", "festival", 1, "lotus", "Steadiness of mind: one line of wisdom for a calm week."),
  F("meditation-day-2026", "World Meditation Day", "2026-12-21", "wellness", 3, "breath", "A guided 60-second breath loop. Invite people to pause with you."),
  F("christmas-2026", "Christmas", "2026-12-25", "global", 2, "snow", "The gift of rest: slowing down in the busiest week of the year."),
  F("nye-2026", "New Year's Eve", "2026-12-31", "global", 2, "stars", "Intentions over resolutions: a gentle reset ritual for 2027."),
  F("new-year-2027", "New Year", "2027-01-01", "global", 3, "sun", "Start the year off autopilot. Book a Discovery Session to set your intention."),
  F("lohri-2027", "Lohri", "2027-01-13", "festival", 2, "diya", "Warmth and gratitude around the fire; seasonal foods for winter immunity.", { regions: "Punjab, North India" }),
  F("sankranti-2027", "Makar Sankranti", "2027-01-15", "festival", 3, "kite", "The sun turns north: a season to rise. Sesame-jaggery wisdom for winter.", { regions: "Pan-India" }),
  F("pongal-2027", "Pongal", "2027-01-15", "festival", 2, "sun", "Harvest and abundance: nourishing, seasonal eating.", { regions: "Tamil Nadu" }),
  F("republic-day-2027", "Republic Day", "2027-01-26", "national", 1, "sun", "Freedom from autopilot habits."),
  F("world-cancer-day-2027", "World Cancer Day", "2027-02-04", "wellness", 1, "lotus", "Prevention through everyday lifestyle choices."),
  F("vasant-panchami-2027", "Vasant Panchami", "2027-02-11", "festival", 2, "petals", "Spring of the mind: learning, clarity and the colour yellow.", { approx: true }),
  F("valentines-2027", "Valentine's Day", "2027-02-14", "global", 1, "petals", "Self-love as daily practice, not an occasion."),
  F("shivaratri-2027", "Maha Shivaratri", "2027-03-06", "festival", 3, "moon", "The night of stillness: a night-time wind-down and fasting with care.", { approx: true }),
  F("womens-day-2027", "International Women's Day", "2027-03-08", "wellness", 3, "lotus", "Women 28-45 carrying everything: hormones, burnout and permission to pause."),
  F("eid-fitr-2027", "Eid al-Fitr", "2027-03-10", "festival", 2, "moon", "Breaking the fast gently: mindful eating after Ramadan.", { approx: true }),
  F("sleep-day-2027", "World Sleep Day", "2027-03-19", "wellness", 2, "stars", "The sleep-stress loop and a 3-step evening routine."),
  F("happiness-day-2027", "International Day of Happiness", "2027-03-20", "wellness", 1, "sun", "Happiness as a nervous-system state you can train."),
  F("holi-2027", "Holi", "2027-03-22", "festival", 3, "colors", "Let go of what is heavy. Colour therapy and emotional release.", { approx: true }),
  F("water-day-2027", "World Water Day", "2027-03-22", "wellness", 1, "rain", "Hydration and Ayurveda: warm water rituals."),
  F("health-day-2027", "World Health Day", "2027-04-07", "wellness", 3, "lotus", "Holistic health = body + mind + nutrition. Your Discovery Session starts here."),
  F("ugadi-2027", "Ugadi / Gudi Padwa", "2027-04-07", "festival", 2, "leaves", "New year, new rhythm: the bitter-sweet pachadi as a metaphor for balance.", { regions: "South & West India", approx: true }),
  F("ram-navami-2027", "Ram Navami", "2027-04-15", "festival", 1, "sun", "Discipline as devotion to yourself.", { approx: true }),
  F("stress-month-2027", "Stress Awareness Month", "2027-04-01", "wellness", 2, "breath", "Four weeks of micro-practices for stress.", { endDate: "2027-04-30" }),
  F("earth-day-2027", "Earth Day", "2027-04-22", "global", 1, "leaves", "Grounding: barefoot minutes and nature time."),
  F("akshaya-2027", "Akshaya Tritiya", "2027-05-09", "festival", 2, "diya", "Invest in what never diminishes: your health.", { approx: true }),
  F("mothers-day-2027", "Mother's Day", "2027-05-09", "global", 3, "petals", "Mothers run on autopilot. A gift of a Discovery Session."),
  F("eid-adha-2027", "Eid al-Adha", "2027-05-17", "festival", 1, "moon", "Generosity and community as wellbeing.", { approx: true }),
  F("buddha-purnima-2027", "Buddha Purnima", "2027-05-20", "festival", 3, "lotus", "The middle path: balance over extremes in diet and life.", { approx: true }),
  F("global-wellness-day-2027", "Global Wellness Day", "2027-06-12", "wellness", 2, "lotus", "One hour can change your life: a one-hour reset plan."),
  F("yoga-day-2027", "International Day of Yoga", "2027-06-21", "wellness", 3, "sun", "Yoga beyond the mat: breath, posture and presence at your desk."),
  F("rath-yatra-2027", "Rath Yatra", "2027-07-05", "festival", 1, "petals", "Moving forward together.", { regions: "Odisha", approx: true }),
  F("doctors-day-2027", "National Doctors' Day", "2027-07-01", "national", 1, "lotus", "Preventive care and listening to your body."),
  F("guru-purnima-2027", "Guru Purnima", "2027-07-18", "festival", 2, "moon", "Gratitude to the teachers, including your own body's signals.", { approx: true }),
  F("independence-day-2027", "Independence Day", "2027-08-15", "national", 2, "kite", "Freedom from autopilot: one habit to let go of."),
  F("raksha-bandhan-2027", "Raksha Bandhan", "2027-08-17", "festival", 2, "petals", "Protecting the ones you love starts with protecting your own energy.", { approx: true }),
  F("janmashtami-2027", "Janmashtami", "2027-08-25", "festival", 2, "moon", "Joy as a practice: playfulness and stress.", { approx: true }),
  F("nutrition-week-2027", "National Nutrition Week", "2027-09-01", "wellness", 3, "leaves", "Customized nutrition over crash diets: 7 days, 7 myths.", { endDate: "2027-09-07" }),
  F("ganesh-chaturthi-2027", "Ganesh Chaturthi", "2027-09-04", "festival", 3, "diya", "Remove the obstacles within: mental clutter and new beginnings.", { approx: true }),
  F("onam-2027", "Onam", "2027-09-12", "festival", 2, "petals", "The Onasadya plate: balanced, seasonal, communal eating.", { regions: "Kerala", approx: true }),
  F("heart-day-2027", "World Heart Day", "2027-09-29", "wellness", 2, "lotus", "Stress and the heart: what your body is telling you."),
  F("navratri-2027", "Navratri", "2027-09-30", "festival", 3, "diya", "Nine days, nine intentions. Mindful fasting and inner strength.", { endDate: "2027-10-08", approx: true }),
  F("gandhi-jayanti-2027", "Gandhi Jayanti", "2027-10-02", "national", 1, "leaves", "Simplicity as medicine."),
  F("dussehra-2027", "Dussehra", "2027-10-09", "festival", 3, "diya", "Burn the inner Ravana: one pattern you are ready to release.", { approx: true }),
  F("mental-health-day-2027", "World Mental Health Day", "2027-10-10", "wellness", 3, "breath", "Emotional health is health. A safe first step: the Discovery Session."),
  F("food-day-2027", "World Food Day", "2027-10-16", "wellness", 1, "leaves", "Food as information for your body."),
  F("karwa-chauth-2027", "Karwa Chauth", "2027-10-18", "festival", 1, "moon", "Fasting safely: hydration and energy tips.", { approx: true }),
  F("dhanteras-2027", "Dhanteras / Ayurveda Day", "2027-10-27", "festival", 2, "diya", "Health is the first wealth. National Ayurveda Day falls today.", { approx: true }),
  F("diwali-2027", "Diwali", "2027-10-29", "festival", 3, "diya", "Light within: festive season without the burnout, sugar crash or sleep debt.", { approx: true }),
  F("bhai-dooj-2027", "Bhai Dooj", "2027-10-31", "festival", 1, "diya", "Bonds that heal.", { approx: true }),
  F("chhath-2027", "Chhath Puja", "2027-11-04", "festival", 2, "sun", "Sun, water and gratitude: ancient rituals of discipline.", { regions: "Bihar, UP", approx: true }),
  F("kindness-day-2027", "World Kindness Day", "2027-11-13", "wellness", 1, "petals", "Kindness to yourself counts."),
  F("diabetes-day-2027", "World Diabetes Day", "2027-11-14", "wellness", 2, "leaves", "Blood sugar, energy crashes and the afternoon slump."),
  F("childrens-day-2027", "Children's Day", "2027-11-14", "national", 1, "kite", "Reconnect with your inner child: play as stress relief."),
  F("guru-nanak-2027", "Guru Nanak Jayanti", "2027-11-14", "festival", 1, "diya", "Seva and service as wellbeing.", { approx: true }),
  F("meditation-day-2027", "World Meditation Day", "2027-12-21", "wellness", 3, "breath", "A guided breath loop to close the year."),
  F("christmas-2027", "Christmas", "2027-12-25", "global", 2, "snow", "The gift of rest."),
  F("new-year-2028", "New Year", "2028-01-01", "global", 3, "sun", "Start 2028 off autopilot."),
];

export function upcomingFestivals(from = new Date(), days = 120): Festival[] {
  const start = new Date(from.toISOString().slice(0, 10));
  const end = new Date(start.getTime() + days * 864e5);
  return FESTIVALS.filter((f) => {
    const d = new Date(f.endDate ?? f.date);
    return d >= start && new Date(f.date) <= end;
  }).sort((a, b) => a.date.localeCompare(b.date));
}

export function festivalsOn(date: string): Festival[] {
  return FESTIVALS.filter((f) => f.date === date || (f.endDate && f.date <= date && date <= f.endDate));
}

export const festivalById = (id?: string) => FESTIVALS.find((f) => f.id === id);
