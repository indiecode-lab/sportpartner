// Shared state and navigation of all screens.
const isDemo = location.hostname === "localhost" && new URLSearchParams(location.search).has("demo");
export const backend = await import(isDemo ? "./demo.js" : "./firebase.js");

// session: everything of the signed-in account, replaced as a whole on
// sign-in and sign-out, so late results of a previous account are dropped.
// render: draws the current screen; set by app.js.
export const app = { session: null, render: () => {} };

// Players and Matches share the filters; court and gender are for Players.
export const filter = { sport: "Tennis", level: "", district: 0, court: "", gender: "" };

// MARK: Navigation (hash routes, so it works on any static host)

const trail = [location.hash];

window.addEventListener("hashchange", () => {
  if (trail.length > 1 && trail.at(-2) === location.hash) trail.pop();
  else trail.push(location.hash);
  // A question belongs to the screen it was asked on, unless its action
  // is already running.
  document.querySelectorAll("dialog[open]:not(:has(.button:disabled))").forEach((dialog) => dialog.close());
  app.render();
});

export const go = (path) => { location.hash = path; };

// Without a way back to the current screen, e.g. a sent form.
export function goInstead(path) {
  if (location.hash === `#${path}`) return app.render();
  trail.pop();
  return location.replace(`#${path}`);
}

// Clicks on "Back" return to the previous screen when there is one.
export function goBack(event) {
  if (trail.length < 2) return;
  event.preventDefault();
  history.back();
}

// Listeners of the current screen, removed when it is left.
const cleanups = [];
export const onLeave = (cleanup) => cleanups.push(cleanup);
export const leaveScreen = () => cleanups.splice(0).forEach((cleanup) => cleanup());

// MARK: Profiles

const PROFILE_AGE = 60_000;

// Remembers what was just loaded and forgets those that are hidden now:
// their contacts must not stay visible.
export function rememberProfiles(current, uids, players) {
  for (const uid of uids) {
    current.profiles.delete(uid);
    current.profilesAt.set(uid, Date.now());
  }
  for (const player of players) current.profiles.set(player.id, player);
}

// Published profiles by id; hidden players are missing in the result.
export async function getProfiles(current, uids) {
  const stale = [...new Set(uids)].filter((uid) =>
    !(Date.now() - current.profilesAt.get(uid) < PROFILE_AGE));
  if (stale.length) rememberProfiles(current, stale, await backend.loadProfiles(stale));
  return current.profiles;
}
