"use strict";

function setupRecordImageUpload({ input, trigger, filename, feedback, saveButton, invalidMessage }) {
  const allowedTypes = input.accept.split(",").filter(type => type.startsWith("image/"));
  let selectedFile = null;

  function showFilename(name) {
    filename.textContent = name ?? "";
    filename.hidden = !name;
  }

  function selectFile(files) {
    if (!files.length || saveButton.disabled) return;
    const [file] = files;
    if (files.length !== 1 || !allowedTypes.includes(file.type) || file.size > 2 * 1024 * 1024) {
      feedback.textContent = flightText(invalidMessage);
      return;
    }
    feedback.textContent = "";
    selectedFile = file;
    showFilename(file.name);
  }

  trigger.addEventListener("click", () => { if (!saveButton.disabled) input.click(); });
  input.addEventListener("change", () => {
    selectFile(input.files);
    input.value = "";
  });
  trigger.addEventListener("dragover", event => {
    event.preventDefault();
    if (!saveButton.disabled) trigger.classList.add("is-dragging");
  });
  trigger.addEventListener("dragleave", () => trigger.classList.remove("is-dragging"));
  trigger.addEventListener("drop", event => {
    event.preventDefault();
    trigger.classList.remove("is-dragging");
    selectFile(event.dataTransfer.files);
  });

  return {
    get file() { return selectedFile; },
    reset(name) {
      selectedFile = null;
      input.value = "";
      feedback.textContent = "";
      trigger.classList.remove("is-dragging");
      showFilename(name);
    },
  };
}

async function readRecordImage(file) {
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result), { once: true });
    reader.addEventListener("error", reject, { once: true });
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = data;
  await image.decode();
  return data;
}
