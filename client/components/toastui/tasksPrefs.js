/**
 * "Hide done" for a tasks note, remembered per note in this browser. Shared by
 * the rendered note and the task editor so both show the same thing.
 */
const key = (title) => "ft.tasksHideDone." + title;

export function getHideDone(title) {
  if (!title) return false;
  try {
    return localStorage.getItem(key(title)) === "1";
  } catch {
    return false;
  }
}

export function setHideDone(title, hide) {
  if (!title) return;
  try {
    if (hide) localStorage.setItem(key(title), "1");
    else localStorage.removeItem(key(title));
  } catch {
    // storage unavailable: the choice then lasts until the page is left
  }
}
