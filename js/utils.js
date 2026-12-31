/* TOEIC Master — utils.js (extracted verbatim from app.js) */
import { store } from './store.js';
import { NAV_SESSION_KEY, STORAGE_KEY, TOEIC_ACCENT_CODES, TOEIC_ACCENT_META, VIEW_META, defaultState } from './config.js';
import { isCloudApproved, renderCloudModalState, scheduleCloudPush } from './cloud-ai.js';
import { drawAllCharts } from './charts.js';
import { renderFlashcard, renderVocabTable, stopFlashcardAutoplay } from './flashcards.js';
import { clearWfTimer, renderBoosterView, renderGrammarView } from './grammar-booster.js';
import { renderDashboard } from './dashboard.js';
import { renderFullTestView, renderPracticeView, renderResultsView } from './exams.js';
import { renderEtsView } from './ets.js';
import { renderSettingsStatus } from './main.js';

// --- Utilities ---
export function $(sel, root = document) { return root.querySelector(sel); }
export function $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function formatAudioTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function showToast(msg, type = '') {
  const box = $('#toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.remove(); }, 3400);
}

export function confirmDialog(title, message, okLabel = 'Xác nhận', isDanger = false) {
  return new Promise((resolve) => {
    const modal = $('#confirmModal');
    $('#confirmTitle').textContent = title;
    $('#confirmMessage').textContent = message;
    const okBtn = $('#confirmOk');
    const cancelBtn = $('#confirmCancel');
    okBtn.textContent = okLabel;
    okBtn.className = `btn ${isDanger ? 'btn-danger' : 'btn-primary'}`;
    modal.classList.remove('hidden');

    const cleanup = (val) => {
      modal.classList.add('hidden');
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      resolve(val);
    };
    okBtn.onclick = () => cleanup(true);
    cancelBtn.onclick = () => cleanup(false);
  });
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    delete parsed.currentView;
    return { ...defaultState(), ...parsed };
  } catch {
    return defaultState();
  }
}

export function saveState(opts = {}) {
  if (!opts.preserveTimestamp) {
    store.state.updatedAt = Date.now();
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store.state));
  } catch (e) {
    showToast('Không thể lưu LocalStorage (dung lượng đầy).', 'danger');
  }
  if (!opts.skipCloud) {
    scheduleCloudPush();
  }
}

export function touchStreak() {
  const today = todayStr();
  const last = store.state.streak.lastStudyDate;
  if (last === today) return;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  store.state.streak.count = last === yStr ? (store.state.streak.count || 0) + 1 : 1;
  store.state.streak.lastStudyDate = today;
  saveState();
  updateStreakUI();
}

export function updateStreakUI() {
  const c = store.state.streak.count || 0;
  $('#sidebarStreak').innerHTML = `🔥 Chuỗi học: <strong>${c} ngày</strong>`;
  $('#statStreak').textContent = c;
}

export function applyTheme(theme) {
  store.state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
  $('#themeIcon').textContent = theme === 'dark' ? '☀️' : '🌙';
  const chk = $('#chkDarkMode');
  if (chk) chk.checked = theme === 'dark';
  saveState();
  // Redraw visible charts so colors adapt
  drawAllCharts();
}


// --- Audio / TTS (4 TOEIC Accents: US / UK / AU / CA + Random) ---
function normLang(lang) {
  return String(lang || '').replace(/_/g, '-').toLowerCase();
}

function refreshAvailableVoices() {
  if (!('speechSynthesis' in window)) return;
  const list = window.speechSynthesis.getVoices();
  if (list && list.length) {
    store.cachedVoices = list;
    renderVoiceAvailabilityHint();
  }
}

if ('speechSynthesis' in window) {
  refreshAvailableVoices();
  window.speechSynthesis.addEventListener('voiceschanged', refreshAvailableVoices);
}

function scoreVoiceQuality(v) {
  const n = (v.name || '').toLowerCase();
  let score = 0;
  if (/natural|neural|online|enhanced|premium/.test(n)) score += 40;
  if (/google|microsoft|aria|jenny|guy|sonia|ryan|natasha|william|clara|liam|samantha|daniel|karen|moira/.test(n)) score += 20;
  if (/compact|espeak|festival/.test(n)) score -= 25;
  if (v.localService) score += 2;
  return score;
}

