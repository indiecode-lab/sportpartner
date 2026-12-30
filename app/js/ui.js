// Small DOM helpers and shared components. Text always goes through text
// nodes, never innerHTML: names and courts come from other players.
import { t } from "./i18n.js";
import { AVATAR_COLORS, AVATAR_ICONS, fold, initials } from "./model.js";

export function h(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
    else if (name === "value" || name === "checked") element[name] = value;
    else element.setAttribute(name, value === true ? "" : value);
  }
  element.append(...children.flat(Infinity).filter((child) =>
    child !== null && child !== undefined && child !== false && child !== ""));
  return element;
}

// Lucide icons (lucide.dev), ISC License, Copyright (c) Lucide Contributors.
const ICONS = {
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  user: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  external: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
  message: '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
  send: '<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/><path d="M20.7 3.3 9.34 14.66"/>',
  camera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  noResults: '<path d="m13.5 8.5-5 5"/><path d="m8.5 8.5 5 5"/><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  court: '<path d="m12 8 6-3-6-3v10"/><path d="m8 11.99-5.5 3.14a1 1 0 0 0 0 1.74l8.5 4.86a2 2 0 0 0 2 0l8.5-4.86a1 1 0 0 0 0-1.74L16 12"/><path d="m6.49 12.85 11.02 6.3"/><path d="M17.51 12.85 6.5 19.15"/>',
  users: '<path d="M14 22v-1a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v1"/><path d="M22 16v-1a3 3 0 0 0-3-3h-4"/><circle cx="16" cy="5" r="3"/><circle cx="8" cy="11" r="3"/>',
  calendar: '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/>',
  price: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  friends: '<path d="m16 11 2 2 4-4"/><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
  addFriend: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
  edit: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  bolt: '<path d="M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z"/>',
  flame: '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
  leaf: '<path d="M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20"/><path d="M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  moon: '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
  mountains: '<path d="M9.895 2.553a1 1 0 0 0-1.777-.021l-.061.135-6 17A1 1 0 0 0 3 21h18a1 1 0 0 0 .942-1.336l-5-14a1 1 0 0 0-1.717-.296l-1.208 1.993a1 1 0 0 1-1.752-.067z"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>',
  crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
  cat: '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7s4.72.23 6.5 2.23A9 9 0 0 1 12 5"/><path d="M8 14v.5"/><path d="M16 14v.5"/><path d="M11.25 16.25h1.5L12 17z"/>',
  dog: '<path d="M11.25 16.25h1.5L12 17z"/><path d="M16 14v.5"/><path d="M4.42 11.247A13.2 13.2 0 0 0 4 14.556C4 18.728 7.582 21 12 21s8-2.272 8-6.444a11.7 11.7 0 0 0-.493-3.309"/><path d="M8 14v.5"/><path d="M8.5 8.5c-.384 1.05-1.083 2.028-2.344 2.5-1.931.722-3.576-.297-3.656-1-.113-.994 1.177-6.53 4-7 1.923-.321 3.651.845 3.651 2.235A7.5 7.5 0 0 1 14 5.277c0-1.39 1.844-2.598 3.767-2.277 2.823.47 4.113 6.006 4 7-.08.703-1.725 1.722-3.656 1-1.261-.472-1.855-1.45-2.239-2.5"/>',
  bird: '<path d="M16 7h.01"/><path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/><path d="m20 7 2 .5-2 .5"/><path d="M10 18v3"/><path d="M14 17.75V21"/><path d="M7 18a6 6 0 0 0 3.84-10.61"/>',
  hare: '<path d="M13 16a3 3 0 0 1 2.24 5"/><path d="M18 12h.01"/><path d="M18 21h-8a4 4 0 0 1-4-4 7 7 0 0 1 7-7h.2L9.6 6.4a1 1 0 1 1 2.8-2.8L15.8 7h.2c3.3 0 6 2.7 6 6v1a2 2 0 0 1-2 2h-1a3 3 0 0 0-3 3"/><path d="M20 8.54V4a2 2 0 1 0-4 0v3"/><path d="M7.612 12.524a3 3 0 1 0-1.6 4.3"/>',
  tortoise: '<path d="m12 10 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a8 8 0 1 0-16 0v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3l2-4z"/><path d="M4.82 7.9 8 10"/><path d="M15.18 7.9 12 10"/><path d="M16.93 10H20a2 2 0 0 1 0 4H2"/>',
  fish: '<path d="M6.5 12c.94-3.46 4.94-6 8.5-6s6.06 2.54 7 6c-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6"/><path d="M18 12v.5"/><path d="M16 17.93a9.77 9.77 0 0 1 0-11.86"/><path d="M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33"/><path d="M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4"/><path d="m16.01 17.93-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98"/>',
  // Own drawings: Lucide has no racket or tennis ball.
  racket: '<ellipse cx="14.5" cy="8.5" rx="5" ry="6.8" transform="rotate(45 14.5 8.5)"/><path d="m10 14-7 7"/><path d="m11.5 6.5 6 6"/><path d="m17.5 5.5-6.5 6.5"/>',
  ball: '<circle cx="12" cy="12" r="10"/><path d="M5 5a9.9 9.9 0 0 1 0 14"/><path d="M19 5a9.9 9.9 0 0 0 0 14"/>',
  alert: '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
};

