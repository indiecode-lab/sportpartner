// Matches: the open list, a match, its requests, creating and My matches.
import { t } from "./i18n.js";
import { discoverProfile, districtName, levelLabel, levelOf, levelsFor, plays } from "./model.js";
import {
  DURATIONS, MAX_DAYS_AHEAD, allowsMatch, courtsFor, createdBadge, dayNumber, dayText, draftProblems, fitReasons,
  formatName, formatsFor, isOpen, isUpcoming, joinState, levelRange, mapsURL, matchFrom, monthText, newDraft,
  placeText, priceText, rankApplicants, requestedBadge, schedule, splitMatches, spotsFor, spotsText, timeRange,
  timeText, weekdayText,
} from "./match-model.js";
import {
  h, icon, avatar, actionButton, chips, confirmDialog, emptyState, errorBox, errorText, fadeIn, field, select,
  showError, skeletonCards, toast,
} from "./ui.js";
import { app, backend, filter, getProfiles, goInstead, onLeave } from "./state.js";
import {
  contactRows, filterBar, loadError, loading, page, playerRow, reasonTags, resetFilters, resultCount, updateBadges,
} from "./layout.js";
import { offerNotifications } from "./push.js";

const showProblem = (error) => toast(errorText(error));

// My published profile: the rules compare requests and matches with it.
const publishedMe = (current) =>
  current.profile.isDiscoverable ? discoverProfile(current.profile, current.uid) : null;

// MARK: Open matches

export function matchesScreen() {
  const current = app.session;
  const list = h("section", { class: "players", "aria-label": t("Matches") });
  const total = resultCount("matches");
  let matches = null;

  const renderList = () => {
    if (!matches) return;
    const visible = matches.filter((match) => isOpen(match) && match.creatorUID !== current.uid
      && !(match.creatorUID in current.blocked) && allowsMatch(match, filter));
    total.show(visible.length);
    if (visible.length) {
      list.replaceChildren(...visible.map((match) => matchCard(match, current.profiles.get(match.creatorUID))));
    } else {
      const isFiltered = filter.level || filter.district;
      list.replaceChildren(emptyState("calendar", t("No matches found"), t(isFiltered
        ? "Try a wider level or another district."
        : filter.sport === "Tennis" ? "No open tennis matches right now. Create one and players will find it."
          : "No open padel matches right now. Create one and players will find it."),
      isFiltered ? resetFilters(() => { filters.update(); renderList(); })
        : h("a", { class: "button", href: "#/matches/new" }, t("Create match"))));
    }
    fadeIn(list);
  };

  const load = async () => {
    const { sport } = filter;
    matches = null;
    total.show(0);
    list.replaceChildren(...skeletonCards());
    try {
      const loaded = await backend.loadOpenMatches(sport);
      await getProfiles(current, loaded.map((match) => match.creatorUID));
      if (app.session !== current || filter.sport !== sport) return;
      matches = loaded;
      renderList();
    } catch (error) {
      if (app.session !== current || filter.sport !== sport) return;
      list.replaceChildren(loadError(t("Unable to load matches"), errorText(error), load));
    }
  };

  const filters = filterBar((sportChanged) => sportChanged ? load() : renderList());
  load();
  refreshMyMatches(current);

  return page(null,
    h("div", { class: "title-row" }, h("h1", {}, t("Matches")),
      h("div", { class: "title-actions" },
        h("a", { class: "button secondary", href: "#/my-matches" }, t("My matches"),
          h("b", { "data-badge": "matches", hidden: true })),
        h("a", { class: "button", href: "#/matches/new" }, icon("plus"), t("Create match")))),
    filters.element, total.element, list);
}

function matchCard(match, creator) {
  const details = [match.districtID && districtName(match.districtID), priceText(match)].filter(Boolean);
  return h("a", { class: "card player match", href: `#/match/${match.id}` },
    h("div", { class: "match-head" },
      h("div", { class: "date", "aria-hidden": "true" },
        h("span", {}, weekdayText(match.startAt)), h("strong", {}, dayNumber(match.startAt)),
        h("span", {}, monthText(match.startAt))),
      h("div", { class: "row-text" },
        h("h2", {}, timeRange(match)),
        h("span", {}, match.courtName),
        h("small", {}, `${formatName(match.format)} · ${levelRange(match)}`),
        details.length > 0 && h("small", {}, details.join(" · ")))),
    h("div", { class: "match-foot" }, avatar(creator ?? { name: match.creatorName }, "small"),
      h("span", {}, creator?.name ?? match.creatorName), h("span", { class: "tag" }, spotsText(match))));
}

