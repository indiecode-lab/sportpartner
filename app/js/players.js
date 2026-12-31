// Players: the list, a player's page, reporting and blocking.
import { t } from "./i18n.js";
import {
  REPORT_REASONS, availabilitySummary, discoverProfile, districtSummary, formatLabel, languageName, matchesFilter,
  playerReasons, plays, rankPlayers, sortedLanguages,
} from "./model.js";
import { h, icon, avatar, select, errorText, emptyState, confirmDialog, fadeIn, skeletonCards, toast } from "./ui.js";
import { app, backend, filter, goInstead, rememberProfiles } from "./state.js";
import {
  contactRows, filterBar, loadError, loading, page, reasonTags, resetFilters, resultCount, sportTag,
} from "./layout.js";
import { friendSection } from "./friends.js";

const MAX_AGE = 60_000;

export function playersScreen() {
  const current = app.session;
  const list = h("section", { class: "players", "aria-label": t("Players") });
  const total = resultCount("players");

  const renderList = () => {
    if (!current.players) return;
    const visible = current.players.filter((player) =>
      player.id !== current.uid && !(player.id in current.blocked) && matchesFilter(player, filter));
    total.show(visible.length);
    if (visible.length) {
      list.replaceChildren(...rankPlayers(visible, filter.sport, current.profile)
        .map((player) => playerCard(player, current.profile)));
    } else if (filter.level || filter.district || filter.court || filter.gender) {
      list.replaceChildren(emptyState("noResults", t("No players match your filters"),
        t("Try a wider level or another district."), resetFilters(() => { filters.update(); renderList(); })));
    } else {
      list.replaceChildren(emptyState("users", t("No players yet"), t("Check back later or invite a friend to join.")));
    }
    fadeIn(list);
  };

  // Only courts somebody of this sport has chosen.
  const courtOptions = () => {
    const courts = new Map();
    for (const player of current.players ?? []) {
      if (!plays(player, filter.sport)) continue;
      player.preferredCourtIDs.forEach((id, index) => courts.set(id, player.preferredCourts[index]));
    }
    return [...courts].sort(([, a], [, b]) => a.localeCompare(b, "hu"));
  };
  const filters = filterBar(renderList, () => [
    select([["", t("Any court")], ...courtOptions()], filter.court,
      (court) => { filter.court = court; renderList(); }, t("Court"), true),
    select([["", t("Any gender")], ["woman", t("Women")], ["man", t("Men")]], filter.gender,
      (gender) => { filter.gender = gender; renderList(); }, t("Gender")),
  ]);

  const load = async () => {
    const isFirst = !current.players;
    if (isFirst) list.replaceChildren(...skeletonCards());
    try {
      const players = await backend.loadPlayers();
      if (app.session !== current) return;
      const isSame = JSON.stringify(players) === JSON.stringify(current.players);
      current.players = players;
      current.playersAt = Date.now();
      rememberProfiles(current, players.map(({ id }) => id), players);
      // Another screen may have loaded them while this one was waiting.
      if (isSame && !isFirst) return;
      filters.update();
      renderList();
    } catch (error) {
      if (app.session !== current || current.players) return;
      list.replaceChildren(loadError(t("Unable to load players"), errorText(error), load));
    }
  };

  renderList();
  if (Date.now() - current.playersAt > MAX_AGE) load();

  return page(null,
    h("h1", {}, t("Players")),
    !current.profile.isDiscoverable && h("a", { class: "card banner", href: "#/account" },
      h("span", { class: "icon-tile" }, icon("eyeOff")),
      h("span", { class: "row-text" }, h("strong", {}, t("Your profile is hidden")),
        h("small", {}, t("Publish your profile so players can find you"))),
      icon("chevron")),
    filters.element, total.element, list);
}