export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = ICONS[name];
  return svg;
}

// Initials or the chosen icon, like InitialsAvatar in the app.
export function avatar({ name, avatarIcon, avatarColor }, size = "") {
  const color = AVATAR_COLORS.includes(avatarColor) ? avatarColor : "standard";
  return h("span", { class: `avatar ${color} ${size}`, "aria-hidden": "true" },
    AVATAR_ICONS.includes(avatarIcon) ? icon(avatarIcon) : initials(name));
}

let fieldCount = 0;

// A menu is named by its label and current value; other controls sit
// inside a real label.
export function field(label, control, hint) {
  const text = h("span", { class: "label" }, label);
  if (!control.classList.contains("select")) {
    return h("label", { class: "field" }, text, control, hint && h("small", {}, hint));
  }
  const button = control.querySelector(".select-button");
  fieldCount += 1;
  text.id = `label-${fieldCount}`;
  button.id = `menu-${fieldCount}`;
  button.setAttribute("aria-labelledby", `${text.id} ${button.id}`);
  return h("div", { class: "field" }, text, control, hint && h("small", {}, hint));
}

const isPhone = matchMedia("(max-width: 599px)");

// A menu in the site's own style: under the button on wide screens, a
// bottom sheet on phones (see styles.css). label names it for screen
// readers when there is no visible field label. An option is [key, title]
// or [key, title, detail]; long lists can be searched.
export function select(options, value, onChange, label = "", isSearchable = false) {
  let selected = String(value);
  const text = h("span");
  const button = h("button", {
    type: "button", class: "select-button", "aria-haspopup": "listbox", "aria-expanded": "false",
    onkeydown: (event) => {
      if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
      event.preventDefault();
      menu.showPopover();
    },
  }, text, icon("down"));
  const items = options.map(([key, title, detail]) => h("button", {
    type: "button", role: "option", tabindex: -1,
    onclick: () => {
      const changed = String(key) !== selected;
      selected = String(key);
      update();
      menu.hidePopover();
      if (changed) onChange(key);
    },
  }, h("span", {}, title, detail && h("small", {}, detail)), icon("check")));
  const nothing = h("p", { class: "menu-empty", hidden: true }, t("Nothing found"));
  // A short list is quicker to look through.
  const search = isSearchable && options.length > 8 && h("input", {
    type: "search", class: "menu-search", placeholder: t("Search"), "aria-label": t("Search"), autocomplete: "off",
    oninput: () => {
      const query = fold(search.value.trim());
      items.forEach((item) => { item.hidden = !fold(item.textContent).includes(query); });
      nothing.hidden = items.some((item) => !item.hidden);
    },
  });
  const menu = h("div", {
    class: "menu", popover: "auto", role: "listbox", "aria-label": label || null,
    onbeforetoggle: (event) => { if (event.newState === "open") place(); },
    ontoggle: (event) => {
      const isOpen = event.newState === "open";
      button.setAttribute("aria-expanded", isOpen);
      if (isOpen) {
        const current = items.find((item) => item.ariaSelected === "true") ?? items[0];
        if (search) {
          search.value = "";
          items.forEach((item) => { item.hidden = false; });
          nothing.hidden = true;
        }
        // On phones the keyboard would cover the list.
        (search && !isPhone.matches ? search : current).focus({ preventScroll: true });
        menu.scrollTop = current.offsetTop - menu.clientHeight / 2;
        window.addEventListener("scroll", closeOnScroll);
      } else {
        window.removeEventListener("scroll", closeOnScroll);
      }
    },
    onkeydown: (event) => {
      const isTyping = event.target === search;
      const shown = items.filter((item) => !item.hidden);
      if (isTyping && event.key === "Enter") {
        event.preventDefault();
        shown[0]?.click();
        return;
      }
      if (!shown.length || (isTyping && event.key !== "ArrowDown")) return;
      const index = shown.indexOf(document.activeElement);
      const next = {
        ArrowDown: Math.min(index + 1, shown.length - 1), ArrowUp: Math.max(index - 1, 0),
        Home: 0, End: shown.length - 1,
      }[event.key] ?? (event.key.length === 1 && event.key !== " "
        ? shown.findIndex((item) => fold(item.textContent).startsWith(fold(event.key))) : -1);
      if (next < 0) return;
      event.preventDefault();
      shown[next].focus();
    },
  }, search, items, nothing);
  button.popoverTargetElement = menu;

  const closeOnScroll = () => { if (!isPhone.matches) menu.hidePopover(); };

  // Below the button, or above it when there is more room there.
  const place = () => {
    const box = button.getBoundingClientRect();
    const below = window.innerHeight - box.bottom - 20;
    const above = box.top - 20;
    const opensUp = below < 240 && above > below;
    // Menus near the right edge grow to the left.
    const width = document.documentElement.clientWidth;
    const isRight = box.left > width / 2;
    menu.style.setProperty("--left", isRight ? "auto" : `${box.left}px`);
    menu.style.setProperty("--right", isRight ? `${width - box.right}px` : "auto");
    menu.style.setProperty("--width", `${box.width}px`);
    menu.style.setProperty("--top", opensUp ? "auto" : `${box.bottom + 6}px`);
    menu.style.setProperty("--bottom", opensUp ? `${window.innerHeight - box.top + 6}px` : "auto");
    menu.style.setProperty("--height", `${Math.min(opensUp ? above : below, 360)}px`);
  };

  const update = () => {
    const title = options.find(([key]) => String(key) === selected)?.[1] ?? "";
    // An unused filter shows its short name: "Any district" is cut on phones.
    text.textContent = label && ["", "0"].includes(selected) ? label : title;
    if (label) button.setAttribute("aria-label", `${label}: ${title}`);
    items.forEach((item, index) =>
      item.setAttribute("aria-selected", String(options[index][0]) === selected));
  };
  update();
  return h("div", { class: "select" }, button, menu);
}

