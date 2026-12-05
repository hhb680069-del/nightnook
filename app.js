(() => {
  "use strict";

  const STORAGE_KEY = "nightnook:v1";
  const DB_NAME = "nightnook-audio";
  const DB_STORE = "customSounds";
  const MAX_CUSTOM_AUDIO_BYTES = 20 * 1024 * 1024;
  const AUDIO_CACHE_NAME = "nightnook-audio-v1";
  const PLAYBACK_TIMEOUT_MS = 12000;
  const DEFAULT_END_DURATION_SECONDS = 12;
  const MAX_END_DURATION_SECONDS = 3600;
  const SOUND_BASE = "assets/sounds/";
  const PRESETS = {
    focus: [25, 45, 60],
    break: [5, 10, 15],
  };
  const DEFAULT_END_SOUND = { kind: "builtin", id: "alarm" };
  const ALL_SOUNDS = window.NIGHTNOOK_SOUNDS || [];

  const SOUND_INDEX = new Map();
  ALL_SOUNDS.forEach((category) => {
    category.sounds.forEach((sound) => {
      SOUND_INDEX.set(sound.id, { ...sound, categoryId: category.id, categoryTitle: category.title });
    });
  });

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const el = {
    dateLabel: $("#dateLabel"),
    topPhase: $("#topPhase"),
    notifyButton: $("#notifyButton"),
    settingsButton: $("#settingsButton"),
    todoTitle: $("#todoTitle"),
    todoCount: $("#todoCount"),
    todoForm: $("#todoForm"),
    todoInput: $("#todoInput"),
    todoList: $("#todoList"),
    todoEmpty: $("#todoEmpty"),
    todoProgressLabel: $("#todoProgressLabel"),
    todoProgressBar: $("#todoProgressBar"),
    todoSettingsButton: $("#todoSettingsButton"),
    focusTab: $("#focusTab"),
    breakTab: $("#breakTab"),
    timerKicker: $("#timerKicker"),
    timerHeading: $("#timerHeading"),
    timerDisplay: $("#timerDisplay"),
    timerMinutes: $("#timerMinutes"),
    timerSeconds: $("#timerSeconds"),
    timerMeta: $("#timerMeta"),
    resetButton: $("#resetButton"),
    primaryButton: $("#primaryButton"),
    primaryIcon: $("#primaryIcon use"),
    primaryText: $("#primaryText"),
    switchButton: $("#switchButton"),
    durationRow: $("#durationRow"),
    customDurationButton: $("#customDurationButton"),
    customDurationForm: $("#customDurationForm"),
    customDurationInput: $("#customDurationInput"),
    customDurationSeconds: $("#customDurationSeconds"),
    customDurationCancel: $("#customDurationCancel"),
    sessionNote: $("#sessionNote"),
    sessionNoteTitle: $("#sessionNoteTitle"),
    sessionNoteText: $("#sessionNoteText"),
    sessionNoteButton: $("#sessionNoteButton"),
    sessionNoteClose: $("#sessionNoteClose"),
    timerHint: $("#timerHint"),
    activeSoundCount: $("#activeSoundCount"),
    activeSounds: $("#activeSounds"),
    soundEmpty: $("#soundEmpty"),
    resumeAudio: $("#resumeAudio"),
    resumeAudioButton: $("#resumeAudioButton"),
    masterVolume: $("#masterVolume"),
    masterVolumeValue: $("#masterVolumeValue"),
    soundLibraryButton: $("#soundLibraryButton"),
    stopAllSounds: $("#stopAllSounds"),
    sessionFooter: $("#sessionFooter"),
    footerDuration: $("#footerDuration"),
    mobileSoundCount: $("#mobileSoundCount"),
    mobileSoundButton: $("#mobileSoundButton"),
    soundOverlay: $("#soundOverlay"),
    soundSheet: $("#soundOverlay .sheet"),
    soundSearch: $("#soundSearch"),
    categoryStrip: $("#categoryStrip"),
    mobileActiveSounds: $("#mobileActiveSounds"),
    soundGroups: $("#soundGroups"),
    licenseButton: $("#licenseButton"),
    settingsOverlay: $("#settingsOverlay"),
    settingsSheet: $("#settingsOverlay .sheet"),
    defaultFocusInput: $("#defaultFocusInput"),
    defaultBreakInput: $("#defaultBreakInput"),
    notificationState: $("#notificationState"),
    notificationSwitch: $("#notificationSwitch"),
    endSoundLabel: $("#endSoundLabel"),
    endDurationInput: $("#endDurationInput"),
    chooseEndSound: $("#chooseEndSound"),
    testEndSound: $("#testEndSound"),
    testEndSoundIcon: $("#testEndSoundIcon"),
    importEndSound: $("#importEndSound"),
    endSoundFile: $("#endSoundFile"),
    openTodoSettings: $("#openTodoSettings"),
    creditsButton: $("#creditsButton"),
    installCard: $("#installCard"),
    installTitle: $("#installTitle"),
    installStatus: $("#installStatus"),
    installProgress: $("#installProgress"),
    installProgressText: $("#installProgressText"),
    installProgressValue: $("#installProgressValue"),
    installProgressBar: $("#installProgressBar"),
    installActions: $("#settingsOverlay .install-actions"),
    installAppButton: $("#installAppButton"),
    downloadAudioButton: $("#downloadAudioButton"),
    installFallback: $("#installFallback"),
    endSoundOverlay: $("#endSoundOverlay"),
    endSoundSheet: $("#endSoundOverlay .sheet"),
    endSoundSearch: $("#endSoundSearch"),
    endSoundList: $("#endSoundList"),
    importEndSoundFromPicker: $("#importEndSoundFromPicker"),
    todoSettingsOverlay: $("#todoSettingsOverlay"),
    todoSettingsSheet: $("#todoSettingsOverlay .sheet"),
    clearCompletedButton: $("#clearCompletedButton"),
    clearTodayButton: $("#clearTodayButton"),
    creditsOverlay: $("#creditsOverlay"),
    creditsSheet: $("#creditsOverlay .sheet"),
    confirmOverlay: $("#confirmOverlay"),
    confirmDialog: $("#confirmOverlay .confirm-dialog"),
    confirmTitle: $("#confirmTitle"),
    confirmText: $("#confirmText"),
    confirmCancel: $("#confirmCancel"),
    confirmOk: $("#confirmOk"),
    toastRegion: $("#toastRegion"),
    dust: $("#dust"),
  };

  const defaultState = () => ({
    todos: {},
    prefs: {
      focusMinutes: 25,
      breakMinutes: 10,
      masterVolume: 0.72,
      notify: false,
      endSound: { ...DEFAULT_END_SOUND },
      endVolume: 0.7,
      endDurationSeconds: DEFAULT_END_DURATION_SECONDS,
    },
    sound: {
      active: {},
      paused: {},
      playing: false,
    },
    sessions: {},
  });

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        prefs: { ...base.prefs, ...(parsed.prefs || {}) },
        sound: {
          ...base.sound,
          ...(parsed.sound || {}),
          paused: parsed.sound?.paused || {},
        },
        todos: parsed.todos || {},
        sessions: parsed.sessions || {},
      };
    } catch (error) {
      console.warn("Could not load saved state", error);
      return defaultState();
    }
  }

  let state = loadState();
  let dateKey = getDateKey();
  let mode = "focus";
  let running = false;
  let remainingMs = state.prefs.focusMinutes * 60 * 1000;
  let endAt = null;
  let tickHandle = null;
  let lastRenderedSecond = null;
  let editingTodoId = null;
  let openMenuTodoId = null;
  let libraryFilter = "all";
  let lastFocusWasLibrary = false;
  const durationSettings = {
    focus: state.prefs.focusMinutes * 60,
    break: state.prefs.breakMinutes * 60,
  };
  const durationWasCustom = { focus: false, break: false };

  const audioMap = new Map();
  let endAudio = null;
  let endAudioTimer = null;
  let endAudioTimers = [];
  let customEndObjectUrl = null;
  let customEndBlob = null;
  let storedCustomEndName = "";
  let overlayStack = [];
  let confirmResolver = null;
  let lastFocusedBeforeOverlay = null;
  let dateCheckHandle = null;
  let soundErrorIds = new Set();
  const playbackTimers = new Map();
  const audioObjectUrls = new Map();
  let installPrompt = null;
  let audioDownloading = false;
  let pendingAppUpdate = false;
  const audioStates = new Map();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn("Could not save state", error);
      toast("本地存储空间不足，最新设置可能没有保存。");
    }
  }

  function getDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function localTimestampMs(date = new Date()) {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      date.getHours(),
      date.getMinutes(),
      date.getSeconds(),
      date.getMilliseconds()
    ).getTime();
  }

  function ensureToday() {
    if (!state.todos[dateKey]) state.todos[dateKey] = [];
    if (!state.sessions[dateKey]) state.sessions[dateKey] = { completed: 0, focusSeconds: 0 };
    return state.todos[dateKey];
  }

  function getTodayTodos() {
    return ensureToday();
  }

  function getTodayStats() {
    ensureToday();
    return state.sessions[dateKey];
  }

  function escapeHtml(text) {
    return String(text)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function soundById(id) {
    return SOUND_INDEX.get(id);
  }

  function soundPath(sound) {
    return `${SOUND_BASE}${sound.file}`;
  }

  function categoryIcon(icon) {
    return `<svg class="icon" aria-hidden="true"><use href="#i-${icon}"></use></svg>`;
  }

  function icon(name, className = "icon") {
    return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function formatDate() {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date());
    } catch {
      return new Date().toDateString();
    }
  }

  function formatClock(totalSeconds) {
    const seconds = Math.max(0, Math.ceil(totalSeconds));
    return {
      minutes: String(Math.floor(seconds / 60)).padStart(2, "0"),
      seconds: String(seconds % 60).padStart(2, "0"),
    };
  }

  function spokenTime(totalSeconds) {
    const seconds = Math.max(0, Math.ceil(totalSeconds));
    return `${Math.floor(seconds / 60)}分${seconds % 60}秒`;
  }

  function currentDurationMs() {
    return durationSettings[mode] * 1000;
  }

  function modeLabel() {
    return mode === "focus" ? "专注" : "休息";
  }

  function currentMinutes() {
    return Math.round(durationSettings[mode] / 60);
  }

  function currentDurationLabel() {
    const seconds = durationSettings[mode];
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (!secs) return `${mins} 分钟`;
    if (!mins) return `${secs} 秒`;
    return `${mins} 分 ${String(secs).padStart(2, "0")} 秒`;
  }

  function formatFooterDuration() {
    const seconds = durationSettings[mode];
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (!mins) return `${secs} SEC`;
    return secs ? `${mins}M ${String(secs).padStart(2, "0")}S` : `${mins} MIN`;
  }

  function firstPendingTodo() {
    return getTodayTodos().find((todo) => !todo.done);
  }

  function renderDateAndHeading() {
    el.dateLabel.textContent = formatDate();
    el.topPhase.textContent = mode === "focus" ? "QUIET HOURS" : "REST EASY";
    const pending = firstPendingTodo();
    if (mode === "break") {
      el.timerHeading.textContent = "缓一缓，再出发。";
    } else if (pending) {
      el.timerHeading.textContent = `专注 · ${pending.text}`;
    } else {
      el.timerHeading.textContent = "此刻，只做一件事。";
    }
    el.timerHeading.title = el.timerHeading.textContent;
  }

  function renderTodos() {
    ensureToday();
    const todos = getTodayTodos();
    const done = todos.filter((todo) => todo.done).length;
    el.todoCount.textContent = `${String(done).padStart(2, "0")} / ${String(todos.length).padStart(2, "0")}`;
    const percent = todos.length ? Math.round((done / todos.length) * 100) : 0;
    el.todoProgressLabel.textContent = `${percent}%`;
    el.todoProgressBar.style.width = `${percent}%`;
    el.todoEmpty.hidden = todos.length > 0;
    el.todoList.hidden = todos.length === 0;

    if (!todos.length) {
      el.todoList.innerHTML = "";
      return;
    }

    el.todoList.innerHTML = todos
      .map((todo) => {
        if (editingTodoId === todo.id) {
          return `
            <div class="todo-item" data-id="${escapeHtml(todo.id)}" role="listitem">
              <button class="todo-check ${todo.done ? "done" : ""}" type="button" aria-label="${todo.done ? "标为未完成" : "完成待办"}" data-action="toggle">
                ${icon("check")}
              </button>
              <form class="todo-edit-form" data-edit-form>
                <label class="sr-only" for="edit-${escapeHtml(todo.id)}">编辑待办</label>
                <input id="edit-${escapeHtml(todo.id)}" type="text" maxlength="120" value="${escapeHtml(todo.text)}" autocomplete="off">
                <button type="submit" aria-label="保存">${icon("check")}</button>
                <button type="button" data-action="cancel-edit" aria-label="取消编辑">${icon("close")}</button>
              </form>
            </div>`;
        }

        return `
          <div class="todo-item ${todo.done ? "done" : ""}" data-id="${escapeHtml(todo.id)}" role="listitem">
            <button class="todo-check" type="button" data-action="toggle" aria-pressed="${todo.done}" aria-label="${todo.done ? "标为未完成" : "完成待办"}">
              ${icon("check")}
            </button>
            <div>
              <div class="todo-text" title="${escapeHtml(todo.text)}">${escapeHtml(todo.text)}</div>
              <span class="todo-meta">${todo.done ? "Completed · record kept" : "Open · one thing at a time"}</span>
            </div>
            <button class="todo-menu" type="button" data-action="menu" aria-label="待办操作" aria-haspopup="menu" aria-expanded="${openMenuTodoId === todo.id}">···</button>
            ${openMenuTodoId === todo.id ? `
              <div class="todo-actions-menu" role="menu">
                <button type="button" role="menuitem" data-action="edit">${icon("edit")}编辑</button>
                <button type="button" role="menuitem" class="danger" data-action="delete">${icon("trash")}删除</button>
              </div>` : ""}
          </div>`;
      })
      .join("");

    if (editingTodoId) {
      const input = $(`#edit-${CSS.escape(editingTodoId)}`);
      if (input) {
        input.focus();
        input.select();
      }
    }
  }

  function renderTimer() {
    const remainingSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
    const clock = formatClock(remainingSeconds);
    el.timerMinutes.textContent = clock.minutes;
    el.timerSeconds.textContent = clock.seconds;
    el.timerDisplay.setAttribute("aria-label", spokenTime(remainingSeconds));
    el.timerDisplay.classList.toggle("running", running);
    document.body.classList.toggle("timer-running", running);

    el.focusTab.classList.toggle("active", mode === "focus");
    el.breakTab.classList.toggle("active", mode === "break");
    el.focusTab.setAttribute("aria-selected", String(mode === "focus"));
    el.breakTab.setAttribute("aria-selected", String(mode === "break"));
    el.primaryButton.classList.toggle("running", running);
    el.primaryButton.classList.toggle("break-mode", mode === "break" && !running);

    if (running) {
      el.primaryText.textContent = "暂停";
      el.primaryIcon.setAttribute("href", "#i-pause");
    } else if (remainingMs <= 0) {
      el.primaryText.textContent = mode === "focus" ? "再次专注" : "再次休息";
      el.primaryIcon.setAttribute("href", "#i-play");
    } else if (remainingMs < currentDurationMs() - 500) {
      el.primaryText.textContent = "继续";
      el.primaryIcon.setAttribute("href", "#i-play");
    } else {
      el.primaryText.textContent = mode === "focus" ? "开始专注" : "开始休息";
      el.primaryIcon.setAttribute("href", "#i-play");
    }

    if (remainingMs <= 0) {
    el.primaryText.textContent = mode === "focus" ? "开始休息" : "回到专注";
    }

    const stats = getTodayStats();
    const completed = remainingMs <= 0 ? Math.max(0, stats.completed - (mode === "focus" ? 1 : 0)) : stats.completed;
    const sessionNumber = completed + 1;
    const suffix = mode === "focus" ? `专注 ${currentDurationLabel()}` : `休息 ${currentDurationLabel()}`;
    el.timerMeta.textContent = remainingMs <= 0
      ? `${suffix} · 第 ${sessionNumber} 轮已完成`
      : `${suffix} · 今日第 ${sessionNumber} 轮`;
    el.timerKicker.textContent = mode === "focus"
      ? `QUIET HOURS · SESSION ${String(sessionNumber).padStart(2, "0")}`
      : `REST EASY · AFTER ${String(completed).padStart(2, "0")}`;

    el.sessionFooter.textContent = mode === "focus"
      ? `Session ${String(sessionNumber).padStart(2, "0")}`
      : `Rest ${String(completed).padStart(2, "0")}`;
    el.footerDuration.textContent = `${formatFooterDuration()} ${mode === "focus" ? "FOCUS" : "BREAK"}`;
    el.switchButton.setAttribute("aria-label", mode === "focus" ? "切换到休息" : "切换到专注");
    el.switchButton.setAttribute("title", mode === "focus" ? "休息一下" : "回到专注");

    if (running) {
      document.title = `${clock.minutes}:${clock.seconds} · ${modeLabel()} — 夜隅`;
    } else {
      document.title = "夜隅 NIGHTNOOK · 专注与白噪音";
    }
  }

  function renderDurationChips() {
    const presets = PRESETS[mode];
    const chips = $$(".duration-chip", el.durationRow);
    chips.forEach((chip) => {
      if (chip === el.customDurationButton) {
        chip.classList.toggle("active", durationWasCustom[mode]);
        chip.hidden = false;
        return;
      }
      const minutes = Number(chip.dataset[mode === "focus" ? "focusMinutes" : "breakMinutes"]);
      if (!presets.includes(minutes)) {
        chip.hidden = true;
        return;
      }
      chip.hidden = false;
      chip.textContent = String(minutes);
      chip.classList.toggle("active", !durationWasCustom[mode] && minutes * 60 === durationSettings[mode]);
    });
  }

  function setMode(nextMode, { keepRemaining = false } = {}) {
    if (nextMode === mode && keepRemaining) return;
    const wasRunning = running;
    if (wasRunning) pauseTimerSilently();
    mode = nextMode;
    if (!keepRemaining) {
      remainingMs = currentDurationMs();
      if (wasRunning) {
        endAt = localTimestampMs() + remainingMs;
        running = true;
        startTicking();
      }
    }
    hideSessionNote();
    renderAllTimer();
  }

  function renderAllTimer() {
    renderTimer();
    renderDurationChips();
    renderDateAndHeading();
  }

  function setDuration(seconds, { custom = false } = {}) {
    if (!Number.isFinite(seconds)) return;
    seconds = Math.min(180 * 60, Math.max(1, Math.round(seconds)));
    durationSettings[mode] = seconds;
    durationWasCustom[mode] = custom;
    stopTimer();
    remainingMs = durationSettings[mode] * 1000;
    hideSessionNote();
    renderAllTimer();
  }

  function startTimer() {
    if (remainingMs <= 0) remainingMs = currentDurationMs();
    endAt = localTimestampMs() + remainingMs;
    running = true;
    hideSessionNote();
    startTicking();
    renderTimer();
  }

  function pauseTimerSilently() {
    if (running && endAt) {
      remainingMs = Math.max(0, endAt - localTimestampMs());
    }
    running = false;
    endAt = null;
    stopTicking();
  }

  function pauseTimer() {
    if (!running) return;
    pauseTimerSilently();
    renderTimer();
    maybeApplyAppUpdate();
  }

  function stopTimer() {
    running = false;
    endAt = null;
    stopTicking();
  }

  function resetTimer() {
    stopTimer();
    remainingMs = currentDurationMs();
    hideSessionNote();
    renderAllTimer();
  }

  function startTicking() {
    stopTicking();
    lastRenderedSecond = null;
    tick();
    tickHandle = window.setInterval(tick, 250);
  }

  function stopTicking() {
    if (tickHandle) window.clearInterval(tickHandle);
    tickHandle = null;
  }

  function tick() {
    if (!running || endAt === null) return;
    remainingMs = Math.max(0, endAt - localTimestampMs());
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    if (remainingSeconds !== lastRenderedSecond) {
      lastRenderedSecond = remainingSeconds;
      renderTimer();
    }
    if (remainingMs <= 0) finishSession();
  }

  function finishSession() {
    stopTimer();
    remainingMs = 0;
    hideSessionNote();
    renderTimer();

    if (mode === "focus") {
      const stats = getTodayStats();
      stats.completed += 1;
      stats.focusSeconds += durationSettings.focus;
      saveState();
    }
    renderTimer();

    const isFocus = mode === "focus";
    el.sessionNoteTitle.textContent = isFocus ? "专注完成" : "休息结束";
    el.sessionNoteText.textContent = isFocus
      ? "先停一下。你可以手动开始 10 分钟休息。"
      : "可以回到下一轮专注了。";
    el.sessionNoteButton.textContent = isFocus ? "开始休息" : "回到专注";
    el.sessionNote.hidden = false;
    el.sessionNote.classList.remove("attention");
    void el.sessionNote.offsetWidth;
    el.sessionNote.classList.add("attention");
    renderAllTimer();
    playEndSound();

    if (
      state.prefs.notify &&
      "Notification" in window &&
      Notification.permission === "granted" &&
      document.visibilityState === "hidden"
    ) {
      try {
        new Notification(isFocus ? "专注结束，休息一下吧" : "休息结束", {
          body: isFocus ? "你已经完成一轮专注。准备好后再开始休息。" : "准备好后，回到下一轮专注。",
          tag: "nightnook-session",
          silent: true,
        });
      } catch (error) {
        console.warn("Notification failed", error);
      }
    }
  }

  function hideSessionNote() {
    el.sessionNote.hidden = true;
    maybeApplyAppUpdate();
  }

  function handleNoteAction() {
    switchAfterFinish(mode === "focus" ? "break" : "focus");
  }

  function switchAfterFinish(nextMode) {
    stopTimer();
    mode = nextMode;
    durationWasCustom[mode] = !PRESETS[mode].includes(durationSettings[mode] / 60);
    remainingMs = durationSettings[mode] * 1000;
    hideSessionNote();
    renderAllTimer();
    startTimer();
  }

  function addTodo(text) {
    const value = text.trim();
    if (!value) {
      toast("先写下一件具体的小事。");
      el.todoInput.focus();
      return;
    }
    const todos = getTodayTodos();
    todos.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: value.slice(0, 120),
      done: false,
      createdAt: new Date().toISOString(),
      completedAt: null,
    });
    el.todoInput.value = "";
    saveState();
    renderTodos();
    renderDateAndHeading();
  }

  function toggleTodo(id) {
    const todo = getTodayTodos().find((item) => item.id === id);
    if (!todo) return;
    todo.done = !todo.done;
    todo.completedAt = todo.done ? new Date().toISOString() : null;
    openMenuTodoId = null;
    saveState();
    renderTodos();
    renderDateAndHeading();
  }

  function deleteTodo(id) {
    const todos = getTodayTodos();
    const index = todos.findIndex((todo) => todo.id === id);
    if (index === -1) return;
    todos.splice(index, 1);
    openMenuTodoId = null;
    editingTodoId = null;
    saveState();
    renderTodos();
    renderDateAndHeading();
    toast("待办已删除。");
  }

  function beginEditTodo(id) {
    openMenuTodoId = null;
    editingTodoId = id;
    renderTodos();
  }

  function saveTodoEdit(id, text) {
    const todo = getTodayTodos().find((item) => item.id === id);
    const value = text.trim();
    if (!todo) return;
    if (!value) {
      toast("待办内容不能为空。");
      return;
    }
    todo.text = value.slice(0, 120);
    editingTodoId = null;
    saveState();
    renderTodos();
    renderDateAndHeading();
  }

  function renderSounds() {
    const activeIds = Object.keys(state.sound.active);
    const dormant = !state.sound.playing;
    el.activeSoundCount.textContent = `${activeIds.length} 路`;
    el.mobileSoundCount.textContent = activeIds.length ? `${activeIds.length} 路声音` : "声景未开启";
    el.soundEmpty.hidden = activeIds.length > 0;
    el.activeSounds.hidden = activeIds.length === 0;
    el.stopAllSounds.disabled = activeIds.length === 0;
    el.resumeAudio.hidden = !(activeIds.length > 0 && !state.sound.playing);

    const rowHtml = activeIds
      .map((id) => {
        const sound = soundById(id);
        if (!sound) return "";
        const volume = Math.round((state.sound.active[id] ?? 0.5) * 100);
        const paused = state.sound.paused[id] === true;
        const suspended = dormant || paused;
        const mediaState = audioStates.get(id) || "idle";
        const loading = mediaState === "loading";
        const failed = mediaState === "error";
        const stateLabel = failed ? "加载失败" : loading ? "载入中" : dormant ? "待恢复" : paused ? "已暂停" : "播放中";
        const actionLabel = dormant ? `恢复${sound.labelZh}` : paused ? `继续${sound.labelZh}` : `暂停${sound.labelZh}`;
        const actionTitle = dormant ? "恢复这一路声景" : paused ? "继续播放" : "暂停这一路声音";
        return `
          <div class="active-sound ${paused ? "is-paused" : ""} ${dormant ? "is-dormant" : ""}" data-sound-id="${escapeHtml(id)}">
            <span class="active-sound-icon ${loading ? "is-loading" : ""}" aria-hidden="true">
              ${loading ? `<span class="sound-loader"></span>` : `<span class="sound-eq"><i></i><i></i><i></i></span>`}
            </span>
            <div>
              <div class="active-sound-top">
                <span class="active-sound-name">${escapeHtml(sound.labelZh)}<small>${escapeHtml(sound.label)}</small></span>
                <span class="active-sound-state">${stateLabel}</span>
              </div>
              <label class="sr-only" for="volume-${escapeHtml(id)}">${escapeHtml(sound.labelZh)}音量</label>
              <input class="active-sound-volume" id="volume-${escapeHtml(id)}" data-sound-volume="${escapeHtml(id)}" type="range" min="0" max="100" step="1" value="${volume}">
            </div>
            <div class="active-sound-actions">
              <button class="sound-action ${suspended ? "is-play" : ""}" type="button" data-toggle-sound="${escapeHtml(id)}" aria-label="${actionLabel}" title="${actionTitle}">
                ${icon(loading ? "reset" : suspended || failed ? "play" : "pause")}
              </button>
              <button class="sound-action sound-action-remove" type="button" data-remove-sound="${escapeHtml(id)}" aria-label="移除${escapeHtml(sound.labelZh)}" title="从声景移除">
                ${icon("trash")}
              </button>
            </div>
          </div>`;
      })
      .join("");
    el.activeSounds.innerHTML = rowHtml;
    const mobileList = $(".mobile-active-list", el.mobileActiveSounds);
    if (mobileList) mobileList.innerHTML = rowHtml;
    el.mobileActiveSounds.hidden = activeIds.length === 0;
    el.mobileActiveSounds.setAttribute("aria-hidden", String(activeIds.length === 0));

    renderLibraryTiles();
  }

  function effectiveVolume(perVolume) {
    return Math.max(0, Math.min(1, perVolume * state.prefs.masterVolume));
  }

  function clearPlaybackTimer(id) {
    const timer = playbackTimers.get(id);
    if (timer) window.clearTimeout(timer);
    playbackTimers.delete(id);
  }

  function getAudio(id) {
    if (audioMap.has(id)) return audioMap.get(id);
    const sound = soundById(id);
    if (!sound) return null;
    const audio = document.createElement("audio");
    audio.setAttribute("playsinline", "");
    audio.setAttribute("webkit-playsinline", "");
    audio.preload = "auto";
    audio.crossOrigin = "anonymous";
    audio.loop = true;
    const markReady = () => {
      if (audioStates.get(id) === "loading") {
        audioStates.set(id, "playing");
        clearPlaybackTimer(id);
        renderSounds();
      }
    };
    audio.addEventListener("playing", markReady);
    audio.addEventListener("canplay", markReady);
    audio.addEventListener("stalled", () => {
      if (audioStates.get(id) === "loading") {
        audioStates.set(id, "error");
        toast(`“${sound.labelZh}”加载过慢，请点播放按钮重试。`);
        renderSounds();
      }
    }, { once: true });
    audio.addEventListener("error", () => {
      soundErrorIds.add(id);
      clearPlaybackTimer(id);
      audioStates.set(id, "error");
      if (state.sound.active[id] !== undefined) {
        toast(`“${sound.labelZh}”音频加载失败。`);
        renderSounds();
      }
    });
    audioMap.set(id, audio);
    return audio;
  }

  function syncActiveAudioVolumes() {
    Object.entries(state.sound.active).forEach(([id, volume]) => {
      const audio = audioMap.get(id);
      if (audio) audio.volume = effectiveVolume(volume);
    });
  }

  async function resolvePlaybackUrl(id) {
    if (audioObjectUrls.has(id)) return audioObjectUrls.get(id);
    const sound = soundById(id);
    if (!sound) return null;
    const source = soundPath(sound);
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const audioRequest = new Request(source);
      const cached = await cache.match(audioRequest);
      if (cached) {
        const blob = await cached.blob();
        const url = URL.createObjectURL(new Blob([blob], { type: "audio/mpeg" }));
        audioObjectUrls.set(id, url);
        return url;
      }
    } catch {}
    try {
      const networkRequest = new Request(source);
      const response = await fetch(networkRequest);
      if (response.ok) {
        const blob = await response.blob();
        try {
          const cache = await caches.open(AUDIO_CACHE_NAME);
          await cache.put(networkRequest, new Response(blob, {
            headers: { "Content-Type": sound.file.endsWith(".wav") ? "audio/wav" : "audio/mpeg" },
          }));
        } catch {}
        const url = URL.createObjectURL(new Blob([blob], { type: sound.file.endsWith(".wav") ? "audio/wav" : "audio/mpeg" }));
        audioObjectUrls.set(id, url);
        return url;
      }
    } catch (error) {
      console.warn("Audio fetch failed", source, error);
      if (!navigator.onLine) {
        toast("这段声音尚未下载到手机。请联网，或在设置中下载全部声音后再试。");
      }
    }
    return source;
  }

  async function playAudioForId(id) {
    const audio = getAudio(id);
    if (!audio) return;
    if (state.sound.paused[id]) {
      audio.pause();
      audioStates.set(id, "idle");
      renderSounds();
      return;
    }
    const perVolume = state.sound.active[id] ?? 0.5;
    audio.volume = effectiveVolume(perVolume);
    audioStates.set(id, "loading");
    renderSounds();
    const playbackUrl = await resolvePlaybackUrl(id);
    if (!playbackUrl) {
      audioStates.set(id, "error");
      renderSounds();
      return;
    }
    if (audio.src !== playbackUrl) {
      audio.src = playbackUrl;
      audio.load();
      if (playbackUrl.startsWith("blob:")) {
        audio.addEventListener("loadedmetadata", () => {
          if (state.sound.active[id] !== undefined && !state.sound.paused[id]) {
            const promise = audio.play();
            if (promise?.catch) promise.catch((error) => {
              console.warn("Blob audio play failed", id, error);
              audioStates.set(id, "error");
              renderSounds();
            });
          }
        }, { once: true });
      }
    }
    clearPlaybackTimer(id);
    const timer = window.setTimeout(() => {
      if (audioStates.get(id) === "loading") {
        audioStates.set(id, "error");
        toast("声音加载超时，请检查网络或重新点击播放。");
        renderSounds();
      }
    }, PLAYBACK_TIMEOUT_MS);
    playbackTimers.set(id, timer);
    const promise = audio.play();
    if (promise && typeof promise.catch === "function") {
      promise.catch((error) => {
        console.warn("Audio play failed", id, error);
        audioStates.set(id, "error");
        toast(`“${soundById(id)?.labelZh || "声音"}”未能播放，请点播放按钮重试。`);
        renderSounds();
      });
    }
  }

  function playAllActive() {
    if (!Object.keys(state.sound.active).length) {
      toast("先从声音库选择至少一种声音。");
      openOverlay("soundOverlay");
      return;
    }
    state.sound.paused = {};
    state.sound.playing = true;
    Object.keys(state.sound.active).forEach((id) => {
      if (!state.sound.paused[id]) playAudioForId(id);
    });
    saveState();
    renderSounds();
  }

  function pauseAllActive({ silent = false } = {}) {
    Object.values(audioMap).forEach((audio) => audio.pause());
    Object.keys(state.sound.active).forEach((id) => audioStates.set(id, "idle"));
    Object.keys(state.sound.active).forEach((id) => {
      state.sound.paused[id] = true;
    });
    state.sound.playing = false;
    saveState();
    renderSounds();
    if (!silent && Object.keys(state.sound.active).length) toast("声景已暂停，混音仍然保留。");
  }

  function activateSound(id) {
    const sound = soundById(id);
    if (!sound) return;
    if (state.sound.active[id] === undefined) {
      state.sound.active[id] = 0.55;
    }
    delete state.sound.paused[id];
    state.sound.playing = true;
    saveState();
    renderSounds();
    playAudioForId(id);
  }

  function deactivateSound(id, { silent = false } = {}) {
    const sound = soundById(id);
    delete state.sound.active[id];
    delete state.sound.paused[id];
    const audio = audioMap.get(id);
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    if (!Object.keys(state.sound.active).length) state.sound.playing = false;
    saveState();
    renderSounds();
    if (!silent && sound) toast(`已移除${sound.labelZh}。`);
  }

  function toggleSoundPaused(id) {
    const sound = soundById(id);
    const audio = audioMap.get(id);
    if (!sound || state.sound.active[id] === undefined) return;
    if (audioStates.get(id) === "error") {
      delete state.sound.paused[id];
      audioStates.delete(id);
      saveState();
      renderSounds();
      playAudioForId(id);
      return;
    }
    const dormant = !state.sound.playing;
    if (state.sound.paused[id] || dormant) {
      if (dormant) {
        Object.keys(state.sound.active).forEach((otherId) => {
          if (otherId !== id) state.sound.paused[otherId] = true;
        });
      }
      delete state.sound.paused[id];
      state.sound.playing = true;
      saveState();
      playAudioForId(id);
      renderSounds();
      toast(`继续播放${sound.labelZh}。`);
      return;
    }
    state.sound.paused[id] = true;
    if (audio) audio.pause();
    saveState();
    renderSounds();
    toast(`${sound.labelZh}已暂停，其余声景不受影响。`);
  }

  function toggleSound(id) {
    if (state.sound.active[id] === undefined) activateSound(id);
    else deactivateSound(id);
  }

  function renderLibraryTiles() {
    if (!el.soundGroups) return;
    const query = (el.soundSearch?.value || "").trim().toLowerCase();
    const matches = (sound, category) => {
      if (libraryFilter !== "all" && category.id !== libraryFilter) return false;
      if (!query) return true;
      const haystack = `${sound.label} ${sound.labelZh} ${category.title} ${category.titleZh}`.toLowerCase();
      return haystack.includes(query);
    };

    const groupsHtml = ALL_SOUNDS.map((category) => {
      const groupIndex = ALL_SOUNDS.findIndex((item) => item.id === category.id);
      const sounds = category.sounds.filter((sound) => matches(sound, category));
      if (!sounds.length) return "";
      return `
        <section class="sound-group" id="group-${escapeHtml(category.id)}">
          <h3 class="sound-group-title">${String(groupIndex + 1).padStart(2, "0")} / ${escapeHtml(category.title)} <small>${escapeHtml(category.titleZh)} · ${sounds.length}</small></h3>
          <div class="sound-tiles">
            ${sounds.map((sound) => {
              const active = state.sound.active[sound.id] !== undefined;
              return `
                <button class="sound-tile ${active ? "on" : ""}" type="button" data-sound-toggle="${escapeHtml(sound.id)}" aria-pressed="${active}">
                  <span class="sound-tile-label"><strong>${escapeHtml(sound.labelZh)}</strong><small>${escapeHtml(sound.label)}</small></span>
                  <span class="sound-tile-mark">${icon("check")}</span>
                </button>`;
            }).join("")}
          </div>
        </section>`;
    }).filter(Boolean);

    el.soundGroups.innerHTML = groupsHtml.length
      ? groupsHtml.join("")
      : `<p class="no-results">没有找到匹配的声音。</p>`;
  }

  function renderCategories() {
    const allActive = libraryFilter === "all";
    el.categoryStrip.innerHTML = [
      `<button class="category-chip ${allActive ? "active" : ""}" type="button" data-category="all" role="tab" aria-selected="${allActive}">全部 <small>All</small></button>`,
      ...ALL_SOUNDS.map((category) => {
        const active = libraryFilter === category.id;
        return `<button class="category-chip ${active ? "active" : ""}" type="button" data-category="${escapeHtml(category.id)}" role="tab" aria-selected="${active}">${categoryIcon(category.icon)}${escapeHtml(category.title)}</button>`;
      }),
    ].join("");
  }

  function renderMasterVolume() {
    const value = Math.round(state.prefs.masterVolume * 100);
    el.masterVolume.value = String(value);
    el.masterVolumeValue.textContent = `${value}%`;
    el.masterVolume.style.background = `linear-gradient(90deg, var(--tomato) 0 ${value}%, var(--line) ${value}% 100%)`;
  }

  function updateMasterVolume(value) {
    state.prefs.masterVolume = Math.max(0, Math.min(1, Number(value) / 100));
    saveState();
    renderMasterVolume();
    syncActiveAudioVolumes();
  }

  function openOverlay(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    if (overlayStack.includes(overlay)) return;
    lastFocusedBeforeOverlay = document.activeElement;
    overlay.hidden = false;
    overlayStack = overlayStack.filter((item) => item !== overlay);
    overlayStack.push(overlay);
    document.body.classList.add("modal-open");
    const sheet = $(".sheet, .confirm-dialog", overlay);
    if (sheet) {
      window.requestAnimationFrame(() => sheet.focus());
    }

    if (id === "soundOverlay") {
      renderCategories();
      renderLibraryTiles();
      window.setTimeout(() => el.soundSearch.focus(), 50);
    }
    if (id === "settingsOverlay") {
      syncSettingsUI();
    }
    if (id === "endSoundOverlay") {
      renderEndSoundPicker();
      window.setTimeout(() => el.endSoundSearch.focus(), 50);
    }
  }

  function closeOverlay(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    const activeElement = document.activeElement;
    if (activeElement && overlay.contains(activeElement)) activeElement.blur();
    overlay.hidden = true;
    overlayStack = overlayStack.filter((item) => item !== overlay);
    if (!overlayStack.length) document.body.classList.remove("modal-open");
    if (!overlayStack.length && lastFocusedBeforeOverlay && document.contains(lastFocusedBeforeOverlay)) {
      lastFocusedBeforeOverlay.focus();
    }
    maybeApplyAppUpdate();
  }

  function maybeApplyAppUpdate() {
    if (!pendingAppUpdate) return;
    const typing = document.activeElement instanceof HTMLInputElement
      || document.activeElement instanceof HTMLTextAreaElement;
    if (overlayStack.length || running || !el.sessionNote.hidden || typing) return;
    pendingAppUpdate = false;
    window.setTimeout(() => window.location.reload(), 300);
  }

  function closeTopOverlay() {
    const overlay = overlayStack[overlayStack.length - 1];
    if (!overlay) return false;
    if (overlay.id === "confirmOverlay") {
      resolveConfirm(false);
      return true;
    }
    closeOverlay(overlay.id);
    return true;
  }

  function trapFocus(event) {
    if (!overlayStack.length || event.key !== "Tab") return;
    const overlay = overlayStack[overlayStack.length - 1];
    const focusable = $$(
      'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      overlay
    ).filter((node) => node.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function toast(message) {
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;
    el.toastRegion.append(node);
    window.setTimeout(() => {
      node.style.opacity = "0";
      node.style.transform = "translateY(5px)";
      window.setTimeout(() => node.remove(), 250);
    }, 4200);
  }

  function requestConfirm({ title, text, okText = "确认" }) {
    if (confirmResolver) resolveConfirm(false);
    el.confirmTitle.textContent = title;
    el.confirmText.textContent = text;
    el.confirmOk.textContent = okText;
    openOverlay("confirmOverlay");
    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }

  function resolveConfirm(value) {
    if (!confirmResolver) return;
    const resolve = confirmResolver;
    confirmResolver = null;
    closeOverlay("confirmOverlay");
    resolve(Boolean(value));
  }

  function syncSettingsUI() {
    if (document.activeElement !== el.defaultFocusInput) {
      el.defaultFocusInput.value = String(state.prefs.focusMinutes);
    }
    if (document.activeElement !== el.defaultBreakInput) {
      el.defaultBreakInput.value = String(state.prefs.breakMinutes);
    }
    const notify = state.prefs.notify && "Notification" in window && Notification.permission === "granted";
    el.notificationSwitch.setAttribute("aria-checked", String(notify));
    el.notifyButton.setAttribute("aria-pressed", String(notify));
    el.notifyButton.title = notify ? "桌面通知已开启" : "开启桌面通知";
    updateNotificationState();
    updateEndSoundLabel();
    updateEndSoundCardState();
  }

  function syncSettingsInputs() {
    if (document.activeElement !== el.defaultFocusInput) {
      el.defaultFocusInput.value = String(state.prefs.focusMinutes);
    }
    if (document.activeElement !== el.defaultBreakInput) {
      el.defaultBreakInput.value = String(state.prefs.breakMinutes);
    }
    const notify = state.prefs.notify && "Notification" in window && Notification.permission === "granted";
    el.notificationSwitch.setAttribute("aria-checked", String(notify));
    el.notifyButton.setAttribute("aria-pressed", String(notify));
    el.notifyButton.title = notify ? "桌面通知已开启" : "开启桌面通知";
    updateNotificationState();
    updateEndSoundLabel();
    updateEndSoundCardState();
  }

  function updateNotificationState() {
    if (!("Notification" in window)) {
      el.notificationState.textContent = "此浏览器不支持桌面通知";
      el.notificationSwitch.disabled = true;
      return;
    }
    el.notificationSwitch.disabled = false;
    if (Notification.permission === "granted") {
      el.notificationState.textContent = state.prefs.notify ? "已授权 · 页面后台时提醒" : "已授权 · 当前关闭";
    } else if (Notification.permission === "denied") {
      el.notificationState.textContent = "已被浏览器拒绝，请在站点设置中恢复";
    } else {
      el.notificationState.textContent = "需要浏览器授权";
    }
  }

  async function toggleNotifications() {
    if (!("Notification" in window)) {
      toast("此浏览器不支持桌面通知。");
      return;
    }
    if (state.prefs.notify && Notification.permission === "granted") {
      state.prefs.notify = false;
      saveState();
      syncSettingsUI();
      toast("桌面通知已关闭。");
      return;
    }
    if (Notification.permission === "denied") {
      toast("通知权限已被浏览器拒绝，请在站点设置中恢复。");
      return;
    }
    if (Notification.permission === "default") {
      let permission;
      try {
        permission = await Notification.requestPermission();
      } catch (error) {
        console.warn("Notification request failed", error);
        toast("无法申请通知权限。");
        return;
      }
      if (permission !== "granted") {
        toast("没有获得通知权限，页面内提示仍然有效。");
        syncSettingsUI();
        return;
      }
    }
    state.prefs.notify = true;
    saveState();
    syncSettingsUI();
    toast("桌面通知已开启。");
  }

  function updatePrefsFromInputs() {
    const focusValue = el.defaultFocusInput.value.trim();
    const restValue = el.defaultBreakInput.value.trim();
    if (focusValue === "" || restValue === "") return;
    const focus = Math.min(180, Math.max(1, Math.round(Number(focusValue) || 25)));
    const rest = Math.min(180, Math.max(1, Math.round(Number(restValue) || 10)));
    state.prefs.focusMinutes = focus;
    state.prefs.breakMinutes = rest;
    if (document.activeElement !== el.defaultFocusInput) el.defaultFocusInput.value = String(focus);
    if (document.activeElement !== el.defaultBreakInput) el.defaultBreakInput.value = String(rest);
    if (!running) {
      durationSettings.focus = focus * 60;
      durationSettings.break = rest * 60;
      remainingMs = currentDurationMs();
      renderAllTimer();
    }
    saveState();
  }

  function updateEndSoundLabel() {
    const end = state.prefs.endSound || DEFAULT_END_SOUND;
    if (end.kind === "custom") {
      el.endSoundLabel.textContent = `自定义 · ${end.name || "导入音乐"}`;
      return;
    }
    if (end.id === "alarm") {
      el.endSoundLabel.textContent = "Moodist · Alarm";
      return;
    }
    const sound = soundById(end.id);
    el.endSoundLabel.textContent = sound ? `${sound.labelZh} · ${sound.label}` : "Moodist · Alarm";
  }

  function updateEndSoundCardState() {
    const end = state.prefs.endSound || DEFAULT_END_SOUND;
    const detail = el.endSoundLabel.closest(".end-sound-summary")?.querySelector("p");
    if (!detail) return;
    const duration = endDurationSeconds();
    const suffix = duration >= 60
      ? `${Math.floor(duration / 60)} 分 ${String(duration % 60).padStart(2, "0")} 秒`
      : `${duration} 秒`;
    if (end.kind === "custom") {
      detail.textContent = `已导入到本设备 · 计时结束时播放 ${suffix}`;
    } else if (end.kind === "library") {
      detail.textContent = `来自 Moodist 声音库 · 计时结束时播放 ${suffix}`;
    } else {
      detail.textContent = `默认提示声 · 计时结束时播放 ${suffix}`;
    }
    const hint = $("#endSoundSettingsHint");
    if (hint) hint.textContent = `当前：${el.endSoundLabel.textContent} · 播放 ${suffix} · 点击播放键可先试听`;
    if (el.endDurationInput && document.activeElement !== el.endDurationInput) {
      el.endDurationInput.value = String(duration);
    }
  }

  function endSoundPath() {
    const end = state.prefs.endSound || DEFAULT_END_SOUND;
    if (end.kind === "builtin") return `${SOUND_BASE}alarm.mp3`;
    if (end.kind === "library") {
      const sound = soundById(end.id);
      return sound ? soundPath(sound) : `${SOUND_BASE}alarm.mp3`;
    }
    return customEndObjectUrl || `${SOUND_BASE}alarm.mp3`;
  }

  function stopEndAudio() {
    if (endAudioTimers.length) {
      endAudioTimers.forEach((timer) => {
        window.clearTimeout(timer);
        window.clearInterval(timer);
      });
      endAudioTimers.length = 0;
    }
    endAudioTimer = null;
    if (endAudio) {
      endAudio.onended = null;
      endAudio.pause();
      endAudio.currentTime = 0;
    }
  }

  function endDurationSeconds() {
    const raw = Number(state.prefs.endDurationSeconds);
    if (!Number.isFinite(raw)) return DEFAULT_END_DURATION_SECONDS;
    return Math.min(MAX_END_DURATION_SECONDS, Math.max(1, Math.round(raw)));
  }

  function playEndSound() {
    stopEndAudio();
    const src = endSoundPath();
    if (!src) {
      toast("结束声音尚未准备好。");
      return;
    }
    endAudio = new Audio(src);
    endAudio.preload = "auto";
    endAudio.loop = true;
    endAudio.volume = Math.max(0, Math.min(1, state.prefs.endVolume));
    const duration = endDurationSeconds();
    const baseVolume = Math.max(0, Math.min(1, state.prefs.endVolume));
    const durationMs = duration * 1000;
    const fadeAt = Math.min(durationMs * 0.42, Math.max(0, durationMs - 700));
    endAudio.play().catch((error) => {
      console.warn("End sound failed", error);
      toast("结束声音无法播放，请检查素材文件或浏览器音频权限。");
    });
    const stepCount = 12;
    for (let step = 1; step <= stepCount; step += 1) {
      const stepDelay = Math.min(
        durationMs - 40,
        fadeAt + ((durationMs - fadeAt) * step) / stepCount
      );
      endAudioTimers.push(window.setTimeout(() => {
        if (!endAudio) return;
        endAudio.volume = baseVolume * (1 - step / stepCount);
      }, stepDelay));
    }
    const stopTimer = window.setTimeout(() => {
      if (!endAudio) return;
      endAudio.pause();
      endAudio.currentTime = 0;
      endAudio = null;
    }, durationMs + 40);
    endAudioTimers.push(stopTimer);
  }

  function renderEndSoundPicker() {
    const query = (el.endSoundSearch.value || "").trim().toLowerCase();
    const rows = [{
      id: "alarm",
      kind: "builtin",
      title: "Alarm",
      sub: "Moodist built-in chime",
      search: "alarm chime 提示音 默认",
    }];
    const current = state.prefs.endSound || DEFAULT_END_SOUND;
    if (customEndObjectUrl || storedCustomEndName) {
      rows.unshift({
        id: "custom",
        kind: "custom",
        title: `自定义 · ${current.kind === "custom" ? (current.name || storedCustomEndName) : storedCustomEndName}`,
        sub: "This device only",
        search: `${current.kind === "custom" ? current.name || "" : storedCustomEndName} custom imported 自定义 导入`,
      });
    }
    ALL_SOUNDS.forEach((category) => {
      category.sounds.forEach((sound) => {
        rows.push({
          id: sound.id,
          kind: "library",
          title: `${sound.labelZh} · ${sound.label}`,
          sub: category.title,
          search: `${sound.label} ${sound.labelZh} ${category.title} ${category.titleZh}`,
        });
      });
    });
    const filtered = rows.filter((row) => !query || row.search.toLowerCase().includes(query));
    el.endSoundList.innerHTML = filtered.length
      ? filtered.map((row) => {
          const selected = current.kind === row.kind && (row.kind === "custom" || current.id === row.id);
          return `
            <div class="end-sound-option ${selected ? "selected" : ""}" data-end-option="${escapeHtml(row.id)}" data-end-kind="${escapeHtml(row.kind)}">
              <button type="button" class="end-sound-select" data-select-end="${escapeHtml(row.id)}" data-kind="${escapeHtml(row.kind)}">
                <span class="end-sound-option-name">${escapeHtml(row.title)}<small>${escapeHtml(row.sub)}</small></span>
              </button>
              <button type="button" class="preview-button" data-preview-end="${escapeHtml(row.id)}" data-kind="${escapeHtml(row.kind)}" aria-label="试听">${icon("play")}</button>
            </div>`;
        }).join("")
      : `<p class="no-results">没有找到匹配的声音。</p>`;
  }

  function selectEndSound(kind, id) {
    if (kind === "builtin") state.prefs.endSound = { ...DEFAULT_END_SOUND };
    else if (kind === "custom") state.prefs.endSound = { kind: "custom", name: storedCustomEndName || "imported-audio" };
    else state.prefs.endSound = { kind: "library", id };
    saveState();
    updateEndSoundLabel();
    updateEndSoundCardState();
    renderEndSoundPicker();
    toast("结束声音已更新。");
  }

  function previewEndSound(kind, id) {
    stopEndAudio();
    const src = kind === "builtin" ? `${SOUND_BASE}alarm.mp3` : kind === "custom" ? customEndObjectUrl : soundPath(soundById(id) || {});
    if (!src || (kind === "library" && !soundById(id))) return;
    endAudio = new Audio(src);
    endAudio.volume = Math.max(0, Math.min(1, state.prefs.endVolume));
    endAudio.play().catch(() => toast("无法试听这段声音。"));
    endAudioTimer = window.setTimeout(() => {
      if (endAudio) endAudio.pause();
    }, Math.min(20, endDurationSeconds()) * 1000);
  }

  async function importEndSound(file) {
    if (!file) return;
    const mime = (file.type || "").toLowerCase();
    const looksLikeAudio = mime.startsWith("audio/")
      || mime === "video/mp4"
      || mime === "video/3gpp"
      || mime === "application/octet-stream"
      || /\.(mp3|m4a|aac|wav|ogg|flac|opus|webm|mp4|3gp)$/i.test(file.name);
    if (!looksLikeAudio) {
      toast("请选择音频文件。");
      return;
    }
    if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
      toast("音频文件请小于 20 MB。");
      return;
    }
    if (!("indexedDB" in window)) {
      toast("此浏览器不支持本地保存音乐，请使用最新版 Chrome。");
      return;
    }
    toast("正在导入音乐…");
    try {
      const accessible = await testLocalAudioPlayback(file);
      if (!accessible) {
        toast("这段音频的编码格式不受手机浏览器支持，请换 MP3、M4A 或 WAV 文件。");
        return;
      }
      await saveCustomAudio(file);
      customEndBlob = file;
      storedCustomEndName = file.name;
      if (customEndObjectUrl) URL.revokeObjectURL(customEndObjectUrl);
      customEndObjectUrl = URL.createObjectURL(file);
      state.prefs.endSound = { kind: "custom", name: file.name };
      saveState();
      updateEndSoundLabel();
      updateEndSoundCardState();
      renderEndSoundPicker();
      toast("自定义结束音乐已保存到此设备。");
    } catch (error) {
      console.warn("Custom audio save failed", error);
      if (error?.name === "QuotaExceededError") {
        toast("音乐太大，手机没有足够空间保存；请选择 20 MB 以内的 MP3。");
      } else if (!navigator.onLine) {
        toast("导入音乐需要先打开一次联网页面，再选择文件。");
      } else {
        toast(`导入音乐失败：${error?.message || "浏览器未允许保存"}`);
      }
    }
  }

  function testLocalAudioPlayback(file) {
    return new Promise((resolve) => {
      const probe = document.createElement("audio");
      const url = URL.createObjectURL(file);
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        probe.removeAttribute("src");
        probe.load();
        URL.revokeObjectURL(url);
        resolve(value);
      };
      const timer = window.setTimeout(() => finish(false), 8000);
      probe.preload = "metadata";
      probe.addEventListener("loadedmetadata", () => finish(Number.isFinite(probe.duration) || probe.duration === Infinity));
      probe.addEventListener("error", () => finish(false), { once: true });
      probe.src = url;
      probe.load();
    });
  }

  function openAudioDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function saveCustomAudio(blob) {
    const db = await openAudioDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(DB_STORE, "readwrite");
      transaction.objectStore(DB_STORE).put({
        blob,
        name: blob.name || "imported-audio",
      }, "custom-end");
      transaction.oncomplete = () => {
        db.close();
        resolve();
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
    });
  }

  async function loadCustomAudio() {
    try {
      const db = await openAudioDatabase();
      const record = await new Promise((resolve, reject) => {
        const transaction = db.transaction(DB_STORE, "readonly");
        const request = transaction.objectStore(DB_STORE).get("custom-end");
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
      db.close();
      if (record) {
        // Support the first format written by this build, plus the named record.
        customEndBlob = record.blob || record;
        storedCustomEndName = record.name || customEndBlob?.name || "imported-audio";
        customEndObjectUrl = URL.createObjectURL(customEndBlob);
      }
    } catch (error) {
      console.warn("Could not load custom audio", error);
    }
  }

  function attachTodoEvents() {
    el.todoForm.addEventListener("submit", (event) => {
      event.preventDefault();
      addTodo(el.todoInput.value);
    });

    el.todoList.addEventListener("click", (event) => {
      const item = event.target.closest(".todo-item");
      const action = event.target.closest("[data-action]")?.dataset.action;
      if (!item || !action) return;
      const id = item.dataset.id;
      if (action === "toggle") toggleTodo(id);
      if (action === "menu") {
        openMenuTodoId = openMenuTodoId === id ? null : id;
        renderTodos();
      }
      if (action === "edit") beginEditTodo(id);
      if (action === "cancel-edit") {
        editingTodoId = null;
        renderTodos();
      }
      if (action === "delete") {
        requestConfirm({
          title: "删除这条待办？",
          text: "删除后无法恢复。",
          okText: "删除",
        }).then((ok) => {
          if (ok) deleteTodo(id);
        });
      }
    });

    el.todoList.addEventListener("submit", (event) => {
      const form = event.target.closest("[data-edit-form]");
      if (!form) return;
      event.preventDefault();
      const item = form.closest(".todo-item");
      const input = $("input", form);
      saveTodoEdit(item.dataset.id, input.value);
    });

    el.todoList.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && editingTodoId) {
        editingTodoId = null;
        renderTodos();
      }
    });

    document.addEventListener("click", (event) => {
      if (openMenuTodoId && !event.target.closest(".todo-item")) {
        openMenuTodoId = null;
        renderTodos();
      }
    });
  }

  function attachTimerEvents() {
    el.primaryButton.addEventListener("click", () => {
      if (remainingMs <= 0) {
        handleNoteAction();
      } else if (running) {
        pauseTimer();
      } else {
        startTimer();
      }
    });
    el.resetButton.addEventListener("click", resetTimer);
    el.switchButton.addEventListener("click", () => {
      setMode(mode === "focus" ? "break" : "focus");
    });
    el.focusTab.addEventListener("click", () => setMode("focus"));
    el.breakTab.addEventListener("click", () => setMode("break"));
    el.sessionNoteButton.addEventListener("click", handleNoteAction);
    el.sessionNoteClose.addEventListener("click", hideSessionNote);
    el.durationRow.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-focus-minutes]");
      if (!chip) return;
      const minutes = Number(chip.dataset[mode === "focus" ? "focusMinutes" : "breakMinutes"]);
      el.customDurationForm.hidden = true;
      el.customDurationButton.setAttribute("aria-expanded", "false");
      setDuration(minutes * 60);
    });
    el.customDurationButton.addEventListener("click", () => {
      const willOpen = el.customDurationForm.hidden;
      el.customDurationForm.hidden = !willOpen;
      el.customDurationButton.setAttribute("aria-expanded", String(willOpen));
      if (!willOpen) return;
      const totalSeconds = durationSettings[mode];
      el.customDurationInput.value = String(Math.floor(totalSeconds / 60));
      el.customDurationSeconds.value = String(totalSeconds % 60);
      el.customDurationInput.focus();
      el.customDurationInput.select();
    });
    el.customDurationCancel.addEventListener("click", () => {
      el.customDurationForm.hidden = true;
      el.customDurationButton.setAttribute("aria-expanded", "false");
      el.customDurationButton.focus();
    });
    el.customDurationForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const minutes = Number(el.customDurationInput.value);
      const seconds = Number(el.customDurationSeconds.value);
      if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || minutes < 0 || minutes > 180 || seconds < 0 || seconds > 59) {
        toast("请输入分钟 0–180、秒数 0–59。");
        el.customDurationInput.focus();
        return;
      }
      const total = Math.round(minutes) * 60 + Math.round(seconds);
      if (total < 1) {
        toast("自定义时长至少需要 1 秒。");
        el.customDurationSeconds.focus();
        return;
      }
      setDuration(total, { custom: true });
      el.customDurationForm.hidden = true;
      el.customDurationButton.setAttribute("aria-expanded", "false");
    });
  }

  function attachSoundEvents() {
    el.activeSounds.addEventListener("input", (event) => {
      const id = event.target.dataset.soundVolume;
      if (!id) return;
      state.sound.active[id] = Number(event.target.value) / 100;
      syncActiveAudioVolumes();
      saveState();
    });
    el.activeSounds.addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-toggle-sound]");
      if (toggle) {
        toggleSoundPaused(toggle.dataset.toggleSound);
        return;
      }
      const button = event.target.closest("[data-remove-sound]");
      if (!button) return;
      deactivateSound(button.dataset.removeSound);
    });
    el.mobileActiveSounds.addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-toggle-sound]");
      if (toggle) {
        toggleSoundPaused(toggle.dataset.toggleSound);
        return;
      }
      const button = event.target.closest("[data-remove-sound]");
      if (button) deactivateSound(button.dataset.removeSound);
    });
    el.mobileActiveSounds.addEventListener("input", (event) => {
      const id = event.target.dataset.soundVolume;
      if (!id) return;
      state.sound.active[id] = Number(event.target.value) / 100;
      syncActiveAudioVolumes();
      saveState();
    });
    el.soundLibraryButton.addEventListener("click", () => openOverlay("soundOverlay"));
    el.mobileSoundButton.addEventListener("click", () => openOverlay("soundOverlay"));
    el.resumeAudioButton.addEventListener("click", playAllActive);
    el.stopAllSounds.addEventListener("click", () => pauseAllActive());
    el.masterVolume.addEventListener("input", (event) => updateMasterVolume(event.target.value));
    el.masterVolume.addEventListener("change", (event) => updateMasterVolume(event.target.value));
    el.soundSearch.addEventListener("input", renderLibraryTiles);
    el.soundGroups.addEventListener("click", (event) => {
      const tile = event.target.closest("[data-sound-toggle]");
      if (!tile) return;
      toggleSound(tile.dataset.soundToggle);
    });
    el.categoryStrip.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-category]");
      if (!chip) return;
      libraryFilter = chip.dataset.category;
      renderCategories();
      renderLibraryTiles();
      el.soundGroups.scrollTop = 0;
    });
  }

  function attachCustomDurationBounds() {
    const clampField = (input, min, max) => {
      if (!input) return;
      input.addEventListener("input", () => {
        if (input.value === "") return;
        const value = Number(input.value);
        if (!Number.isFinite(value)) {
          input.value = String(min);
          return;
        }
        if (value > max) input.value = String(max);
        if (value < min) input.value = String(min);
      });
    };
    clampField(el.customDurationInput, 0, 180);
    clampField(el.customDurationSeconds, 0, 59);
  }

  function attachSettingsEvents() {
    el.settingsButton.addEventListener("click", () => openOverlay("settingsOverlay"));
    el.notifyButton.addEventListener("click", toggleNotifications);
    el.notificationSwitch.addEventListener("click", toggleNotifications);
    let prefsSaveTimer = null;
    const queuePrefsSave = () => {
      if (prefsSaveTimer) window.clearTimeout(prefsSaveTimer);
      prefsSaveTimer = window.setTimeout(() => {
        prefsSaveTimer = null;
        updatePrefsFromInputs();
      }, 400);
    };
    el.defaultFocusInput.addEventListener("input", queuePrefsSave);
    el.defaultBreakInput.addEventListener("input", queuePrefsSave);
    el.defaultFocusInput.addEventListener("change", updatePrefsFromInputs);
    el.defaultBreakInput.addEventListener("change", updatePrefsFromInputs);
    $$("[data-step]").forEach((button) => {
      button.addEventListener("click", () => {
        const input = document.getElementById(button.dataset.step);
        const delta = Number(button.dataset.delta);
        input.value = String(Math.min(180, Math.max(1, (Number(input.value) || 1) + delta)));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
    });
    el.chooseEndSound.addEventListener("click", () => openOverlay("endSoundOverlay"));
    el.testEndSound.addEventListener("click", playEndSound);
    el.testEndSoundIcon.addEventListener("click", playEndSound);
    el.endDurationInput.addEventListener("input", () => {
      if (el.endDurationInput.value === "") return;
      const value = Number(el.endDurationInput.value);
      if (Number.isFinite(value) && value > MAX_END_DURATION_SECONDS) {
        el.endDurationInput.value = String(MAX_END_DURATION_SECONDS);
      }
    });
    el.endDurationInput.addEventListener("change", () => {
      const value = Number(el.endDurationInput.value);
      const clamped = Number.isFinite(value)
        ? Math.min(MAX_END_DURATION_SECONDS, Math.max(1, Math.round(value)))
        : DEFAULT_END_DURATION_SECONDS;
      state.prefs.endDurationSeconds = clamped;
      el.endDurationInput.value = String(clamped);
      saveState();
      updateEndSoundCardState();
      toast(`结束音效播放时长已设为 ${clamped} 秒。`);
    });
    el.importEndSound.addEventListener("click", () => el.endSoundFile.click());
    el.importEndSoundFromPicker.addEventListener("click", () => el.endSoundFile.click());
    el.endSoundFile.addEventListener("change", () => {
      const file = el.endSoundFile.files?.[0];
      el.endSoundFile.value = "";
      importEndSound(file);
    });
    el.endSoundSearch.addEventListener("input", renderEndSoundPicker);
    el.endSoundList.addEventListener("click", (event) => {
      const preview = event.target.closest("[data-preview-end]");
      if (preview) {
        previewEndSound(preview.dataset.kind, preview.dataset.previewEnd);
        return;
      }
      const select = event.target.closest("[data-select-end]");
      if (!select) return;
      if (select.dataset.kind === "builtin") selectEndSound("builtin", "alarm");
      else if (select.dataset.kind === "custom") selectEndSound("custom", "custom");
      else selectEndSound("library", select.dataset.selectEnd);
    });
    el.openTodoSettings.addEventListener("click", () => openOverlay("todoSettingsOverlay"));
    el.todoSettingsButton.addEventListener("click", () => openOverlay("todoSettingsOverlay"));
    el.creditsButton.addEventListener("click", () => openOverlay("creditsOverlay"));
    el.licenseButton.addEventListener("click", () => {
      closeOverlay("soundOverlay");
      openOverlay("creditsOverlay");
    });
    el.clearCompletedButton.addEventListener("click", async () => {
      const completed = getTodayTodos().filter((todo) => todo.done).length;
      if (!completed) {
        toast("今天还没有已完成的待办。");
        return;
      }
      const ok = await requestConfirm({
        title: "清除已完成？",
        text: `将移除今天 ${completed} 条已完成记录，无法撤销。`,
        okText: "清除",
      });
      if (!ok) return;
      state.todos[dateKey] = getTodayTodos().filter((todo) => !todo.done);
      saveState();
      closeOverlay("todoSettingsOverlay");
      renderTodos();
      renderDateAndHeading();
      toast("已完成记录已清除。");
    });
    el.clearTodayButton.addEventListener("click", async () => {
      if (!getTodayTodos().length) {
        toast("今天的待办已经是空的。");
        return;
      }
      const ok = await requestConfirm({
        title: "清空今日待办？",
        text: "这会删除今天的所有待办与完成状态，无法撤销。",
        okText: "清空今日",
      });
      if (!ok) return;
      state.todos[dateKey] = [];
      saveState();
      closeOverlay("todoSettingsOverlay");
      renderTodos();
      renderDateAndHeading();
      toast("今日待办已清空。");
    });
    el.confirmCancel.addEventListener("click", () => resolveConfirm(false));
    el.confirmOk.addEventListener("click", () => resolveConfirm(true));
  }

  function attachOverlayEvents() {
    $$("[data-close]").forEach((button) => {
      button.addEventListener("click", () => closeOverlay(button.dataset.close));
    });
    $$(".overlay").forEach((overlay) => {
      overlay.addEventListener("mousedown", (event) => {
        if (event.target === overlay && overlay.id !== "confirmOverlay") {
          closeOverlay(overlay.id);
        }
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (closeTopOverlay()) event.preventDefault();
        return;
      }
      if (event.key === "Tab") {
        trapFocus(event);
        return;
      }
      const target = event.target;
      const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable;
      if (isTyping || overlayStack.length) return;
      if (event.code === "Space") {
        event.preventDefault();
        if (remainingMs <= 0) handleNoteAction();
        else if (running) pauseTimer();
        else startTimer();
      } else if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        resetTimer();
      } else if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        openOverlay("soundOverlay");
      } else if (event.key === "/") {
        event.preventDefault();
        openOverlay("soundOverlay");
      }
    });
  }

  function startDust() {
    if (!el.dust) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = document.createElement("canvas");
    el.dust.append(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let pointerX = 0.5;
    let pointerY = 0.5;
    let pointerScreenX = -1000;
    let pointerScreenY = -1000;
    let pointerActive = false;
    let motionTarget = 1;
    let motionEase = 1;
    const particles = [];

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = width < 700 ? 22 : 42;
      particles.length = 0;
      for (let i = 0; i < count; i += 1) {
        particles.push({
          x: Math.random() * width,
          y: height * (0.35 + Math.random() * 0.65),
          size: Math.random() * 1.5 + 0.4,
          speed: Math.random() * 0.045 + 0.012,
          drift: Math.random() * 6 - 3,
          alpha: Math.random() * 0.32 + 0.08,
          warm: Math.random() > 0.55,
        });
      }
    }

    let frame = 0;
    function draw(time) {
      ctx.clearRect(0, 0, width, height);
      motionEase += (motionTarget - motionEase) * 0.045;
      const parallaxX = (pointerX - 0.5) * 8;
      const parallaxY = (pointerY - 0.5) * 5;
      particles.forEach((p, index) => {
        p.y -= p.speed * motionEase;
        p.x += (Math.sin(time * 0.00013 + index) * 0.03 + p.drift * 0.0009) * motionEase;
        if (p.y < height * 0.25) {
          p.y = height * 1.02;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        let x = p.x + parallaxX * (p.size / 2);
        let y = p.y + parallaxY * (p.size / 2);
        let proximity = 0;
        if (pointerActive) {
          const dx = x - pointerScreenX;
          const dy = y - pointerScreenY;
          const distance = Math.hypot(dx, dy);
          const radius = width < 700 ? 92 : 142;
          if (distance < radius) {
            const force = 1 - distance / radius;
            const directionX = distance ? dx / distance : 1;
            const directionY = distance ? dy / distance : 0;
            x += directionX * force * 22;
            y += directionY * force * 14;
            proximity = force;
          }
        }
        const alpha = Math.min(1, p.alpha * (1 + proximity * 2.6));
        const radius = p.size * (1 + proximity * 1.6);
        ctx.beginPath();
        ctx.fillStyle = p.warm
          ? `rgba(226, 185, 112, ${alpha})`
          : `rgba(177, 191, 143, ${alpha * 0.7})`;
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        if (p.size > 1.35 || proximity > 0.08) {
          const glowRadius = 7 + proximity * 16;
          const glow = ctx.createRadialGradient(x, y, 0, x, y, glowRadius);
          glow.addColorStop(0, `rgba(226, 185, 112, ${p.alpha * (0.22 + proximity * 0.6)})`);
          glow.addColorStop(1, "rgba(226, 185, 112, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      frame = window.requestAnimationFrame(draw);
    }

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", (event) => {
      pointerX = event.clientX / Math.max(1, window.innerWidth);
      pointerY = event.clientY / Math.max(1, window.innerHeight);
      pointerScreenX = event.clientX;
      pointerScreenY = event.clientY;
      pointerActive = true;
      document.documentElement.style.setProperty("--ambient-x", `${((0.5 - pointerX) * 16).toFixed(2)}px`);
      document.documentElement.style.setProperty("--ambient-y", `${((0.5 - pointerY) * 10).toFixed(2)}px`);
    }, { passive: true });
    window.addEventListener("pointerleave", () => {
      pointerActive = false;
    }, { passive: true });
    if (el.primaryButton) {
      el.primaryButton.addEventListener("pointerenter", () => {
        motionTarget = 0.22;
        document.body.classList.add("interface-hover");
      });
      el.primaryButton.addEventListener("pointerleave", () => {
        motionTarget = 1;
        document.body.classList.remove("interface-hover");
      });
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        window.cancelAnimationFrame(frame);
      } else {
        frame = window.requestAnimationFrame(draw);
      }
    });
    resize();
    frame = window.requestAnimationFrame(draw);
  }

  function checkDateRollover() {
    const nextKey = getDateKey();
    if (nextKey === dateKey) return;
    dateKey = nextKey;
    ensureToday();
    saveState();
    editingTodoId = null;
    openMenuTodoId = null;
    renderTodos();
    renderAllTimer();
    toast("新的一天开始了，待办已切换到今日。");
  }

  function startMidnightScheduler() {
    if (dateCheckHandle) window.clearTimeout(dateCheckHandle);
    const next = new Date();
    next.setHours(24, 0, 0, 0);
    const untilMidnight = Math.max(1000, next.getTime() - Date.now() + 250);
    dateCheckHandle = window.setTimeout(() => {
      checkDateRollover();
      startMidnightScheduler();
    }, untilMidnight);
  }

  function isIosDevice() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function isStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches
      || window.navigator.standalone === true;
  }

  async function countCachedSoundFiles() {
    if (!("caches" in window)) return 0;
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const requests = await cache.keys();
    return new Set(requests
      .map((request) => new URL(request.url).pathname)
      .filter((pathname) => pathname.includes("/assets/sounds/"))).size;
  }

  async function refreshInstallCard() {
    if (!el.installCard) return;
    const secure = window.isSecureContext;
    const standalone = isStandalone();
    let cachedCount = 0;
    try {
      cachedCount = await countCachedSoundFiles();
    } catch {}
    const total = Array.from(SOUND_INDEX.keys()).length + 1;

    el.installCard.classList.toggle("is-ready", cachedCount >= total);
    if (!secure) {
      el.installTitle.textContent = "通过 HTTPS 打开以安装";
      el.installStatus.textContent = "本地 file:// 或普通 HTTP 无法离线安装；请使用部署后的 HTTPS 地址。";
      el.installActions.hidden = true;
      el.installFallback.hidden = false;
      el.installFallback.innerHTML = "部署说明见 <a href=\"README.md\" target=\"_blank\" rel=\"noreferrer\">README.md</a>。";
      return;
    }
    el.installFallback.hidden = true;

    if (audioDownloading) return;
    if (standalone) {
      el.installTitle.textContent = "已安装为独立应用";
      el.installStatus.textContent = cachedCount >= total
        ? `全部声音已离线可用 · ${cachedCount} / ${total} 个文件`
        : `已安装，还缺 ${total - cachedCount} 个声音文件；保持联网并点击“下载全部声音”。`;
    } else if (installPrompt) {
      el.installTitle.textContent = "安装到 Android 主屏幕";
      el.installStatus.textContent = "安装后可全屏打开，并使用已缓存的声音离线运行。";
    } else if (isIosDevice()) {
      el.installTitle.textContent = "添加到 iPhone / iPad 主屏幕";
      el.installStatus.textContent = "在 Safari 分享菜单选择“添加到主屏幕”。首次需联网并下载全部声音。";
    } else {
      el.installTitle.textContent = "安装到 Android 主屏幕";
      el.installStatus.textContent = "如果浏览器未显示安装入口，请从浏览器菜单选择“添加到主屏幕”。";
    }
    el.installActions.hidden = false;
    const fullyCached = cachedCount >= total;
    el.downloadAudioButton.textContent = fullyCached ? "声音已全部离线" : (cachedCount ? `继续下载声音 · ${cachedCount}/${total}` : "下载全部声音");
    el.downloadAudioButton.disabled = fullyCached;
  }

  function updateInstallProgress(done, total, label = "正在下载声音…") {
    const percent = total ? Math.round((done / total) * 100) : 0;
    el.installProgress.hidden = false;
    el.installProgressText.textContent = label;
    el.installProgressValue.textContent = `${percent}%`;
    el.installProgressBar.style.width = `${percent}%`;
  }

  async function warmAllAudio() {
    if (audioDownloading) return;
    if (!("caches" in window) || !("serviceWorker" in navigator)) {
      toast("当前浏览器不支持离线缓存，请使用最新版 Chrome。");
      return;
    }
    if (!navigator.onLine) {
      toast("请先联网再下载声音。");
      return;
    }
    audioDownloading = true;
    el.downloadAudioButton.disabled = true;
    el.installProgress.hidden = false;
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const urls = [
      `${SOUND_BASE}alarm.mp3`,
      ...Array.from(SOUND_INDEX.values()).map((sound) => soundPath(sound)),
    ];
    const uniqueUrls = [...new Set(urls)];
    const cached = await cache.keys();
    const cachedPaths = new Set(cached.map((request) => new URL(request.url).pathname));
    const pending = uniqueUrls.filter((url) => !cachedPaths.has(new URL(url, location.href).pathname));
    const total = uniqueUrls.length;
    let done = total - pending.length;
    updateInstallProgress(done, total, `正在下载声音 · ${done}/${total}`);
    let failures = 0;

    for (let index = 0; index < pending.length; index += 1) {
      const url = pending[index];
      try {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        await cache.put(url, response.clone());
      } catch (error) {
        failures += 1;
        console.warn("Audio cache failed", url, error);
      }
      done += 1;
      updateInstallProgress(done, total, `正在下载声音 · ${done}/${total}`);
    }

    audioDownloading = false;
    await refreshInstallCard();
    el.downloadAudioButton.disabled = failures === 0;
    el.installProgressValue.textContent = `${Math.round((done / total) * 100)}%`;
    el.installProgressText.textContent = failures
      ? `完成 ${total - failures} 个，${failures} 个失败；可再次点击重试`
      : "全部声音已离线可用";
    toast(failures
      ? `声音下载完成，但有 ${failures} 个失败，请联网后重试。`
      : "全部声音已保存到本机，断网也能使用。");
  }

  function initPwa() {
    if (!el.installCard) return;
    if (!("serviceWorker" in navigator) || !window.isSecureContext) {
      refreshInstallCard();
      return;
    }
    navigator.serviceWorker.register("sw.js").then(() => refreshInstallCard()).catch((error) => {
      console.warn("Service worker registration failed", error);
      refreshInstallCard();
    });
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      installPrompt = event;
      refreshInstallCard();
    });
    window.addEventListener("appinstalled", () => {
      installPrompt = null;
      toast("夜隅已安装到主屏幕。");
      refreshInstallCard();
    });
    el.installAppButton.addEventListener("click", async () => {
      if (!installPrompt) {
        if (isIosDevice()) toast("在 Safari 分享菜单中选择“添加到主屏幕”。");
        else toast("请使用浏览器菜单中的“安装应用”或“添加到主屏幕”。");
        return;
      }
      installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
      refreshInstallCard();
    });
    el.downloadAudioButton.addEventListener("click", warmAllAudio);
    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data?.type === "APP_UPDATED") {
        pendingAppUpdate = true;
        if (overlayStack.length || running || !el.sessionNote.hidden) {
          toast("新版本已就绪，结束后会自动刷新。");
        } else {
          maybeApplyAppUpdate();
        }
        return;
      }
      if (event.data?.type !== "CACHE_SOUNDS_PROGRESS") return;
      const { done = 0, total = 0, failed = 0 } = event.data;
      updateInstallProgress(done, total, failed ? `下载中 · 已完成 ${done}/${total}，失败 ${failed}` : `下载中 · 已完成 ${done}/${total}`);
    });
    window.addEventListener("online", refreshInstallCard);
    refreshInstallCard();
  }

  function renderAll() {
    ensureToday();
    renderDateAndHeading();
    renderTodos();
    renderAllTimer();
    renderSounds();
    renderMasterVolume();
    syncSettingsUI();
  }

  function init() {
    ensureToday();
    // Audio selection survives a reload, but browsers require a fresh gesture
    // before any audio may start. Never restore the "playing" flag on boot.
    state.sound.playing = false;
    el.todoInput.addEventListener("input", () => {
      if (el.todoInput.value.length > 120) el.todoInput.value = el.todoInput.value.slice(0, 120);
    });
    attachTodoEvents();
    attachTimerEvents();
    attachCustomDurationBounds();
    attachSoundEvents();
    attachSettingsEvents();
    attachOverlayEvents();
    renderAll();
    startDust();
    loadCustomAudio().then(() => {
      updateEndSoundLabel();
      updateEndSoundCardState();
    });


    window.setInterval(checkDateRollover, 30000);
    startMidnightScheduler();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        checkDateRollover();
        if (running && endAt !== null) {
          remainingMs = Math.max(0, endAt - localTimestampMs());
          if (remainingMs <= 0) finishSession();
          else renderTimer();
        }
      }
    });

    initPwa();
  }

  init();
})();
