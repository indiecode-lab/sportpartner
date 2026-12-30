// Shows notifications from functions/ while the site is closed. Texts are
// keys of the app's Localizable.xcstrings; keep them in sync with
// functions/notifications.js.
const HU = {
  "New match request": "Új jelentkezés a meccsre",
  "%@ wants to join your match.": "%@ csatlakozna a meccsedhez.",
  "You're in!": "Benne vagy!",
  "%@ accepted your request to join.": "%@ elfogadta a jelentkezésedet.",
  "Match request declined": "Jelentkezés elutasítva",
  "%@ declined your request to join.": "%@ elutasította a jelentkezésedet.",
  "Match cancelled": "Elmarad a meccs",
  "%@ cancelled the match.": "%@ lemondta a meccset.",
  "New friend request": "Új barátkérés",
  "%@ wants to add you as a friend": "%@ barátnak szeretne jelölni",
  "New friend": "Új barát",
  "%@ accepted your friend request.": "%@ elfogadta a barátkérésedet.",
};
const RU = {
  "New match request": "Новая заявка на матч",
  "%@ wants to join your match.": "%@ хочет присоединиться к вашему матчу.",
  "You're in!": "Вы в игре!",
  "%@ accepted your request to join.": "Ваша заявка принята. Организатор: %@.",
  "Match request declined": "Заявка на матч отклонена",
  "%@ declined your request to join.": "Организатор: %@.",
  "Match cancelled": "Матч отменён",
  "%@ cancelled the match.": "Организатор: %@.",
  "New friend request": "Новый запрос в друзья",
  "%@ wants to add you as a friend": "%@ хочет добавить вас в друзья",
  "New friend": "Новый друг",
  "%@ accepted your friend request.": "%@ теперь у вас в друзьях.",
};
const UK = {
  "New match request": "Нова заявка на матч",
  "%@ wants to join your match.": "%@ хоче приєднатися до вашого матчу.",
  "You're in!": "Ви в грі!",
  "%@ accepted your request to join.": "Вашу заявку прийнято. Організатор: %@.",
  "Match request declined": "Заявку на матч відхилено",
  "%@ declined your request to join.": "Організатор: %@.",
  "Match cancelled": "Матч скасовано",
  "%@ cancelled the match.": "Організатор: %@.",
  "New friend request": "Новий запит у друзі",
  "%@ wants to add you as a friend": "%@ хоче додати вас у друзі",
  "New friend": "Новий друг",
  "%@ accepted your friend request.": "%@ тепер у вас у друзях.",
};
const SCREENS = {
  createdMatches: "#/my-matches",
  requestedMatches: "#/my-matches/requested",
  friends: "#/friends",
};
const texts = { hu: HU, ru: RU, uk: UK }[new URL(self.location.href).searchParams.get("lang")] ?? {};
const text = (key = "") => texts[key] ?? key;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const data = event.data?.json().data ?? {};
  const body = text(data.bodyKey).replace("%@", () => data.bodyArg ?? "");
  event.waitUntil(self.registration.showNotification(text(data.titleKey) || "HitUp", {
    body: [data.subtitle, body].filter(Boolean).join("\n"),
    icon: "img/icon.png",
    tag: data.tag,
    data: { hash: SCREENS[data.screen] ?? "#/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.hash, self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: "window" }).then(async (windows) => {
    if (!windows.length) return self.clients.openWindow(url);
    await windows[0].focus();
    return windows[0].navigate(url);
  }));
});