// Buttons that switch on and off; toggle changes the data behind them.
export function chips(options, isOn, toggle, style = "chips") {
  const buttons = options.map(([key, label]) => h("button", {
    type: "button", class: "chip",
    onclick: () => { toggle(key); update(); },
  }, label));
  const update = () => buttons.forEach((button, index) =>
    button.setAttribute("aria-pressed", isOn(options[index][0])));
  update();
  return h("div", { class: style, role: "group" }, buttons);
}

export const toggled = (list, item) =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item];

// Runs an action once at a time; errors are shown by onError.
export function actionButton(label, className, action, onError) {
  const button = h("button", {
    type: "button", class: className,
    onclick: async () => {
      button.disabled = true;
      try { await action(); } catch (error) { onError(error); } finally { button.disabled = false; }
    },
  }, label);
  return button;
}

export const errorBox = () => h("div", { class: "error-box", role: "alert", hidden: true });

export function showError(box, title, items = []) {
  box.replaceChildren(h("p", {}, title),
    ...(items.length ? [h("ul", {}, items.map((item) => h("li", {}, item)))] : []));
  box.hidden = false;
  box.scrollIntoView({ block: "nearest" });
}

export const emptyState = (iconName, title, message, action) => h("section", { class: "card empty" },
  h("span", { class: "icon-circle" }, icon(iconName)),
  h("h2", {}, title), message && h("p", {}, message), action);

