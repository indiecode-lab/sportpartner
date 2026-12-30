// The Edit profile form. Works on a copy; nothing changes until Save.
import { t } from "./i18n.js";
import {
  AVATAR_COLORS, AVATAR_ICONS, TENNIS_LEVELS, PADEL_LEVELS, DAYS, TIMES, FORMATS, DISTRICTS, COMMON_LANGUAGES,
  MAX_COURTS, MAX_LANGUAGES, containsBlockedWord, districtName, languageName,
  levelLabel, levelSummary, otherLanguages, preferredTimes, resolveCourt, searchCourts, sortedLanguages,
} from "./model.js";
import { h, icon, avatar, field, select, chips, toggled, actionButton, errorBox, showError, errorText } from "./ui.js";
import { siteURL } from "./config.js";

// save(draft, visible) returns the list of missing requirements, if any.
export function editForm(profile, save) {
  const draft = structuredClone(profile);
  const box = errorBox();
  // Consent to publishing is never ticked in advance.
  let visible = profile.isDiscoverable;

  const input = (key, attributes = {}) => h("input", {
    type: "text", ...attributes, value: draft[key],
    oninput: (event) => { draft[key] = event.target.value; },
  });
  const contact = (label, key, attributes) => field(label, input(key, {
    maxlength: 100, autocapitalize: "none", autocomplete: "off", spellcheck: "false", ...attributes,
  }));

  const button = actionButton(t("Save"), "button", async () => {
    box.hidden = true;
    const problem = await save(draft, visible);
    if (problem) showError(box, problem.title, problem.items);
  }, (error) => showError(box, errorText(error)));

  return h("form", { class: "stack", onsubmit: (event) => { event.preventDefault(); button.click(); } },
    h("section", { class: "card name-age" },
      field(t("Name"), input("name", { maxlength: 40, autocomplete: "given-name", placeholder: t("Your first name") })),
      field(t("Age"), input("age", { inputmode: "numeric", maxlength: 3, autocomplete: "off" })),
      field(t("Gender"), select([["", t("Not specified")], ["woman", t("Woman")], ["man", t("Man")]],
        draft.gender ?? "", (gender) => { draft.gender = gender; }))),

    h("section", { class: "card" }, h("h2", {}, t("Avatar")), avatarPicker(draft)),

    h("section", { class: "card" },
      h("h2", {}, t("Sports & levels")),
      sportBlock(draft, "Tennis", "playsTennis", "tennisLevel", t("NTRP level"), TENNIS_LEVELS,
        h("div", { class: "field" }, h("span", { class: "label" }, t("What you play")),
          chips([["singles", t("Singles")], ["doubles", t("Doubles")]],
            (format) => draft.tennisFormats.includes(format),
            (format) => {
              const selected = toggled(draft.tennisFormats, format);
              draft.tennisFormats = FORMATS.filter((item) => selected.includes(item));
            }))),
      sportBlock(draft, "Padel", "playsPadel", "padelLevel", t("Padel level"), PADEL_LEVELS)),

    h("section", { class: "card" }, h("h2", {}, t("Preferred districts")), districtPicker(draft)),
    h("section", { class: "card" }, h("h2", {}, t("Preferred courts")), courtPicker(draft)),

    h("section", { class: "card" },
      h("h2", {}, t("When you play")),
      h("p", { class: "hint" }, t("Leave all off if you can play any day.")),
      h("div", { class: "field" }, h("span", { class: "label" }, t("Days")),
        chips(DAYS.map((day) => [day, t(day)]),
          (day) => draft.availableDays.includes(day),
          (day) => {
            const selected = toggled(draft.availableDays, day);
            draft.availableDays = DAYS.filter((item) => selected.includes(item));
          }, "segments days")),
      h("div", { class: "field" }, h("span", { class: "label" }, t("Time of day")),
        chips(TIMES.map((time) => [time, t(time)]),
          (time) => preferredTimes(draft).includes(time),
          (time) => {
            const selected = toggled(preferredTimes(draft), time);
            draft.preferredTime = TIMES.filter((item) => selected.includes(item)).join(", ") || "Anytime";
          }, "segments"))),

    h("section", { class: "card" },
      h("h2", {}, t("Languages")),
      h("p", { class: "hint" }, t("Optional. Helps players know how to write to you.")),
      languagePicker(draft)),

    h("section", { class: "card" },
      h("h2", {}, t("Contacts")),
      h("p", { class: "hint" }, t("Add at least one so players can reach you.")),
      contact("WhatsApp", "whatsappPhone", { type: "tel", placeholder: "+36 30 123 4567" }),
      contact("Telegram", "telegramUsername", { placeholder: "@username" }),
      contact("Instagram", "instagramUsername", { placeholder: "@username" }),
      contact("Facebook", "facebook", { placeholder: t("Profile link or username") })),

    h("label", { class: "check" },
      h("input", { type: "checkbox", checked: visible, onchange: (event) => { visible = event.target.checked; } }),
      h("span", {}, t("Show my profile and contacts to signed-in players"))),
    h("p", { class: "hint" },
      t("By publishing, you agree to the Community Guidelines. You can hide your profile at any time."), " ",
      h("a", { href: `${siteURL}guidelines.html`, target: "_blank" }, t("Community Guidelines"))),
    box, button);
}

