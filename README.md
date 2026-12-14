# FocusFlow — Task & Productivity Workspace

A responsive, zero-dependency **HTML5, CSS3, and Vanilla JavaScript** task management and Pomodoro focus workspace.

## Live Demo

- **Live App**: https://focusflow-task-app.vercel.app

## Features

- **Semantic HTML5 Architecture**: Accessible landmarks (`<aside>`, `<header>`, `<main>`, `<section>`, `<article>`), native `<dialog>` task editor, `<progress>` indicators, and ARIA live regions.
- **Modern CSS3 Design System**: CSS Custom Properties with persistent **Light & Dark Themes**, CSS Grid & Flexbox responsive layouts, Kanban board view, smooth transitions, and `prefers-reduced-motion` support.
- **Task & Subtask Management**: Create, edit, delete (with **Undo** toast), categorize (`Work`, `Study`, `Personal`, `Health`), prioritize (`High`, `Medium`, `Low`), set due dates with automatic **Overdue / Due Today** highlights, and toggle inline subtasks.
- **Dual Views**: Switch seamlessly between **List View** and **Kanban Board View** (`To Do`, `In Progress`, `Done`) with drag-and-drop and dropdown status controls.
- **Integrated Pomodoro Focus Timer**: SVG progress ring, `Focus (25m)` / `Short Break (5m)` / `Long Break (15m)` modes, Web Audio API chime, and automatic session tracking linked to tasks.
- **Offline-First Persistence & Data Portability**: Saves tasks, theme, layout, and focus metrics in `localStorage`, plus one-click **JSON Export / Import** and demo data reset.
- **Keyboard Shortcuts**:
  - `N` — Open New Task dialog
  - `/` — Focus search bar
  - `Esc` — Close active modal or mobile drawer

## Project Structure

```text
.
├── index.html       # Semantic HTML5 markup & accessible modal structure
├── css/
│   └── styles.css   # CSS3 tokens, themes, responsive grid, Kanban & UI styles
├── js/
│   ├── storage.js   # localStorage persistence, schema validation, demo data
│   ├── timer.js     # Drift-free Pomodoro focus timer & Web Audio chime
│   └── app.js       # State management, filtering, sorting, drag & drop, DOM rendering
└── README.md
```

## Running Locally

Open `index.html` directly in any modern browser, or serve it with any static server:

```bash
npx serve .
```
