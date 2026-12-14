(function () {
  "use strict";

  const { storage, timer } = window.FocusFlow;

  const VIEW_META = {
    all: {
      title: "All Tasks",
      subtitle: "Organize priorities, track subtasks, and stay in deep focus."
    },
    today: {
      title: "Today",
      subtitle: "Tasks scheduled for today plus any overdue priorities."
    },
    upcoming: {
      title: "Upcoming",
      subtitle: "Plan ahead with tasks scheduled for upcoming dates."
    },
    completed: {
      title: "Completed",
      subtitle: "Review finished milestones and clear old items anytime."
    }
  };

  const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };
  const STATUS_LABELS = {
    todo: "To Do",
    "in-progress": "In Progress",
    done: "Done"
  };

  const state = {
    tasks: storage.loadTasks(),
    stats: storage.loadStats(),
    prefs: storage.loadPrefs(),
    view: "all",
    category: "all",
    priority: "all",
    search: "",
    sort: "smart",
    expandedSubtasks: new Set(),
    draftSubtasks: [],
    draggedTaskId: null
  };

  // DOM References
  const el = {
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebar-backdrop"),
    openSidebarBtn: document.getElementById("open-sidebar-btn"),
    closeSidebarBtn: document.getElementById("close-sidebar-btn"),
    searchInput: document.getElementById("search-input"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    themeIconSun: document.getElementById("theme-icon-sun"),
    themeIconMoon: document.getElementById("theme-icon-moon"),
    newTaskBtn: document.getElementById("new-task-btn"),
    viewTitle: document.getElementById("view-title"),
    viewSubtitle: document.getElementById("view-subtitle"),
    exportBtn: document.getElementById("export-btn"),
    importInput: document.getElementById("import-input"),
    resetDemoBtn: document.getElementById("reset-demo-btn"),
    statRate: document.getElementById("stat-rate"),
    statRateDetail: document.getElementById("stat-rate-detail"),
    statProgress: document.getElementById("stat-progress"),
    statActive: document.getElementById("stat-active"),
    statHighPriority: document.getElementById("stat-high-priority"),
    statDue: document.getElementById("stat-due"),
    statOverdue: document.getElementById("stat-overdue"),
    statSessions: document.getElementById("stat-sessions"),
    statMinutes: document.getElementById("stat-minutes"),
    sortSelect: document.getElementById("sort-select"),
    layoutListBtn: document.getElementById("layout-list-btn"),
    layoutBoardBtn: document.getElementById("layout-board-btn"),
    clearCompletedBtn: document.getElementById("clear-completed-btn"),
    listContainer: document.getElementById("list-container"),
    boardContainer: document.getElementById("board-container"),
    colTodo: document.getElementById("col-todo"),
    colInProgress: document.getElementById("col-in-progress"),
    colDone: document.getElementById("col-done"),
    colCountTodo: document.getElementById("col-count-todo"),
    colCountInProgress: document.getElementById("col-count-in-progress"),
    colCountDone: document.getElementById("col-count-done"),
    emptyState: document.getElementById("empty-state"),
    emptyTitle: document.getElementById("empty-title"),
    emptySubtitle: document.getElementById("empty-subtitle"),
    emptyCreateBtn: document.getElementById("empty-create-btn"),
    emptyClearFiltersBtn: document.getElementById("empty-clear-filters-btn"),
    dialog: document.getElementById("task-dialog"),
    dialogTitle: document.getElementById("dialog-title"),
    dialogCloseBtn: document.getElementById("dialog-close-btn"),
    dialogCancelBtn: document.getElementById("dialog-cancel-btn"),
    taskForm: document.getElementById("task-form"),
    taskIdInput: document.getElementById("task-id-input"),
    taskTitleInput: document.getElementById("task-title-input"),
    taskDescInput: document.getElementById("task-desc-input"),
    taskStatusInput: document.getElementById("task-status-input"),
    taskPriorityInput: document.getElementById("task-priority-input"),
    taskCategoryInput: document.getElementById("task-category-input"),
    taskDueInput: document.getElementById("task-due-input"),
    subtaskDraftInput: document.getElementById("subtask-draft-input"),
    addSubtaskBtn: document.getElementById("add-subtask-btn"),
    dialogSubtaskList: document.getElementById("dialog-subtask-list"),
    toastRegion: document.getElementById("toast-region")
  };

  /**
   * Helper for safely creating DOM elements without raw HTML interpolation.
   */
  function createEl(tag, opts = {}) {
    const node = document.createElement(tag);
    if (opts.className) node.className = opts.className;
    if (opts.text !== undefined) node.textContent = opts.text;
    if (opts.attrs) {
      Object.entries(opts.attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    }
    return node;
  }

  /**
   * Show toast message with optional undo button.
   */
  function showToast(message, undoHandler) {
    const toast = createEl("div", { className: "toast" });
    const msgSpan = createEl("span", { text: message });
    toast.appendChild(msgSpan);

    let timerId = null;
    const removeToast = () => {
      if (timerId) clearTimeout(timerId);
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    };

    if (typeof undoHandler === "function") {
      const undoBtn = createEl("button", {
        className: "toast-undo",
        text: "Undo",
        attrs: { type: "button" }
      });
      undoBtn.addEventListener("click", () => {
        undoHandler();
        removeToast();
      });
      toast.appendChild(undoBtn);
    }

    el.toastRegion.appendChild(toast);
    timerId = setTimeout(removeToast, undoHandler ? 5500 : 3200);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const isDark = theme === "dark";
    el.themeIconSun.classList.toggle("hidden", !isDark);
    el.themeIconMoon.classList.toggle("hidden", isDark);
    el.themeToggleBtn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  }

  function applyLayout(layout) {
    const isBoard = layout === "board";
    el.layoutListBtn.classList.toggle("active", !isBoard);
    el.layoutListBtn.setAttribute("aria-pressed", String(!isBoard));
    el.layoutBoardBtn.classList.toggle("active", isBoard);
    el.layoutBoardBtn.setAttribute("aria-pressed", String(isBoard));
  }

  function formatDueDate(isoDate, isDone) {
    if (!isoDate) return null;
    const today = storage.toLocalISODate(new Date());
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = storage.toLocalISODate(tomorrowDate);

    if (isoDate === today) {
      return { text: "Due Today", state: isDone ? "normal" : "today" };
    }
    if (isoDate === tomorrow) {
      return { text: "Tomorrow", state: "normal" };
    }
    if (isoDate < today && !isDone) {
      return { text: `Overdue (${isoDate})`, state: "overdue" };
    }

    const [y, m, d] = isoDate.split("-").map(Number);
    const parsed = new Date(y, m - 1, d);
    const formatted = parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    return { text: formatted, state: "normal" };
  }

  function matchesView(task, view, todayStr) {
    switch (view) {
      case "today":
        return task.status !== "done" && Boolean(task.dueDate) && task.dueDate <= todayStr;
      case "upcoming":
        return task.status !== "done" && Boolean(task.dueDate) && task.dueDate > todayStr;
      case "completed":
        return task.status === "done";
      case "all":
      default:
        return true;
    }
  }

  function getFilteredTasks() {
    const todayStr = storage.toLocalISODate(new Date());
    const query = state.search.trim().toLowerCase();

    const filtered = state.tasks.filter((task) => {
      if (!matchesView(task, state.view, todayStr)) return false;
      if (state.category !== "all" && task.category !== state.category) return false;
      if (state.priority !== "all" && task.priority !== state.priority) return false;
      if (query) {
        const haystack = [
          task.title,
          task.description,
          task.category,
          ...task.subtasks.map((s) => s.title)
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (state.sort === "title") {
        return a.title.localeCompare(b.title);
      }
      if (state.sort === "newest") {
        return b.createdAt - a.createdAt;
      }
      if (state.sort === "priority") {
        return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority] || a.createdAt - b.createdAt;
      }
      if (state.sort === "due") {
        const dueA = a.dueDate || "9999-12-31";
        const dueB = b.dueDate || "9999-12-31";
        return dueA.localeCompare(dueB) || PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      }
      // Smart order: active first, priority desc, earliest due date, newest
      const doneDiff = (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0);
      if (doneDiff !== 0) return doneDiff;
      const prioDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (prioDiff !== 0) return prioDiff;
      const dueA = a.dueDate || "9999-12-31";
      const dueB = b.dueDate || "9999-12-31";
      if (dueA !== dueB) return dueA.localeCompare(dueB);
      return b.createdAt - a.createdAt;
    });

    return filtered;
  }

  function updateCountsAndStats() {
    const todayStr = storage.toLocalISODate(new Date());
    const allTasks = state.tasks;
    const total = allTasks.length;
    const doneCount = allTasks.filter((t) => t.status === "done").length;
    const activeTasks = allTasks.filter((t) => t.status !== "done");
    const highActive = activeTasks.filter((t) => t.priority === "high").length;
    const dueTodayCount = activeTasks.filter((t) => t.dueDate === todayStr).length;
    const overdueCount = activeTasks.filter((t) => t.dueDate && t.dueDate < todayStr).length;
    const rate = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    // Sidebar view counts
    document.getElementById("count-all").textContent = String(total);
    document.getElementById("count-today").textContent = String(
      activeTasks.filter((t) => t.dueDate && t.dueDate <= todayStr).length
    );
    document.getElementById("count-upcoming").textContent = String(
      activeTasks.filter((t) => t.dueDate && t.dueDate > todayStr).length
    );
    document.getElementById("count-completed").textContent = String(doneCount);

    // Category counts
    document.getElementById("cat-count-all").textContent = String(total);
    ["Work", "Study", "Personal", "Health"].forEach((cat) => {
      const count = allTasks.filter((t) => t.category === cat).length;
      document.getElementById(`cat-count-${cat.toLowerCase()}`).textContent = String(count);
    });

    // Overview KPI cards
    el.statRate.textContent = `${rate}%`;
    el.statRateDetail.textContent = `${doneCount} of ${total} done`;
    el.statProgress.value = rate;

    el.statActive.textContent = String(activeTasks.length);
    el.statHighPriority.textContent = `${highActive} high priority`;

    el.statDue.textContent = String(dueTodayCount + overdueCount);
    el.statOverdue.textContent = `${overdueCount} overdue`;

    el.statSessions.textContent = String(state.stats.sessions);
    el.statMinutes.textContent = `${state.stats.minutes} min focused`;

    el.clearCompletedBtn.disabled = doneCount === 0;
  }

  function createTaskCard(task, isBoardMode) {
    const isDone = task.status === "done";
    const card = createEl("article", {
      className: `task-card${isDone ? " is-done" : ""}`,
      attrs: {
        "data-task-id": task.id,
        draggable: isBoardMode ? "true" : "false"
      }
    });

    if (isBoardMode) {
      card.addEventListener("dragstart", (event) => {
        state.draggedTaskId = task.id;
        card.classList.add("is-dragging");
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", task.id);
        }
      });
      card.addEventListener("dragend", () => {
        state.draggedTaskId = null;
        card.classList.remove("is-dragging");
        document.querySelectorAll(".kanban-dropzone.drag-over").forEach((z) => {
          z.classList.remove("drag-over");
        });
      });
    }

    // Top row: checkbox, title/desc, actions
    const topRow = createEl("div", { className: "task-card-top" });
    const leftGroup = createEl("div", { className: "task-main-left" });

    const checkbox = createEl("input", {
      className: "task-checkbox",
      attrs: {
        type: "checkbox",
        "aria-label": `Mark "${task.title}" as ${isDone ? "to do" : "completed"}`
      }
    });
    checkbox.checked = isDone;
    checkbox.addEventListener("change", () => {
      updateTaskStatus(task.id, checkbox.checked ? "done" : "todo");
    });

    const content = createEl("div", { className: "task-content" });
    content.appendChild(createEl("h3", { className: "task-title", text: task.title }));
    if (task.description) {
      content.appendChild(createEl("p", { className: "task-desc", text: task.description }));
    }

    leftGroup.appendChild(checkbox);
    leftGroup.appendChild(content);

    const actions = createEl("div", { className: "task-card-actions" });

    if (!isDone) {
      const focusBtn = createEl("button", {
        className: "btn btn-ghost btn-sm",
        text: "Focus",
        attrs: { type: "button", title: "Start a focus session for this task" }
      });
      focusBtn.addEventListener("click", () => {
        timerCtrl.focusTask(task.id);
        showToast(`Focus timer started for "${task.title}"`);
      });
      actions.appendChild(focusBtn);
    }

    const editBtn = createEl("button", {
      className: "btn btn-ghost btn-sm",
      text: "Edit",
      attrs: { type: "button", "aria-label": `Edit ${task.title}` }
    });
    editBtn.addEventListener("click", () => openTaskDialog(task));

    const deleteBtn = createEl("button", {
      className: "btn btn-ghost btn-sm text-danger",
      text: "Delete",
      attrs: { type: "button", "aria-label": `Delete ${task.title}` }
    });
    deleteBtn.addEventListener("click", () => deleteTask(task.id));

    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);

    topRow.appendChild(leftGroup);
    topRow.appendChild(actions);
    card.appendChild(topRow);

    // Metadata badges & status selector
    const metaRow = createEl("div", { className: "task-meta-row" });
    const badges = createEl("div", { className: "task-badges" });

    const prioLabel = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
    badges.appendChild(
      createEl("span", {
        className: `badge badge-${task.priority}`,
        text: `${prioLabel} Priority`
      })
    );
    badges.appendChild(
      createEl("span", {
        className: "badge badge-category",
        text: task.category
      })
    );

    const dueInfo = formatDueDate(task.dueDate, isDone);
    if (dueInfo) {
      const stateClass = dueInfo.state === "normal" ? "" : ` ${dueInfo.state}`;
      badges.appendChild(
        createEl("span", {
          className: `badge badge-due${stateClass}`,
          text: dueInfo.text
        })
      );
    }

    if (task.focusSessions > 0) {
      badges.appendChild(
        createEl("span", {
          className: "badge badge-sessions",
          text: `${task.focusSessions} focus ${task.focusSessions === 1 ? "session" : "sessions"}`
        })
      );
    }

    metaRow.appendChild(badges);

    const statusSelect = createEl("select", {
      className: "task-status-select",
      attrs: { "aria-label": `Change status of ${task.title}` }
    });
    Object.entries(STATUS_LABELS).forEach(([val, label]) => {
      const option = createEl("option", { text: label, attrs: { value: val } });
      if (val === task.status) option.selected = true;
      statusSelect.appendChild(option);
    });
    statusSelect.addEventListener("change", () => {
      updateTaskStatus(task.id, statusSelect.value);
    });

    metaRow.appendChild(statusSelect);
    card.appendChild(metaRow);

    // Subtasks inline checklist
    if (task.subtasks.length > 0) {
      const completedSub = task.subtasks.filter((s) => s.done).length;
      const isExpanded = state.expandedSubtasks.has(task.id);
      const subBox = createEl("div", { className: "subtasks-box" });

      const toggleBtn = createEl("button", {
        className: "subtasks-toggle",
        text: `${isExpanded ? "▾" : "▸"} Subtasks (${completedSub}/${task.subtasks.length})`,
        attrs: { type: "button", "aria-expanded": String(isExpanded) }
      });
      toggleBtn.addEventListener("click", () => {
        if (state.expandedSubtasks.has(task.id)) {
          state.expandedSubtasks.delete(task.id);
        } else {
          state.expandedSubtasks.add(task.id);
        }
        render();
      });
      subBox.appendChild(toggleBtn);

      if (isExpanded) {
        const ul = createEl("ul", { className: "subtask-items", attrs: { role: "list" } });
        task.subtasks.forEach((sub) => {
          const li = createEl("li", { className: `subtask-item${sub.done ? " done" : ""}` });
          const subCb = createEl("input", {
            attrs: {
              type: "checkbox",
              "aria-label": `Toggle subtask ${sub.title}`
            }
          });
          subCb.checked = sub.done;
          subCb.addEventListener("change", () => {
            toggleSubtask(task.id, sub.id);
          });
          li.appendChild(subCb);
          li.appendChild(createEl("span", { text: sub.title }));
          ul.appendChild(li);
        });
        subBox.appendChild(ul);
      }

      card.appendChild(subBox);
    }

    return card;
  }

  function render() {
    const meta = VIEW_META[state.view] || VIEW_META.all;
    el.viewTitle.textContent = meta.title;
    el.viewSubtitle.textContent = meta.subtitle;

    updateCountsAndStats();
    timerCtrl.syncTaskOptions(state.tasks);

    const visibleTasks = getFilteredTasks();
    const isBoard = state.prefs.layout === "board";

    el.listContainer.textContent = "";
    el.colTodo.textContent = "";
    el.colInProgress.textContent = "";
    el.colDone.textContent = "";

    if (visibleTasks.length === 0) {
      el.listContainer.classList.add("hidden");
      el.boardContainer.classList.add("hidden");
      el.emptyState.classList.remove("hidden");

      const hasAnyTasks = state.tasks.length > 0;
      el.emptyTitle.textContent = hasAnyTasks
        ? "No tasks match your current filters"
        : "Your workspace is empty";
      el.emptySubtitle.textContent = hasAnyTasks
        ? "Try clearing search terms, switching view, or adding a new task."
        : "Create your first task or load demo tasks to explore FocusFlow.";
      el.emptyClearFiltersBtn.classList.toggle("hidden", !hasAnyTasks);
      return;
    }

    el.emptyState.classList.add("hidden");

    if (!isBoard) {
      el.listContainer.classList.remove("hidden");
      el.boardContainer.classList.add("hidden");
      visibleTasks.forEach((task) => {
        el.listContainer.appendChild(createTaskCard(task, false));
      });
    } else {
      el.listContainer.classList.add("hidden");
      el.boardContainer.classList.remove("hidden");

      const buckets = { todo: [], "in-progress": [], done: [] };
      visibleTasks.forEach((task) => {
        (buckets[task.status] || buckets.todo).push(task);
      });

      buckets.todo.forEach((t) => el.colTodo.appendChild(createTaskCard(t, true)));
      buckets["in-progress"].forEach((t) => el.colInProgress.appendChild(createTaskCard(t, true)));
      buckets.done.forEach((t) => el.colDone.appendChild(createTaskCard(t, true)));

      el.colCountTodo.textContent = String(buckets.todo.length);
      el.colCountInProgress.textContent = String(buckets["in-progress"].length);
      el.colCountDone.textContent = String(buckets.done.length);
    }
  }

  function persistAndRender() {
    storage.saveTasks(state.tasks);
    render();
  }

  function updateTaskStatus(taskId, nextStatus) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task || task.status === nextStatus) return;
    task.status = nextStatus;
    persistAndRender();
  }

  function toggleSubtask(taskId, subtaskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    const sub = task.subtasks.find((s) => s.id === subtaskId);
    if (!sub) return;
    sub.done = !sub.done;
    persistAndRender();
  }

  function deleteTask(taskId) {
    const index = state.tasks.findIndex((t) => t.id === taskId);
    if (index === -1) return;
    const [removed] = state.tasks.splice(index, 1);
    persistAndRender();

    showToast(`Deleted "${removed.title}"`, () => {
      state.tasks.splice(Math.min(index, state.tasks.length), 0, removed);
      persistAndRender();
    });
  }

  function clearCompletedTasks() {
    const completed = state.tasks.filter((t) => t.status === "done");
    if (completed.length === 0) return;
    const snapshot = state.tasks.slice();
    state.tasks = state.tasks.filter((t) => t.status !== "done");
    persistAndRender();

    showToast(`Cleared ${completed.length} completed ${completed.length === 1 ? "task" : "tasks"}`, () => {
      state.tasks = snapshot;
      persistAndRender();
    });
  }

  // Modal & Subtask Builder
  function renderDraftSubtasks() {
    el.dialogSubtaskList.textContent = "";
    state.draftSubtasks.forEach((sub, idx) => {
      const li = createEl("li", { className: "dialog-subtask-item" });
      const left = createEl("label", { className: "subtask-item" });
      const cb = createEl("input", { attrs: { type: "checkbox" } });
      cb.checked = sub.done;
      cb.addEventListener("change", () => {
        sub.done = cb.checked;
      });
      left.appendChild(cb);
      left.appendChild(createEl("span", { text: sub.title }));

      const removeBtn = createEl("button", {
        className: "btn btn-ghost btn-sm text-danger",
        text: "Remove",
        attrs: { type: "button" }
      });
      removeBtn.addEventListener("click", () => {
        state.draftSubtasks.splice(idx, 1);
        renderDraftSubtasks();
      });

      li.appendChild(left);
      li.appendChild(removeBtn);
      el.dialogSubtaskList.appendChild(li);
    });
  }

  function addDraftSubtask() {
    const text = el.subtaskDraftInput.value.trim();
    if (!text) return;
    state.draftSubtasks.push({
      id: storage.createId(),
      title: text.slice(0, 100),
      done: false
    });
    el.subtaskDraftInput.value = "";
    renderDraftSubtasks();
    el.subtaskDraftInput.focus();
  }

  function openTaskDialog(task = null) {
    closeMobileSidebar();
    const isEdit = Boolean(task);
    el.dialogTitle.textContent = isEdit ? "Edit Task" : "New Task";
    el.taskIdInput.value = isEdit ? task.id : "";
    el.taskTitleInput.value = isEdit ? task.title : "";
    el.taskDescInput.value = isEdit ? task.description : "";
    el.taskStatusInput.value = isEdit ? task.status : "todo";
    el.taskPriorityInput.value = isEdit ? task.priority : "medium";
    el.taskCategoryInput.value = isEdit
      ? task.category
      : state.category !== "all"
      ? state.category
      : "Work";
    el.taskDueInput.value = isEdit
      ? task.dueDate
      : state.view === "today"
      ? storage.toLocalISODate(new Date())
      : "";
    state.draftSubtasks = isEdit
      ? task.subtasks.map((s) => ({ ...s }))
      : [];
    el.subtaskDraftInput.value = "";
    renderDraftSubtasks();

    if (typeof el.dialog.showModal === "function") {
      el.dialog.showModal();
    } else {
      el.dialog.setAttribute("open", "");
    }
    el.taskTitleInput.focus();
  }

  function closeTaskDialog() {
    if (typeof el.dialog.close === "function" && el.dialog.open) {
      el.dialog.close();
    } else {
      el.dialog.removeAttribute("open");
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    const title = el.taskTitleInput.value.trim();
    if (!title) {
      el.taskTitleInput.focus();
      return;
    }

    const existingId = el.taskIdInput.value;
    const payload = {
      title: title.slice(0, 120),
      description: el.taskDescInput.value.trim().slice(0, 500),
      status: el.taskStatusInput.value,
      priority: el.taskPriorityInput.value,
      category: el.taskCategoryInput.value,
      dueDate: el.taskDueInput.value,
      subtasks: state.draftSubtasks.map((s) => ({ ...s }))
    };

    if (existingId) {
      const target = state.tasks.find((t) => t.id === existingId);
      if (target) {
        Object.assign(target, payload);
        showToast("Task updated");
      }
    } else {
      state.tasks.unshift({
        id: storage.createId(),
        ...payload,
        focusSessions: 0,
        createdAt: Date.now()
      });
      showToast("Task created");
    }

    closeTaskDialog();
    persistAndRender();
  }

  // Export & Import JSON
  function exportTasksJSON() {
    const data = {
      app: "FocusFlow",
      exportedAt: new Date().toISOString(),
      tasks: state.tasks
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `focusflow-tasks-${storage.toLocalISODate(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Exported tasks as JSON");
  }

  function importTasksJSON(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.tasks) ? parsed.tasks : null;
        if (!list) {
          showToast("Invalid JSON format: expected an array of tasks");
          return;
        }
        const normalized = list.map(storage.normalizeTask).filter(Boolean);
        if (normalized.length === 0) {
          showToast("No valid tasks found in file");
          return;
        }
        state.tasks = normalized;
        persistAndRender();
        showToast(`Imported ${normalized.length} tasks`);
      } catch (_err) {
        showToast("Could not parse JSON file");
      }
    };
    reader.readAsText(file);
  }

  function openMobileSidebar() {
    el.sidebar.classList.add("open");
    el.sidebarBackdrop.hidden = false;
    el.openSidebarBtn.setAttribute("aria-expanded", "true");
  }

  function closeMobileSidebar() {
    el.sidebar.classList.remove("open");
    el.sidebarBackdrop.hidden = true;
    el.openSidebarBtn.setAttribute("aria-expanded", "false");
  }

  function resetAllFilters() {
    state.view = "all";
    state.category = "all";
    state.priority = "all";
    state.search = "";
    el.searchInput.value = "";
    document.querySelectorAll("[data-view]").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === "all");
    });
    document.querySelectorAll("[data-category]").forEach((b) => {
      b.classList.toggle("active", b.dataset.category === "all");
    });
    document.querySelectorAll("[data-priority]").forEach((b) => {
      b.classList.toggle("active", b.dataset.priority === "all");
    });
    render();
  }

  // Initialize Focus Timer Controller
  const timerCtrl = timer.createTimerController({
    isSoundEnabled: () => state.prefs.soundEnabled,
    onSoundToggle: () => {
      state.prefs.soundEnabled = !state.prefs.soundEnabled;
      storage.savePrefs(state.prefs);
      timerCtrl.syncSoundUI(state.prefs.soundEnabled);
    },
    onSessionComplete: ({ mode, durationMinutes, taskId }) => {
      if (mode === "focus") {
        state.stats.sessions += 1;
        state.stats.minutes += durationMinutes;
        storage.saveStats(state.stats);
        if (taskId) {
          const linked = state.tasks.find((t) => t.id === taskId);
          if (linked) {
            linked.focusSessions += 1;
            storage.saveTasks(state.tasks);
          }
        }
        render();
        showToast(`Focus session complete (+${durationMinutes}m)! Time for a short break.`);
      } else {
        showToast("Break finished! Ready for your next focus session.");
      }
    }
  });

  // Setup Drag & Drop Zones for Kanban Columns
  document.querySelectorAll(".kanban-dropzone").forEach((zone) => {
    zone.addEventListener("dragover", (event) => {
      event.preventDefault();
      zone.classList.add("drag-over");
    });
    zone.addEventListener("dragleave", () => {
      zone.classList.remove("drag-over");
    });
    zone.addEventListener("drop", (event) => {
      event.preventDefault();
      zone.classList.remove("drag-over");
      const droppedId =
        (event.dataTransfer && event.dataTransfer.getData("text/plain")) || state.draggedTaskId;
      const targetStatus = zone.dataset.status;
      if (droppedId && targetStatus) {
        updateTaskStatus(droppedId, targetStatus);
      }
    });
  });

  // Navigation & Filter Bindings
  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = btn.dataset.view;
      document.querySelectorAll("[data-view]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      closeMobileSidebar();
      render();
    });
  });

  document.querySelectorAll("[data-category]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.category = btn.dataset.category;
      document.querySelectorAll("[data-category]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      closeMobileSidebar();
      render();
    });
  });

  document.querySelectorAll("[data-priority]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.priority = btn.dataset.priority;
      document.querySelectorAll("[data-priority]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      render();
    });
  });

  el.searchInput.addEventListener("input", () => {
    state.search = el.searchInput.value;
    render();
  });

  el.sortSelect.addEventListener("change", () => {
    state.sort = el.sortSelect.value;
    render();
  });

  el.layoutListBtn.addEventListener("click", () => {
    state.prefs.layout = "list";
    storage.savePrefs(state.prefs);
    applyLayout("list");
    render();
  });

  el.layoutBoardBtn.addEventListener("click", () => {
    state.prefs.layout = "board";
    storage.savePrefs(state.prefs);
    applyLayout("board");
    render();
  });

  el.themeToggleBtn.addEventListener("click", () => {
    state.prefs.theme = state.prefs.theme === "dark" ? "light" : "dark";
    storage.savePrefs(state.prefs);
    applyTheme(state.prefs.theme);
  });

  el.newTaskBtn.addEventListener("click", () => openTaskDialog());
  el.emptyCreateBtn.addEventListener("click", () => openTaskDialog());
  el.emptyClearFiltersBtn.addEventListener("click", resetAllFilters);
  el.clearCompletedBtn.addEventListener("click", clearCompletedTasks);

  el.exportBtn.addEventListener("click", exportTasksJSON);
  el.importInput.addEventListener("change", () => {
    const file = el.importInput.files && el.importInput.files[0];
    importTasksJSON(file);
    el.importInput.value = "";
  });

  el.resetDemoBtn.addEventListener("click", () => {
    const previous = state.tasks.slice();
    state.tasks = storage.getDemoTasks();
    persistAndRender();
    showToast("Demo tasks restored", () => {
      state.tasks = previous;
      persistAndRender();
    });
  });

  // Modal listeners
  el.taskForm.addEventListener("submit", handleFormSubmit);
  el.dialogCloseBtn.addEventListener("click", closeTaskDialog);
  el.dialogCancelBtn.addEventListener("click", closeTaskDialog);
  el.addSubtaskBtn.addEventListener("click", addDraftSubtask);
  el.subtaskDraftInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addDraftSubtask();
    }
  });
  el.dialog.addEventListener("click", (event) => {
    if (event.target === el.dialog) {
      closeTaskDialog();
    }
  });

  // Mobile sidebar listeners
  el.openSidebarBtn.addEventListener("click", openMobileSidebar);
  el.closeSidebarBtn.addEventListener("click", closeMobileSidebar);
  el.sidebarBackdrop.addEventListener("click", closeMobileSidebar);

  // Global keyboard shortcuts
  document.addEventListener("keydown", (event) => {
    const tag = document.activeElement ? document.activeElement.tagName : "";
    const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

    if (event.key === "Escape") {
      closeMobileSidebar();
      if (el.dialog.open) closeTaskDialog();
      return;
    }

    if (isTyping || el.dialog.open || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (event.key === "/") {
      event.preventDefault();
      el.searchInput.focus();
    } else if (event.key.toLowerCase() === "n") {
      event.preventDefault();
      openTaskDialog();
    }
  });

  // Initial Paint
  applyTheme(state.prefs.theme);
  applyLayout(state.prefs.layout);
  timerCtrl.syncSoundUI(state.prefs.soundEnabled);
  render();
})();