function playerCard(player, me) {
  const { sport } = filter;
  // Only a limit is worth showing: most players play both.
  const format = sport === "Tennis" && player.tennisFormats?.length === 1 && formatLabel(player);
  return h("a", { class: "card player", href: `#/player/${encodeURIComponent(player.id)}` },
    h("div", { class: "player-head" }, avatar(player),
      h("div", {}, h("h2", {}, `${player.name}, ${player.age}`), sportTag(player, sport))),
    h("p", {}, icon("pin"), districtSummary(player, 3)),
    h("p", {}, icon("clock"), availabilitySummary(player)),
    reasonTags(playerReasons(player, me, sport), format));
}

// MARK: Player page

export function playerScreen(uid) {
  const current = app.session;
  const content = h("div", { class: "stack" });

  const show = (player) => {
    if (!player || uid in current.blocked) {
      content.replaceChildren(emptyState("users", t("This player's profile is no longer visible.")));
      return;
    }
    const row = (iconName, label, value) => value && h("div", { class: "detail" },
      h("span", { class: "icon-tile" }, icon(iconName)),
      h("div", {}, h("h2", {}, label), h("div", {}, value)));

    content.replaceChildren(...[
      h("section", { class: "card profile-head" }, avatar(player, "large"),
        h("h1", {}, `${player.name}, ${player.age}`),
        uid !== current.uid && friendSection(current, player)),
      h("section", { class: "card details" },
        row("racket", t("Sports & levels"), h("div", { class: "chips" },
          ["Tennis", "Padel"].filter((sport) => plays(player, sport)).map((sport) =>
            sportTag(player, sport, sport === "Tennis" ? formatLabel(player) : "")))),
        row("languages", t("Languages"), player.languages
          && sortedLanguages(player.languages).map(languageName).join(", ")),
        row("pin", t("Preferred districts"), districtSummary(player)),
        row("court", t("Preferred courts"), player.preferredCourts.join(", ")),
        row("clock", t("Availability"), availabilitySummary(player))),
      h("p", { class: "hint" }, t("Levels are self-reported and not verified.")),
      h("h2", {}, t("Get in touch")),
      h("div", { class: "card" }, contactRows(player)),
      uid !== current.uid && h("div", { class: "safety" },
        h("button", { type: "button", class: "link", onclick: () => reportPlayer(current, player) }, t("Report")),
        h("button", { type: "button", class: "link", onclick: () => blockPlayer(current, player) }, t("Block"))),
    ].filter(Boolean));
  };

  // A remembered profile is shown at once, then checked: the player may
  // have hidden or changed it.
  const load = async () => {
    const known = current.profiles.get(uid);
    if (known) show(known); else content.replaceChildren(loading());
    try {
      const player = await backend.loadPlayer(uid);
      if (app.session !== current) return;
      rememberProfiles(current, [uid], player ? [player] : []);
      if (!known || JSON.stringify(player) !== JSON.stringify(known)) show(player);
    } catch (error) {
      if (app.session !== current || known) return;
      content.replaceChildren(loadError(t("Unable to load profile"), errorText(error), load));
    }
  };

  if (uid === current.uid) show(discoverProfile(current.profile, uid)); else load();
  return page({ href: "#/" }, content);
}

async function reportPlayer(current, player) {
  let reason = REPORT_REASONS[0];
  const sent = await confirmDialog({
    title: t("Why are you reporting {name}?", { name: player.name }),
    label: t("Submit report"),
    body: h("div", { class: "options" }, REPORT_REASONS.map((value) => h("label", { class: "check" },
      h("input", { type: "radio", name: "reason", checked: value === reason, onchange: () => { reason = value; } }),
      h("span", {}, t(value))))),
    action: () => backend.report(current.uid, player, reason),
  });
  if (sent) toast(t("Report submitted"));
}

async function blockPlayer(current, player) {
  const blocked = await confirmDialog({
    title: t("Block {name}?", { name: player.name }),
    body: h("p", {}, t("You will no longer see this player. You can unblock them in My profile.")),
    label: t("Block"), danger: true,
    action: () => backend.block(current.uid, player),
  });
  if (!blocked || app.session !== current) return;
  current.blocked[player.id] = player.name;
  toast(t("Player blocked"));
  goInstead("/");
}
