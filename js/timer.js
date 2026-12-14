(function () {
  "use strict";

  const MODES = {
    focus: { label: "Focus", durationSec: 25 * 60 },
    short: { label: "Short Break", durationSec: 5 * 60 },
    long: { label: "Long Break", durationSec: 15 * 60 }
  };

  const RING_CIRCUMFERENCE = 2 * Math.PI * 52; // r = 52 in index.html SVG

  /**
   * Play a gentle completion chime using the Web Audio API (no external audio files).
   */
  function playChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + idx * 0.14;
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.38);
      });
    } catch (_err) {
      // Audio playback may be restricted if un-interacted
    }
  }

  /**
   * Create and manage the Pomodoro Focus Timer widget.
   * @param {object} options
   * @param {function} options.onSessionComplete Callback receiving ({ mode, durationMinutes, taskId })
   * @param {function} options.isSoundEnabled Returns boolean whether chime should play
   * @param {function} options.onSoundToggle Called when user toggles sound button
   */
  function createTimerController(options) {
    const displayEl = document.getElementById("timer-display");
    const statusEl = document.getElementById("timer-status-label");
    const ringEl = document.getElementById("timer-ring-progress");
    const toggleBtn = document.getElementById("timer-toggle-btn");
    const resetBtn = document.getElementById("timer-reset-btn");
    const taskSelectEl = document.getElementById("timer-task-select");
    const soundBtn = document.getElementById("timer-sound-btn");
    const modeButtons = Array.from(document.querySelectorAll(".timer-mode-btn"));

    let currentMode = "focus";
    let remainingSec = MODES.focus.durationSec;
    let isRunning = false;
    let endTimestamp = 0;
    let intervalId = null;

    function formatTime(totalSeconds) {
      const mins = Math.floor(totalSeconds / 60);
      const secs = totalSeconds % 60;
      return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }

    function updateUI() {
      const total = MODES[currentMode].durationSec;
      const ratio = total > 0 ? remainingSec / total : 0;
      const offset = RING_CIRCUMFERENCE * (1 - ratio);

      displayEl.textContent = formatTime(remainingSec);
      ringEl.style.strokeDasharray = String(RING_CIRCUMFERENCE);
      ringEl.style.strokeDashoffset = String(offset);

      if (isRunning) {
        statusEl.textContent = `${MODES[currentMode].label} · Active`;
        toggleBtn.textContent = "Pause";
        document.title = `${formatTime(remainingSec)} · FocusFlow`;
      } else {
        statusEl.textContent = remainingSec === total ? "Ready" : "Paused";
        toggleBtn.textContent = currentMode === "focus" ? "Start Focus" : "Start Break";
        document.title = "FocusFlow — Task & Productivity Workspace";
      }

      modeButtons.forEach((btn) => {
        const active = btn.dataset.mode === currentMode;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-selected", String(active));
      });
    }

    function stopInterval() {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
      isRunning = false;
    }

    function completeCycle() {
      stopInterval();
      const finishedMode = currentMode;
      const durationMinutes = Math.round(MODES[finishedMode].durationSec / 60);
      const linkedTaskId = taskSelectEl.value || null;

      if (options.isSoundEnabled()) {
        playChime();
      }

      if (typeof options.onSessionComplete === "function") {
        options.onSessionComplete({
          mode: finishedMode,
          durationMinutes,
          taskId: linkedTaskId
        });
      }

      // Auto-advance between Focus and Short Break without auto-starting
      setMode(finishedMode === "focus" ? "short" : "focus");
    }

    function tick() {
      const msLeft = endTimestamp - Date.now();
      const secsLeft = Math.max(0, Math.ceil(msLeft / 1000));
      remainingSec = secsLeft;
      updateUI();
      if (secsLeft <= 0) {
        completeCycle();
      }
    }

    function start() {
      if (isRunning) return;
      isRunning = true;
      endTimestamp = Date.now() + remainingSec * 1000;
      updateUI();
      intervalId = setInterval(tick, 250);
    }

    function pause() {
      if (!isRunning) return;
      tick();
      stopInterval();
      updateUI();
    }

    function reset() {
      stopInterval();
      remainingSec = MODES[currentMode].durationSec;
      updateUI();
    }

    function setMode(mode) {
      if (!MODES[mode]) return;
      stopInterval();
      currentMode = mode;
      remainingSec = MODES[mode].durationSec;
      updateUI();
    }

    function focusTask(taskId) {
      if (taskId) {
        taskSelectEl.value = taskId;
      }
      setMode("focus");
      start();
    }

    function syncSoundUI(enabled) {
      soundBtn.setAttribute("aria-pressed", String(enabled));
      soundBtn.title = enabled ? "Sound chime enabled" : "Sound chime muted";
      soundBtn.style.opacity = enabled ? "1" : "0.5";
    }

    function syncTaskOptions(tasks) {
      const previous = taskSelectEl.value;
      while (taskSelectEl.options.length > 1) {
        taskSelectEl.remove(1);
      }
      tasks
        .filter((t) => t.status !== "done")
        .forEach((task) => {
          const opt = document.createElement("option");
          opt.value = task.id;
          opt.textContent = task.title;
          taskSelectEl.appendChild(opt);
        });
      if (previous && Array.from(taskSelectEl.options).some((o) => o.value === previous)) {
        taskSelectEl.value = previous;
      }
    }

    // Event Bindings
    toggleBtn.addEventListener("click", () => {
      if (isRunning) {
        pause();
      } else {
        start();
      }
    });

    resetBtn.addEventListener("click", reset);

    modeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        setMode(btn.dataset.mode);
      });
    });

    soundBtn.addEventListener("click", () => {
      if (typeof options.onSoundToggle === "function") {
        options.onSoundToggle();
      }
    });

    updateUI();

    return {
      syncTaskOptions,
      syncSoundUI,
      focusTask,
      reset
    };
  }

  window.FocusFlow = window.FocusFlow || {};
  window.FocusFlow.timer = {
    createTimerController
  };
})();