// MARK: One match

export function matchScreen(id) {
  const current = app.session;
  const content = h("div", { class: "stack" }, loading());
  const state = { match: undefined, request: undefined, requests: undefined };
  let isWatchingRequests = false;
  // Answers and withdrawals change the number on the navigation.
  onLeave(() => { if (app.session === current) refreshMyMatches(current); });

  const watch = (start, key) => onLeave(start((value) => {
    state[key] = value;
    render();
  }, (error) => {
    if (app.session === current) content.replaceChildren(loadError(t("Unable to load matches"), errorText(error), app.render));
  }));

  const render = async () => {
    const { match } = state;
    if (match === undefined) return;
    if (!match) {
      content.replaceChildren(emptyState("calendar", t("This match is no longer available.")));
      return;
    }
    const isMine = match.creatorUID === current.uid;
    if (!isWatchingRequests) {
      isWatchingRequests = true;
      if (isMine) watch((...callbacks) => backend.watchRequests(id, ...callbacks), "requests");
      else watch((...callbacks) => backend.watchMyRequest(id, current.uid, ...callbacks), "request");
    }
    const applicants = (state.requests ?? []).map(({ applicantUID }) => applicantUID);
    try {
      await getProfiles(current, [match.creatorUID, ...match.acceptedUIDs, ...applicants]
        .filter((uid) => uid !== current.uid));
    } catch (error) {
      console.error(error);
    }
    // A newer change is drawn by its own call.
    if (app.session !== current || state.match !== match) return;
    content.replaceChildren(...[
      infoCard(match),
      playersCard(current, match, state.requests),
      ...(isMine ? hostSections(current, match, state.requests) : [joinSection(current, match, state.request)]),
    ].filter(Boolean));
  };

  watch((...callbacks) => backend.watchMatch(id, ...callbacks), "match");
  return page({ href: "#/matches" }, h("h1", {}, t("Match details")), content);
}

function infoCard(match) {
  const row = (iconName, label, title, detail, action) => h("div", { class: "detail" },
    h("span", { class: "icon-tile" }, icon(iconName)),
    h("div", { class: "row-text" }, h("h2", {}, label), h("span", {}, title), detail && h("small", {}, detail)),
    action);
  return h("section", { class: "card details" },
    h("div", { class: "detail chips" }, [t(match.sport), formatName(match.format), levelRange(match)]
      .map((text) => h("span", { class: "tag" }, text))),
    row("calendar", t("Date & time"), schedule(match), t("{count} min", { count: match.durationMinutes })),
    row("court", t("Court"), match.courtName, match.districtID && districtName(match.districtID),
      h("a", { class: "link", href: mapsURL(match), target: "_blank", rel: "noopener noreferrer" }, t("Map"))),
    row("price", t("Price"), priceText(match) || t("Not specified"), t("Payment happens outside the app.")),
    match.status !== "cancelled" && row("users", t("Spots"), spotsText(match)));
}

function playersCard(current, match, requests) {
  const isMine = match.creatorUID === current.uid;
  const row = (uid, name, badge) => {
    const profile = uid === current.uid ? undefined : current.profiles.get(uid);
    const level = uid === current.uid ? levelOf(current.profile, match.sport)
      : profile ? levelOf(profile, match.sport) : uid === match.creatorUID ? match.creatorLevel : null;
    const request = requests?.find(({ applicantUID }) => applicantUID === uid);
    return h("div", { class: "list-item" },
      playerRow({ id: uid, name: uid === current.uid ? t("You") : name, profile, badge,
        look: uid === current.uid ? current.profile : undefined,
        detail: level && levelLabel(level, match.sport) }),
      isMine && request && isUpcoming(match) && match.startAt > Date.now() && h("button", {
        type: "button", class: "link", onclick: () => confirmDialog({
          title: t("Remove {name} from the match?", { name: request.applicantName }),
          body: h("p", {}, t("Their spot opens for other players. They cannot request to join this match again.")),
          label: t("Remove from match"), danger: true,
          action: () => backend.changeRequest(match, request, "declined"),
        }),
      }, t("Remove")));
  };
  return h("section", { class: "stack" },
    h("h2", {}, t("Players ({count}/{total})", { count: match.acceptedUIDs.length + 1, total: spotsFor(match.format) + 1 })),
    h("div", { class: "card list" }, row(match.creatorUID, match.creatorName, t("Host")),
      match.acceptedUIDs.map((uid) =>
        row(uid, requests?.find(({ applicantUID }) => applicantUID === uid)?.applicantName ?? t("Player")))));
}

