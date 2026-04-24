/* =====================================================
   MIN-MAX PLAN — Pomodoro App Logic
   ===================================================== */

'use strict';

// =================== QUOTES ===================
const QUOTES = [
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "It does not matter how slowly you go, as long as you do not stop.", author: "Confucius" },
  { text: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
  { text: "You don't have to see the whole staircase, just take the first step.", author: "Martin Luther King Jr." },
  { text: "Almost everything will work again if you unplug it for a few minutes — including you.", author: "Anne Lamott" },
  { text: "The key is not to prioritize what's on your schedule, but to schedule your priorities.", author: "Stephen Covey" },
  { text: "One step at a time is all it takes to get you there.", author: "Emily Dickinson" },
  { text: "Do the hard jobs first. The easy jobs will take care of themselves.", author: "Dale Carnegie" },
  { text: "Simplicity boils down to two steps: identify the essential, eliminate the rest.", author: "Leo Babauta" },
  { text: "Your mind is for having ideas, not holding them.", author: "David Allen" },
  { text: "The wisest are the most annoyed at the loss of time.", author: "Dante Alighieri" },
  { text: "Rest when you're weary. Refresh and renew yourself, your body, your mind, your spirit.", author: "Ralph Marston" },
];

// =================== CONSTANTS ===================
const RING_CIRCUMFERENCE = 603.19; // 2 * π * 96

const DEFAULT_SETTINGS = {
  pomodoro: 25,
  shortBreak: 5,
  longBreak: 15,
  longBreakInterval: 4,
  sound: true,
  autoStart: false,
};

const MODE_CONFIG = {
  pomodoro:   { label: 'Focus Time',   bodyClass: '',                themeKey: 'pomodoro' },
  shortBreak: { label: 'Short Break',  bodyClass: 'mode-shortBreak', themeKey: 'shortBreak' },
  longBreak:  { label: 'Long Break',   bodyClass: 'mode-longBreak',  themeKey: 'longBreak' },
};

// =================== STATE ===================
let settings    = { ...DEFAULT_SETTINGS };
let mode        = 'pomodoro';  // 'pomodoro' | 'shortBreak' | 'longBreak'
let timeLeft    = settings.pomodoro * 60;
let totalTime   = settings.pomodoro * 60;
let isRunning   = false;
let intervalId  = null;
let sessions    = 0;       // completed pomodoros
let tasks       = [];
let activeTaskId = null;

// =================== DOM REFS ===================
const $ = id => document.getElementById(id);

const timerDisplay   = $('timerDisplay');
const timerLabel     = $('timerLabel');
const ringProgress   = $('ringProgress');
const startBtn       = $('startBtn');
const iconPlay       = startBtn.querySelector('.icon-play');
const iconPause      = startBtn.querySelector('.icon-pause');
const resetBtn       = $('resetBtn');
const skipBtn        = $('skipBtn');
const sessionDots    = $('sessionDots');
const sessionCount   = $('sessionCount');
const currentTaskName = $('currentTaskName');
const taskInput      = $('taskInput');
const addTaskBtn     = $('addTaskBtn');
const taskList       = $('taskList');
const tasksEmpty     = $('tasksEmpty');
const tasksRemaining = $('tasksRemaining');
const settingsBtn    = $('settingsBtn');
const settingsOverlay = $('settingsOverlay');
const closeSettingsBtn = $('closeSettingsBtn');
const saveSettingsBtn  = $('saveSettingsBtn');
const themeBtn       = $('themeBtn');
const themeMoon      = themeBtn.querySelector('.icon-moon');
const themeSun       = themeBtn.querySelector('.icon-sun');
const quoteText      = $('quoteText');
const quoteAuthor    = $('quoteAuthor');
const toast          = $('toast');

// settings inputs
const sPomodoro      = $('settingPomodoro');
const sShortBreak    = $('settingShortBreak');
const sLongBreak     = $('settingLongBreak');
const sLongBreakInt  = $('settingLongBreakInterval');
const sSound         = $('settingSound');
const sAutoStart     = $('settingAutoStart');

// mode buttons
const modeBtns = document.querySelectorAll('.mode-btn');

// =================== AUDIO ===================
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

function playTone(freq, duration, type = 'sine', volume = 0.35) {
  if (!settings.sound) return;
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode   = ctx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    oscillator.type      = type;
    oscillator.frequency.setValueAtTime(freq, ctx.currentTime);
    gainNode.gain.setValueAtTime(volume, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration);
  } catch (e) { /* silently fail */ }
}

