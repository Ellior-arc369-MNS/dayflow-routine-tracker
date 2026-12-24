/* ==========================================================================
   Dayflow — Daily Planner & Routine Tracker
   Clean client-side state, localStorage persistence, drag-and-drop,
   weekly habit matrix, streaks, and docked focus timer.
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'dayflow.state.v1';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 25; // r = 25

  const BLOCKS = [
    {
      id: 'morning',
      label: 'Morning',
      window: '06:00 – 12:00',
      defaultTime: '08:00',
      icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v3M4.93 7.93l2.12 2.12M19.07 7.93l-2.12 2.12M2 17h20M7 17a5 5 0 0 1 10 0"/></svg>`,
    },
    {
      id: 'afternoon',
      label: 'Afternoon',
      window: '12:00 – 18:00',
      defaultTime: '13:30',
      icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
    },
    {
      id: 'evening',
      label: 'Evening',
      window: '18:00 – 23:00',
      defaultTime: '20:30',
      icon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
    },
  ];

  const CADENCE_LABELS = {
    daily: 'Daily',
    weekdays: 'Weekdays',
    weekends: 'Weekends',
    once: 'One-off',
  };

  /* ------------------------------------------------------------------------
     Date Utilities (Strictly Local Time)
     ------------------------------------------------------------------------ */
  function toDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function fromDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(dateKey, delta) {
    const dt = fromDateKey(dateKey);
    dt.setDate(dt.getDate() + delta);
    return toDateKey(dt);
  }

  function isWeekend(dateKey) {
    const day = fromDateKey(dateKey).getDay();
    return day === 0 || day === 6;
  }

  function getMondayOfWeek(dateKey) {
    const dt = fromDateKey(dateKey);
    const day = dt.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    dt.setDate(dt.getDate() + diff);
    return toDateKey(dt);
  }

  function getWeekKeys(anchorDateKey) {
    const monday = getMondayOfWeek(anchorDateKey);
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }

  function formatDisplayDate(dateKey) {
    const dt = fromDateKey(dateKey);
    return dt.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  }

  function formatShortDow(dateKey) {
    return fromDateKey(dateKey).toLocaleDateString(undefined, { weekday: 'short' });
  }

  function getGreeting(selectedKey, todayKey) {
    if (selectedKey !== todayKey) {
      return selectedKey < todayKey ? 'Looking back' : 'Planning ahead';
    }
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }

  function detectCurrentBlock() {
    const hour = new Date().getHours();
    if (hour < 12) return 'morning';
    if (hour < 18) return 'afternoon';
    return 'evening';
  }

  function uid() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID().slice(0, 8);
    }
    return 'r_' + Math.random().toString(36).slice(2, 10);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ------------------------------------------------------------------------
     Starter Sample Data
     ------------------------------------------------------------------------ */
  function createStarterState() {
    const today = toDateKey(new Date());
    const routines = [
      {
        id: 'rt_water',
        title: 'Hydrate & morning sunlight',
        block: 'morning',
        time: '07:00',
        duration: 10,
        category: 'health',
        cadence: 'daily',
        date: null,
        notes: 'Tall glass of water before checking the phone.',
        order: 0,
      },
      {
        id: 'rt_move',
        title: 'Walk or light mobility flow',
        block: 'morning',
        time: '07:20',
        duration: 25,
        category: 'health',
        cadence: 'daily',
        date: null,
        notes: 'Stretch hips, shoulders, and get fresh air.',
        order: 1,
      },
      {
        id: 'rt_plan',
        title: 'Pick top 3 priorities for today',
        block: 'morning',
        time: '08:30',
        duration: 10,
        category: 'mindfulness',
        cadence: 'weekdays',
        date: null,
        notes: 'Keep the list realistic and finish the hardest one first.',
        order: 2,
      },
      {
        id: 'rt_deep',
        title: 'Deep work sprint (no notifications)',
        block: 'afternoon',
        time: '13:30',
        duration: 45,
        category: 'focus',
        cadence: 'weekdays',
        date: null,
        notes: 'Close chat tabs and stay on one outcome.',
        order: 0,
      },
      {
        id: 'rt_break',
        title: 'Step away & afternoon tea',
        block: 'afternoon',
        time: '15:30',
        duration: 15,
        category: 'mindfulness',
        cadence: 'daily',
        date: null,
        notes: 'Rest eyes from the screen for a bit.',
        order: 1,
      },
      {
        id: 'rt_tidy',
        title: '10-minute desk & room reset',
        block: 'evening',
        time: '18:30',
        duration: 10,
        category: 'home',
        cadence: 'daily',
        date: null,
        notes: 'Clear mugs, cables, and prep space for tomorrow.',
        order: 0,
      },
      {
        id: 'rt_read',
        title: 'Read 20 pages offline',
        block: 'evening',
        time: '21:15',
        duration: 25,
        category: 'personal',
        cadence: 'daily',
        date: null,
        notes: 'Keep devices outside arm’s reach.',
        order: 1,
      },
      {
        id: 'rt_journal',
        title: 'Evening reflection note',
        block: 'evening',
        time: '22:00',
        duration: 5,
        category: 'mindfulness',
        cadence: 'daily',
        date: null,
        notes: 'One win, one thing to carry gently into tomorrow.',
        order: 2,
      },
    ];

    // Seed gentle recent completion history so streaks and the week view look alive
    const completions = {};
    const d1 = addDays(today, -1);
    const d2 = addDays(today, -2);
    const d3 = addDays(today, -3);
    const d4 = addDays(today, -4);

    completions[d4] = ['rt_water', 'rt_move', 'rt_break', 'rt_tidy', 'rt_read'];
    completions[d3] = ['rt_water', 'rt_move', 'rt_plan', 'rt_deep', 'rt_break', 'rt_journal'];
    completions[d2] = ['rt_water', 'rt_move', 'rt_plan', 'rt_break', 'rt_tidy', 'rt_read', 'rt_journal'];
    completions[d1] = ['rt_water', 'rt_move', 'rt_plan', 'rt_deep', 'rt_break', 'rt_tidy', 'rt_read', 'rt_journal'];
    completions[today] = ['rt_water', 'rt_move'];

    return {
      version: 1,
      theme: window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
      collapsedBlocks: {},
      routines,
      completions,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createStarterState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.routines) || typeof parsed.completions !== 'object') {
        return createStarterState();
      }
      return {
        version: 1,
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        collapsedBlocks: parsed.collapsedBlocks || {},
        routines: parsed.routines,
        completions: parsed.completions || {},
      };
    } catch {
      return createStarterState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  /* ------------------------------------------------------------------------
     App State
     ------------------------------------------------------------------------ */
  const todayKey = toDateKey(new Date());
  let state = loadState();
  let selectedDate = todayKey;
  let activeView = 'today'; // 'today' | 'week'
  let activeFilter = 'all';
  let hideCompleted = false;
  let draggedRoutineId = null;
  let lastCheckedId = null;

  // Timer state
  let timer = {
    routineId: null,
    title: '',
    totalSeconds: 0,
    remainingSeconds: 0,
    endTimestamp: null,
    running: false,
    intervalId: null,
  };

  /* ------------------------------------------------------------------------
     Domain Helpers
     ------------------------------------------------------------------------ */
  function isScheduledOn(routine, dateKey) {
    if (routine.cadence === 'daily') return true;
    if (routine.cadence === 'weekdays') return !isWeekend(dateKey);
    if (routine.cadence === 'weekends') return isWeekend(dateKey);
    if (routine.cadence === 'once') return routine.date === dateKey;
    return true;
  }

  function isCompletedOn(routineId, dateKey) {
    const list = state.completions[dateKey];
    return Array.isArray(list) && list.includes(routineId);
  }

  function setCompletion(routineId, dateKey, done) {
    if (!Array.isArray(state.completions[dateKey])) {
      state.completions[dateKey] = [];
    }
    const list = state.completions[dateKey];
    const idx = list.indexOf(routineId);
    if (done && idx === -1) {
      list.push(routineId);
    } else if (!done && idx !== -1) {
      list.splice(idx, 1);
    }
    if (list.length === 0) {
      delete state.completions[dateKey];
    }
    saveState();
  }

  function getDayStats(dateKey) {
    const scheduled = state.routines.filter((r) => isScheduledOn(r, dateKey));
    const total = scheduled.length;
    const completed = scheduled.filter((r) => isCompletedOn(r.id, dateKey)).length;
    const remainingMinutes = scheduled
      .filter((r) => !isCompletedOn(r.id, dateKey))
      .reduce((acc, r) => acc + (Number(r.duration) || 0), 0);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pct, remainingMinutes };
  }

  function getGlobalStreak() {
    let streak = 0;
    let cursor = todayKey;
    const todayStats = getDayStats(todayKey);

    // If today isn't at >= 60% yet, start counting from yesterday so active streaks stay encouraging
    if (todayStats.total > 0 && todayStats.pct >= 60) {
      streak = 1;
      cursor = addDays(cursor, -1);
    } else {
      cursor = addDays(cursor, -1);
    }

    for (let i = 0; i < 365; i++) {
      const stats = getDayStats(cursor);
      if (stats.total > 0 && stats.pct >= 60) {
        streak++;
        cursor = addDays(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  }

  function getRoutineStreak(routine) {
    if (routine.cadence === 'once') return 0;
    let streak = 0;
    let cursor = selectedDate;

    // If not done on selectedDate (and it's today), check backwards from yesterday
    if (isScheduledOn(routine, cursor) && isCompletedOn(routine.id, cursor)) {
      streak = 1;
      cursor = addDays(cursor, -1);
    } else if (cursor === todayKey) {
      cursor = addDays(cursor, -1);
    } else {
      return 0;
    }

    for (let i = 0; i < 180; i++) {
      if (!isScheduledOn(routine, cursor)) {
        cursor = addDays(cursor, -1);
        continue;
      }
      if (isCompletedOn(routine.id, cursor)) {
        streak++;
        cursor = addDays(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  }

  function formatDuration(mins) {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const rem = m % 60;
      return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
    }
    return `${m}m`;
  }

  function formatClock(totalSeconds) {
    const clamped = Math.max(0, Math.ceil(totalSeconds));
    const m = Math.floor(clamped / 60);
    const s = clamped % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  /* ------------------------------------------------------------------------
     DOM References
     ------------------------------------------------------------------------ */
  const els = {
    html: document.documentElement,
    viewTodayBtn: document.getElementById('view-today-btn'),
    viewWeekBtn: document.getElementById('view-week-btn'),
    dayView: document.getElementById('day-view'),
    weekView: document.getElementById('week-view'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    themeIconMoon: document.getElementById('theme-icon-moon'),
    themeIconSun: document.getElementById('theme-icon-sun'),
    settingsMenuBtn: document.getElementById('settings-menu-btn'),
    settingsMenu: document.getElementById('settings-menu'),
    menuNewRoutine: document.getElementById('menu-new-routine'),
    menuExport: document.getElementById('menu-export'),
    menuImport: document.getElementById('menu-import'),
    menuResetStarter: document.getElementById('menu-reset-starter'),
    menuClearAll: document.getElementById('menu-clear-all'),
    importFileInput: document.getElementById('import-file-input'),

    greetingLabel: document.getElementById('greeting-label'),
    dateTitle: document.getElementById('date-title'),
    prevDayBtn: document.getElementById('prev-day-btn'),
    nextDayBtn: document.getElementById('next-day-btn'),
    jumpTodayBtn: document.getElementById('jump-today-btn'),
    dayStatusText: document.getElementById('day-status-text'),
    globalStreakCount: document.getElementById('global-streak-count'),
    progressRingFill: document.getElementById('progress-ring-fill'),
    progressPercent: document.getElementById('progress-percent'),
    progressFraction: document.getElementById('progress-fraction'),
    progressTimeLeft: document.getElementById('progress-time-left'),

    weekStrip: document.getElementById('week-strip'),
    quickAddForm: document.getElementById('quick-add-form'),
    quickAddInput: document.getElementById('quick-add-input'),
    quickBlockSelect: document.getElementById('quick-block-select'),
    quickCadenceSelect: document.getElementById('quick-cadence-select'),

    categoryFilters: document.getElementById('category-filters'),
    hideCompletedBtn: document.getElementById('hide-completed-btn'),
    openModalBtn: document.getElementById('open-modal-btn'),
    routineSections: document.getElementById('routine-sections'),

    weekSummaryGrid: document.getElementById('week-summary-grid'),
    matrixTable: document.getElementById('matrix-table'),

    timerDock: document.getElementById('timer-dock'),
    timerStatusLabel: document.getElementById('timer-status-label'),
    timerRoutineTitle: document.getElementById('timer-routine-title'),
    timerClock: document.getElementById('timer-clock'),
    timerPlus5Btn: document.getElementById('timer-plus5-btn'),
    timerPauseBtn: document.getElementById('timer-pause-btn'),
    timerIconPause: document.getElementById('timer-icon-pause'),
    timerIconPlay: document.getElementById('timer-icon-play'),
    timerDoneBtn: document.getElementById('timer-done-btn'),
    timerCloseBtn: document.getElementById('timer-close-btn'),
    timerProgressFill: document.getElementById('timer-progress-fill'),

    modal: document.getElementById('routine-modal'),
    modalHeading: document.getElementById('modal-heading'),
    modalCloseBtn: document.getElementById('modal-close-btn'),
    modalCancelBtn: document.getElementById('modal-cancel-btn'),
    modalDeleteBtn: document.getElementById('modal-delete-btn'),
    routineForm: document.getElementById('routine-form'),
    formId: document.getElementById('form-id'),
    formTitle: document.getElementById('form-title'),
    formBlock: document.getElementById('form-block'),
    formCategory: document.getElementById('form-category'),
    formTime: document.getElementById('form-time'),
    formDuration: document.getElementById('form-duration'),
    formCadence: document.getElementById('form-cadence'),
    formNotes: document.getElementById('form-notes'),

    toastContainer: document.getElementById('toast-container'),
  };

  /* ------------------------------------------------------------------------
     Theme & View Switching
     ------------------------------------------------------------------------ */
  function applyTheme() {
    els.html.setAttribute('data-theme', state.theme);
    const isDark = state.theme === 'dark';
    els.themeIconMoon.style.display = isDark ? 'none' : 'block';
    els.themeIconSun.style.display = isDark ? 'block' : 'none';
  }

  function setView(view) {
    activeView = view;
    const isToday = view === 'today';
    els.viewTodayBtn.classList.toggle('is-active', isToday);
    els.viewTodayBtn.setAttribute('aria-pressed', String(isToday));
    els.viewWeekBtn.classList.toggle('is-active', !isToday);
    els.viewWeekBtn.setAttribute('aria-pressed', String(!isToday));
    els.dayView.classList.toggle('is-hidden', !isToday);
    els.weekView.classList.toggle('is-visible', !isToday);
    if (!isToday) {
      renderWeekMatrix();
    }
  }

  /* ------------------------------------------------------------------------
     Rendering
     ------------------------------------------------------------------------ */
  function renderHero() {
    const stats = getDayStats(selectedDate);
    const streak = getGlobalStreak();

    els.greetingLabel.textContent = getGreeting(selectedDate, todayKey);
    els.dateTitle.textContent = formatDisplayDate(selectedDate);
    els.jumpTodayBtn.classList.toggle('is-hidden', selectedDate === todayKey);

    if (stats.total === 0) {
      els.dayStatusText.textContent = 'A wide-open slate. Add a routine below.';
    } else if (stats.pct === 100) {
      els.dayStatusText.textContent = 'Every single routine complete. Well done!';
    } else if (stats.pct >= 60) {
      els.dayStatusText.textContent = 'Great rhythm today—keep the gentle pace.';
    } else if (stats.completed > 0) {
      els.dayStatusText.textContent = 'Momentum started. One block at a time.';
    } else {
      els.dayStatusText.textContent = 'Start small—check off your first anchor.';
    }

    els.globalStreakCount.textContent = `${streak} day streak`;

    const offset = RING_CIRCUMFERENCE * (1 - stats.pct / 100);
    els.progressRingFill.setAttribute('stroke-dasharray', RING_CIRCUMFERENCE.toFixed(2));
    els.progressRingFill.setAttribute('stroke-dashoffset', offset.toFixed(2));
    els.progressRingFill.style.stroke =
      stats.pct === 100 ? 'var(--accent-terracotta)' : 'var(--accent-sage)';
    els.progressPercent.textContent = `${stats.pct}%`;
    els.progressFraction.textContent = `${stats.completed} / ${stats.total}`;
    els.progressTimeLeft.textContent =
      stats.total === 0
        ? 'No routines scheduled'
        : stats.remainingMinutes > 0
        ? `${formatDuration(stats.remainingMinutes)} remaining`
        : 'All wrapped up';
  }

  function renderWeekStrip() {
    const keys = getWeekKeys(selectedDate);
    els.weekStrip.innerHTML = keys
      .map((key) => {
        const stats = getDayStats(key);
        const dt = fromDateKey(key);
        const isSelected = key === selectedDate;
        const isToday = key === todayKey;
        const isComplete = stats.total > 0 && stats.pct === 100;
        const cls = [
          'strip-day',
          isSelected ? 'is-selected' : '',
          isToday ? 'is-today' : '',
          isComplete ? 'is-complete' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return `
          <button
            type="button"
            class="${cls}"
            data-date="${key}"
            aria-label="${escapeHtml(formatDisplayDate(key))}, ${stats.pct}% complete"
            aria-current="${isSelected ? 'date' : 'false'}"
          >
            <span class="strip-dow">${escapeHtml(formatShortDow(key))}</span>
            <span class="strip-num">${dt.getDate()}</span>
            <span class="strip-meter" aria-hidden="true">
              <span class="strip-meter-fill" style="width: ${stats.pct}%"></span>
            </span>
          </button>
        `;
      })
      .join('');
  }

  function getBlockRoutines(blockId) {
    return state.routines
      .filter((r) => r.block === blockId && isScheduledOn(r, selectedDate))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.time || '').localeCompare(b.time || ''));
  }

  function renderRoutineSections() {
    const scheduledToday = state.routines.filter((r) => isScheduledOn(r, selectedDate));
    if (scheduledToday.length === 0) {
      els.routineSections.innerHTML = `
        <div class="empty-card">
          <h3>Nothing scheduled for ${escapeHtml(formatDisplayDate(selectedDate))}</h3>
          <p>Start building a steady rhythm with a few simple anchors.</p>
          <button type="button" class="btn btn-primary" id="empty-add-btn">Add your first routine</button>
        </div>
      `;
      const btn = document.getElementById('empty-add-btn');
      if (btn) btn.addEventListener('click', () => openModal());
      return;
    }

    const html = BLOCKS.map((block) => {
      const allInBlock = getBlockRoutines(block.id);
      const doneInBlock = allInBlock.filter((r) => isCompletedOn(r.id, selectedDate)).length;
      const visible = allInBlock.filter((r) => {
        if (activeFilter !== 'all' && r.category !== activeFilter) return false;
        if (hideCompleted && isCompletedOn(r.id, selectedDate)) return false;
        return true;
      });

      const collapsed = Boolean(state.collapsedBlocks[block.id]);
      const allDone = allInBlock.length > 0 && doneInBlock === allInBlock.length;

      const itemsHtml =
        visible.length > 0
          ? visible.map((r) => renderRoutineRow(r)).join('')
          : `<div class="block-empty">
              <span>${
                allInBlock.length > 0
                  ? 'No routines match the current filter.'
                  : 'Open space — rest or add a block anchor.'
              }</span>
              <button type="button" class="block-empty-link" data-add-block="${block.id}">+ Add to ${block.label.toLowerCase()}</button>
            </div>`;

      return `
        <section class="block-section ${collapsed ? 'is-collapsed' : ''}" data-block="${block.id}" aria-label="${block.label} routines">
          <div class="block-header">
            <button type="button" class="block-toggle" data-toggle-block="${block.id}" aria-expanded="${!collapsed}">
              <svg class="block-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
              <span class="block-icon" data-block="${block.id}" aria-hidden="true">${block.icon}</span>
              <h2 class="block-title">${block.label}</h2>
              <span class="block-window">${block.window}</span>
            </button>
            <div class="block-right">
              <span class="block-count ${allDone ? 'is-all-done' : ''}">${doneInBlock} / ${allInBlock.length}</span>
              <button type="button" class="block-add-btn" data-add-block="${block.id}" aria-label="Add routine to ${block.label}" title="Add to ${block.label}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
              </button>
            </div>
          </div>
          <div class="block-body" data-block-body="${block.id}">
            ${itemsHtml}
          </div>
        </section>
      `;
    }).join('');

    els.routineSections.innerHTML = html;
    lastCheckedId = null;
  }

  function renderRoutineRow(r) {
    const done = isCompletedOn(r.id, selectedDate);
    const streak = getRoutineStreak(r);
    const isTimerTarget = timer.routineId === r.id;
    const popClass = lastCheckedId === r.id && done ? 'is-done-pop' : '';

    return `
      <article
        class="routine-item ${done ? 'is-done' : ''} ${popClass} ${isTimerTarget ? 'is-active-timer' : ''}"
        draggable="true"
        data-id="${escapeHtml(r.id)}"
        data-block="${escapeHtml(r.block)}"
      >
        <span class="drag-handle" aria-hidden="true" title="Drag to reorder">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="9" cy="6" r="1.8"/><circle cx="15" cy="6" r="1.8"/>
            <circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/>
            <circle cx="9" cy="18" r="1.8"/><circle cx="15" cy="18" r="1.8"/>
          </svg>
        </span>

        <button
          type="button"
          class="check-btn"
          data-action="toggle"
          data-id="${escapeHtml(r.id)}"
          aria-label="${done ? 'Mark incomplete' : 'Mark complete'}: ${escapeHtml(r.title)}"
          aria-pressed="${done}"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>
        </button>

        <div class="routine-content">
          <div class="routine-title-row">
            <span class="routine-title">${escapeHtml(r.title)}</span>
          </div>
          <div class="routine-meta">
            ${r.time ? `<span class="meta-time">${escapeHtml(r.time)} · ${formatDuration(r.duration)}</span>` : `<span class="meta-time">${formatDuration(r.duration)}</span>`}
            <span class="meta-cat"><span class="cat-dot" data-cat="${escapeHtml(r.category)}"></span>${escapeHtml(r.category)}</span>
            <span class="meta-badge">${escapeHtml(CADENCE_LABELS[r.cadence] || 'Daily')}</span>
            ${
              streak >= 2
                ? `<span class="meta-streak" title="${streak}-day streak">🔥 ${streak}d</span>`
                : ''
            }
          </div>
          ${r.notes ? `<div class="routine-notes">${escapeHtml(r.notes)}</div>` : ''}
        </div>

        <div class="routine-actions">
          <button
            type="button"
            class="row-action-btn is-play"
            data-action="timer"
            data-id="${escapeHtml(r.id)}"
            aria-label="Start focus timer for ${escapeHtml(r.title)}"
            title="Start ${r.duration}m timer"
          >
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7V5z"/></svg>
          </button>
          <button
            type="button"
            class="row-action-btn"
            data-action="edit"
            data-id="${escapeHtml(r.id)}"
            aria-label="Edit ${escapeHtml(r.title)}"
            title="Edit routine"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button
            type="button"
            class="row-action-btn is-delete"
            data-action="delete"
            data-id="${escapeHtml(r.id)}"
            aria-label="Delete ${escapeHtml(r.title)}"
            title="Delete routine"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
          </button>
        </div>
      </article>
    `;
  }

  function renderWeekMatrix() {
    const keys = getWeekKeys(selectedDate);
    const recurring = state.routines
      .filter((r) => r.cadence !== 'once')
      .sort((a, b) => {
        const blockOrder = { morning: 0, afternoon: 1, evening: 2 };
        return (blockOrder[a.block] ?? 0) - (blockOrder[b.block] ?? 0) || (a.order ?? 0) - (b.order ?? 0);
      });

    // Summary KPIs for the displayed week
    let totalDue = 0;
    let totalDone = 0;
    let totalMinutesDone = 0;
    keys.forEach((key) => {
      state.routines.forEach((r) => {
        if (isScheduledOn(r, key)) {
          totalDue++;
          if (isCompletedOn(r.id, key)) {
            totalDone++;
            totalMinutesDone += Number(r.duration) || 0;
          }
        }
      });
    });
    const weekPct = totalDue > 0 ? Math.round((totalDone / totalDue) * 100) : 0;

    els.weekSummaryGrid.innerHTML = `
      <div class="summary-tile">
        <div class="summary-tile-label">Weekly consistency</div>
        <div class="summary-tile-value">${weekPct}%</div>
        <div class="summary-tile-sub">${totalDone} of ${totalDue} scheduled completed</div>
      </div>
      <div class="summary-tile">
        <div class="summary-tile-label">Time invested</div>
        <div class="summary-tile-value">${formatDuration(totalMinutesDone)}</div>
        <div class="summary-tile-sub">Across completed routines this week</div>
      </div>
      <div class="summary-tile">
        <div class="summary-tile-label">Current streak</div>
        <div class="summary-tile-value">${getGlobalStreak()}d</div>
        <div class="summary-tile-sub">Days meeting 60%+ goal</div>
      </div>
    `;

    if (recurring.length === 0) {
      els.matrixTable.innerHTML = `
        <tbody>
          <tr>
            <td style="padding: 36px; text-align: center; color: var(--ink-muted);">
              Add recurring routines (Daily, Weekdays, or Weekends) to track them across the week.
            </td>
          </tr>
        </tbody>
      `;
      return;
    }

    const headCols = keys
      .map((key) => {
        const dt = fromDateKey(key);
        const isToday = key === todayKey;
        return `<th class="${isToday ? 'is-today-col' : ''}">${escapeHtml(formatShortDow(key))}<span class="matrix-day-num">${dt.getDate()}</span></th>`;
      })
      .join('');

    const rows = recurring
      .map((r) => {
        let due = 0;
        let done = 0;
        const cells = keys
          .map((key) => {
            const scheduled = isScheduledOn(r, key);
            const checked = scheduled && isCompletedOn(r.id, key);
            if (scheduled) {
              due++;
              if (checked) done++;
            }
            return `
              <td>
                <button
                  type="button"
                  class="matrix-cell-btn ${checked ? 'is-checked' : ''}"
                  data-matrix-id="${escapeHtml(r.id)}"
                  data-matrix-date="${key}"
                  ${scheduled ? '' : 'disabled'}
                  aria-label="${escapeHtml(r.title)} on ${escapeHtml(formatDisplayDate(key))}: ${scheduled ? (checked ? 'Completed' : 'Not done') : 'Not scheduled'}"
                >
                  ${checked ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>' : ''}
                </button>
              </td>
            `;
          })
          .join('');

        const rate = due > 0 ? Math.round((done / due) * 100) : 0;
        const blockLabel = (BLOCKS.find((b) => b.id === r.block) || {}).label || r.block;
        return `
          <tr>
            <td class="matrix-routine-col">
              <div class="matrix-routine-name">
                <span class="cat-dot" data-cat="${escapeHtml(r.category)}"></span>
                <span>${escapeHtml(r.title)}</span>
              </div>
              <div class="matrix-routine-sub">${escapeHtml(blockLabel)} · ${escapeHtml(CADENCE_LABELS[r.cadence])}</div>
            </td>
            ${cells}
            <td class="matrix-rate ${rate >= 75 ? 'is-high' : ''}">${rate}%</td>
          </tr>
        `;
      })
      .join('');

    els.matrixTable.innerHTML = `
      <thead>
        <tr>
          <th class="matrix-routine-col">Routine</th>
          ${headCols}
          <th style="padding-right: 16px;">Rate</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    `;
  }

  function renderAll() {
    applyTheme();
    renderHero();
    renderWeekStrip();
    renderRoutineSections();
    if (activeView === 'week') {
      renderWeekMatrix();
    }
  }

  /* ------------------------------------------------------------------------
     CRUD Actions & Undo Toast
     ------------------------------------------------------------------------ */
  function showToast(message, actionLabel, onAction) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        onAction();
        toast.remove();
      });
      toast.appendChild(btn);
    }
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 4200);
  }

  function addRoutine(payload) {
    const siblings = state.routines.filter((r) => r.block === payload.block);
    const maxOrder = siblings.reduce((m, r) => Math.max(m, r.order ?? -1), -1);
    const blockMeta = BLOCKS.find((b) => b.id === payload.block) || BLOCKS[0];

    const routine = {
      id: uid(),
      title: payload.title.trim(),
      block: payload.block,
      time: payload.time !== undefined ? payload.time : blockMeta.defaultTime,
      duration: Math.max(1, Math.min(240, Number(payload.duration) || 15)),
      category: payload.category || 'personal',
      cadence: payload.cadence || 'daily',
      date: payload.cadence === 'once' ? selectedDate : null,
      notes: (payload.notes || '').trim(),
      order: maxOrder + 1,
    };

    state.routines.push(routine);
    saveState();
    renderAll();
    showToast(`Added "${routine.title}"`);
  }

  function updateRoutine(id, payload) {
    const idx = state.routines.findIndex((r) => r.id === id);
    if (idx === -1) return;
    const prev = state.routines[idx];
    const nextCadence = payload.cadence || prev.cadence;
    state.routines[idx] = {
      ...prev,
      title: payload.title.trim(),
      block: payload.block,
      time: payload.time,
      duration: Math.max(1, Math.min(240, Number(payload.duration) || 15)),
      category: payload.category,
      cadence: nextCadence,
      date: nextCadence === 'once' ? prev.date || selectedDate : null,
      notes: (payload.notes || '').trim(),
    };
    saveState();
    renderAll();
    showToast(`Updated "${state.routines[idx].title}"`);
  }

  function deleteRoutine(id) {
    const idx = state.routines.findIndex((r) => r.id === id);
    if (idx === -1) return;
    const removed = state.routines[idx];

    // Capture completion records so Undo restores everything faithfully
    const savedCompletionDates = [];
    Object.keys(state.completions).forEach((dateKey) => {
      if (state.completions[dateKey].includes(id)) {
        savedCompletionDates.push(dateKey);
        state.completions[dateKey] = state.completions[dateKey].filter((x) => x !== id);
        if (state.completions[dateKey].length === 0) {
          delete state.completions[dateKey];
        }
      }
    });

    if (timer.routineId === id) {
      stopTimer();
    }

    state.routines.splice(idx, 1);
    saveState();
    renderAll();

    showToast(`Deleted "${removed.title}"`, 'Undo', () => {
      state.routines.splice(idx, 0, removed);
      savedCompletionDates.forEach((dateKey) => {
        if (!Array.isArray(state.completions[dateKey])) state.completions[dateKey] = [];
        if (!state.completions[dateKey].includes(id)) state.completions[dateKey].push(id);
      });
      saveState();
      renderAll();
    });
  }

  /* ------------------------------------------------------------------------
     Modal Logic
     ------------------------------------------------------------------------ */
  function openModal(options = {}) {
    const { routine = null, defaultBlock = detectCurrentBlock() } = options;
    const isEdit = Boolean(routine);
    els.modalHeading.textContent = isEdit ? 'Edit routine' : 'New routine';
    els.modalDeleteBtn.style.display = isEdit ? 'inline-flex' : 'none';

    if (isEdit) {
      els.formId.value = routine.id;
      els.formTitle.value = routine.title;
      els.formBlock.value = routine.block;
      els.formCategory.value = routine.category;
      els.formTime.value = routine.time || '';
      els.formDuration.value = routine.duration || 15;
      els.formCadence.value = routine.cadence || 'daily';
      els.formNotes.value = routine.notes || '';
    } else {
      const blockMeta = BLOCKS.find((b) => b.id === defaultBlock) || BLOCKS[0];
      els.formId.value = '';
      els.formTitle.value = '';
      els.formBlock.value = defaultBlock;
      els.formCategory.value = 'personal';
      els.formTime.value = blockMeta.defaultTime;
      els.formDuration.value = 15;
      els.formCadence.value = 'daily';
      els.formNotes.value = '';
    }

    els.modal.classList.add('is-open');
    setTimeout(() => els.formTitle.focus(), 40);
  }

  function closeModal() {
    els.modal.classList.remove('is-open');
  }

  /* ------------------------------------------------------------------------
     Focus Timer (Wall-clock accurate)
     ------------------------------------------------------------------------ */
  function startTimerForRoutine(routine) {
    stopTimer();
    const total = Math.max(60, Math.round((Number(routine.duration) || 15) * 60));
    timer.routineId = routine.id;
    timer.title = routine.title;
    timer.totalSeconds = total;
    timer.remainingSeconds = total;
    timer.running = true;
    timer.endTimestamp = Date.now() + total * 1000;

    updateTimerUI();
    els.timerDock.classList.add('is-visible');
    renderRoutineSections();

    timer.intervalId = setInterval(tickTimer, 250);
  }

  function tickTimer() {
    if (!timer.running || !timer.endTimestamp) return;
    const rem = Math.max(0, (timer.endTimestamp - Date.now()) / 1000);
    timer.remainingSeconds = rem;
    updateTimerUI();

    if (rem <= 0) {
      timer.running = false;
      clearInterval(timer.intervalId);
      timer.intervalId = null;
      els.timerStatusLabel.textContent = 'Session complete';
      updateTimerUI();
      showToast(`Finished "${timer.title}" — mark it done?`);
    }
  }

  function toggleTimerPause() {
    if (!timer.routineId) return;
    if (timer.remainingSeconds <= 0) return;

    if (timer.running) {
      timer.running = false;
      clearInterval(timer.intervalId);
      timer.intervalId = null;
      timer.endTimestamp = null;
    } else {
      timer.running = true;
      timer.endTimestamp = Date.now() + timer.remainingSeconds * 1000;
      timer.intervalId = setInterval(tickTimer, 250);
    }
    updateTimerUI();
  }

  function addFiveMinutes() {
    if (!timer.routineId) return;
    timer.totalSeconds += 300;
    timer.remainingSeconds += 300;
    if (timer.running) {
      timer.endTimestamp = Date.now() + timer.remainingSeconds * 1000;
    }
    updateTimerUI();
  }

  function stopTimer() {
    if (timer.intervalId) {
      clearInterval(timer.intervalId);
      timer.intervalId = null;
    }
    const hadRoutine = Boolean(timer.routineId);
    timer.routineId = null;
    timer.title = '';
    timer.totalSeconds = 0;
    timer.remainingSeconds = 0;
    timer.endTimestamp = null;
    timer.running = false;
    els.timerDock.classList.remove('is-visible');
    if (hadRoutine) {
      renderRoutineSections();
    }
  }

  function updateTimerUI() {
    els.timerRoutineTitle.textContent = timer.title || '—';
    els.timerClock.textContent = formatClock(timer.remainingSeconds);
    els.timerStatusLabel.textContent =
      timer.remainingSeconds <= 0 ? 'Session complete' : timer.running ? 'Focusing' : 'Paused';
    els.timerIconPause.style.display = timer.running ? 'block' : 'none';
    els.timerIconPlay.style.display = timer.running ? 'none' : 'block';
    const progress =
      timer.totalSeconds > 0
        ? Math.min(100, ((timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds) * 100)
        : 0;
    els.timerProgressFill.style.width = `${progress.toFixed(1)}%`;
  }

  /* ------------------------------------------------------------------------
     Drag & Drop Reordering
     ------------------------------------------------------------------------ */
  function clearDragIndicators() {
    document.querySelectorAll('.is-drop-before').forEach((el) => el.classList.remove('is-drop-before'));
    document.querySelectorAll('.is-drag-over').forEach((el) => el.classList.remove('is-drag-over'));
  }

  function moveRoutine(draggedId, targetBlock, beforeId = null) {
    const dragged = state.routines.find((r) => r.id === draggedId);
    if (!dragged) return;
    if (draggedId === beforeId) return;

    dragged.block = targetBlock;
    const blockItems = getBlockRoutines(targetBlock).filter((r) => r.id !== draggedId);

    if (beforeId) {
      const insertIdx = blockItems.findIndex((r) => r.id === beforeId);
      if (insertIdx === -1) {
        blockItems.push(dragged);
      } else {
        blockItems.splice(insertIdx, 0, dragged);
      }
    } else {
      blockItems.push(dragged);
    }

    blockItems.forEach((item, idx) => {
      const real = state.routines.find((r) => r.id === item.id);
      if (real) real.order = idx;
    });

    saveState();
    renderAll();
  }

  /* ------------------------------------------------------------------------
     Export / Import
     ------------------------------------------------------------------------ */
  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dayflow-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported backup JSON');
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.routines) || typeof parsed.completions !== 'object') {
          showToast('Invalid Dayflow backup file');
          return;
        }
        state = {
          version: 1,
          theme: parsed.theme === 'dark' ? 'dark' : 'light',
          collapsedBlocks: parsed.collapsedBlocks || {},
          routines: parsed.routines,
          completions: parsed.completions,
        };
        saveState();
        renderAll();
        showToast('Imported routines successfully');
      } catch {
        showToast('Could not read JSON file');
      }
    };
    reader.readAsText(file);
  }

  /* ------------------------------------------------------------------------
     Event Listeners
     ------------------------------------------------------------------------ */
  function bindEvents() {
    // View toggle
    els.viewTodayBtn.addEventListener('click', () => setView('today'));
    els.viewWeekBtn.addEventListener('click', () => setView('week'));

    // Theme toggle
    els.themeToggleBtn.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      saveState();
      applyTheme();
    });

    // Settings menu
    els.settingsMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = els.settingsMenu.classList.toggle('is-open');
      els.settingsMenuBtn.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', (e) => {
      if (!els.settingsMenu.contains(e.target) && e.target !== els.settingsMenuBtn) {
        els.settingsMenu.classList.remove('is-open');
        els.settingsMenuBtn.setAttribute('aria-expanded', 'false');
      }
    });

    els.menuNewRoutine.addEventListener('click', () => {
      els.settingsMenu.classList.remove('is-open');
      openModal();
    });

    els.menuExport.addEventListener('click', () => {
      els.settingsMenu.classList.remove('is-open');
      exportData();
    });

    els.menuImport.addEventListener('click', () => {
      els.settingsMenu.classList.remove('is-open');
      els.importFileInput.value = '';
      els.importFileInput.click();
    });

    els.importFileInput.addEventListener('change', (e) => {
      handleImportFile(e.target.files[0]);
    });

    els.menuResetStarter.addEventListener('click', () => {
      els.settingsMenu.classList.remove('is-open');
      if (confirm('Replace current routines with the sample starter routines?')) {
        const keepTheme = state.theme;
        state = createStarterState();
        state.theme = keepTheme;
        saveState();
        renderAll();
        showToast('Loaded sample routines');
      }
    });

    els.menuClearAll.addEventListener('click', () => {
      els.settingsMenu.classList.remove('is-open');
      if (confirm('Clear all routines and completion history? This cannot be undone.')) {
        state.routines = [];
        state.completions = {};
        stopTimer();
        saveState();
        renderAll();
        showToast('All data cleared');
      }
    });

    // Day navigation
    els.prevDayBtn.addEventListener('click', () => {
      selectedDate = addDays(selectedDate, -1);
      renderAll();
    });
    els.nextDayBtn.addEventListener('click', () => {
      selectedDate = addDays(selectedDate, 1);
      renderAll();
    });
    els.jumpTodayBtn.addEventListener('click', () => {
      selectedDate = todayKey;
      renderAll();
    });

    // Week strip clicks
    els.weekStrip.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-date]');
      if (!btn) return;
      selectedDate = btn.dataset.date;
      renderAll();
    });

    // Quick add form
    els.quickBlockSelect.value = detectCurrentBlock();
    els.quickAddForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = els.quickAddInput.value.trim();
      if (!title) {
        els.quickAddInput.focus();
        return;
      }
      addRoutine({
        title,
        block: els.quickBlockSelect.value,
        cadence: els.quickCadenceSelect.value,
        category: activeFilter !== 'all' ? activeFilter : 'personal',
        duration: 15,
      });
      els.quickAddInput.value = '';
    });

    // Filters
    els.categoryFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      activeFilter = btn.dataset.filter;
      els.categoryFilters.querySelectorAll('.pill-btn').forEach((p) => {
        p.classList.toggle('is-active', p === btn);
      });
      renderRoutineSections();
    });

    els.hideCompletedBtn.addEventListener('click', () => {
      hideCompleted = !hideCompleted;
      els.hideCompletedBtn.classList.toggle('is-active', hideCompleted);
      els.hideCompletedBtn.setAttribute('aria-pressed', String(hideCompleted));
      renderRoutineSections();
    });

    els.openModalBtn.addEventListener('click', () => {
      openModal({ defaultBlock: els.quickBlockSelect.value });
    });

    // Routine section delegation (check, edit, delete, timer, collapse, add-to-block)
    els.routineSections.addEventListener('click', (e) => {
      const toggleBlockBtn = e.target.closest('[data-toggle-block]');
      if (toggleBlockBtn) {
        const bid = toggleBlockBtn.dataset.toggleBlock;
        state.collapsedBlocks[bid] = !state.collapsedBlocks[bid];
        saveState();
        renderRoutineSections();
        return;
      }

      const addBlockBtn = e.target.closest('[data-add-block]');
      if (addBlockBtn) {
        openModal({ defaultBlock: addBlockBtn.dataset.addBlock });
        return;
      }

      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const id = actionBtn.dataset.id;
      const action = actionBtn.dataset.action;
      const routine = state.routines.find((r) => r.id === id);
      if (!routine) return;

      if (action === 'toggle') {
        const nextDone = !isCompletedOn(id, selectedDate);
        lastCheckedId = nextDone ? id : null;
        setCompletion(id, selectedDate, nextDone);
        renderAll();
      } else if (action === 'edit') {
        openModal({ routine });
      } else if (action === 'delete') {
        deleteRoutine(id);
      } else if (action === 'timer') {
        startTimerForRoutine(routine);
      }
    });

    // Drag and Drop on routine sections
    els.routineSections.addEventListener('dragstart', (e) => {
      const item = e.target.closest('.routine-item');
      if (!item) return;
      draggedRoutineId = item.dataset.id;
      item.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', draggedRoutineId);
    });

    els.routineSections.addEventListener('dragend', () => {
      draggedRoutineId = null;
      document.querySelectorAll('.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
      clearDragIndicators();
    });

    els.routineSections.addEventListener('dragover', (e) => {
      if (!draggedRoutineId) return;
      const section = e.target.closest('.block-section');
      if (!section) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';

      clearDragIndicators();
      section.classList.add('is-drag-over');
      const row = e.target.closest('.routine-item');
      if (row && row.dataset.id !== draggedRoutineId) {
        row.classList.add('is-drop-before');
      }
    });

    els.routineSections.addEventListener('dragleave', (e) => {
      const section = e.target.closest('.block-section');
      if (section && !section.contains(e.relatedTarget)) {
        section.classList.remove('is-drag-over');
      }
    });

    els.routineSections.addEventListener('drop', (e) => {
      if (!draggedRoutineId) return;
      const section = e.target.closest('.block-section');
      if (!section) return;
      e.preventDefault();
      const targetBlock = section.dataset.block;
      const row = e.target.closest('.routine-item');
      const beforeId = row && row.dataset.id !== draggedRoutineId ? row.dataset.id : null;
      moveRoutine(draggedRoutineId, targetBlock, beforeId);
      clearDragIndicators();
    });

    // Weekly matrix toggle clicks
    els.matrixTable.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-matrix-id]');
      if (!btn || btn.disabled) return;
      const id = btn.dataset.matrixId;
      const dateKey = btn.dataset.matrixDate;
      const nextDone = !isCompletedOn(id, dateKey);
      setCompletion(id, dateKey, nextDone);
      renderAll();
    });

    // Focus timer controls
    els.timerPauseBtn.addEventListener('click', toggleTimerPause);
    els.timerPlus5Btn.addEventListener('click', addFiveMinutes);
    els.timerCloseBtn.addEventListener('click', stopTimer);
    els.timerDoneBtn.addEventListener('click', () => {
      if (timer.routineId) {
        lastCheckedId = timer.routineId;
        setCompletion(timer.routineId, selectedDate, true);
      }
      stopTimer();
      renderAll();
      showToast('Routine completed!');
    });

    // Modal events
    els.modalCloseBtn.addEventListener('click', closeModal);
    els.modalCancelBtn.addEventListener('click', closeModal);
    els.modal.addEventListener('click', (e) => {
      if (e.target === els.modal) closeModal();
    });

    els.modalDeleteBtn.addEventListener('click', () => {
      const id = els.formId.value;
      closeModal();
      if (id) deleteRoutine(id);
    });

    els.routineForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = els.formTitle.value.trim();
      if (!title) {
        els.formTitle.focus();
        return;
      }
      const payload = {
        title,
        block: els.formBlock.value,
        category: els.formCategory.value,
        time: els.formTime.value,
        duration: els.formDuration.value,
        cadence: els.formCadence.value,
        notes: els.formNotes.value,
      };
      const existingId = els.formId.value;
      closeModal();
      if (existingId) {
        updateRoutine(existingId, payload);
      } else {
        addRoutine(payload);
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;

      if (e.key === 'Escape') {
        if (els.modal.classList.contains('is-open')) {
          closeModal();
        } else if (els.settingsMenu.classList.contains('is-open')) {
          els.settingsMenu.classList.remove('is-open');
        }
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (activeView !== 'today') setView('today');
        els.quickAddInput.focus();
      } else if (e.key.toLowerCase() === 't') {
        selectedDate = todayKey;
        renderAll();
      } else if (e.key === '1') {
        setView('today');
      } else if (e.key === '2') {
        setView('week');
      }
    });
  }

  // Boot
  bindEvents();
  renderAll();
})();
