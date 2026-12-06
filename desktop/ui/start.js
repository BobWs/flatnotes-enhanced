const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const button = document.getElementById("choose");
const status = document.getElementById("status");
const picker = document.getElementById("picker");
const opening = document.getElementById("opening");

function showOpening(name) {
  document.getElementById("opening-text").textContent = `Opening ${name}…`;
  picker.hidden = true;
  opening.hidden = false;
}

function showPicker() {
  opening.hidden = true;
  picker.hidden = false;
}

button.addEventListener("click", async () => {
  button.disabled = true;
  status.textContent = "Opening your notes…";
  try {
    // Returns after the folder was opened (this page is then replaced) or
    // the picker was cancelled.
    await invoke("choose_notes_folder");
    status.textContent = "";
  } catch (error) {
    status.textContent = String(error);
  } finally {
    button.disabled = false;
  }
});

// The saved folder opens by itself at start-up. Listening comes first, so a
// failure cannot slip by between the question and the listener.
listen("folder-open-failed", showPicker)
  .then(() => invoke("opening_folder"))
  .then((name) => {
    if (name) {
      showOpening(name);
    }
  });
