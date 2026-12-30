// Sign in and sign up.
import { LANGUAGES, t, language, setLanguage } from "./i18n.js";
import { siteURL } from "./config.js";
import { h, icon, field, select, actionButton, errorBox, showError, errorText, isCancelledPopup } from "./ui.js";
import { app, backend } from "./state.js";
import { updateDeviceLanguage } from "./push.js";

let signingUp = false;

export function languageMenu() {
  const menu = select(LANGUAGES, language(),
    (code) => { setLanguage(code); updateDeviceLanguage(); app.render(); }, t("Language"));
  menu.classList.add("language");
  menu.querySelector(".select-button").prepend(icon("globe"));
  return menu;
}

// MARK: Sign in

export function signInScreen() {
  const box = errorBox();
  const notice = h("p", { class: "notice", role: "status", hidden: true });
  const email = h("input", { type: "email", autocomplete: "email", placeholder: "you@example.com", required: true });
  const password = h("input", {
    type: "password", required: true, minlength: signingUp ? 6 : null,
    autocomplete: signingUp ? "new-password" : "current-password",
  });
  const reveal = h("button", {
    type: "button", class: "reveal", "aria-label": t("Show password"),
    onclick: () => {
      const hidden = password.type === "password";
      password.type = hidden ? "text" : "password";
      reveal.replaceChildren(icon(hidden ? "eyeOff" : "eye"));
      reveal.setAttribute("aria-label", t(hidden ? "Hide password" : "Show password"));
    },
  }, icon("eye"));
  const fail = (error) => { if (!isCancelledPopup(error)) showError(box, errorText(error)); };

  const submit = h("button", { type: "submit", class: "button" }, t(signingUp ? "Create account" : "Sign in"));
  const onSubmit = async (event) => {
    event.preventDefault();
    box.hidden = true;
    submit.disabled = true;
    try {
      await (signingUp ? backend.signUp : backend.signIn)(email.value.trim(), password.value);
    } catch (error) {
      fail(error);
    } finally {
      submit.disabled = false;
    }
  };

  const forgot = actionButton(t("Forgot password?"), "link forgot", async () => {
    box.hidden = true;
    notice.hidden = true;
    const address = email.value.trim();
    if (!address) return showError(box, t("Enter your email to reset your password."));
    await backend.resetPassword(address);
    notice.textContent = t("If an account exists for {email}, we've sent a password reset link.", { email: address });
    notice.hidden = false;
  }, fail);

  return [h("main", { class: "sign-in" },
    languageMenu(),
    h("header", {},
      h("img", { src: "img/icon.png", alt: "", width: 64, height: 64 }),
      h("h1", {}, "HitUp"),
      h("p", {}, t("Find your tennis or padel partner in Budapest."))),
    h("section", { class: "card" },
      actionButton([googleLogo(), t("Continue with Google")], "button secondary",
        () => { box.hidden = true; return backend.signInWithGoogle(); }, fail),
      h("p", { class: "divider" }, t("or")),
      h("form", { class: "stack", onsubmit: onSubmit },
        field(t("Email"), email),
        field(t("Password"), h("span", { class: "password" }, password, reveal),
          signingUp && t("At least 6 characters")),
        !signingUp && forgot,
        box, notice, submit),
      h("p", { class: "hint" }, t("By continuing, you agree to the Community Guidelines and the Privacy Policy."))),
    h("p", { class: "switch" }, t(signingUp ? "Already have an account?" : "Don't have an account?"), " ",
      h("button", { type: "button", class: "link", onclick: () => { signingUp = !signingUp; app.render(); } },
        t(signingUp ? "Sign in" : "Sign up"))),
    h("footer", {},
      h("a", { href: `${siteURL}privacy.html` }, t("Privacy Policy")),
      h("a", { href: `${siteURL}guidelines.html` }, t("Community Guidelines")),
      h("small", {}, t("This site is protected by reCAPTCHA."))))];
}

const googleLogo = () => h("img", { src: "img/google.svg", alt: "", width: 20, height: 20 });
