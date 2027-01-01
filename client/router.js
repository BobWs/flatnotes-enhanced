import * as constants from "./constants.js";

import { createRouter, createWebHistory } from "vue-router";

import { authCheck } from "./api.js";
import Archive from "./views/Archive.vue";

// Routes that are hidden in public showcase mode (FLATNOTES_SEARCH_DISABLED=true).
// Direct URL navigation to these is redirected to home.
const SHOWCASE_BLOCKED_ROUTES = new Set([
  "search", "trash", "archive", "attachments", "templates", "settings", "bookmarks", "new", "shares", "tasks",
]);

const router = createRouter({
  history: createWebHistory(""),
  routes: [
    {
      path: "/",
      name: "home",
      component: () => import("./views/Home.vue"),
    },
    {
      path: "/login",
      name: "login",
      component: () => import("./views/LogIn.vue"),
      props: (route) => ({ redirect: route.query[constants.params.redirect] }),
    },
    {
      path: "/shared/:token",
      name: "shared",
      component: () => import("./views/SharedNote.vue"),
      props: true,
    },
    {
      path: "/note/:title(.*)",
      name: "note",
      component: () => import("./views/Note.vue"),
      props: true,
    },
    {
      path: "/new",
      name: "new",
      component: () => import("./views/Note.vue"),
    },
    {
      path: "/trash",
      name: "trash",
      component: () => import("./views/Trash.vue"),
    },
    {
      path: "/archive",
      name: "archive",
      component: () => import("./views/Archive.vue"),
    },
    {
      path: "/tasks",
      name: "tasks",
      component: () => import("./views/Tasks.vue"),
    },
    {
      path: "/bookmarks",
      name: "bookmarks",
      component: () => import("./views/Bookmarks.vue"),
    },
    {
      path: "/templates",
      name: "templates",
      component: () => import("./views/Templates.vue"),
    },
    {
      path: "/settings",
      name: "settings",
      component: () => import("./views/Settings.vue"),
    },
    {
      path: "/attachments",
      name: "attachments",
      component: () => import("./views/Attachments.vue"),
    },
    {
      path: "/shares",
      name: "shares",
      component: () => import("./views/Shares.vue"),
    },
    {
      path: "/search",
      name: "search",
      component: () => import("./views/SearchResults.vue"),
      props: (route) => ({
        searchTerm: route.query[constants.params.searchTerm],
        sortBy: route.query[constants.params.sortBy] !== undefined ? Number(route.query[constants.params.sortBy]) : undefined,
        folder: route.query[constants.params.folder] || null,
        initShowArchived: route.query.showArchived === "true",
        onlyArchived: route.query.onlyArchived === "true",
      }),
    },
  ],
});

// Check the user is authenticated on first navigation (unless going to login)
let authChecked = false;
router.beforeEach(async (to) => {
  // Shared note routes are public — the share token is the credential
  if (to.name === "shared") return;

  if (authChecked || to.name === "login") {
    // Showcase mode: block internal pages even after auth is established.
    // Import lazily to avoid circular dependency with the store.
    const { useGlobalStore } = await import("./globalStore.js");
    const globalStore = useGlobalStore();
    if (globalStore.config.searchDisabled && SHOWCASE_BLOCKED_ROUTES.has(to.name)) {
      return { name: "home" };
    }
    return;
  }
  try {
    await authCheck();
    return;
  } catch (error) {
    if (error.response && error.response.status === 401) {
      return {
        name: "login",
        query: { [constants.params.redirect]: to.fullPath },
      };
    }
  } finally {
    authChecked = true;
  }
});

router.afterEach(async (to) => {
  // Lazy import to avoid a circular dependency with the store, same as
  // the beforeEach guard above.
  const { useGlobalStore } = await import("./globalStore.js");
  const globalStore = useGlobalStore();
  let title = globalStore.brandName || "flatnotes";
  if (to.name === "note") {
    if (to.params.title) {
      title = `${to.params.title} - ${title}`;
    } else {
      title = "New Note - " + title;
    }
  }
  document.title = title;
});

export default router;