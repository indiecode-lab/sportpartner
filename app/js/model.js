// Plain profile logic without Firebase or DOM. Mirrors the iOS app
// (UserProfile, DiscoverProfile, DiscoverFilter, PlayerContactLinks,
// ContentFilter, Court) and firestore.rules: keep them in sync.
import { COURTS } from "./courts.js";
import { t, language } from "./i18n.js";

export const TENNIS_LEVELS = [
  "1.0", "1.5", "2.0", "2.5", "3.0", "3.5", "4.0",
  "4.5", "5.0", "5.5", "6.0", "6.5", "7.0",
];
export const PADEL_LEVELS = ["Beginner", "Intermediate", "Advanced"];
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const TIMES = ["Morning", "Afternoon", "Evening"];
export const FORMATS = ["singles", "doubles"];
// Same stored values as AvatarIcon in the app.
export const AVATAR_ICONS = [
  "racket", "ball", "bolt", "flame", "leaf", "sun", "moon", "mountains",
  "star", "crown", "cat", "dog", "bird", "hare", "tortoise", "fish",
];
export const AVATAR_COLORS = ["green", "blue", "amber", "coral", "purple", "grey"];
export const REPORT_REASONS = ["spam", "harassment", "inappropriate", "impersonation", "other"];
export const MAX_COURTS = 50;
export const MAX_LANGUAGES = 10;

export const NUMERALS = [
  "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII",
  "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI", "XXII",
  "XXIII",
];
export const DISTRICTS = NUMERALS.map((_, index) => index + 1);

// MARK: Private profile (users/{uid})

const DEFAULTS = {
  name: "", age: "", city: "Budapest",
  acceptsAnyDistrict: true, districtIDs: [],
  playsTennis: true, tennisLevel: "3.0", tennisFormats: [],
  playsPadel: false, padelLevel: "Beginner",
  languages: [], availableDays: [], preferredTime: "Anytime",
  whatsappPhone: "", telegramUsername: "", instagramUsername: "", facebook: "",
  isDiscoverable: false,
};

// Keeps fields the site does not edit (coaching).
export function readProfile(data) {
  const profile = { ...structuredClone(DEFAULTS), ...structuredClone(data ?? {}) };
  profile.id ??= crypto.randomUUID().toUpperCase();
  profile.courtSelections ??= (profile.preferredCourts ?? []).map(resolveCourt);
  return profile;
}

// Optional fields are left out when empty, like in the app.
export function encodeProfile(profile) {
  const data = { ...profile, preferredCourts: profile.courtSelections.map((court) => court.name) };
  for (const key of ["languages", "tennisFormats", "facebook", "gender", "avatarIcon", "avatarColor"]) {
    if (!data[key]?.length) delete data[key];
  }
  return data;
}

export function suggestedName(accountName) {
  const first = (accountName ?? "").trim().split(/\s+/)[0];
  return isAcceptableName(first) ? first : "";
}

export function preferredTimes(profile) {
  const stored = profile.preferredTime.split(",").map((time) => time.trim());
  const selected = TIMES.filter((time) => stored.includes(time));
  return selected.length ? selected : ["Anytime"];
}

// MARK: Published data

// The fields a player page and a coach page share.
export function sharedFields(profile) {
  return {
    name: profile.name.trim(),
    city: profile.city,
    acceptsAnyDistrict: profile.acceptsAnyDistrict,
    districtIDs: profile.districtIDs,
    preferredCourtIDs: profile.courtSelections.map((court) => court.id),
    preferredCourts: profile.courtSelections.map((court) => court.name),
    availableDays: profile.availableDays,
    preferredTimes: preferredTimes(profile),
    whatsappPhone: profile.whatsappPhone.trim(),
    telegramUsername: profile.telegramUsername.trim(),
    instagramUsername: profile.instagramUsername.trim(),
  };
}