function findVoiceForAccent(accentCode) {
  if (!store.cachedVoices.length && 'speechSynthesis' in window) {
    store.cachedVoices = window.speechSynthesis.getVoices() || [];
  }
  if (!store.cachedVoices.length) return { voice: null, exact: false };
  const target = normLang(accentCode);
  const exactList = store.cachedVoices
    .filter((v) => normLang(v.lang) === target || normLang(v.lang).startsWith(target + '-'))
    .sort((a, b) => scoreVoiceQuality(b) - scoreVoiceQuality(a));
  if (exactList.length) return { voice: exactList[0], exact: true };

  // Graceful fallback: for en-CA, prefer a secondary en-US voice if available so it still sounds distinct
  const usList = store.cachedVoices
    .filter((v) => normLang(v.lang).startsWith('en-us'))
    .sort((a, b) => scoreVoiceQuality(b) - scoreVoiceQuality(a));
  if (accentCode === 'en-CA' && usList.length > 1) {
    return { voice: usList[1], exact: false };
  }
  const anyEn = store.cachedVoices
    .filter((v) => normLang(v.lang).startsWith('en'))
    .sort((a, b) => scoreVoiceQuality(b) - scoreVoiceQuality(a));
  return { voice: anyEn[0] || null, exact: false };
}

export function resolveAccentCode(overrideAccent) {
  if (overrideAccent && TOEIC_ACCENT_CODES.includes(overrideAccent)) return overrideAccent;
  const pref = store.state.speechAccent || 'en-US';
  if (pref === 'random') {
    const pool = TOEIC_ACCENT_CODES.filter((c) => c !== store.lastSpokenAccent);
    const pickPool = pool.length ? pool : TOEIC_ACCENT_CODES;
    return pickPool[Math.floor(Math.random() * pickPool.length)];
  }
  return TOEIC_ACCENT_CODES.includes(pref) ? pref : 'en-US';
}

function renderVoiceAvailabilityHint() {
  const el = $('#voiceAvailabilityHint');
  if (!el) return;
  if (!('speechSynthesis' in window)) {
    el.textContent = 'Trình duyệt không hỗ trợ Web Speech API.';
    return;
  }
  if (!store.cachedVoices.length) {
    el.textContent = 'Đang nhận diện bộ giọng cài sẵn trên thiết bị...';
    return;
  }
  const parts = TOEIC_ACCENT_CODES.map((code) => {
    const m = TOEIC_ACCENT_META[code];
    const { exact } = findVoiceForAccent(code);
    return `${m.flag} ${m.short} ${exact ? '✓' : '(dự phòng)'}`;
  });
  el.textContent = `Giọng trên máy: ${parts.join(' · ')}`;
}

export function buildAccentSelectHtml(extraClass = '') {
  const cur = store.state.speechAccent || 'en-US';
  const opts = ['en-US', 'en-GB', 'en-AU', 'en-CA', 'random'].map((code) => {
    const m = TOEIC_ACCENT_META[code];
    const text = code === 'random' ? `${m.flag} 4 giọng` : `${m.flag} ${m.short}`;
    return `<option value="${code}"${cur === code ? ' selected' : ''}>${text}</option>`;
  }).join('');
  return `<select class="select select-sm accent-inline-select ${extraClass}" data-accent-select="1" aria-label="Chọn giọng đọc TOEIC" title="Chọn giọng đọc TOEIC (US / UK / AU / CA / 4 giọng)">${opts}</select>`;
}

export function syncAccentUI(spokenMeta = null) {
  const pref = store.state.speechAccent || 'en-US';
  const sel = $('#selSpeechAccent');
  if (sel) sel.value = pref;
  $$('[data-accent-select]').forEach((s) => { s.value = pref; });
  $$('[data-accent-pick]').forEach((b) => {
    b.classList.toggle('active', b.dataset.accentPick === pref);
  });
  const liveBadgeText = spokenMeta
    ? `🎙 Đang phát: ${spokenMeta.flag} ${spokenMeta.label}`
    : (pref === 'random' ? '🎲 Chế độ trộn ngẫu nhiên 4 giọng (US · UK · AU · CA)' : '');
  const fcLive = $('#fcAccentLive');
  if (fcLive) {
    fcLive.textContent = liveBadgeText;
    fcLive.classList.toggle('hidden', !liveBadgeText);
  }
  $$('[data-accent-live]').forEach((el) => {
    if (spokenMeta) {
      el.textContent = `${spokenMeta.flag} ${spokenMeta.short}`;
      el.classList.remove('hidden');
    } else if (pref !== 'random') {
      const m = TOEIC_ACCENT_META[pref] || TOEIC_ACCENT_META['en-US'];
      el.textContent = `${m.flag} ${m.short}`;
      el.classList.remove('hidden');
    }
  });
  renderVoiceAvailabilityHint();
}

