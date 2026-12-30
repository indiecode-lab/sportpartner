// My profile: editing, publishing, notifications and the account.
import { t } from "./i18n.js";
import { siteURL } from "./config.js";
import {
  discoverProfile, districtSummary, encodeProfile, levelLabel, levelOf, missingRequirements, plays, sharedFields,
} from "./model.js";
import {
  h, icon, avatar, field, actionButton, errorBox, showError, errorText, emptyState, confirmDialog, toast,
} from "./ui.js";
import { app, backend, goInstead } from "./state.js";
import { page } from "./layout.js";
import { editForm } from "./edit.js";
import { refreshMyMatches } from "./matches.js";
import { pushRow } from "./push.js";
import { languageMenu } from "./sign-in.js";

// MARK: Edit profile

export function editScreen() {
  const current = app.session;
  return page({ href: "#/account" }, h("h1", {}, t("Edit profile")),
    editForm(current.profile, async (draft, visible) => {
      const problem = await saveProfile(current, draft, visible);
      if (problem) return problem.title ? problem : null;
      if (app.session === current) goInstead(visible ? "/" : "/account");
      return null;
    }));
}

// Saves the profile and publishes or hides it. Returns { title, items }
// when something is missing, {} when the player changed their mind.
async function saveProfile(current, draft, visible) {
  const profile = { ...draft, isDiscoverable: visible };
  const items = missingRequirements(profile);
  if (visible && items.length) return { title: t("To be visible to players, add or correct:"), items };
  if (profile.isCoachVisible) {
    // The sports of a coach are part of the coach page.
    const coachItems = missingRequirements({ ...profile, playsTennis: true });
    if (coachItems.length) {
      return { title: t("Your coach page is visible, so it must stay complete:"), items: coachItems };
    }
  }

  const write = async () => {
    const hides = current.profile.isDiscoverable && !visible;
    await backend.saveProfile(current.uid, {
      profile: encodeProfile(profile),
      player: visible ? discoverProfile(profile, current.uid) : null,
      coach: profile.isCoachVisible
        ? { ...sharedFields(profile), ...(profile.facebook.trim() && { facebook: profile.facebook.trim() }) }
        : null,
      cancelledMatchIDs: hides ? await backend.upcomingMatchIDs(current.uid) : [],
    });
  };

  if (current.profile.isDiscoverable && !visible) {
    const count = (await backend.upcomingMatchIDs(current.uid)).length;
    const hidden = await confirmDialog({
      title: t("Hide your profile?"), label: t("Hide profile"), action: write,
      body: [h("p", {}, t("Your contacts will no longer be visible.")),
        count > 0 && h("p", {}, t("Your upcoming matches ({count}) will be cancelled.", { count }))].filter(Boolean),
    });
    if (!hidden) return {};
    if (count && app.session === current) refreshMyMatches(current);
  } else {
    await write();
  }

  if (app.session !== current) return null;
  const wasVisible = current.profile.isDiscoverable;
  current.profile = profile;
  current.isNew = false;
  toast(t(visible === wasVisible ? "Profile saved" : visible ? "Profile published" : "Profile is hidden"));
  return null;
}

// MARK: Account

