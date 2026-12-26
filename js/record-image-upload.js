"use strict";

function setupRecordImageUpload({ input, trigger, filename, feedback, saveButton, invalidMessage }) {
  const allowedTypes = input.accept.split(",").filter(type => type.startsWith("image/"));
  const dropzone = trigger.closest(".record-image-dropzone");
  const fileRow = filename.closest(".record-image-file");
  const size = fileRow.querySelector(".record-image-size");
  const download = fileRow.querySelector(".record-image-download");
  const remove = fileRow.querySelector(".record-image-remove");
  const dialog = input.closest("dialog");
  let selectedFile = null;
  let selectedUrl;
  let savedName;
  let savedUrl;

  function clearSelection() {
    if (selectedUrl) URL.revokeObjectURL(selectedUrl);
    selectedFile = null;
    selectedUrl = undefined;
    input.value = "";
  }

  function renderFile() {
    const name = selectedFile?.name ?? savedName;
    const url = selectedUrl ?? savedUrl;
    fileRow.hidden = !name;
    filename.textContent = name ?? "";
    size.hidden = !selectedFile;
    if (selectedFile) {
      const bytes = selectedFile.size;
      const unit = bytes < 1024 ? "byte" : bytes < 1024 * 1024 ? "kilobyte" : "megabyte";
      const divisor = unit === "byte" ? 1 : unit === "kilobyte" ? 1024 : 1024 * 1024;
      size.textContent = new Intl.NumberFormat(flightLocale(), {
        style: "unit", unit, maximumFractionDigits: 1,
      }).format(bytes / divisor);
    } else size.textContent = "";
    download.hidden = !name || !url;
    if (name && url) {
      download.href = url;
      download.download = name.split("/").at(-1);
    } else {
      download.removeAttribute("href");
      download.removeAttribute("download");
    }
    remove.hidden = !selectedFile;
  }

  function selectFile(files) {
    if (!files.length || saveButton.disabled) return;
    const [file] = files;
    if (files.length !== 1 || !allowedTypes.includes(file.type) || file.size > 2 * 1024 * 1024) {
      feedback.textContent = flightText(invalidMessage);
      return;
    }
    clearSelection();
    feedback.textContent = "";
    selectedFile = file;
    selectedUrl = URL.createObjectURL(file);
    renderFile();
  }

  trigger.addEventListener("click", () => { if (!saveButton.disabled) input.click(); });
  input.addEventListener("change", () => {
    selectFile(input.files);
    input.value = "";
  });
  dropzone.addEventListener("dragover", event => {
    event.preventDefault();
    if (!saveButton.disabled) dropzone.classList.add("is-dragging");
  });
  dropzone.addEventListener("dragleave", event => {
    if (!dropzone.contains(event.relatedTarget)) dropzone.classList.remove("is-dragging");
  });
  dropzone.addEventListener("drop", event => {
    event.preventDefault();
    dropzone.classList.remove("is-dragging");
    selectFile(event.dataTransfer.files);
  });
  remove.addEventListener("click", () => {
    if (saveButton.disabled) return;
    clearSelection();
    feedback.textContent = "";
    renderFile();
    trigger.focus();
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) {
      clearSelection();
      renderFile();
    }
  });

  return {
    get file() { return selectedFile; },
    reset(name, url) {
      clearSelection();
      savedName = name;
      savedUrl = url;
      feedback.textContent = "";
      dropzone.classList.remove("is-dragging");
      renderFile();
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