// Never write the private profile to discoverProfiles.
export function discoverProfile(profile, uid) {
  const data = {
    ...sharedFields(profile),
    id: uid,
    age: Number(profile.age.trim()),
    playsTennis: profile.playsTennis,
    tennisLevel: profile.tennisLevel,
    playsPadel: profile.playsPadel,
    padelLevel: profile.padelLevel,
  };
  for (const key of ["gender", "avatarIcon", "avatarColor"]) {
    if (profile[key]) data[key] = profile[key];
  }
  if (profile.languages.length) data.languages = sortedLanguages(profile.languages);
  if (profile.playsTennis && profile.tennisFormats.length) {
    data.tennisFormats = profile.tennisFormats;
  }
  if (profile.facebook.trim()) data.facebook = profile.facebook.trim();
  if (profile.isCoachVisible) data.isCoach = true;
  return data;
}

// Same checks as UserProfile.missingPublishRequirements.
export function missingRequirements(profile) {
  const missing = [];
  const name = profile.name.trim();
  if (!name) missing.push(t("Name"));
  else if (!isAcceptableName(name)) missing.push(t("Name: letters only, no offensive words"));

  const age = profile.age.trim();
  if (!/^\d{1,3}$/.test(age) || Number(age) < 16 || Number(age) > 120) {
    missing.push(t("Valid age (16–120)"));
  }
  if (!profile.playsTennis && !profile.playsPadel) missing.push(t("Sport (Tennis or Padel)"));
  if (!profile.acceptsAnyDistrict && !profile.districtIDs.length) {
    missing.push(t("Preferred districts"));
  }

  const contacts = [
    [profile.whatsappPhone, whatsappURL, "Valid WhatsApp number"],
    [profile.telegramUsername, telegramURL, "Valid Telegram username"],
    [profile.instagramUsername, instagramURL, "Valid Instagram username"],
    [profile.facebook, facebookURL, "Valid Facebook link or username"],
  ].filter(([value]) => value.trim());
  if (!contacts.length) {
    missing.push(t("Contact method (WhatsApp, Telegram, Instagram or Facebook)"));
  }
  for (const [value, url, message] of contacts) {
    if (!url(value)) missing.push(t(message));
  }
  return missing;
}

// MARK: Names

const NAME_FORMAT = /^[ .'’-]*\p{L}[\p{L} .'’-]*$/u;

export const fold = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const BLOCKED_WORDS = new Set(["nazi", "hitler", "dick", "cock", "fag", "sex", "szar"]);
const BLOCKED_PREFIXES = [
  "fuck", "shit", "cunt", "bitch", "whore", "slut", "pussy",
  "nigger", "nigga", "faggot", "retard", "porn", "rapist",
  "admin", "support", "moderator",
  "kurva", "geci", "fasz", "picsa", "buzi", "köcsög", "baszd", "baszó", "ribanc",
  "хуй", "хуе", "хуё", "хуя", "пизд", "ебат", "ебан", "ебал",
  "ёба", "бляд", "блят", "сука", "суки", "мудак", "мудил", "пидор",
  "пидар", "гандон", "залуп", "шлюх", "хуйло", "курва", "срак",
].map(fold);

export function containsBlockedWord(text) {
  const words = fold(text).split(/\P{L}+/u).filter(Boolean);
  const joined = words.join("");
  return words.some((word) => BLOCKED_WORDS.has(word)
      || BLOCKED_PREFIXES.some((prefix) => word.startsWith(prefix)))
    || BLOCKED_PREFIXES.some((prefix) => prefix.length >= 5 && joined.includes(prefix));
}

export function isAcceptableName(name) {
  const text = name.trim();
  return text.length <= 40 && NAME_FORMAT.test(text) && !containsBlockedWord(text);
}

export function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2)
    .map((word) => [...word][0] ?? "").join("").toUpperCase();
}

// MARK: Courts