function sportBlock(draft, sport, playsKey, levelKey, label, levels, extra) {
  const details = h("div", { class: "sport-details", hidden: !draft[playsKey] },
    field(label, select(levels.map((level) => [level, levelLabel(level, sport), levelSummary(level)]),
      draft[levelKey], (level) => { draft[levelKey] = level; })),
    extra);
  return h("div", { class: "sport" },
    h("label", { class: "check" },
      h("input", {
        type: "checkbox", checked: draft[playsKey],
        onchange: (event) => {
          draft[playsKey] = event.target.checked;
          details.hidden = !draft[playsKey];
        },
      }),
      h("strong", {}, t(sport))),
    details);
}

// Initials or an icon, and a colour; both optional.
function avatarPicker(draft) {
  const container = h("div", { class: "picker" });
  const option = (key, value, label, ...content) => h("button", {
    type: "button", class: `avatar-option ${key === "avatarColor" ? `avatar ${value || "standard"}` : ""}`,
    "aria-label": label, "aria-pressed": String((draft[key] ?? "") === value),
    onclick: () => { draft[key] = value; render(); },
  }, content);
  const render = () => container.replaceChildren(
    h("div", { class: "avatar-preview" }, avatar(draft, "large")),
    h("div", { class: "avatar-options", role: "group", "aria-label": t("Colour") },
      ["", ...AVATAR_COLORS].map((color) => option("avatarColor", color, t(color || "Standard")))),
    h("div", { class: "avatar-options", role: "group", "aria-label": t("Icon") },
      option("avatarIcon", "", t("Initials"), "Aa"),
      AVATAR_ICONS.map((name) => option("avatarIcon", name, t(name), icon(name)))));
  render();
  return container;
}

// "Any district" and single districts exclude each other.
function districtPicker(draft) {
  return chips(
    [[0, t("Any district")], ...DISTRICTS.map((id) => [id, districtName(id)])],
    (id) => id === 0 ? draft.acceptsAnyDistrict : !draft.acceptsAnyDistrict && draft.districtIDs.includes(id),
    (id) => {
      if (id === 0) {
        draft.acceptsAnyDistrict = true;
        draft.districtIDs = [];
      } else {
        draft.districtIDs = toggled(draft.districtIDs, id).sort((a, b) => a - b);
        draft.acceptsAnyDistrict = draft.districtIDs.length === 0;
      }
    });
}

const removableChip = (name, remove) => h("button", {
  type: "button", class: "chip removable", "aria-label": t("Remove {name}", { name }), onclick: remove,
}, name, icon("close"));

function courtPicker(draft) {
  const selected = h("div", { class: "chips" });
  const results = h("div", { class: "results" });
  const message = h("p", { class: "field-error", role: "alert", hidden: true });
  const search = h("input", {
    type: "text", placeholder: t("Add a club or court"), "aria-label": t("Add a club or court"),
    maxlength: 80, autocomplete: "off", oninput: () => renderResults(),
    onkeydown: (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      results.querySelector("button")?.click();
    },
  });

  const add = (court) => {
    message.hidden = court.source === "catalog" || !containsBlockedWord(court.name);
    message.textContent = t("Enter a court name without offensive words.");
    if (!message.hidden) return;
    if (!draft.courtSelections.some(({ id }) => id === court.id)) draft.courtSelections.push(court);
    search.value = "";
    render();
  };

  const renderResults = () => {
    const query = search.value.trim();
    message.hidden = true;
    const found = searchCourts(query).slice(0, 6);
    results.replaceChildren(
      ...found.map((court) => h("button", { type: "button", onclick: () => add(court) },
        h("strong", {}, court.name), h("small", {}, court.address))),
      ...(query && !found.length ? [h("button", { type: "button", onclick: () => add(resolveCourt(query)) },
        t("Add “{name}”", { name: query }))] : []));
  };

  const render = () => {
    selected.replaceChildren(...draft.courtSelections.map((court) => removableChip(court.name, () => {
      draft.courtSelections = draft.courtSelections.filter(({ id }) => id !== court.id);
      render();
    })));
    selected.hidden = !draft.courtSelections.length;
    search.hidden = draft.courtSelections.length >= MAX_COURTS;
    renderResults();
  };
  render();
  return h("div", { class: "picker" }, selected, search, results, message);
}

function languagePicker(draft) {
  const container = h("div", { class: "picker" });
  const change = (codes) => {
    if (codes.length <= MAX_LANGUAGES) draft.languages = codes;
    render();
  };
  const render = () => {
    const other = sortedLanguages(draft.languages).filter((code) => !COMMON_LANGUAGES.includes(code));
    container.replaceChildren(
      chips(COMMON_LANGUAGES.map((code) => [code, languageName(code)]),
        (code) => draft.languages.includes(code),
        (code) => change(toggled(draft.languages, code))),
      h("div", { class: "chips", hidden: !other.length },
        other.map((code) => removableChip(languageName(code), () => change(toggled(draft.languages, code))))),
      select([["", t("Other language")], ...otherLanguages()
        .filter((code) => !draft.languages.includes(code)).map((code) => [code, languageName(code)])],
      "", (code) => code && change([...draft.languages, code]), t("Other language"), true));
  };
  render();
  return container;
}