// Resolves with true once the action succeeds, false when cancelled.
export function confirmDialog({ title, body = [], label, dismiss = t("Cancel"), danger = false, action }) {
  return new Promise((resolve) => {
    const box = errorBox();
    const cancel = h("button", { type: "button", class: "button secondary", onclick: () => dialog.close() }, dismiss);
    const dialog = h("dialog", { "aria-label": title },
      h("h2", {}, title), body, box,
      actionButton(label, danger ? "button danger" : "button", async () => {
        box.hidden = true;
        await action();
        dialog.close("done");
      }, (error) => { if (!isCancelledPopup(error)) showError(box, errorText(error)); }),
      cancel);
    dialog.addEventListener("close", () => {
      // After the closing animation.
      setTimeout(() => dialog.remove(), 250);
      resolve(dialog.returnValue === "done");
    });
    document.body.append(dialog);
    dialog.showModal();
    // Enter must not delete anything by accident.
    if (danger && !dialog.querySelector("input")) cancel.focus();
  });
}

export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

export function fadeIn(element) {
  if (reducedMotion.matches) return;
  element.animate([{ opacity: 0, translate: "0 8px" }, { opacity: 1, translate: "0 0" }],
    { duration: 220, easing: "ease-out" });
}

export const skeletonCards = (count = 6) => Array.from({ length: count }, () =>
  h("div", { class: "card player skeleton", "aria-hidden": "true" },
    h("div", { class: "player-head" }, h("span", { class: "avatar" }), h("div", {}, h("i"), h("i"))),
    h("i"), h("i")));

export function toast(message) {
  document.querySelector(".toast")?.remove();
  const element = h("div", { class: "toast", role: "status" }, message);
  document.body.append(element);
  element.addEventListener("animationend", (event) => {
    if (event.animationName === "toast-out") element.remove();
  });
}

const ERRORS = {
  "auth/invalid-email": "Enter a valid email address.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/user-not-found": "Incorrect email or password.",
  "auth/email-already-in-use": "An account with this email already exists. Sign in the way you did before.",
  "auth/account-exists-with-different-credential": "An account with this email already exists. Sign in the way you did before.",
  "auth/weak-password": "Choose a stronger password with at least 6 characters.",
  "auth/network-request-failed": "No internet connection. Check your connection and try again.",
  "unavailable": "No internet connection. Check your connection and try again.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/user-disabled": "This account has been disabled. Contact support.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups and try again.",
  "auth/user-mismatch": "This is a different account. Choose the one you use in HitUp.",
  "app/wrong-password": "Incorrect password. Please try again.",
  "app/already-reported": "You've already reported this player.",
  "app/account-changed": "The signed-in account changed. Please sign in again.",
  "app/profile-hidden": "Publish your profile to add friends. You can do this in My Profile.",
  "app/player-gone": "This player's profile is no longer visible.",
  "app/match-changed": "This match has changed. Please try again.",
  "app/notifications-blocked": "Allow notifications for this site in your browser settings.",
  "messaging/permission-blocked": "Allow notifications for this site in your browser settings.",
  "app/partly-deleted": "Your account was not deleted. Some of your matches, requests and friends may have been removed.",
};

export const isCancelledPopup = (error) =>
  ["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(error.code);

export function errorText(error) {
  if (!ERRORS[error.code]) console.error(error);
  return t(ERRORS[error.code] ?? "Something went wrong. Please try again.");
}
