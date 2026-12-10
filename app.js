const $ = (id) => document.getElementById(id);
const timeEl = $('time');
const stateEl = $('state');
const startButton = $('start');
const ring = $('ring');
const focusInput = $('focusMinutes');
const breakInput = $('breakMinutes');
const circumference = 2 * Math.PI * 128;
let mode = 'focus';
let duration = 25 * 60;
let remaining = duration;
let running = false;
let ticker = null;
let sessions = 1;
const dailyStorageKey = 'pomodoro-focus-history-v1';
function localDayKey(date = new Date()) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}
let dailyDate = localDayKey();
const dailyHistory = {};
try {
  const savedHistory = JSON.parse(localStorage.getItem(dailyStorageKey) || '{}');
  for (const [date, seconds] of Object.entries(savedHistory)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(seconds) && seconds >= 0) dailyHistory[date] = Math.floor(seconds);
  }
  const legacyUsage = JSON.parse(localStorage.getItem('pomodoro-today-focus') || 'null');
  if (legacyUsage && Number.isFinite(legacyUsage.seconds) && !dailyHistory[legacyUsage.date]) {
    dailyHistory[legacyUsage.date] = Math.max(0, Math.floor(legacyUsage.seconds));
  }
} catch (error) {}
let dailyFocusSeconds = dailyHistory[dailyDate] || 0;
function saveDailyFocus() {
  dailyHistory[dailyDate] = dailyFocusSeconds;
  try {
    localStorage.setItem(dailyStorageKey, JSON.stringify(dailyHistory));
  } catch (error) {}
}
let displayedYear = new Date().getFullYear();
let displayedMonth = new Date().getMonth();
let lastCalendarRender = '';
function formatDailyTime(seconds) {
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? hours + 'h' + String(minutes).padStart(2, '0') : totalMinutes + '分';
}
function renderMonthHistory() {
  const signature = displayedYear + '-' + displayedMonth + '-' + dailyDate + '-' + Math.floor(dailyFocusSeconds / 60);
  if (signature === lastCalendarRender) return;
  lastCalendarRender = signature;
  $('monthLabel').textContent = displayedYear + '年' + (displayedMonth + 1) + '月';
  const current = new Date();
  const nextIsFuture = displayedYear > current.getFullYear() || (displayedYear === current.getFullYear() && displayedMonth >= current.getMonth());
  $('monthNext').disabled = nextIsFuture;
  const firstOfMonth = new Date(displayedYear, displayedMonth, 1);
  const offset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(displayedYear, displayedMonth + 1, 0).getDate();
  const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;
  const grid = $('monthGrid');
  grid.replaceChildren();
  for (let index = 0; index < totalCells; index += 1) {
    const dayNumber = index - offset + 1;
    if (dayNumber < 1 || dayNumber > daysInMonth) {
      const empty = document.createElement('div');
      empty.className = 'month-empty';
      empty.setAttribute('role', 'gridcell');
      grid.append(empty);
      continue;
    }
    const date = new Date(displayedYear, displayedMonth, dayNumber);
    const key = localDayKey(date);
    const seconds = dailyHistory[key] || 0;
    const cell = document.createElement('div');
    cell.className = 'month-day';
    if (key === localDayKey(current)) cell.classList.add('today');
    if (seconds > 0) cell.classList.add('has-usage');
    if (date > current) cell.classList.add('future');
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', (displayedMonth + 1) + '月' + dayNumber + '日，專注 ' + formatDailyTime(seconds));
    const number = document.createElement('span');
    number.className = 'day-number';
    number.textContent = String(dayNumber);
    const amount = document.createElement('span');
    amount.className = 'day-amount';
    amount.textContent = formatDailyTime(seconds);
    cell.append(number, amount);
    grid.append(cell);
  }
}
$('monthPrev').addEventListener('click', () => {
  const previous = new Date(displayedYear, displayedMonth - 1, 1);
  displayedYear = previous.getFullYear();
  displayedMonth = previous.getMonth();
  renderMonthHistory();
});
$('monthNext').addEventListener('click', () => {
  const next = new Date(displayedYear, displayedMonth + 1, 1);
  if (next > new Date(new Date().getFullYear(), new Date().getMonth(), 1)) return;
  displayedYear = next.getFullYear();
  displayedMonth = next.getMonth();
  renderMonthHistory();
});
function renderDailyFocus() {
  dailyHistory[dailyDate] = dailyFocusSeconds;
  renderMonthHistory();
}
function refreshDailyDate() {
  const today = localDayKey();
  if (today !== dailyDate) {
    dailyDate = today;
    dailyFocusSeconds = dailyHistory[dailyDate] || 0;
    displayedYear = new Date().getFullYear();
    displayedMonth = new Date().getMonth();
    lastCalendarRender = '';
    saveDailyFocus();
    renderDailyFocus();
  }
}
window.addEventListener('focus', refreshDailyDate);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshDailyDate();
});
renderDailyFocus();

