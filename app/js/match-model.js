// Plain match logic without Firebase or DOM. Mirrors Match, MatchDraft,
// MatchJoinState, MatchApplicants and MyMatches in the iOS app and
// firestore.rules: keep them in sync. startAt is in milliseconds.
import { t, language } from "./i18n.js";
import { COURTS } from "./courts.js";
import { catalogCourt, districtName, levelLabel, levelOf, levelsFor, plays } from "./model.js";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const DURATIONS = [60, 90, 120];
export const MAX_PRICE = 50_000;
export const MAX_DAYS_AHEAD = 60;
// A match and its requests are kept for a day after the start.
export const RETENTION = DAY;

export const formatsFor = (sport) => sport === "Tennis" ? ["singles", "doubles"] : ["doubles"];
export const spotsFor = (format) => format === "singles" ? 1 : 3;

// MARK: State

export const endOf = (match) => match.startAt + match.durationMinutes * MINUTE;
export const spotsLeft = (match) => Math.max(spotsFor(match.format) - match.acceptedUIDs.length, 0);
export const isOpen = (match) => match.status === "open" && spotsLeft(match) > 0 && match.startAt > Date.now();
export const isUpcoming = (match) => match.status !== "cancelled" && endOf(match) > Date.now();
export const isExpired = (match) => Date.now() >= match.startAt + RETENTION;

// The accepted list and status after a player joins or leaves; null when
// that is not possible.
export function accepting(match, uid) {
  if (!isOpen(match) || match.creatorUID === uid || match.acceptedUIDs.includes(uid)) return null;
  const acceptedUIDs = [...match.acceptedUIDs, uid];
  return { acceptedUIDs, status: acceptedUIDs.length >= spotsFor(match.format) ? "full" : "open" };
}

export function removing(match, uid) {
  if (!match.acceptedUIDs.includes(uid)) return null;
  return {
    acceptedUIDs: match.acceptedUIDs.filter((id) => id !== uid),
    status: match.status === "full" ? "open" : match.status,
  };
}

// What the match page offers me. me: my published profile or null.
export function joinState(match, request, me) {
  if (match.status === "cancelled") return "cancelled";
  if (request && request.status !== "withdrawn") return request.status;
  if (match.startAt <= Date.now()) return "closed";
  if (!isOpen(match)) return "full";
  if (!me) return "needsProfile";
  return plays(me, match.sport) ? "canRequest" : "needsSport";
}

// MARK: Lists

// Steps between a level and the wanted range; 0 inside it.
function levelDistance(match, level) {
  const scale = levelsFor(match.sport);
  const [index, low, high] = [level, match.minLevel, match.maxLevel].map((item) => scale.indexOf(item));
  if (index < 0 || low < 0 || high < 0) return Infinity;
  return Math.max(low - index, index - high, 0);
}

export function allowsMatch(match, { sport, level, district }) {
  if (match.sport !== sport) return false;
  if (level && levelDistance(match, level) > (sport === "Tennis" ? 1 : 0)) return false;
  return !district || match.districtID === district;
}

// Upcoming soonest first; past and cancelled latest first.
export function splitMatches(items, matchOf = (item) => item) {
  const byStart = (a, b) => matchOf(a).startAt - matchOf(b).startAt;
  return {
    upcoming: items.filter((item) => isUpcoming(matchOf(item))).sort(byStart),
    past: items.filter((item) => !isUpcoming(matchOf(item))).sort((a, b) => byStart(b, a)),
  };
}

export function createdBadge(match) {
  if (match.status === "cancelled") return "Cancelled";
  if (!isUpcoming(match)) return "Finished";
  return match.status === "full" ? "Full" : "Open";
}

const REQUEST_BADGES = { pending: "Pending", accepted: "Accepted", declined: "Declined" };
export const requestedBadge = ({ match, request }) =>
  match.status === "cancelled" ? "Cancelled" : REQUEST_BADGES[request.status];

// MARK: Applicants

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function fitReasons(profile, match) {
  const start = new Date(match.startAt);
  const hour = start.getHours();
  const time = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
  const isFree = (!profile.availableDays.length || profile.availableDays.includes(WEEKDAYS[start.getDay()]))
    && (profile.preferredTimes.includes("Anytime") || profile.preferredTimes.includes(time));
  return [
    levelDistance(match, levelOf(profile, match.sport)) === 0 && t("Your level"),
    profile.preferredCourtIDs.includes(match.courtID) && t("Same court"),
    isFree && t("Free when you are"),
  ].filter(Boolean);
}