function playStartSound() {
  playTone(528, 0.15, 'sine', 0.3);
  setTimeout(() => playTone(660, 0.15, 'sine', 0.25), 120);
}

function playEndSound() {
  // Gentle chime sequence
  [528, 660, 792].forEach((f, i) => {
    setTimeout(() => playTone(f, 0.4, 'sine', 0.4), i * 160);
  });
}

function playTickSound() {
  playTone(880, 0.04, 'square', 0.04);
}

// =================== TIMER CORE ===================
function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function updateRing() {
  const progress = timeLeft / totalTime;
  const offset   = RING_CIRCUMFERENCE * (1 - progress);
  ringProgress.style.strokeDashoffset = offset;
}

function updateDisplay() {
  timerDisplay.textContent = formatTime(timeLeft);
  document.title = `${formatTime(timeLeft)} · Min-Max Plan`;
  updateRing();
}

function setMode(newMode, autostart = false) {
  mode = newMode;

  // Body class for theming
  document.body.className = MODE_CONFIG[mode].bodyClass;

  // Active mode button
  modeBtns.forEach(btn => {
    const isActive = btn.dataset.mode === mode;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive);
  });

  // Timer value
  const minutes = settings[mode === 'shortBreak' ? 'shortBreak' : mode === 'longBreak' ? 'longBreak' : 'pomodoro'];
  timeLeft  = minutes * 60;
  totalTime = timeLeft;

  timerLabel.textContent = MODE_CONFIG[mode].label;
  updateDisplay();
  pauseTimer();

  if (autostart && settings.autoStart) {
    setTimeout(startTimer, 800);
  }
}

function startTimer() {
  if (isRunning) return;
  isRunning = true;
  iconPlay.classList.add('hidden');
  iconPause.classList.remove('hidden');
  playStartSound();

  intervalId = setInterval(() => {
    if (timeLeft <= 0) {
      clearInterval(intervalId);
      isRunning = false;
      handleTimerEnd();
      return;
    }
    timeLeft--;
    updateDisplay();

    // Subtle tick every second
    if (settings.sound && timeLeft % 1 === 0) {
      // skip audio tick to avoid noise — only play on finish
    }
  }, 1000);
}

function pauseTimer() {
  clearInterval(intervalId);
  isRunning = false;
  iconPlay.classList.remove('hidden');
  iconPause.classList.add('hidden');
}

function resetTimer() {
  pauseTimer();
  const minutes = settings[mode === 'shortBreak' ? 'shortBreak' : mode === 'longBreak' ? 'longBreak' : 'pomodoro'];
  timeLeft  = minutes * 60;
  totalTime = timeLeft;
  updateDisplay();
}

function handleTimerEnd() {
  iconPlay.classList.remove('hidden');
  iconPause.classList.add('hidden');
  playEndSound();

  if (mode === 'pomodoro') {
    sessions++;
    updateSessionUI();
    showToast('🍅 Focus session complete! Time for a well-deserved break.');

    // Mark active task with a completed session count
    if (activeTaskId) {
      const task = tasks.find(t => t.id === activeTaskId);
      if (task) {
        task.pomodoros = (task.pomodoros || 0) + 1;
        renderTaskList();
      }
    }

    // Decide next mode
    if (sessions % settings.longBreakInterval === 0) {
      setMode('longBreak', true);
    } else {
      setMode('shortBreak', true);
    }
  } else {
    showToast('🌿 Break over! Ready for another focused session?');
    setMode('pomodoro', true);
  }
}

function skipSession() {
  pauseTimer();
  if (mode === 'pomodoro') {
    if ((sessions + 1) % settings.longBreakInterval === 0) {
      setMode('longBreak');
    } else {
      setMode('shortBreak');
    }
  } else {
    setMode('pomodoro');
  }
}

// =================== SESSION DOTS UI ===================
function updateSessionUI() {
  const interval = settings.longBreakInterval;
  sessionDots.innerHTML = '';

  for (let i = 0; i < interval; i++) {
    const dot = document.createElement('div');
    dot.className = 'session-dot';
    const completedInCycle = sessions % interval;
    if (i < completedInCycle) dot.classList.add('completed');
    else if (i === completedInCycle && mode === 'pomodoro') dot.classList.add('current');
    sessionDots.appendChild(dot);
  }

  const inCycle     = (sessions % interval) + 1;
  const cycleNum    = Math.floor(sessions / interval) + 1;
  sessionCount.textContent = `Session ${inCycle} of ${interval} · Cycle ${cycleNum}`;
}

