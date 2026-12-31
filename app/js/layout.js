// The frame of every screen and parts several screens share.
import { countText, t } from "./i18n.js";
import {
  DISTRICTS, contactLinks, districtName, levelLabel, levelOf, levelRangeLabel, levelsFor,
} from "./model.js";
import { h, icon, avatar, chips, emptyState, errorText, select, toast } from "./ui.js";
import { app, filter, goBack } from "./state.js";

const SECTIONS = [
  ["", "Players", "users"], ["matches", "Matches", "calendar"],
  ["friends", "Friends", "friends"], ["account", "Profile", "user"],
];
const SECTION_OF = {
  matches: "matches", match: "matches", "my-matches": "matches", friends: "friends",
  account: "account", edit: "account", blocked: "account",
};

// back: { href, label }; without it this is one of the main screens.
export function page(back, ...content) {
  const section = SECTION_OF[location.hash.split("/")[1]] ?? "";
  return [
    h("header", { class: "topbar" }, h("div", { class: "topbar-inner" },
      back ? h("a", { class: "back", href: back.href, onclick: goBack }, icon("back"), back.label ?? t("Back"))
        : h("a", { class: "brand", href: "#/" },
          h("img", { src: "img/icon.png", alt: "", width: 32, height: 32 }), "HitUp"))),
    h("nav", { class: "nav", "aria-label": t("Sections") }, SECTIONS.map(([path, title, iconName]) =>
      h("a", { href: `#/${path}`, "aria-current": path === section ? "page" : null },
        h("span", { class: "nav-icon" }, icon(iconName), h("b", { "data-badge": path || null, hidden: true })),
        t(title)))),
    h("main", { class: back ? "narrow" : "" }, content),
  ];
}

// Open requests on the navigation: friends and matches.
export function updateBadges() {
  const counts = app.session?.badges ?? {};
  for (const badge of document.querySelectorAll("[data-badge]")) {
    const count = counts[badge.dataset.badge] ?? 0;
    badge.textContent = count;
    badge.hidden = !count;
  }
}

export const loading = () => h("p", { class: "loading", role: "status" }, t("Loading"));

export const retryButton = (action) =>
  h("button", { type: "button", class: "button", onclick: action }, t("Try again"));

export const loadError = (title, message, retry) => emptyState("alert", title, message, retryButton(retry));

// MARK: Players

export function sportTag(player, sport, format = "") {
  return h("span", { class: "tag" },
    `${t(sport)} · ${levelLabel(levelOf(player, sport), sport)}${format ? ` · ${format}` : ""}`);
}

export const reasonTags = (reasons, format) => (format || reasons.length > 0)
  && h("div", { class: "reasons" }, format && h("span", { class: "format" }, icon("racket"), format), reasons.map((reason) => h("span", {}, icon("check"), reason)));

// A row with a player; a link when the profile is visible. look: whose
// avatar to show when it is not the profile's.
export function playerRow({ id, name, profile, detail, badge, look = profile ?? { name } }) {
  const content = [
    avatar(look),
    h("div", { class: "row-text" },
      h("strong", {}, profile ? `${profile.name}, ${profile.age}` : name),
      detail && h("small", {}, detail)),
    badge && h("span", { class: "tag" }, badge),
  ];
  return profile
    ? h("a", { class: "player-row", href: `#/player/${encodeURIComponent(id)}` }, content, icon("chevron"))
    : h("div", { class: "player-row" }, content);
}

// Like in the app: the row opens the contact, the button on the right copies it.
export const contactRows = (player) => h("div", { class: "contacts" },
  contactLinks(player).map(({ title, icon: iconName, url, value, copied }) => h("div", {},
    h("a", { href: url, target: "_blank", rel: "noopener noreferrer" },
      h("span", { class: "icon-tile" }, icon(iconName)),
      h("span", { class: "row-text" }, h("strong", {}, title, icon("external")), h("small", {}, value))),
    h("button", {
      type: "button", "aria-label": t("Copy {name} contact", { name: title }),
      onclick: () => navigator.clipboard.writeText(value)
        .then(() => toast(copied), (error) => toast(errorText(error))),
    }, icon("copy")))));

// MARK: Filters

// extraMenus: more menus after level and district. Returns the bar and a
// function that shows changed filters.
export function filterBar(onChange, extraMenus = () => []) {
  const menus = h("div", { class: "filter-menus" });
  const update = () => menus.replaceChildren(
    select([["", t("All levels")], ...levelsFor(filter.sport)
      .map((level) => [level, levelRangeLabel(level, filter.sport)])],
    filter.level, (level) => { filter.level = level; onChange(); }, t("Level")),
    select([[0, t("Any district")], ...DISTRICTS.map((id) => [id, districtName(id)])],
      filter.district, (id) => { filter.district = id; onChange(); }, t("District")),
    ...extraMenus());
  const element = h("div", { class: "filters" },
    chips([["Tennis", t("Tennis")], ["Padel", t("Padel")]], (sport) => filter.sport === sport, (sport) => {
      if (sport === filter.sport) return;
      Object.assign(filter, { sport, level: "", court: "" });
      update();
      onChange(true);
    }, "segments single"),
    menus);
  update();
  return { element, update };
}

// "11 players" above a list; hidden while there is nothing to count.
export function resultCount(kind) {
  const element = h("p", { class: "result-count", role: "status", hidden: true });
  const show = (count) => {
    element.hidden = !count;
    element.textContent = count ? countText(kind, count) : "";
  };
  return { element, show };
}

export const resetFilters = (action) => h("button", {
  type: "button", class: "button",
  onclick: () => { Object.assign(filter, { level: "", district: 0, court: "", gender: "" }); action(); },
}, t("Reset filters"));