export const catalogCourt = ([id, name, address, districtID]) =>
  ({ id: `budapest:${id}`, name, address, districtID, source: "catalog" });

// A catalog court, or the entered name with the same stable ID
// (FNV-1a) as Court.unverifiedID in the app.
export function resolveCourt(entered) {
  const name = entered.trim();
  const key = fold(name);
  const known = COURTS.find(([, court]) =>
    key === fold(court) || key.startsWith(`${fold(court)} · `));
  if (known) return catalogCourt(known);

  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(key)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return { id: `unverified:${hash.toString(16)}`, name, source: "unverified" };
}

export function searchCourts(query) {
  const text = fold(query.trim());
  if (!text) return [];
  return COURTS.filter(([, name, address]) =>
    fold(name).includes(text) || fold(address).includes(text)).map(catalogCourt);
}

// MARK: Contact links

function socialURL(value, base, allowed, min, max) {
  const handle = value.trim().replace(/^@+|@+$/g, "");
  return handle.length >= min && handle.length <= max && allowed.test(handle)
    ? base + handle : null;
}

export function whatsappURL(value = "") {
  const text = value.trim();
  const digits = text.replace(/\D/g, "");
  return /^\+?[0-9 ()\-.]+$/.test(text) && digits.length >= 7 && digits.length <= 15
    ? `https://wa.me/${digits}` : null;
}

export const telegramURL = (value = "") =>
  socialURL(value, "https://t.me/", /^[A-Za-z0-9_]+$/, 5, 32);

export const instagramURL = (value = "") =>
  socialURL(value, "https://www.instagram.com/", /^[A-Za-z0-9_.]+$/, 1, 30);

const FACEBOOK_HOSTS = [
  "facebook.com", "www.facebook.com", "m.facebook.com",
  "web.facebook.com", "fb.com", "www.fb.com",
];
const facebookUsername = (value) => value.toLowerCase() === "profile.php" ? null
  : socialURL(value, "https://www.facebook.com/", /^[A-Za-z0-9.]+$/, 5, 50);
const facebookID = (value) =>
  socialURL(value ?? "", "https://www.facebook.com/", /^[0-9]+$/, 5, 25);

export function facebookURL(value = "") {
  const text = value.trim();
  if (!text || text.length > 100) return null;
  if (!text.includes("/")) return facebookUsername(text);

  const link = parseURL(text.includes("://") ? text : `https://${text}`);
  if (!link || !FACEBOOK_HOSTS.includes(link.hostname)) return null;

  const path = link.pathname.split("/").filter(Boolean);
  if (path[0] === "profile.php" && path.length === 1) return facebookID(link.searchParams.get("id"));
  if (path[0] === "people" && path.length === 3) return facebookID(path[2]);
  if (path[0] === "share" && path.length === 2) {
    return socialURL(path[1], "https://www.facebook.com/share/", /^[A-Za-z0-9_-]+$/, 5, 50);
  }
  return path.length === 1 ? facebookUsername(path[0]) : null;
}

function parseURL(text) {
  try { return new URL(text); } catch { return null; }
}

// value is what the page shows and copies.
export function contactLinks(player) {
  const handle = (value = "") => `@${value.trim().replace(/^@+|@+$/g, "")}`;
  const facebook = facebookURL(player.facebook);
  return [
    {
      title: "WhatsApp", icon: "message", url: whatsappURL(player.whatsappPhone),
      value: player.whatsappPhone?.trim(), copied: t("WhatsApp number copied"),
    },
    {
      title: "Telegram", icon: "send", url: telegramURL(player.telegramUsername),
      value: handle(player.telegramUsername), copied: t("Telegram username copied"),
    },
    {
      title: "Instagram", icon: "camera", url: instagramURL(player.instagramUsername),
      value: handle(player.instagramUsername), copied: t("Instagram username copied"),
    },
    {
      title: "Facebook", icon: "globe", url: facebook,
      value: facebook?.replace("https://www.", ""), copied: t("Facebook link copied"),
    },
  ].filter(({ url }) => url);
}