export function setSpeechAccent(nextAccent, opts = {}) {
  const valid = ['en-US', 'en-GB', 'en-AU', 'en-CA', 'random'].includes(nextAccent) ? nextAccent : 'en-US';
  store.state.speechAccent = valid;
  saveState();
  syncAccentUI();
  if (opts.toast) {
    const m = TOEIC_ACCENT_META[valid];
    showToast(`Đã chọn giọng đọc: ${m.flag} ${m.label}`);
  }
}

export function stopAudio() {
  if (store.currentAudioObj) {
    store.currentAudioObj.pause();
    store.currentAudioObj = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function playAudio(audioUrl, fallbackText, opts = {}) {
  stopAudio();
  if (audioUrl && audioUrl.trim()) {
    store.currentAudioObj = new Audio(audioUrl.trim());
    store.currentAudioObj.play().catch(() => {
      showToast('Không phát được file audio URL, chuyển sang đọc TTS.', 'warning');
      speakText(fallbackText, opts);
    });
    return;
  }
  speakText(fallbackText, opts);
}

export function speakText(text, opts = {}) {
  if (!text) {
    showToast('Không có nội dung audio để phát.', 'warning');
    return null;
  }
  if (!('speechSynthesis' in window)) {
    showToast('Trình duyệt không hỗ trợ đọc văn bản (Web Speech API).', 'warning');
    return null;
  }
  const accentCode = resolveAccentCode(opts.accent);
  store.lastSpokenAccent = accentCode;
  const meta = TOEIC_ACCENT_META[accentCode] || TOEIC_ACCENT_META['en-US'];
  const { voice } = findVoiceForAccent(accentCode);

  const clean = text.replace(/\n+/g, '. ');
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = accentCode;
  if (voice) utter.voice = voice;
  utter.rate = Number(opts.rate || store.state.speechRate) || 1.0;
  if (typeof opts.onEnd === 'function') {
    let fired = false;
    const done = () => { if (!fired) { fired = true; clearTimeout(fallback); opts.onEnd(meta); } };
    const estMs = Math.max(2200, Math.min(18000, Math.round((clean.length * 85) / (utter.rate || 1)) + 1800));
    const fallback = setTimeout(done, estMs);
    utter.onend = done;
    utter.onerror = done;
  }
  syncAccentUI(meta);
  window.speechSynthesis.speak(utter);
  return meta;
}

function findVietnameseVoice() {
  if (!store.cachedVoices.length && 'speechSynthesis' in window) {
    store.cachedVoices = window.speechSynthesis.getVoices() || [];
  }
  const viList = store.cachedVoices
    .filter((v) => normLang(v.lang).startsWith('vi'))
    .sort((a, b) => scoreVoiceQuality(b) - scoreVoiceQuality(a));
  return viList[0] || null;
}

export function speakVietnamese(text, opts = {}) {
  if (!text || !('speechSynthesis' in window)) {
    if (typeof opts.onEnd === 'function') opts.onEnd();
    return;
  }
  const clean = String(text).replace(/\s*\/\s*/g, ', ').replace(/\n+/g, '. ').trim();
  if (!clean) {
    if (typeof opts.onEnd === 'function') opts.onEnd();
    return;
  }
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = 'vi-VN';
  const viVoice = findVietnameseVoice();
  if (viVoice) utter.voice = viVoice;
  utter.rate = Number(opts.rate || store.state.speechRate) || 1.0;
  if (typeof opts.onEnd === 'function') {
    let fired = false;
    const done = () => { if (!fired) { fired = true; clearTimeout(fallback); opts.onEnd(); } };
    const estMs = Math.max(2000, Math.min(15000, Math.round((clean.length * 95) / (utter.rate || 1)) + 1600));
    const fallback = setTimeout(done, estMs);
    utter.onend = done;
    utter.onerror = done;
  }
  window.speechSynthesis.speak(utter);
}


// --- Array & Speech Helpers ---
export function shuffleArr(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function speakWithRate(text, rate, opts = {}) {
  stopAudio();
  return speakText(text, { ...opts, rate: Number(rate) || 1.0 });
}


// --- Data Indexing Helpers ---
export function indexQuestionBank(bank) {
  store.questionBank = bank;
  store.groupMap = {};
  (bank.groups || []).forEach((g) => { store.groupMap[g.id] = g; });
}

export function syncVocabList() {
  const map = new Map();
  store.baseVocabList.forEach((w) => map.set(w.word.toLowerCase(), w));
  (store.state.customVocab || []).forEach((w) => map.set(w.word.toLowerCase(), w));
  store.vocabList = Array.from(map.values());
}


// --- Focus Mode ---
export function setFocusMode(enabled) {
  const shell = $('.app-shell');
  const on = Boolean(enabled);
  if (shell) shell.classList.toggle('focus-mode', on);
  if (on) {
    store.etsMobileToolsOpen = false;
    store.etsFocusPdfBarOpen = false;
    $$('.ets-workspace').forEach((ws) => {
      ws.classList.remove('is-mobile-tools-open', 'is-focus-pdfbar-open');
    });
    $$('#btnEtsMobileToolsToggle, #btnEtsFocusPdfBar').forEach((b) => b.classList.remove('is-open'));
  }
  $$('[data-ets-focus]').forEach((btn) => {
    if (btn.classList.contains('ets-focus-icon-btn')) {
      btn.textContent = on ? '⤢' : '⛶';
    } else {
      btn.textContent = on ? '⤢ Hiện menu' : '⛶ Mở rộng';
    }
  });
  if (store.activePdfViewer && typeof store.activePdfViewer.refit === 'function') {
    setTimeout(() => store.activePdfViewer && store.activePdfViewer.refit(), 80);
  }
}

export function isFocusMode() {
  const shell = $('.app-shell');
  return Boolean(shell && shell.classList.contains('focus-mode'));
}


// --- Navigation & Session Persistence ---
export function saveNavSession(viewId = store.activeView) {
  try {
    sessionStorage.setItem(NAV_SESSION_KEY, JSON.stringify({
      view: viewId,
      boosterTab: store.boosterTab,
      etsMenuMode: store.etsMenuMode,
      etsFocusedPart: store.etsFocusedPart
    }));
  } catch {}
}

export function loadNavSession() {
  try {
    const raw = sessionStorage.getItem(NAV_SESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getViewFromHash() {
  const raw = location.hash.slice(1);
  const viewId = raw.startsWith('/') ? raw.slice(1) : raw;
  return VIEW_META[viewId] ? viewId : null;
}

export function navigateTo(viewId) {
  if (!VIEW_META[viewId]) return;
  if (!switchView(viewId)) return;
  const hash = `#/${viewId}`;
  if (location.hash !== hash) location.hash = `/${viewId}`;
}

export function switchView(viewId, opts = {}) {
  if (!VIEW_META[viewId]) return false;
  if (viewId === 'ets2022' && !isCloudApproved()) {
    if (opts.silentGate) return false;
    showToast('🔒 Vui lòng đăng nhập tài khoản đã được Admin duyệt để mở bộ 10 đề ETS 2022.', 'warning');
    const m = $('#cloudSyncModal');
    if (m) { m.classList.remove('hidden'); m.inert = false; renderCloudModalState(); }
    return false;
  }
  if (viewId !== 'flashcards') stopFlashcardAutoplay(true);
  if (viewId !== 'booster') clearWfTimer();
  if (viewId !== 'ets2022') {
    setFocusMode(false);
    store.activeEtsReviewId = null;
  }
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === viewId));
  $$('.mbn-item[data-mobile-view]').forEach((b) => b.classList.toggle('active', b.dataset.mobileView === viewId));
  $$('.view').forEach((v) => v.classList.toggle('active', v.dataset.viewPanel === viewId));
  $('#pageTitle').textContent = VIEW_META[viewId].title;
  $('#pageSubtitle').textContent = VIEW_META[viewId].subtitle;
  $('#sidebar').classList.remove('open');
  $('#sidebarBackdrop').classList.remove('open');
  if (viewId === 'dashboard') { renderDashboard(); }
  if (viewId === 'flashcards') { renderFlashcard(); }
  if (viewId === 'vocabulary') { renderVocabTable(); }
  if (viewId === 'grammar') { renderGrammarView(); }
  if (viewId === 'booster') { renderBoosterView(); }
  if (viewId === 'practice') { renderPracticeView(); }
  if (viewId === 'fulltest') { renderFullTestView(); }
  if (viewId === 'ets2022') { renderEtsView(); }
  if (viewId === 'results') { renderResultsView(); }
  if (viewId === 'settings') { renderSettingsStatus(); }
  store.activeView = viewId;
  saveNavSession(viewId);
  return true;
}


// --- Vocabulary Progress Helpers (SM-2) ---
// --- Vocabulary Progress Helpers (SM-2) ---
export function getWordProg(id) {
  return store.state.vocabProgress[id] || {
    status: 'new',
    favorite: false,
    reps: 0,
    interval: 0,
    ease: 2.5,
    dueAt: null,
    lastReviewed: null
  };
}

export function isWordDue(prog) {
  if (prog.status === 'new') return true;
  if (!prog.dueAt) return true;
  return prog.dueAt <= Date.now();
}

export function rateWord(id, rating) {
  const p = { ...getWordProg(id) };
  const dayMs = 86400000;
  if (rating === 'again') {
    p.reps = 0;
    p.interval = 0;
    p.ease = Math.max(1.3, p.ease - 0.2);
    p.status = 'learning';
    p.dueAt = Date.now() + 60000;
  } else if (rating === 'hard') {
    p.reps += 1;
    p.interval = p.interval < 1 ? 1 : Math.round(p.interval * 1.2);
    p.ease = Math.max(1.3, p.ease - 0.15);
    p.status = 'learning';
    p.dueAt = Date.now() + p.interval * dayMs;
  } else if (rating === 'good') {
    p.reps += 1;
    if (p.reps === 1) p.interval = 1;
    else if (p.reps === 2) p.interval = 3;
    else p.interval = Math.round(p.interval * p.ease);
    p.status = p.reps >= 2 || p.interval >= 3 ? 'mastered' : 'learning';
    p.dueAt = Date.now() + p.interval * dayMs;
  } else if (rating === 'easy') {
    p.reps += 1;
    p.interval = Math.max(7, Math.round((p.interval || 3) * p.ease * 1.3));
    p.ease = Math.min(3.0, p.ease + 0.15);
    p.status = 'mastered';
    p.dueAt = Date.now() + p.interval * dayMs;
  }
  p.lastReviewed = Date.now();
  store.state.vocabProgress[id] = p;
  logDaily('flashcards', 1);
  saveState();
  touchStreak();
}

export function getTodayLog() {
  const k = todayStr();
  if (!store.state.dailyLog || typeof store.state.dailyLog !== 'object') store.state.dailyLog = {};
  if (!store.state.dailyLog[k]) store.state.dailyLog[k] = { flashcards: 0, booster: 0, exams: 0 };
  return store.state.dailyLog[k];
}

export function logDaily(field, amount = 1) {
  const log = getTodayLog();
  log[field] = (log[field] || 0) + amount;
}

export function statusBadgeHTML(status) {
  if (status === 'mastered') return '<span class="badge badge-mastered">Đã thuộc</span>';
  if (status === 'learning') return '<span class="badge badge-learning">Đang học</span>';
  return '<span class="badge badge-new">Chưa học</span>';
}

export function populateTopicFilters() {
  const topics = Array.from(new Set(store.vocabList.map((w) => w.topic))).sort();
  const html = '<option value="all">Tất cả chủ đề</option>' + topics.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  $('#fcTopic').innerHTML = html;
  $('#vocTopic').innerHTML = html;
  const qt = $('#quizTopic');
  if (qt) qt.innerHTML = html;
  const dl = $('#avTopicList');
  if (dl) dl.innerHTML = topics.map((t) => `<option value="${esc(t)}"></option>`).join('');
}

