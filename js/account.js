"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const screens = [...document.querySelectorAll("[data-screen]")];
  const splitScreens = ["sign-in", "recover", "verify", "reset"];
  const heroTitles = {
    "sign-in": "Your gateway to smarter travel booking.",
    recover: "Your journey never stops moving forward.",
    verify: "Great journeys begin with confidence.",
    reset: "A fresh start for every new journey.",
  };
  const demoUsername = "popular.admin";
  const demoEmail = "agent@example.invalid";
  const rememberKey = "popular.rememberDemoUsername";
  let demoPassword = "JourneyDemo!2027";
  let verification = null;
  let resetAllowed = false;
  let registrationReceived = false;
  let resendTimer;
  let step = 0;

  const signIn = byId("sign-in-form");
  const username = byId("sign-in-username");
  const password = byId("sign-in-password");
  const remember = byId("remember-demo");
  const registration = byId("registration-form");
  const registrationSteps = [...registration.querySelectorAll("[data-registration-step]")];
  const progress = [...document.querySelectorAll(".account-progress li")];
  const digits = [...byId("code-digits").querySelectorAll("input")];
  const resend = byId("resend-code");

  function setFeedback(id, message = "", success = false) {
    const node = byId(id);
    node.textContent = message;
    node.toggleAttribute("data-success", success);
  }

  function renderStep(focus = false) {
    registrationSteps.forEach((section, index) => {
      section.hidden = index !== step;
      section.querySelectorAll("input, select").forEach(field => { field.disabled = section.hidden; });
      progress[index].classList.toggle("is-complete", index < step);
      if (index === step) progress[index].setAttribute("aria-current", "step");
      else progress[index].removeAttribute("aria-current");
    });
    byId("registration-back").hidden = step === 0;
    byId("registration-next").textContent = step === registrationSteps.length - 1 ? "Complete" : "Next →";
    if (focus) {
      window.scrollTo(0, 0);
      registrationSteps[step].querySelector("h2").focus({ preventScroll: true });
    }
  }

  function showScreen(focus = true) {
    let screen = location.hash.slice(1) || "sign-in";
    if ((screen === "verify" && !verification) || (screen === "reset" && !resetAllowed) ||
        (screen === "received" && !registrationReceived) || !screens.some(panel => panel.dataset.screen === screen)) {
      screen = "sign-in";
      history.replaceState(null, "", "#sign-in");
    }
    const split = splitScreens.includes(screen);
    byId("account-access").hidden = byId("account-hero").hidden = !split;
    for (const panel of screens) panel.hidden = panel.dataset.screen !== screen;
    if (split) byId("hero-title").textContent = heroTitles[screen];
    const current = screens.find(panel => panel.dataset.screen === screen);
    const heading = current.querySelector("h1");
    document.title = `${heading.textContent} | Popular Travels & Tours`;
    clearInterval(resendTimer);
    if (screen === "verify") {
      updateResend();
      resendTimer = setInterval(updateResend, 250);
    }
    if (focus) {
      window.scrollTo(0, 0);
      if (screen === "register") renderStep(true);
      else heading.focus({ preventScroll: true });
    }
  }

  function go(screen) {
    history.pushState(null, "", `#${screen}`);
    showScreen();
  }

  function maskEmail(address) {
    const [local, domain] = address.split("@");
    return `${local.slice(0, 1)}•••@${domain}`;
  }

  function updateResend() {
    const seconds = Math.max(0, Math.ceil((verification.resendAt - Date.now()) / 1000));
    resend.disabled = seconds > 0;
    byId("resend-countdown").textContent = seconds ? `00:${String(seconds).padStart(2, "0")}` : "";
  }

  function issueCode(email, kind) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    verification = { kind, email, code, resendAt: Date.now() + 30_000 };
    digits.forEach(input => { input.value = ""; });
    byId("verification-email").textContent = maskEmail(email);
    byId("demo-code").textContent = code;
    setFeedback("verify-feedback");
  }

  function fillDigits(start, value) {
    const clean = value.replace(/[^0-9]/g, "").slice(0, digits.length - start);
    if (!clean) {
      digits[start].value = "";
      return;
    }
    [...clean].forEach((digit, offset) => { digits[start + offset].value = digit; });
    digits[Math.min(start + clean.length, digits.length - 1)].focus();
    setFeedback("verify-feedback");
  }

  try {
    remember.checked = localStorage.getItem(rememberKey) === "1";
    if (remember.checked) username.value = demoUsername;
  } catch { /* The form works without browser storage. */ }

  byId("fill-demo").addEventListener("click", () => {
    username.value = demoUsername;
    password.value = demoPassword;
    setFeedback("sign-in-feedback");
    signIn.querySelector("button[type=submit]").focus();
  });

  signIn.addEventListener("submit", event => {
    event.preventDefault();
    if (username.value.trim().toLowerCase() !== demoUsername || password.value !== demoPassword) {
      setFeedback("sign-in-feedback", "Those details don’t match the demo account. Use the demo credentials to continue.");
      password.focus();
      return;
    }
    try {
      if (remember.checked) localStorage.setItem(rememberKey, "1");
      else localStorage.removeItem(rememberKey);
    } catch { /* Continue even when browser storage is unavailable. */ }
    password.value = "";
    location.assign("dashboard.html?demo=1");
  });

  byId("recovery-form").addEventListener("submit", event => {
    event.preventDefault();
    const email = byId("recovery-email").value.trim().toLowerCase();
    if (email !== demoEmail) {
      setFeedback("recovery-feedback", "Use agent@example.invalid to try password recovery in the demo.");
      return;
    }
    resetAllowed = false;
    setFeedback("recovery-feedback");
    issueCode(email, "recovery");
    go("verify");
  });

  digits.forEach((input, index) => {
    input.addEventListener("input", () => fillDigits(index, input.value));
    input.addEventListener("focus", () => input.select());
    input.addEventListener("paste", event => {
      const pasted = event.clipboardData.getData("text").replace(/[^0-9]/g, "");
      event.preventDefault();
      if (pasted) fillDigits(pasted.length >= digits.length ? 0 : index, pasted);
    });
    input.addEventListener("keydown", event => {
      if (event.key === "Backspace" && !input.value && index > 0) digits[index - 1].focus();
    });
  });
  resend.addEventListener("click", () => {
    if (!verification || Date.now() < verification.resendAt) return;
    issueCode(verification.email, verification.kind);
    updateResend();
    digits[0].focus();
  });

  byId("verification-form").addEventListener("submit", event => {
    event.preventDefault();
    if (!verification) return;
    if (digits.map(input => input.value).join("") !== verification.code) {
      setFeedback("verify-feedback", "That code doesn’t match. Enter the current demo code.");
      digits[0].focus();
      return;
    }
    const { kind, email } = verification;
    verification = null;
    if (kind === "recovery") {
      resetAllowed = true;
      go("reset");
    } else {
      registrationReceived = true;
      byId("received-email").textContent = maskEmail(email);
      const phone = registration.elements.phone.value.replace(/\D/g, "");
      byId("received-phone").textContent = `${registration.elements.dialCode.value} ••• ${phone.slice(-4)}`;
      registration.reset();
      step = 0;
      renderStep();
      go("received");
    }
  });

  byId("reset-form").addEventListener("submit", event => {
    event.preventDefault();
    if (!resetAllowed) return;
    const nextPassword = byId("new-password").value;
    if (nextPassword.length < 12 || !/\d/.test(nextPassword) || !/[^\p{L}\p{N}\s]/u.test(nextPassword)) {
      setFeedback("reset-feedback", "Use at least 12 characters, including a number and a special character.");
      return;
    }
    if (byId("confirm-password").value !== nextPassword) {
      setFeedback("reset-feedback", "The passwords don’t match.");
      return;
    }
    demoPassword = nextPassword;
    resetAllowed = false;
    event.currentTarget.reset();
    setFeedback("reset-feedback");
    setFeedback("sign-in-feedback", "Your demo password was updated. You can sign in now.", true);
    username.value = demoUsername;
    password.value = "";
    go("sign-in");
  });

  for (const button of document.querySelectorAll(".account-toggle")) {
    const input = byId(button.getAttribute("aria-controls"));
    button.addEventListener("click", () => {
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.setAttribute("aria-pressed", String(visible));
      button.setAttribute("aria-label", visible ? "Hide password" : "Show password");
    });
    input.form.addEventListener("reset", () => {
      input.type = "password";
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-label", "Show password");
    });
  }

  byId("registration-back").addEventListener("click", () => {
    if (step > 0) step--;
    renderStep(true);
  });
  registration.addEventListener("submit", event => {
    event.preventDefault();
    const active = registrationSteps[step];
    for (const field of active.querySelectorAll("input[required]:not([type=checkbox])")) {
      field.value = field.value.trim();
      if (!field.reportValidity()) return;
    }
    if (step < registrationSteps.length - 1) {
      step++;
      renderStep(true);
      return;
    }
    issueCode(registration.elements.email.value, "registration");
    go("verify");
  });

  const policies = {
    terms: ["Terms & Conditions", "This demo simulates the registration process. Submitting the form does not create or activate a travel agency account."],
    privacy: ["Privacy Policy", "This demo does not transmit registration, password, or verification data. Use sample information when trying the forms."],
  };
  for (const button of document.querySelectorAll("[data-account-info]")) {
    button.addEventListener("click", () => {
      const [title, copy] = policies[button.dataset.accountInfo];
      byId("account-information-title").textContent = title;
      byId("account-information-copy").textContent = copy;
      byId("account-information").showModal();
    });
  }

  addEventListener("hashchange", () => showScreen());
  renderStep();
  showScreen(false);
})();
