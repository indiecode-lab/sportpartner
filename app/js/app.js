// Start: the session of the signed-in account and the routes.
import { t } from "./i18n.js";
import { readProfile, suggestedName } from "./model.js";
import { errorText, reducedMotion } from "./ui.js";
import { app, backend, go, leaveScreen } from "./state.js";
import { loadError, loading, page, updateBadges } from "./layout.js";
import { signInScreen } from "./sign-in.js";
import { playerScreen, playersScreen } from "./players.js";
import {
  createMatchScreen, matchScreen, matchesScreen, myMatchesScreen, refreshMyMatches,
} from "./matches.js";
import { friendsScreen, watchFriends } from "./friends.js";
import { accountScreen, blockedScreen, editScreen } from "./account.js";
import { restoreDevice } from "./push.js";

const root = document.querySelector("#app");

// MARK: Routes

function screen() {
  const { session } = app;
  if (!session) return signInScreen();
  if (session.error) {
    return page(null, loadError(t("Unable to load profile"), session.error, () => loadSession(session)));
  }
  if (!session.ready) return [loading()];

  const [, name, id = ""] = location.hash.split("/");
  switch (name) {
    case "player": return playerScreen(decodeURIComponent(id));
    case "matches": return id === "new" ? createMatchScreen() : matchesScreen();
    case "match": return matchScreen(decodeURIComponent(id));
    case "my-matches": return myMatchesScreen(id === "requested");
    case "friends": return friendsScreen();
    case "account": return accountScreen();
    case "edit": return editScreen();
    case "blocked": return blockedScreen();
    default: return playersScreen();
  }
}

// Screens cross-fade where the browser supports view transitions.
app.render = () => {
  const show = () => {
    leaveScreen();
    window.scrollTo(0, 0);
    root.replaceChildren(...screen());
    updateBadges();
  };
  if (!root.hasChildNodes() || reducedMotion.matches || !document.startViewTransition) {
    show();
    return;
  }
  // "ready" rejects when a newer transition replaces this one.
  document.startViewTransition(show).ready.catch(() => {});
};

// MARK: Session

backend.onUser(async (user) => {
  if (!user) {
    app.session?.stopFriends?.();
    app.session = null;
    history.replaceState(null, "", location.pathname + location.search);
    app.render();
    return;
  }
  if (app.session?.uid === user.uid) return;
  app.session?.stopFriends?.();
  app.session = {
    uid: user.uid, user, ready: false, error: null, isNew: false, profile: null, blocked: {},
    profiles: new Map(), profilesAt: new Map(), players: null, playersAt: 0, friendships: null, myMatches: null, badges: {},
  };
  await loadSession(app.session);
});

async function loadSession(current) {
  current.error = null;
  app.render();
  try {
    const [data, blocked] = await Promise.all([
      backend.loadProfile(current.uid), backend.loadBlocked(current.uid),
    ]);
    if (app.session !== current) return;
    current.isNew = !data;
    current.profile = readProfile(data);
    current.profile.name ||= suggestedName(current.user.displayName);
    current.blocked = blocked;
    current.ready = true;
  } catch (error) {
    if (app.session !== current) return;
    current.error = errorText(error);
    app.render();
    return;
  }
  watchFriends(current);
  refreshMyMatches(current);
  restoreDevice();
  if (current.isNew && location.hash !== "#/edit") go("/edit");
  else app.render();
}
