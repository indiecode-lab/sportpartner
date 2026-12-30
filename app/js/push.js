// Notifications in this browser: the switch in My profile and the offer
// after the first request or match, when it is clear what they are for.
import { t } from "./i18n.js";
import { h, confirmDialog, errorText, showError, toast } from "./ui.js";
import { app, backend } from "./state.js";

const ON_KEY = "notifications";
const OFFERED_KEY = "notificationsOffered";

const isOn = () => localStorage.getItem(ON_KEY) === "on" && globalThis.Notification?.permission === "granted";

async function turnOn() {
  if (await Notification.requestPermission() !== "granted") {
    throw Object.assign(new Error("blocked"), { code: "app/notifications-blocked" });
  }
  await backend.registerDevice();
  localStorage.setItem(ON_KEY, "on");
}

async function turnOff() {
  localStorage.setItem(ON_KEY, "off");
  await backend.removeDevice();
}

// After sign-in: this browser belongs to the current account now.
export async function restoreDevice() {
  if (!isOn()) return;
  try {
    if (await backend.pushSupported()) await backend.registerDevice();
  } catch (error) {
    console.error(error);
  }
}

export const updateDeviceLanguage = () => { if (app.session) restoreDevice(); };

export async function offerNotifications() {
  if (localStorage.getItem(OFFERED_KEY) || globalThis.Notification?.permission !== "default") return;
  if (!await backend.pushSupported()) return;
  localStorage.setItem(OFFERED_KEY, "yes");
  const accepted = await confirmDialog({
    title: t("Turn on notifications?"),
    body: h("p", {}, t("We'll tell you about match and friend requests and their answers.")),
    label: t("Turn on"), dismiss: t("Not now"), action: turnOn,
  });
  if (accepted) toast(t("Notifications are on"));
}

// Hidden in browsers that cannot show notifications.
export function pushRow(box) {
  const toggle = h("input", {
    type: "checkbox", role: "switch", checked: isOn(), "aria-label": t("Notifications"),
    onchange: async () => {
      box.hidden = true;
      toggle.disabled = true;
      try {
        await (toggle.checked ? turnOn() : turnOff());
      } catch (error) {
        showError(box, errorText(error));
      }
      toggle.checked = isOn();
      toggle.disabled = false;
    },
  });
  const row = h("label", { hidden: true }, h("span", { class: "row-text" },
    h("span", {}, t("Notifications")), h("small", {}, t("Match and friend requests"))), toggle);
  backend.pushSupported().then((supported) => { row.hidden = !supported; }, console.error);
  return row;
}