// MARK: List of players

export const plays = (player, sport) => sport === "Tennis" ? player.playsTennis : player.playsPadel;
export const levelOf = (player, sport) => sport === "Tennis" ? player.tennisLevel : player.padelLevel;
export const levelsFor = (sport) => sport === "Tennis" ? TENNIS_LEVELS : PADEL_LEVELS;

function levelDistance(first, second, sport) {
  const scale = levelsFor(sport);
  const [left, right] = [scale.indexOf(first), scale.indexOf(second)];
  return left < 0 || right < 0 ? Infinity : Math.abs(left - right);
}

// Tennis matches ±0.5 NTRP; padel has three broad levels, so exactly.
export function matchesFilter(player, { sport, level, district, court, gender }) {
  if (!plays(player, sport)) return false;
  if (level && levelDistance(levelOf(player, sport), level, sport) > (sport === "Tennis" ? 1 : 0)) {
    return false;
  }
  if (court && !player.preferredCourtIDs.includes(court)) return false;
  if (gender && player.gender !== gender) return false;
  return !district || player.acceptsAnyDistrict || player.districtIDs.includes(district);
}

// Closest level first, then shared courts, then name.
export function rankPlayers(players, sport, me) {
  const myCourts = new Set(me.courtSelections.map((court) => court.id));
  const distance = (player) => plays(me, sport)
    ? levelDistance(levelOf(player, sport), levelOf(me, sport), sport) : 0;
  const shared = (player) => player.preferredCourtIDs.some((id) => myCourts.has(id)) ? 0 : 1;
  const compare = (a, b) => a === b ? 0 : a < b ? -1 : 1;
  return [...players].sort((a, b) => compare(distance(a), distance(b))
    || compare(shared(a), shared(b))
    || a.name.localeCompare(b.name));
}

// Why a player suits me (PlayerMatch in the app). A fully flexible
// profile of mine would match everyone, so it gives no time reason.
export function playerReasons(player, me, sport) {
  const myCourts = me.courtSelections.map((court) => court.id);
  const overlap = (mine, theirs) => !mine.length || !theirs.length || mine.some((item) => theirs.includes(item));
  const specific = (times) => times.filter((time) => time !== "Anytime");
  const myTimes = specific(preferredTimes(me));
  return [
    plays(me, sport) && levelDistance(levelOf(player, sport), levelOf(me, sport), sport)
      <= (sport === "Tennis" ? 1 : 0) && t("Your level"),
    myCourts.some((id) => player.preferredCourtIDs.includes(id)) && t("Same court"),
    (me.availableDays.length > 0 || myTimes.length > 0)
      && overlap(me.availableDays, player.availableDays)
      && overlap(myTimes, specific(player.preferredTimes)) && t("Free when you are"),
  ].filter(Boolean);
}

// MARK: Labels

export const levelLabel = (level, sport) => sport === "Tennis" ? `NTRP ${level}` : t(level);

// "Tennis NTRP 4.0, Padel Beginner"
export const sportsSummary = (player) => ["Tennis", "Padel"].filter((sport) => plays(player, sport))
  .map((sport) => `${t(sport)} ${levelLabel(levelOf(player, sport), sport)}`).join(", ");

export function levelRangeLabel(level, sport) {
  if (sport !== "Tennis") return t(level);
  const index = TENNIS_LEVELS.indexOf(level);
  const low = TENNIS_LEVELS[Math.max(index - 1, 0)];
  const high = TENNIS_LEVELS[Math.min(index + 1, TENNIS_LEVELS.length - 1)];
  return `NTRP ${low}–${high}`;
}

export function formatLabel(player) {
  const formats = player.tennisFormats ?? [];
  if (formats.length === 2) return t("Singles and doubles");
  if (formats.length === 1) return t(formats[0] === "singles" ? "Singles only" : "Doubles only");
  return "";
}