// =================== TASK MANAGEMENT ===================
function generateId() {
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function addTask(name) {
  name = name.trim();
  if (!name) return;
  const task = { id: generateId(), name, completed: false, pomodoros: 0 };
  tasks.push(task);
  if (!activeTaskId) setActiveTask(task.id);
  renderTaskList();
  saveTasks();
}

function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  if (task.completed && activeTaskId === id) {
    // Pick next incomplete task
    const next = tasks.find(t => !t.completed && t.id !== id);
    setActiveTask(next ? next.id : null);
  }
  renderTaskList();
  saveTasks();
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  if (activeTaskId === id) {
    const next = tasks.find(t => !t.completed);
    setActiveTask(next ? next.id : null);
  }
  renderTaskList();
  saveTasks();
}

function setActiveTask(id) {
  activeTaskId = id;
  const task = tasks.find(t => t.id === id);
  if (task) {
    currentTaskName.innerHTML = `<span>${escapeHtml(task.name)}</span>`;
  } else {
    currentTaskName.innerHTML = `<span class="placeholder-text">Add a task below to get started</span>`;
  }
  renderTaskList();
}

function renderTaskList() {
  taskList.innerHTML = '';
  const incomplete = tasks.filter(t => !t.completed);
  const complete   = tasks.filter(t => t.completed);
  const ordered    = [...incomplete, ...complete];

  ordered.forEach(task => {
    const li = document.createElement('li');
    li.className = 'task-item' +
      (task.completed ? ' completed' : '') +
      (task.id === activeTaskId ? ' active-task' : '');
    li.setAttribute('data-id', task.id);
    li.setAttribute('role', 'button');
    li.setAttribute('aria-label', `${task.name}${task.completed ? ', completed' : ''}`);
    li.tabIndex = 0;

    li.innerHTML = `
      <div class="task-check" aria-hidden="true">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>
      <span class="task-name">${escapeHtml(task.name)}${task.pomodoros ? `<span style="font-size:.72rem;color:var(--text-muted);margin-left:6px;">🍅×${task.pomodoros}</span>` : ''}</span>
      <button class="task-delete" aria-label="Delete task: ${escapeHtml(task.name)}" title="Delete task">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    `;

    // Click on item to set active (if not completed)
    li.addEventListener('click', (e) => {
      if (e.target.closest('.task-delete')) return;
      if (e.target.closest('.task-check')) {
        toggleTask(task.id);
      } else if (!task.completed) {
        setActiveTask(task.id);
      }
    });

    li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!task.completed) setActiveTask(task.id);
      }
    });

    li.querySelector('.task-check').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleTask(task.id);
    });

    li.querySelector('.task-delete').addEventListener('click', (e) => {
      e.stopPropagation();
      li.style.opacity = '0';
      li.style.transform = 'translateX(16px)';
      li.style.transition = 'opacity 200ms ease, transform 200ms ease';
      setTimeout(() => deleteTask(task.id), 200);
    });

    taskList.appendChild(li);
  });

  // Empty state
  const isEmpty = tasks.length === 0;
  tasksEmpty.classList.toggle('hidden', !isEmpty);
  tasksEmpty.setAttribute('aria-hidden', !isEmpty);

  // Count
  const remaining = tasks.filter(t => !t.completed).length;
  tasksRemaining.textContent = `${remaining} ${remaining === 1 ? 'task' : 'tasks'}`;
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// =================== PERSISTENCE ===================
function saveTasks() {
  try {
    localStorage.setItem('zenworo_tasks', JSON.stringify(tasks));
    localStorage.setItem('zenworo_activeTask', activeTaskId || '');
  } catch (e) {}
}

function loadTasks() {
  try {
    const saved = localStorage.getItem('zenworo_tasks');
    if (saved) {
      tasks = JSON.parse(saved);
      activeTaskId = localStorage.getItem('zenworo_activeTask') || null;
      if (activeTaskId && !tasks.find(t => t.id === activeTaskId)) activeTaskId = null;
    }
  } catch (e) { tasks = []; }
}

function saveSettings() {
  try {
    localStorage.setItem('zenworo_settings', JSON.stringify(settings));
  } catch (e) {}
}