const notice = (iconName, text, link) => h("section", { class: "card stack" },
  h("p", { class: "status" }, icon(iconName), text), link);
const profileLink = () => h("a", { class: "button secondary", href: "#/account" }, t("Open my profile"));

function joinSection(current, match, request) {
  if (request === undefined) return null;
  const me = publishedMe(current);
  const creator = current.profiles.get(match.creatorUID);
  const withdraw = () => backend.changeRequest(match, request, "withdrawn");
  const isTennis = match.sport === "Tennis";

  return {
    canRequest: () => actionButton(t("Request to join"), "button", async () => {
      await backend.applyToMatch(match, { uid: me.id, name: me.name, level: levelOf(me, match.sport) });
      toast(t("Request sent"));
      offerNotifications().catch(console.error);
    }, showProblem),
    needsProfile: () => notice("alert",
      t("Publish your profile to join matches. The host contacts you through it."), profileLink()),
    needsSport: () => notice("alert", t(isTennis ? "Add tennis to your profile to join this match."
      : "Add padel to your profile to join this match."), profileLink()),
    pending: () => h("section", { class: "card stack" },
      h("div", {}, h("p", { class: "status" }, icon("clock"), t("Request pending")),
        h("small", {}, t("The host will accept or decline it."))),
      actionButton(t("Withdraw request"), "button secondary", withdraw, showProblem)),
    accepted: () => h("section", { class: "card stack" },
      h("p", { class: "status" }, icon("check"), t("You're in!")),
      creator && [h("small", {}, t("Write to {name} to agree on the details.", { name: creator.name })),
        contactRows(creator)],
      h("button", {
        type: "button", class: "link danger", onclick: () => confirmDialog({
          title: t("Leave this match?"), body: h("p", {}, t("Your spot opens for other players.")),
          label: t("Leave match"), danger: true, action: withdraw,
        }),
      }, t("Leave match"))),
    declined: () => notice("close", t("The host declined your request.")),
    full: () => notice("alert", t("Match is full")),
    closed: () => notice("clock", t("This match has already started")),
    cancelled: () => notice("close", t("Match cancelled by host")),
  }[joinState(match, request, me)]();
}

// MARK: Requests for my match

function hostSections(current, match, requests) {
  if (match.status === "cancelled") return [notice("close", t("You cancelled this match"))];
  if (!requests) return [loading()];
  const canAnswer = match.startAt > Date.now();
  const applicants = rankApplicants(requests.filter(({ status, applicantUID }) =>
    status === "pending" && !(applicantUID in current.blocked)), match, current.profiles);

  return [
    match.status === "full" ? notice("check", t("Match is full · New requests are closed"))
      : h("section", { class: "stack" },
        h("div", {}, h("h2", {}, t("Requests ({count})", { count: applicants.length })),
          applicants.length > 1 && h("small", {}, t("Best fit first"))),
        applicants.length ? applicants.map((request) => applicantCard(current, match, request, canAnswer))
          : h("p", { class: "card muted" }, t("No requests yet. Players who want to join will appear here."))),
    canAnswer && h("button", {
      type: "button", class: "link danger", onclick: () => confirmDialog({
        title: t("Cancel this match?"), label: t("Cancel match"), dismiss: t("Keep match"), danger: true,
        body: h("p", {}, t("Players who requested to join will see that the match is cancelled.")),
        action: () => backend.cancelMatch(match),
      }),
    }, t("Cancel match")),
  ];
}

function applicantCard(current, match, request, canAnswer) {
  const profile = current.profiles.get(request.applicantUID);
  return h("div", { class: "card stack" },
    playerRow({
      id: request.applicantUID, name: request.applicantName, profile,
      detail: levelLabel(request.applicantLevel, match.sport),
    }),
    profile && reasonTags(fitReasons(profile, match)),
    canAnswer && h("div", { class: "pair" },
      h("button", {
        type: "button", class: "button secondary", onclick: () => confirmDialog({
          title: t("Decline {name}?", { name: request.applicantName }), label: t("Decline"), danger: true,
          body: h("p", {}, t("They cannot request to join this match again.")),
          action: () => backend.changeRequest(match, request, "declined"),
        }),
      }, t("Decline")),
      actionButton(t("Accept"), "button", () => backend.changeRequest(match, request, "accepted"), showProblem)));
}

// MARK: Create