// Closest level first, then more reasons, then the oldest request.
export function rankApplicants(requests, match, profiles) {
  const compare = (a, b) => a === b ? 0 : a < b ? -1 : 1;
  return requests.map((request) => {
    const profile = profiles.get(request.applicantUID);
    return {
      request,
      distance: levelDistance(match, request.applicantLevel),
      reasons: profile ? fitReasons(profile, match).length : -1,
    };
  }).sort((a, b) => compare(a.distance, b.distance) || compare(b.reasons, a.reasons))
    .map(({ request }) => request);
}

// MARK: New match

export function newDraft(sport, level) {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(18, 0, 0, 0);
  return {
    sport, format: formatsFor(sport)[0], startAt: start.getTime(), durationMinutes: 90,
    court: null, pricePerPerson: 0, minLevel: level, maxLevel: level,
  };
}

export function draftProblems(draft) {
  const limit = new Date();
  limit.setDate(limit.getDate() + MAX_DAYS_AHEAD);
  return [
    draft.startAt <= Date.now() && t("Choose a time in the future."),
    draft.startAt > limit.getTime() && t("Choose a date within the next 60 days."),
    !draft.court && t("Choose a court."),
    !(Number.isInteger(draft.pricePerPerson) && draft.pricePerPerson >= 0 && draft.pricePerPerson <= MAX_PRICE)
      && t("Enter a price up to 50,000 HUF."),
  ].filter(Boolean);
}

// creator: my published profile; the rules compare name and level with it.
export const matchFrom = (draft, creator) => ({
  creatorUID: creator.id,
  creatorName: creator.name,
  creatorLevel: levelOf(creator, draft.sport),
  sport: draft.sport,
  format: draft.format,
  startAt: draft.startAt,
  durationMinutes: draft.durationMinutes,
  courtID: draft.court.id,
  courtName: draft.court.name,
  districtID: draft.court.districtID,
  pricePerPerson: draft.pricePerPerson,
  minLevel: draft.minLevel,
  maxLevel: draft.maxLevel,
  acceptedUIDs: [],
  status: "open",
});

// Matches may only use courts of the catalog. My courts come first.
export function courtsFor(sport, myCourtIDs) {
  const isMine = (court) => myCourtIDs.includes(court.id) ? 0 : 1;
  return COURTS.filter(([, , , , sports]) => sports.includes(sport)).map(catalogCourt)
    .sort((a, b) => isMine(a) - isMine(b) || a.name.localeCompare(b.name, "hu"));
}

// MARK: Texts

const locale = () => language() === "en" ? "en-GB" : language();
const formatDate = (time, options) => new Intl.DateTimeFormat(locale(), options).format(time);

export const timeText = (time) => formatDate(time, { hour: "2-digit", minute: "2-digit" });
export const timeRange = (match) => `${timeText(match.startAt)}–${timeText(endOf(match))}`;
export const weekdayText = (time) => formatDate(time, { weekday: "short" });
export const dayNumber = (time) => String(new Date(time).getDate());
export const monthText = (time) => formatDate(time, { month: "short" });

export function dayText(time) {
  const startOfDay = (value) => new Date(value).setHours(0, 0, 0, 0);
  const days = Math.round((startOfDay(time) - startOfDay(Date.now())) / DAY);
  if (days === 0) return t("Today");
  if (days === 1) return t("Tomorrow");
  return formatDate(time, { weekday: "short", month: "short", day: "numeric" });
}

export const schedule = (match) => `${dayText(match.startAt)} · ${timeRange(match)}`;
export const formatName = (format) => t(format === "singles" ? "Singles" : "Doubles");

export function levelRange(match) {
  const { sport, minLevel, maxLevel } = match;
  if (minLevel === maxLevel) return levelLabel(minLevel, sport);
  return sport === "Tennis" ? `NTRP ${minLevel}\u2060–\u2060${maxLevel}` : `${t(minLevel)}–${t(maxLevel)}`;
}

export const priceText = (match) => match.pricePerPerson > 0
  ? t("{price} / person", {
    price: new Intl.NumberFormat(locale(), { style: "currency", currency: "HUF", maximumFractionDigits: 0 })
      .format(match.pricePerPerson),
  }) : "";

export function spotsText(match) {
  const count = spotsLeft(match);
  if (!count) return t("Match is full");
  return count === 1 ? t("1 spot left") : t("{count} spots left", { count });
}

export const placeText = (match) => [match.courtName, match.districtID && districtName(match.districtID).replaceAll(" ", "\u00a0")]
  .filter(Boolean).join(" · ");

export function mapsURL(match) {
  const court = COURTS.find(([id]) => `budapest:${id}` === match.courtID);
  const place = court ? `${court[1]}, ${court[2]}` : `${match.courtName}, Budapest`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
}