function safeMinutes(input, fallback, max) {
  const value = Number.parseInt(input.value, 10);
  const valid = Number.isFinite(value) ? Math.max(1, Math.min(max, value)) : fallback;
  input.value = valid;
  return valid;
}
function draw() {
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  timeEl.textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  ring.style.strokeDashoffset = String(circumference * (1 - remaining / duration));
  document.title = timeEl.textContent + ' · 番茄鐘';
}
function setMode(next, reset = true) {
  mode = next;
  duration = (mode === 'focus' ? safeMinutes(focusInput, 25, 180) : safeMinutes(breakInput, 5, 60)) * 60;
  if (reset) remaining = duration;
  document.querySelectorAll('.mode').forEach(button => {
    const active = button.dataset.mode === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  $('dial').style.setProperty('--mode-color', mode === 'focus' ? '#d65a45' : '#789487');
  ring.style.stroke = mode === 'focus' ? '#d65a45' : '#789487';
  startButton.style.background = mode === 'focus' ? '' : '#789487';
  startButton.innerHTML = (running ? '暫停' : mode === 'focus' ? '開始專注' : '開始休息') + ' <span aria-hidden="true">' + (running ? 'Ⅱ' : '↗') + '</span>';
  stateEl.textContent = running ? (mode === 'focus' ? '專注中' : '休息中') : '準備開始';
  draw();
}
function finish() {
  running = false;
  clearInterval(ticker);
  ticker = null;
  if (mode === 'focus') {
    sessions += 1;
    $('sessionCount').textContent = '第 ' + sessions + ' 回合';
    setMode('break');
  } else {
    setMode('focus');
  }
}
function tick() {
  refreshDailyDate();
  if (mode === 'focus') {
    dailyFocusSeconds += 1;
    saveDailyFocus();
    renderDailyFocus();
  }
  remaining = Math.max(0, remaining - 1);
  draw();
  if (remaining === 0) finish();
}
startButton.addEventListener('click', () => {
  if (running) {
    running = false;
    clearInterval(ticker);
    ticker = null;
    setMode(mode, false);
    stateEl.textContent = '已暫停';
    return;
  }
  if (remaining <= 0) remaining = duration;
  running = true;
  stateEl.textContent = mode === 'focus' ? '專注中' : '休息中';
  startButton.innerHTML = '暫停 <span aria-hidden="true">Ⅱ</span>';
  ticker = setInterval(tick, 1000);
});
$('reset').addEventListener('click', () => {
  running = false;
  clearInterval(ticker);
  ticker = null;
  setMode(mode);
});
document.querySelectorAll('.mode').forEach(button => button.addEventListener('click', () => {
  running = false;
  clearInterval(ticker);
  ticker = null;
  setMode(button.dataset.mode);
}));
[focusInput, breakInput].forEach(input => input.addEventListener('change', () => {
  safeMinutes(input, input === focusInput ? 25 : 5, input === focusInput ? 180 : 60);
  if (!running && (input === focusInput) === (mode === 'focus')) setMode(mode);
}));
const noise = new Audio('audio/soft-white-noise.wav');
noise.loop = true;
noise.preload = 'auto';
noise.volume = Number($('noiseVolume').value) / 100;
const noiseToggle = $('noiseToggle');
const noiseState = $('noiseState');
let noiseObjectUrl = '';
let noiseName = '柔和底噪';
function updateNoiseUI(playing) {
  noiseToggle.classList.toggle('is-playing', playing);
  noiseToggle.setAttribute('aria-pressed', String(playing));
  noiseToggle.setAttribute('aria-label', playing ? '停止白噪音' : '播放白噪音');
  $('noiseIcon').textContent = playing ? 'Ⅱ' : '▶';
  noiseState.textContent = noiseName + (playing ? ' · 播放中' : ' · 關閉');
  noiseState.title = noiseState.textContent;
}
noiseToggle.addEventListener('click', async () => {
  if (!noise.paused) {
    noise.pause();
    updateNoiseUI(false);
    return;
  }
  try {
    await noise.play();
    updateNoiseUI(true);
  } catch (error) {
    noiseState.textContent = '音訊無法播放，請再試一次';
    console.error('White noise playback failed:', error);
  }
});
$('noiseVolume').addEventListener('input', event => {
  noise.volume = Number(event.target.value) / 100;
});
$('chooseNoise').addEventListener('click', () => $('noiseFile').click());
$('noiseFile').addEventListener('change', event => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const audioMime = file.type.startsWith('audio/');
  const audioExtension = /\.(wav|mp3|ogg|oga|m4a|aac|flac|opus|weba|aiff?)$/i.test(file.name);
  if (!audioMime && !audioExtension) {
    noiseState.textContent = '請選擇音訊檔案';
    event.target.value = '';
    return;
  }
  noise.pause();
  if (noiseObjectUrl) URL.revokeObjectURL(noiseObjectUrl);
  noiseObjectUrl = URL.createObjectURL(file);
  noise.src = noiseObjectUrl;
  noise.load();
  noiseName = file.name.replace(/\.[^.]+$/, '');
  updateNoiseUI(false);
});
noise.addEventListener('pause', () => updateNoiseUI(false));
noise.addEventListener('play', () => updateNoiseUI(true));
setMode('focus');
window.websim?.screenshotReady?.();