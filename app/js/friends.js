// Friends: the list and the button on a player's page. Relations are the
// same as FriendRelation in the app.
import { t } from "./i18n.js";
import { districtSummary } from "./model.js";
import { h, icon, actionButton, confirmDialog, emptyState, errorText, skeletonCards, toast } from "./ui.js";
import { app, backend, getProfiles, onLeave } from "./state.js";
import { loadError, page, playerRow, updateBadges } from "./layout.js";
import { offerNotifications } from "./push.js";

// MARK: Live list of the session

export function watchFriends(current) {
  current.friendListeners = new Set();
  const update = () => {
    current.badges.friends = current.friendships
      ? entries(current).filter(({ relation }) => relation === "received").length : 0;
    updateBadges();
    current.friendListeners.forEach((listener) => listener());
  };
  current.stopFriends?.();
  current.stopFriends = backend.watchFriendships(current.uid, (friendships) => {
    if (app.session !== current) return;
    current.friendships = friendships;
    current.friendsError = null;
    update();
  }, (error) => {
    if (app.session !== current) return;
    current.friendsError = errorText(error);
    update();
  });
}

function relationOf(friendship, uid) {
  if (!friendship) return "none";
  const isMine = friendship.requesterUID === uid;
  if (friendship.status === "accepted") return "friends";
  if (friendship.status === "pending") return isMine ? "sent" : "received";
  // Declined is final for its sender; the other player may still ask.
  return isMine ? "declined" : "none";
}

// Players I blocked are left out everywhere.
function entries(current) {
  return current.friendships.map((friendship) => {
    const id = friendship.uids.find((uid) => uid !== current.uid);
    return { id, name: friendship.names[id] ?? "", relation: relationOf(friendship, current.uid) };
  }).filter(({ id }) => !(id in current.blocked)).sort((a, b) => a.name.localeCompare(b.name));
}

function listen(current, listener) {
  current.friendListeners.add(listener);
  onLeave(() => current.friendListeners.delete(listener));
}

const showProblem = (error) => toast(errorText(error));

const answerButtons = (current, { id, name }) => h("div", { class: "pair" },
  h("button", {
    type: "button", class: "button secondary",
    onclick: () => confirmDialog({
      title: t("Decline {name}?", { name }), label: t("Decline"), danger: true,
      body: h("p", {}, t("They cannot send you another friend request. You can still add them yourself.")),
      action: () => backend.answerFriendRequest(current.uid, id, "declined"),
    }),
  }, t("Decline")),
  actionButton(t("Accept"), "button", () => backend.answerFriendRequest(current.uid, id, "accepted"), showProblem));

const cancelRequest = (current, id) => confirmDialog({
  title: t("Cancel friend request?"), label: t("Cancel request"), dismiss: t("Keep request"), danger: true,
  body: h("p", {}, t("You can send a new one later.")),
  action: () => backend.removeFriendship(current.uid, id),
});

const removeFriend = (current, { id, name }) => confirmDialog({
  title: t("Remove {name} from friends?", { name }), label: t("Remove friend"), danger: true,
  body: h("p", {}, t("They will not be notified.")),
  action: () => backend.removeFriendship(current.uid, id),
});

// MARK: On a player's page

export function friendSection(current, player) {
  const container = h("div", { class: "friend-section" });
  const render = () => {
    if (!current.friendships) return;
    const friendship = current.friendships.find(({ uids }) => uids.includes(player.id));
    container.replaceChildren({
      none: () => actionButton([icon("addFriend"), t("Add friend")], "button secondary", async () => {
        await backend.sendFriendRequest(current.uid, player.id);
        toast(t("Request sent"));
        offerNotifications().catch(console.error);
      }, showProblem),
      sent: () => h("button", {
        type: "button", class: "button secondary", onclick: () => cancelRequest(current, player.id),
      }, icon("clock"), t("Request sent")),
      received: () => h("section", { class: "card stack" },
        h("p", {}, t("{name} wants to add you as a friend", { name: player.name })),
        answerButtons(current, player)),
      friends: () => h("p", { class: "status" }, icon("check"), t("Friends")),
      declined: () => h("p", { class: "status muted" }, t("Request declined")),
    }[relationOf(friendship, current.uid)]());
  };
  listen(current, render);
  render();
  return container;
}

// MARK: Screen

export function friendsScreen() {
  const current = app.session;
  const content = h("div", { class: "stack" }, skeletonCards(3));

  const show = () => {
    const all = entries(current);
    const section = (relation, title, action) => {
      const items = all.filter((entry) => entry.relation === relation);
      return items.length > 0 && h("section", { class: "stack" }, h("h2", {}, title),
        h("div", { class: "card list" }, items.map((entry) => {
          const profile = current.profiles.get(entry.id);
          return h("div", { class: relation === "received" ? "list-item stack" : "list-item" },
            playerRow({
              ...entry, profile, detail: profile ? districtSummary(profile, 3) : t("Profile is hidden"),
            }), action(entry));
        })));
    };
    const sections = [
      section("received", t("Requests"), (entry) => answerButtons(current, entry)),
      section("friends", t("My friends"), (entry) => h("button", {
        type: "button", class: "link", onclick: () => removeFriend(current, entry),
      }, t("Remove"))),
      section("sent", t("Sent"), (entry) => h("button", {
        type: "button", class: "link", onclick: () => cancelRequest(current, entry.id),
      }, t("Cancel"))),
    ].filter(Boolean);
    content.replaceChildren(...(sections.length ? sections : [emptyState("friends", t("No friends yet"),
      t("Add players you enjoy playing with to find them quickly."),
      h("a", { class: "button", href: "#/" }, t("Find players")))]));
  };

  const render = async () => {
    if (current.friendsError) {
      content.replaceChildren(loadError(t("Unable to load friends"), current.friendsError, () => {
        const { friendListeners } = current;
        watchFriends(current);
        current.friendListeners = friendListeners;
      }));
      return;
    }
    if (!current.friendships) return;
    try {
      await getProfiles(current, entries(current).filter(({ relation }) =>
        !["none", "declined"].includes(relation)).map(({ id }) => id));
    } catch (error) {
      // The list still works with the stored names.
      console.error(error);
    }
    if (app.session === current && content.isConnected !== false) show();
  };
  listen(current, render);
  render();
  return page(null, h("div", { class: "column stack" }, h("h1", {}, t("Friends")), content));
}