export function createMatchScreen() {
  const current = app.session;
  const me = publishedMe(current);
  const back = { href: "#/matches" };
  if (!me) {
    return page(back, h("h1", {}, t("Create match")),
      notice("alert", t("Publish your profile to create matches. Players contact you through it."), profileLink()));
  }

  const sports = ["Tennis", "Padel"].filter((sport) => plays(me, sport));
  const startSport = sports.includes(filter.sport) ? filter.sport : sports[0];
  let draft = newDraft(startSport, levelOf(me, startSport));
  const box = errorBox();
  const form = h("div", { class: "stack" });

  const group = (label, control) => h("div", { class: "field" }, h("span", { class: "label" }, label), control);
  const choice = (key, options, style) => chips(options, (value) => draft[key] === value,
    (value) => { draft[key] = value; }, style);

  const levelMenus = () => {
    const scale = levelsFor(draft.sport);
    const options = scale.map((level) => [level, levelLabel(level, draft.sport)]);
    const container = h("div", { class: "two" });
    // Choosing one end moves the other, so the range is never upside down.
    const change = (key, level) => {
      draft[key] = level;
      if (scale.indexOf(draft.minLevel) > scale.indexOf(draft.maxLevel)) {
        draft[key === "minLevel" ? "maxLevel" : "minLevel"] = level;
      }
      update();
    };
    const update = () => container.replaceChildren(
      field(t("Lowest level"), select(options, draft.minLevel, (level) => change("minLevel", level))),
      field(t("Highest level"), select(options, draft.maxLevel, (level) => change("maxLevel", level))));
    update();
    return container;
  };

  const render = () => form.replaceChildren(...[
    sports.length > 1 && chips(sports.map((sport) => [sport, t(sport)]), (sport) => draft.sport === sport, (sport) => {
      if (sport === draft.sport) return;
      const { startAt, durationMinutes, pricePerPerson, court } = draft;
      const isOffered = courtsFor(sport, []).some(({ id }) => id === court?.id);
      draft = {
        ...newDraft(sport, levelOf(me, sport)), startAt, durationMinutes, pricePerPerson, court: isOffered ? court : null,
      };
      render();
    }, "segments single"),
    h("section", { class: "card" },
      formatsFor(draft.sport).length > 1 && group(t("Format"),
        choice("format", formatsFor(draft.sport).map((format) => [format, formatName(format)]), "chips")),
      startMenus(draft),
      group(t("Duration"), choice("durationMinutes",
        DURATIONS.map((minutes) => [minutes, t("{count} min", { count: minutes })]), "chips"))),
    h("section", { class: "card" }, field(t("Court"), select(
      [["", t("Choose a court")], ...courtsFor(draft.sport, me.preferredCourtIDs)
        .map((court) => [court.id, court.name, districtName(court.districtID)])],
      draft.court?.id ?? "",
      (id) => { draft.court = courtsFor(draft.sport, []).find((court) => court.id === id) ?? null; }, "", true))),
    h("section", { class: "card" }, levelMenus()),
    h("section", { class: "card" }, field(t("Price per person (optional)"),
      h("input", {
        type: "text", inputmode: "numeric", maxlength: 6, placeholder: "0 HUF", autocomplete: "off",
        value: draft.pricePerPerson || "",
        oninput: (event) => { draft.pricePerPerson = Number(event.target.value.replace(/\s/g, "") || 0); },
      }), t("Payment happens outside the app."))),
  ].filter(Boolean));
  render();

  return page(back, h("h1", {}, t("Create match")), form, box,
    actionButton(t("Publish"), "button", async () => {
      box.hidden = true;
      const problems = draftProblems(draft);
      if (problems.length) {
        showError(box, t("Check the match details and try again."), problems);
        return;
      }
      const id = await backend.createMatch(matchFrom(draft, me));
      if (app.session !== current) return;
      toast(t("Match published"));
      goInstead(`/match/${id}`);
      offerNotifications().catch(console.error);
    }, (error) => showError(box, errorText(error))));
}

// Day and start time, every 15 minutes from 6:00 to 22:45.
function startMenus(draft) {
  const start = new Date(draft.startAt);
  const change = (update) => {
    const date = new Date(draft.startAt);
    update(date);
    draft.startAt = date.getTime();
  };
  const days = Array.from({ length: MAX_DAYS_AHEAD }, (_, index) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() + index);
    return [day.getTime(), dayText(day.getTime())];
  });
  const times = Array.from({ length: 68 }, (_, index) => {
    const minutes = 6 * 60 + index * 15;
    return [minutes, timeText(new Date(2026, 0, 1, 0, minutes).getTime())];
  });
  return h("div", { class: "two" },
    field(t("Day"), select(days, new Date(draft.startAt).setHours(0, 0, 0, 0), (time) => change((date) => {
      const day = new Date(time);
      date.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
    }))),
    field(t("Start"), select(times, start.getHours() * 60 + start.getMinutes(), (minutes) =>
      change((date) => date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0)))));
}

