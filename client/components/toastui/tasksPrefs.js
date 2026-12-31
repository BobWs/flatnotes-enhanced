/**
 * View choices for a tasks note, remembered per note in this browser: "Hide
 * done" (shared by the rendered note and the task editor so both show the same
 * thing), collapsed groups and the group the quick-add field adds to.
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

const collapsedKey = (title) => "ft.tasksCollapsed." + title;
const addGroupKey = (title) => "ft.tasksAddGroup." + title;

/** @returns {Set<string>} keys of the collapsed groups of a note */
export function getCollapsedGroups(title) {
  if (!title) return new Set();
  try {
    const list = JSON.parse(localStorage.getItem(collapsedKey(title)) || "[]");
    return new Set(Array.isArray(list) ? list : []);
  } catch {
    return new Set();
  }
}

export function setCollapsedGroups(title, keys) {
  if (!title) return;
  try {
    if (keys.size) localStorage.setItem(collapsedKey(title), JSON.stringify([...keys]));
    else localStorage.removeItem(collapsedKey(title));
  } catch {
    // storage unavailable: the choice then lasts until the page is left
  }
}

/** @returns {string} key of the group quick add uses, "" for the end of the note */
export function getQuickAddGroup(title) {
  if (!title) return "";
  try {
    return localStorage.getItem(addGroupKey(title)) || "";
  } catch {
    return "";
  }
}

export function setQuickAddGroup(title, key) {
  if (!title) return;
  try {
    if (key) localStorage.setItem(addGroupKey(title), key);
    else localStorage.removeItem(addGroupKey(title));
  } catch {
    // storage unavailable: the choice then lasts until the page is left
  }
}
