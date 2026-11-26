const button = document.getElementById("choose");
const status = document.getElementById("status");

button.addEventListener("click", async () => {
  button.disabled = true;
  status.textContent = "Opening your notes…";
  try {
    // Returns after the folder was opened (this page is then replaced) or
    // the picker was cancelled.
    await window.__TAURI__.core.invoke("choose_notes_folder");
    status.textContent = "";
  } catch (error) {
    status.textContent = String(error);
  } finally {
    button.disabled = false;
  }
});
