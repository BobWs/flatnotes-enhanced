/**
 * View choices for a tasks note, remembered per note in this browser: "Hide
 * done" (shared by the rendered note and the task editor so both show the same
 * thing), collapsed groups, the group the quick-add field adds to and the status/priority/due filter.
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
const filterKey = (title) => "ft.tasksFilter." + title;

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

/** @returns {{status: string, priority: string, due: string}} the filter of a note, empty fields accept everything */
export function getTaskFilter(title) {
  const none = { status: "", priority: "", due: "" };
  if (!title) return none;
  try {
    const saved = JSON.parse(localStorage.getItem(filterKey(title)) || "{}");
    return { status: String(saved.status || ""), priority: String(saved.priority || ""), due: String(saved.due || "") };
  } catch {
    return none;
  }
}

export function setTaskFilter(title, filter) {
  if (!title) return;
  try {
    if (filter.status || filter.priority || filter.due) localStorage.setItem(filterKey(title), JSON.stringify(filter));
    else localStorage.removeItem(filterKey(title));
  } catch {
    // storage unavailable: the choice then lasts until the page is left
  }
}