function loadSettings() {
  try {
    const saved = localStorage.getItem('zenworo_settings');
    if (saved) settings = { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
  } catch (e) {}
}

// =================== SETTINGS MODAL ===================
function openSettings() {
  sPomodoro.value     = settings.pomodoro;
  sShortBreak.value   = settings.shortBreak;
  sLongBreak.value    = settings.longBreak;
  sLongBreakInt.value = settings.longBreakInterval;
  sSound.checked      = settings.sound;
  sAutoStart.checked  = settings.autoStart;
  settingsOverlay.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeSettings() {
  settingsOverlay.classList.remove('open');
  document.body.style.overflow = '';
}

function saveAndApplySettings() {
  const newPomodoro   = Math.min(60, Math.max(1, parseInt(sPomodoro.value) || 25));
  const newShort      = Math.min(30, Math.max(1, parseInt(sShortBreak.value) || 5));
  const newLong       = Math.min(60, Math.max(1, parseInt(sLongBreak.value) || 15));
  const newInterval   = Math.min(10, Math.max(2, parseInt(sLongBreakInt.value) || 4));

  settings = {
    pomodoro: newPomodoro,
    shortBreak: newShort,
    longBreak: newLong,
    longBreakInterval: newInterval,
    sound: sSound.checked,
    autoStart: sAutoStart.checked,
  };

  saveSettings();
  closeSettings();
  resetTimer();
  updateSessionUI();
  showToast('✨ Settings saved successfully!');
}

// =================== TOAST ===================
let toastTimer = null;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3500);
}

// =================== THEME TOGGLE ===================
let isLightMode = false;

function applyTheme(light) {
  isLightMode = light;
  document.body.classList.toggle('light-mode', light);
  themeMoon.classList.toggle('hidden', light);
  themeSun.classList.toggle('hidden', !light);
  try { localStorage.setItem('minmaxplan_theme', light ? 'light' : 'dark'); } catch(e) {}
}

function toggleTheme() {
  applyTheme(!isLightMode);
}

function loadTheme() {
  try {
    const saved = localStorage.getItem('minmaxplan_theme');
    if (saved === 'light') applyTheme(true);
  } catch(e) {}
}

// =================== QUOTE ===================
function showRandomQuote() {
  const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  quoteText.textContent   = `"${q.text}"`;
  quoteAuthor.textContent = `— ${q.author}`;
}

// =================== KEYBOARD SHORTCUTS ===================
document.addEventListener('keydown', (e) => {
  // Ignore if typing in input
  if (e.target.tagName === 'INPUT') return;

  switch (e.key) {
    case ' ':
      e.preventDefault();
      isRunning ? pauseTimer() : startTimer();
      break;
    case 'r': case 'R':
      resetTimer();
      break;
    case 's': case 'S':
      skipSession();
      break;
    case '1': setMode('pomodoro'); break;
    case '2': setMode('shortBreak'); break;
    case '3': setMode('longBreak'); break;
  }
});

// =================== EVENT LISTENERS ===================
startBtn.addEventListener('click', () => {
  // Resume AudioContext if suspended (browser policy)
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  isRunning ? pauseTimer() : startTimer();
});

resetBtn.addEventListener('click', resetTimer);
skipBtn.addEventListener('click', skipSession);

modeBtns.forEach(btn => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

addTaskBtn.addEventListener('click', () => {
  addTask(taskInput.value);
  taskInput.value = '';
  taskInput.focus();
});

taskInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    addTask(taskInput.value);
    taskInput.value = '';
  }
});

settingsBtn.addEventListener('click', openSettings);
closeSettingsBtn.addEventListener('click', closeSettings);
saveSettingsBtn.addEventListener('click', saveAndApplySettings);
themeBtn.addEventListener('click', toggleTheme);

settingsOverlay.addEventListener('click', (e) => {
  if (e.target === settingsOverlay) closeSettings();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && settingsOverlay.classList.contains('open')) {
    closeSettings();
  }
});

// =================== INIT ===================
function init() {
  loadSettings();
  loadTheme();
  loadTasks();
  setMode('pomodoro');
  updateSessionUI();
  renderTaskList();
  showRandomQuote();

  // Cycle quote every 3 minutes
  setInterval(showRandomQuote, 3 * 60 * 1000);

  // Show keyboard shortcut hint
  setTimeout(() => {
    showToast('💡 Tip: Press Space to start/pause, R to reset, 1/2/3 to switch modes');
  }, 1500);
}

init();
