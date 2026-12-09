// Remembers which folders and tags the user has opened or closed in the
// sidebars, so they look the same after a refresh or a restart. It is kept in
// this browser only, like the other sidebar settings.

const STORAGE_KEY = "fn_sidebar_expanded";
const KINDS = ["folders", "tags"];

let state = null;

function load() {
  const loaded = { folders: {}, tags: {} };
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    for (const kind of KINDS) {
      for (const [key, open] of Object.entries(stored?.[kind] ?? {})) {
        if (typeof open === "boolean") loaded[kind][key] = open;
      }
    }
  } catch {
    // Missing, unreadable or blocked storage: start with everything closed
  }
  return loaded;
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage may be full or blocked; the sidebar still works without it
  }
}

// true or false for an item the user has opened or closed, undefined for one
// they have not touched.
export function getOpen(kind, key) {
  state ??= load();
  return state[kind][key];
}

export function setOpen(kind, key, open) {
  state ??= load();
  if (state[kind][key] === open) return;
  state[kind][key] = open;
  save();
}

// Forgets items that no longer exist, so the stored list does not grow forever.
export function keepOnly(kind, keys) {
  state ??= load();
  const wanted = new Set(keys);
  let changed = false;
  for (const key of Object.keys(state[kind])) {
    if (!wanted.has(key)) {
      delete state[kind][key];
      changed = true;
    }
  }
  if (changed) save();
}