export const districtName = (id) => t("District {name}", { name: NUMERALS[id - 1] });

export function districtSummary(player, limit = 23) {
  if (player.acceptsAnyDistrict) return t("Anywhere in Budapest");
  const names = DISTRICTS.filter((id) => player.districtIDs.includes(id));
  if (!names.length) return t("Budapest");
  if (names.length === 1) return districtName(names[0]);
  const shown = names.slice(0, limit).map((id) => NUMERALS[id - 1]).join(", ");
  const rest = names.length > limit ? ` +${names.length - limit}` : "";
  return t("Districts {names}", { names: shown + rest });
}

// "Weekdays, morning": no days means any day, no time means flexible.
export function availabilitySummary(player) {
  const indices = DAYS.flatMap((day, index) => player.availableDays.includes(day) ? [index] : []);
  const key = indices.join("");
  let days;
  if (key === "" || key === "0123456") days = t("Any day");
  else if (key === "01234") days = t("Weekdays");
  else if (key === "56") days = t("Weekends");
  else {
    // Collapse runs of 3+ days: Mon, Tue, Wed -> Mon–Wed.
    const parts = [];
    for (let start = 0; start < indices.length;) {
      let end = start;
      while (indices[end + 1] === indices[end] + 1) end += 1;
      const names = indices.slice(start, end + 1).map((index) => t(DAYS[index]));
      parts.push(...(names.length >= 3 ? [`${names[0]}–${names.at(-1)}`] : names));
      start = end + 1;
    }
    days = parts.join(", ");
  }
  const times = player.preferredTimes.filter((time) => time !== "Anytime");
  return `${days} · ${times.length ? times.map((time) => t(time)).join(", ") : t("Flexible")}`;
}

// One line under the level in the profile (LevelGuide in the app).
const LEVEL_SUMMARIES = {
  "1.0": "First time on court",
  "1.5": "Learning to get the ball in play",
  "2.0": "Knows the basics, little match play",
  "2.5": "Keeps short, slow rallies going",
  "3.0": "Consistent at medium pace, little control",
  "3.5": "Directs the ball, starts playing at the net",
  "4.0": "Dependable strokes with depth and direction",
  "4.5": "Uses power and spin, varies the game plan",
  "5.0": "Anticipates well, has a standout strength",
  "5.5": "Strong competitor, reliable under pressure",
  "6.0": "National tournament level",
  "6.5": "National tournament level",
  "7.0": "World-class professional",
  "Beginner": "New to padel, learning the basic shots",
  "Intermediate": "Plays regularly, uses the back wall",
  "Advanced": "Controls pace, plays competitive matches",
};
export const levelSummary = (level) => t(LEVEL_SUMMARIES[level]);

// MARK: Languages (ISO 639-1 codes, same list as SpokenLanguage)

export const COMMON_LANGUAGES = ["en", "hu", "ru", "uk", "de"];
const OTHER_LANGUAGES = (
  "af am ar az be bg bn bs ca cs cy da el es et eu fa fi fr ga gl gu he hi hr hy id is it ja "
  + "ka kk km kn ko ku ky lo lt lv mk ml mn mr ms mt my ne nl no pa pl ps pt ro si sk sl so "
  + "sq sr sv sw ta te tg th tk tl tr ur uz vi zh"
).split(" ");

export function languageName(code) {
  const name = new Intl.DisplayNames([language()], { type: "language" }).of(code);
  return name[0].toLocaleUpperCase(language()) + name.slice(1);
}

export const otherLanguages = () => [...OTHER_LANGUAGES].sort((a, b) =>
  languageName(a).localeCompare(languageName(b), language()));

export const sortedLanguages = (codes) =>
  [...COMMON_LANGUAGES, ...otherLanguages()].filter((code) => codes.includes(code));