export function accountScreen() {
  const current = app.session;
  const { profile } = current;
  const box = errorBox();
  const sports = ["Tennis", "Padel"].filter((sport) => plays(profile, sport))
    .map((sport) => `${t(sport)} ${levelLabel(levelOf(profile, sport), sport)}`).join(", ");

  const toggle = h("input", {
    type: "checkbox", role: "switch", checked: profile.isDiscoverable,
    "aria-label": t("Visible to players"),
    onchange: async () => {
      box.hidden = true;
      toggle.disabled = true;
      try {
        const visible = toggle.checked;
        const items = visible ? missingRequirements(profile) : [];
        if (items.length) {
          showError(box, t("To be visible to players, add or correct:"), items);
        } else if (!visible) {
          const problem = await saveProfile(current, profile, false);
          if (problem?.title) showError(box, problem.title, problem.items);
        } else {
          let problem = null;
          await confirmDialog({
            title: t("Publish your profile?"), label: t("Publish profile"),
            body: [h("p", {}, t("Signed-in players can see your profile and contacts.")),
              h("p", {}, t("By publishing, you agree to the Community Guidelines. You can hide your profile at any time."))],
            action: async () => { problem = await saveProfile(current, profile, true); },
          });
          if (problem?.title) showError(box, problem.title, problem.items);
        }
      } catch (error) {
        showError(box, errorText(error));
      }
      if (app.session !== current) return;
      toggle.disabled = false;
      toggle.checked = current.profile.isDiscoverable;
      description.textContent = visibilityText();
    },
  });
  const visibilityText = () => t(current.profile.isDiscoverable
    ? "Signed-in players can see your profile and contacts."
    : "Nobody can find you while your profile is hidden.");
  const description = h("small", {}, visibilityText());

  const settingsBox = errorBox();

  return page(null, h("div", { class: "column stack" }, h("h1", {}, t("My profile")),
    h("section", { class: "card stack" }, h("div", { class: "player-head" }, avatar(profile),
      h("div", {}, h("h2", {}, profile.name || t("Your first name")),
        h("p", {}, [sports, districtSummary(profile, 3)].filter(Boolean).join(" · ")),
        h("small", {}, current.user.email))),
      h("a", { class: "button secondary", href: "#/edit" }, icon("edit"), t("Edit profile")),
      h("a", { class: "link", href: `#/player/${current.uid}`, hidden: !profile.name }, t("How players see me"))),
    h("section", { class: "card" },
      h("label", { class: "switch-row" }, h("span", {}, h("strong", {}, t("Visible to players")), description), toggle),
      box),
    group(t("Matches & friends"), h("nav", { class: "card rows" },
      h("a", { href: "#/my-matches" }, t("My matches"), icon("chevron")),
      h("button", { type: "button", onclick: invite }, t("Invite a friend"), icon("share")))),
    group(t("Settings"), settingsBox, h("section", { class: "card rows" },
      h("div", {}, t("Language"), languageMenu()),
      pushRow(settingsBox),
      h("a", { href: "#/blocked" }, t("Blocked players"),
        h("span", { class: "count" }, String(Object.keys(current.blocked).length)), icon("chevron")))),
    group(t("Account"), h("section", { class: "card stack" },
      actionButton(t("Sign out"), "button secondary", backend.signOut, (error) => toast(errorText(error))),
      h("button", { type: "button", class: "link danger", onclick: deleteAccount }, t("Delete account"))))));
}

const group = (title, ...content) => h("div", { class: "group" }, h("h2", {}, title), content);

async function deleteAccount() {
  const usesPassword = backend.usesPassword();
  const password = h("input", { type: "password", autocomplete: "current-password" });
  const deleted = await confirmDialog({
    title: t("Delete your account?"), label: t("Delete account"), danger: true,
    body: [
      h("p", {}, t("This permanently deletes your profile, matches and friends. The same account is used in the iPhone app.")),
      usesPassword ? field(t("Enter your password to confirm."), password)
        : h("p", {}, t("To confirm, sign in with Google again.")),
    ],
    action: () => backend.deleteAccount(password.value),
  });
  if (deleted) toast(t("Account deleted"));
}

export function blockedScreen() {
  const current = app.session;
  const names = Object.entries(current.blocked).sort(([, a], [, b]) => a.localeCompare(b));
  return page({ href: "#/account" }, h("h1", {}, t("Blocked players")),
    names.length
      ? h("section", { class: "card rows" }, names.map(([uid, name]) => h("div", {}, name,
        actionButton(t("Unblock"), "link", async () => {
          await backend.unblock(current.uid, uid);
          if (app.session !== current) return;
          delete current.blocked[uid];
          app.render();
        }, (error) => toast(errorText(error))))))
      : emptyState("users", t("No blocked players"), t("Players you block will appear here.")));
}

async function invite() {
  const text = t("Looking for a tennis or padel partner in Budapest? Join me on HitUp.");
  try {
    if (navigator.share) {
      await navigator.share({ title: "HitUp", text, url: siteURL });
    } else {
      await navigator.clipboard.writeText(`${text} ${siteURL}`);
      toast(t("Link copied"));
    }
  } catch (error) {
    if (error.name !== "AbortError") toast(errorText(error));
  }
}
