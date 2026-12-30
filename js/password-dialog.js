"use strict";

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{12,}$/;

// Built when it opens and removed when it closes, so typed passwords never stay on the page.
function openPasswordDialog(onValid) {
  const dialog = flightElement("dialog", "", "workspace-setup password-setup");
  dialog.setAttribute("aria-labelledby", "password-setup-title");
  const form = flightElement("form", "", "workspace-setup-shell");
  form.noValidate = true;

  const header = flightElement("header", "", "workspace-setup-header");
  const title = flightElement("h2", flightText("Password & security"));
  title.id = "password-setup-title";
  const actions = flightElement("div", "", "workspace-setup-actions");
  const close = flightElement("button", flightText("Close"));
  close.type = "button";
  close.addEventListener("click", () => dialog.close());
  const submit = flightElement("button", flightText("Update password"), "primary");
  submit.type = "submit";
  actions.append(close, submit);
  header.append(title, actions);

  const content = flightElement("div", "", "workspace-setup-content");
  const heading = flightElement("header", "", "workspace-setup-heading");
  heading.append(
    flightElement("p", flightText("Set password"), "workspace-setup-label"),
    flightElement("h3", flightText("Change password"), "workspace-setup-title"),
    flightElement("p", flightText("Keep your account secure with a new password."), "workspace-setup-description"),
  );

  function passwordField(name, label, placeholder, autocomplete) {
    const field = flightElement("div", "", "password-field");
    const input = flightElement("input", "", "workspace-setup-input");
    input.id = `password-${name}`;
    input.type = "password";
    input.placeholder = flightText(placeholder);
    input.autocomplete = autocomplete;
    input.required = true;
    const caption = flightElement("label", flightText(label), "workspace-setup-field-label");
    caption.htmlFor = input.id;
    const toggle = flightElement("button", "", "password-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-label", `${flightText("Show password")} · ${flightText(label)}`);
    toggle.setAttribute("aria-pressed", "false");
    toggle.addEventListener("click", () => {
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      toggle.setAttribute("aria-pressed", String(visible));
    });
    const control = flightElement("div", "", "password-control");
    control.append(input, toggle);
    const error = flightElement("p", "", "password-error");
    error.id = `${input.id}-error`;
    field.append(caption, control, error);
    const setError = message => {
      error.textContent = message ? flightText(message) : "";
      input.toggleAttribute("aria-invalid", Boolean(message));
      if (message) input.setAttribute("aria-invalid", "true");
    };
    input.setAttribute("aria-describedby", error.id);
    input.addEventListener("input", () => setError(""));
    return { field, input, setError };
  }

  const current = passwordField("current", "Current password", "Enter your current password", "current-password");
  const next = passwordField("new", "New password", "Enter your new password", "new-password");
  const confirm = passwordField("confirm", "Confirm new password", "Re-enter your new password", "new-password");
  const hint = flightElement("p", flightText("Your password must contain at least 12 characters, including one lowercase letter, one uppercase letter, one number, and one special character (! @ # $ % ^ & *)."), "password-hint");
  hint.id = "password-hint";
  next.input.setAttribute("aria-describedby", `${hint.id} password-new-error`);
  content.append(heading, current.field, hint, next.field, confirm.field);
  form.append(header, content);
  dialog.append(form);

  form.addEventListener("submit", event => {
    event.preventDefault();
    const [oldValue, newValue, repeated] = [current, next, confirm].map(field => field.input.value);
    current.setError(oldValue ? "" : "Enter your current password.");
    next.setError(!newValue ? "Enter a new password."
      : !PASSWORD_RULE.test(newValue) ? "This password doesn’t meet all the rules above."
        : newValue === oldValue ? "Choose a password that’s different from your current one." : "");
    confirm.setError(!repeated ? "Re-enter your new password."
      : repeated !== newValue ? "The passwords don’t match." : "");
    const invalid = form.querySelector('[aria-invalid="true"]');
    if (invalid) {
      invalid.focus();
      return;
    }
    dialog.close();
    onValid();
  });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  dialog.scrollTop = 0;
  current.input.focus();
}
