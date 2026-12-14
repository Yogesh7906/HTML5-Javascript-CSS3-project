(function () {
  "use strict";

  const STORAGE_KEYS = {
    TASKS: "focusflow_tasks_v1",
    STATS: "focusflow_stats_v1",
    PREFS: "focusflow_prefs_v1"
  };

  const VALID_STATUSES = new Set(["todo", "in-progress", "done"]);
  const VALID_PRIORITIES = new Set(["high", "medium", "low"]);
  const VALID_CATEGORIES = new Set(["Work", "Study", "Personal", "Health"]);

  /**
   * Format a Date object as YYYY-MM-DD in local time.
   * @param {Date} date
   * @returns {string}
   */
  function toLocalISODate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  /**
   * Return a YYYY-MM-DD date offset from today by `days`.
   * @param {number} days
   * @returns {string}
   */
  function offsetDate(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return toLocalISODate(d);
  }

  /**
   * Generate a short unique identifier.
   * @returns {string}
   */
  function createId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  /**
   * Normalize and sanitize any task object (used on load & JSON import).
   * @param {object} raw
   * @returns {object|null}
   */
  function normalizeTask(raw) {
    if (!raw || typeof raw !== "object") return null;
    const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 120) : "";
    if (!title) return null;

    const status = VALID_STATUSES.has(raw.status) ? raw.status : "todo";
    const priority = VALID_PRIORITIES.has(raw.priority) ? raw.priority : "medium";
    const category = VALID_CATEGORIES.has(raw.category) ? raw.category : "Work";
    const dueDate =
      typeof raw.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.dueDate)
        ? raw.dueDate
        : "";

    const subtasks = Array.isArray(raw.subtasks)
      ? raw.subtasks
          .filter((s) => s && typeof s.title === "string" && s.title.trim())
          .map((s) => ({
            id: typeof s.id === "string" && s.id ? s.id : createId(),
            title: s.title.trim().slice(0, 100),
            done: Boolean(s.done)
          }))
      : [];

    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : createId(),
      title,
      description: typeof raw.description === "string" ? raw.description.trim().slice(0, 500) : "",
      status,
      priority,
      category,
      dueDate,
      subtasks,
      focusSessions: Number.isFinite(raw.focusSessions) && raw.focusSessions >= 0 ? Math.floor(raw.focusSessions) : 0,
      createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now()
    };
  }

  /**
   * Starter tasks shown on first launch so all views and features are immediately demonstrable.
   * @returns {Array<object>}
   */
  function getDemoTasks() {
    const now = Date.now();
    return [
      {
        id: createId(),
        title: "Finalize portfolio case study & responsive layout",
        description: "Verify mobile breakpoints, semantic landmarks, and keyboard focus states before publishing.",
        status: "in-progress",
        priority: "high",
        category: "Work",
        dueDate: offsetDate(0),
        subtasks: [
          { id: createId(), title: "Audit heading hierarchy and ARIA labels", done: true },
          { id: createId(), title: "Test dark mode contrast ratios", done: true },
          { id: createId(), title: "Deploy production build and verify URL", done: false }
        ],
        focusSessions: 2,
        createdAt: now - 3600 * 1000 * 5
      },
      {
        id: createId(),
        title: "Complete JavaScript async & state architecture notes",
        description: "Summarize event loop, debouncing, and localStorage persistence patterns.",
        status: "todo",
        priority: "high",
        category: "Study",
        dueDate: offsetDate(0),
        subtasks: [
          { id: createId(), title: "Review Promise.allSettled examples", done: true },
          { id: createId(), title: "Write clean DOM rendering benchmark", done: false }
        ],
        focusSessions: 1,
        createdAt: now - 3600 * 1000 * 4
      },
      {
        id: createId(),
        title: "30-minute evening mobility & cardio session",
        description: "Focus on posture reset after desk work.",
        status: "todo",
        priority: "medium",
        category: "Health",
        dueDate: offsetDate(0),
        subtasks: [],
        focusSessions: 0,
        createdAt: now - 3600 * 1000 * 3
      },
      {
        id: createId(),
        title: "Prepare weekly sprint demo talking points",
        description: "Highlight completed milestones, Kanban drag-and-drop flow, and timer metrics.",
        status: "todo",
        priority: "medium",
        category: "Work",
        dueDate: offsetDate(2),
        subtasks: [
          { id: createId(), title: "Capture clean screenshots", done: false },
          { id: createId(), title: "Outline 3-minute walkthrough", done: false }
        ],
        focusSessions: 0,
        createdAt: now - 3600 * 1000 * 2
      },
      {
        id: createId(),
        title: "Organize cloud backup & monthly budget sheet",
        description: "Export receipts and archive Q4 statements.",
        status: "todo",
        priority: "low",
        category: "Personal",
        dueDate: offsetDate(-1),
        subtasks: [],
        focusSessions: 0,
        createdAt: now - 3600 * 1000 * 6
      },
      {
        id: createId(),
        title: "Set up semantic HTML5 & CSS Grid starter template",
        description: "Establish reusable CSS custom properties for light and dark themes.",
        status: "done",
        priority: "medium",
        category: "Study",
        dueDate: offsetDate(-1),
        subtasks: [
          { id: createId(), title: "Define color and spacing tokens", done: true },
          { id: createId(), title: "Configure responsive sidebar drawer", done: true }
        ],
        focusSessions: 3,
        createdAt: now - 3600 * 1000 * 12
      }
    ];
  }

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TASKS);
      if (raw === null) {
        const demo = getDemoTasks();
        saveTasks(demo);
        return demo;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(normalizeTask).filter(Boolean);
    } catch (_err) {
      return getDemoTasks();
    }
  }

  function saveTasks(tasks) {
    try {
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    } catch (_err) {
      // Ignore storage quota errors gracefully
    }
  }

  function loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.STATS);
      if (!raw) return { sessions: 6, minutes: 150 };
      const parsed = JSON.parse(raw);
      return {
        sessions: Number.isFinite(parsed.sessions) && parsed.sessions >= 0 ? parsed.sessions : 0,
        minutes: Number.isFinite(parsed.minutes) && parsed.minutes >= 0 ? parsed.minutes : 0
      };
    } catch (_err) {
      return { sessions: 0, minutes: 0 };
    }
  }

  function saveStats(stats) {
    try {
      localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(stats));
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PREFS);
      if (!raw) return { theme: "light", layout: "list", soundEnabled: true };
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme === "dark" ? "dark" : "light",
        layout: parsed.layout === "board" ? "board" : "list",
        soundEnabled: parsed.soundEnabled !== false
      };
    } catch (_err) {
      return { theme: "light", layout: "list", soundEnabled: true };
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(prefs));
    } catch (_err) {
      // Ignore storage errors
    }
  }

  window.FocusFlow = window.FocusFlow || {};
  window.FocusFlow.storage = {
    toLocalISODate,
    createId,
    normalizeTask,
    getDemoTasks,
    loadTasks,
    saveTasks,
    loadStats,
    saveStats,
    loadPrefs,
    savePrefs
  };
})();