// MARK: My matches

const seenKey = (uid) => `seenAcceptedMatches.${uid}`;
const newlyAccepted = (current, requested) => {
  const seen = JSON.parse(localStorage.getItem(seenKey(current.uid)) ?? "[]");
  return requested.filter(({ match, request }) =>
    request.status === "accepted" && isUpcoming(match) && !seen.includes(match.id));
};

// Requests to a full match cannot be answered until a spot opens.
const openRequests = (mine, match) => isOpen(match) ? mine.pending[match.id] ?? 0 : 0;

// Also for the number on the navigation: requests to answer and matches
// I was accepted to and have not seen yet.
async function loadMyMatches(current) {
  const mine = await backend.loadMyMatches(current.uid);
  if (app.session !== current) return;
  current.myMatches = mine;
  current.badges.matches = mine.created.reduce((sum, match) => sum + openRequests(mine, match), 0)
    + newlyAccepted(current, mine.requested).length;
  updateBadges();
}

export const refreshMyMatches = (current) => loadMyMatches(current).catch(console.error);

export function myMatchesScreen(startsWithRequested) {
  const current = app.session;
  let tab = startsWithRequested ? "requested" : "created";
  const content = h("div", { class: "stack" });

  const show = () => {
    const isCreated = tab === "created";
    const items = isCreated ? current.myMatches.created : current.myMatches.requested;
    if (!items.length) {
      content.replaceChildren(isCreated
        ? emptyState("calendar", t("No matches created"), t("Create one and players will find it."),
          h("a", { class: "button", href: "#/matches/new" }, t("Create match")))
        : emptyState("calendar", t("No requests sent"), t("Matches you request to join will appear here."),
          h("a", { class: "button", href: "#/matches" }, t("Find a match"))));
      return;
    }
    const { upcoming, past } = splitMatches(items, isCreated ? undefined : ({ match }) => match);
    const card = (item) => isCreated
      ? myMatchCard(item, createdBadge(item), openRequests(current.myMatches, item))
      : myMatchCard(item.match, requestedBadge(item), 0);
    content.replaceChildren(...[["Upcoming", upcoming], ["Past", past]].filter(([, list]) => list.length)
      .map(([title, list]) => h("section", { class: "stack" }, h("h2", {}, t(title)), list.map(card))));
    if (!isCreated) markSeen();
    fadeIn(content);
  };

  const markSeen = () => {
    const isNew = newlyAccepted(current, current.myMatches.requested).length;
    const accepted = current.myMatches.requested.filter(({ request }) => request.status === "accepted");
    localStorage.setItem(seenKey(current.uid), JSON.stringify(accepted.map(({ match }) => match.id)));
    current.badges.matches = Math.max((current.badges.matches ?? 0) - isNew, 0);
    updateBadges();
  };

  const load = async () => {
    content.replaceChildren(...skeletonCards(3));
    try {
      await loadMyMatches(current);
      if (app.session === current) show();
    } catch (error) {
      if (app.session !== current) return;
      content.replaceChildren(loadError(t("Unable to load matches"), errorText(error), load));
    }
  };
  load();

  return page({ href: "#/matches" }, h("h1", {}, t("My matches")),
    chips([["created", t("Created")], ["requested", t("Requested")]], (key) => tab === key, (key) => {
      if (tab === key) return;
      tab = key;
      if (current.myMatches) show();
    }, "segments single"), content);
}

function myMatchCard(match, badge, pending) {
  const isNegative = ["Cancelled", "Declined"].includes(badge);
  return h("a", { class: "card player", href: `#/match/${match.id}` },
    h("h2", {}, schedule(match)),
    h("p", {}, icon("pin"), placeText(match)),
    h("p", {}, icon(match.sport === "Tennis" ? "racket" : "ball"), `${formatName(match.format)} · ${levelRange(match)}`),
    h("div", { class: "chips" }, h("span", { class: isNegative ? "tag negative" : "tag" }, t(badge)),
      pending > 0 && h("span", { class: "tag strong" },
        t(pending === 1 ? "1 new request" : "{count} new requests", { count: pending }))));
}
