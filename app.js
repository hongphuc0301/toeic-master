(() => {
  'use strict';

  const STORAGE_KEY = 'toeic_master_state_v1';
  const PDF_INK_STORAGE_KEY = 'toeic_master_pdf_ink_v1';
  const NAV_SESSION_KEY = 'toeic_master_nav_v1';
  const SUPABASE_URL = 'https://mzykxsqrkypvoomasrjs.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_GvFDUCKsoHBIjL9nQZQKcQ_PNwlrlY2';
  const LETTERS = ['A', 'B', 'C', 'D'];
  const PART_INFO = {
    1: { name: 'Part 1: Photographs', section: 'listening', desc: 'Chọn mô tả đúng nhất cho hình ảnh.', std: 6 },
    2: { name: 'Part 2: Question-Response', section: 'listening', desc: 'Nghe câu hỏi và chọn câu đáp phù hợp.', std: 25 },
    3: { name: 'Part 3: Conversations', section: 'listening', desc: 'Hội thoại ngắn giữa 2–3 người (nhóm câu).', std: 39 },
    4: { name: 'Part 4: Talks', section: 'listening', desc: 'Thông báo / bài nói ngắn một người (nhóm câu).', std: 30 },
    5: { name: 'Part 5: Incomplete Sentences', section: 'reading', desc: 'Điền từ vựng / ngữ pháp vào chỗ trống.', std: 30 },
    6: { name: 'Part 6: Text Completion', section: 'reading', desc: 'Hoàn thành đoạn văn email / memo (nhóm câu).', std: 16 },
    7: { name: 'Part 7: Reading Comprehension', section: 'reading', desc: 'Đọc hiểu đoạn đơn và đoạn đôi (nhóm câu).', std: 54 }
  };

  const VIEW_META = {
    dashboard: { title: 'Dashboard', subtitle: 'Tổng quan tiến độ học tập và luyện thi TOEIC của bạn' },
    flashcards: { title: 'Flashcards', subtitle: 'Học từ vựng chủ đề TOEIC với cơ chế lặp lại ngắt quãng (SM-2)' },
    vocabulary: { title: 'Vocabulary', subtitle: 'Tra cứu, lọc và nghe phát âm toàn bộ ngân hàng từ vựng' },
    grammar: { title: 'Grammar & Rules', subtitle: 'Các thì trọng tâm & quy tắc vàng ăn điểm nhanh Part 5–6 TOEIC' },
    booster: { title: 'TOEIC Booster', subtitle: 'Paraphrase, Bẫy phát âm Part 1–2, Nghe chép Dictation & Collocations' },
    practice: { title: 'Practice Test', subtitle: 'Luyện tập chuyên sâu theo từng Part Listening & Reading' },
    fulltest: { title: 'Full TOEIC Test', subtitle: 'Thi thử 2 kỹ năng Listening (45p) & Reading (75p)' },
    ets2022: { title: 'ETS 2022 (10 Đề)', subtitle: 'Chọn Test 1–10 từ file PDF song song phiếu trả lời 200 câu & chấm điểm' },
    results: { title: 'Result & Statistics', subtitle: 'Chấm điểm chi tiết, giải thích đáp án và lịch sử làm bài' },
    settings: { title: 'Settings', subtitle: 'Giao diện, âm thanh, Export/Import JSON và quản lý dữ liệu' }
  };

  const defaultState = () => ({
    theme: 'light',
    speechRate: 1.0,
    speechAccent: 'en-US',
    practiceTranscript: true,
    vocabProgress: {},
    grammarMastered: [],
    boosterStats: { paraphraseRounds: 0, minimalCorrect: 0, dictationDone: [], collocationCorrect: 0 },
    dailyLog: {},
    goal: { targetScore: 750, examDate: '' },
    streak: { count: 0, lastStudyDate: null },
    updatedAt: 0,
    history: [],
    activePractice: null,
    activeFullTest: null,
    activeEts: null,
    etsKeys: {},
    etsNotes: {},
    etsAudioSpeed: 1.0,
    etsAudioBookmarks: {},
    p5_300Progress: {},
    customVocab: [],
    etsPdfEngine: 'auto',
    customQuestions: null
  });

  let state = loadState();
  let baseVocabList = [];
  let vocabList = [];
  let grammarList = [];
  let gramCategory = 'all';
  let selectedGramId = null;
  let activeView = 'dashboard';
  let gramQuizState = {};
  let boosterData = { paraphrases: [], minimalPairs: [], indirectPart2: [], dictations: [], collocations: [], wordFamilies: [] };
  let part5300List = [];
  let p5300HubMode = null; // null | 'days' | 'tests'
  let p5300Session = null; // { title, questions, index, answers, instantMode, submitted }
  let boosterTab = 'paraphrase';
  let wfOrder = [];
  let wfPos = 0;
  let wfPicked = null;
  let wfOptions = [];
  let wfCombo = 0;
  let wfTimerEnabled = true;
  let wfTimeLeft = 12;
  let wfTimerHandle = null;
  let fcAutoplayActive = false;
  let fcAutoplayTimer = null;
  let fcAutoplayRunId = 0;
  let ppSearchText = '';
  let ppMatchState = null;
  let mpQuiz = null;
  let dictIdx = 0;
  let dictMode = 'blanks';
  let dictRate = 0.95;
  let dictChecked = false;
  let dictFullText = '';
  let dictBlankVals = {};
  let collSearchText = '';
  let collQuizIdx = 0;
  let collQuizPicked = null;
  let collQuizOptions = [];
  let questionBank = { meta: {}, scoreConversion: { listening: [], reading: [] }, groups: [], questions: [], answerKeys: {}, explanations: {} };
  let groupMap = {};
  let fcFiltered = [];
  let fcIndex = 0;
  let fcFlipped = false;
  let examTimerHandle = null;
  let etsTimerHandle = null;
  let etsPdfBlobUrl = null;
  let etsAudioBlobUrl = null;
  let etsAudioName = '';
  let etsAudioCustomTestNum = null;
  let etsAudioState = { loopA: null, loopB: null, loopActive: false, testNum: null };
  let etsMobileLayout = 'split'; // 'split' (2/3 PDF - 1/3 OMR) | 'pdf' | 'sheet'
  let etsMobileAudioOpen = false;
  let etsMobileToolsOpen = false;
  let etsFocusPdfBarOpen = false;
  let etsMenuMode = 'tests'; // 'tests' | 'bypart'
  let etsFocusedPart = 5;
  let etsTeacherReveal = false;
  let cachedVoices = [];
  let lastSpokenAccent = null;
  let etsKeyEditingTest = null;
  let builtInEtsKeys = {};
  let activeEtsReviewId = null;
  let activePdfViewer = null;
  let vocabQuiz = null;
  let selectedResultId = null;
  let currentAudioObj = null;

  // --- Utilities ---
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function formatAudioTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function showToast(msg, type = '') {
    const box = $('#toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => { el.remove(); }, 3400);
  }

  function confirmDialog(title, message, okLabel = 'Xác nhận', isDanger = false) {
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

  function loadState() {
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

  function saveState(opts = {}) {
    if (!opts.preserveTimestamp) {
      state.updatedAt = Date.now();
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('Không thể lưu LocalStorage (dung lượng đầy).', 'danger');
    }
    if (!opts.skipCloud) {
      scheduleCloudPush();
    }
  }

  function touchStreak() {
    const today = todayStr();
    const last = state.streak.lastStudyDate;
    if (last === today) return;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    state.streak.count = last === yStr ? (state.streak.count || 0) + 1 : 1;
    state.streak.lastStudyDate = today;
    saveState();
    updateStreakUI();
  }

  function updateStreakUI() {
    const c = state.streak.count || 0;
    $('#sidebarStreak').innerHTML = `🔥 Chuỗi học: <strong>${c} ngày</strong>`;
    $('#statStreak').textContent = c;
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
    $('#themeIcon').textContent = theme === 'dark' ? '☀️' : '🌙';
    const chk = $('#chkDarkMode');
    if (chk) chk.checked = theme === 'dark';
    saveState();
    // Redraw visible charts so colors adapt
    drawAllCharts();
  }

  // --- Audio / TTS (4 TOEIC Accents: US / UK / AU / CA + Random) ---
  const TOEIC_ACCENT_CODES = ['en-US', 'en-GB', 'en-AU', 'en-CA'];
  const TOEIC_ACCENT_META = {
    'en-US': { code: 'en-US', short: 'US', flag: '🇺🇸', label: 'Anh – Mỹ (US)', sample: 'The quarterly budget meeting has been moved to conference room B.' },
    'en-GB': { code: 'en-GB', short: 'UK', flag: '🇬🇧', label: 'Anh – Anh (UK)', sample: 'Please submit your travel reimbursement schedule before Friday afternoon.' },
    'en-AU': { code: 'en-AU', short: 'AU', flag: '🇦🇺', label: 'Anh – Úc (AU)', sample: 'Our Melbourne warehouse will complete the inventory audit by Thursday.' },
    'en-CA': { code: 'en-CA', short: 'CA', flag: '🇨🇦', label: 'Anh – Canada (CA)', sample: 'All employees must attend the safety briefing at the Toronto headquarters.' },
    random: { code: 'random', short: '4 giọng', flag: '🎲', label: 'Ngẫu nhiên 4 giọng (US/UK/AU/CA)', sample: 'Welcome to the TOEIC Listening practice with four international accents.' }
  };

  function normLang(lang) {
    return String(lang || '').replace(/_/g, '-').toLowerCase();
  }

  function refreshAvailableVoices() {
    if (!('speechSynthesis' in window)) return;
    const list = window.speechSynthesis.getVoices();
    if (list && list.length) {
      cachedVoices = list;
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
    if (!cachedVoices.length && 'speechSynthesis' in window) {
      cachedVoices = window.speechSynthesis.getVoices() || [];
    }
    if (!cachedVoices.length) return { voice: null, exact: false };
    const target = normLang(accentCode);
    const exactList = cachedVoices
      .filter((v) => normLang(v.lang) === target || normLang(v.lang).startsWith(target + '-'))
      .sort((a, b) => scoreVoiceQuality(b) - scoreVoiceQuality(a));
    if (exactList.length) return { voice: exactList[0], exact: true };

    // Graceful fallback: for en-CA, prefer a secondary en-US voice if available so it still sounds distinct
    const usList = cachedVoices
      .filter((v) => normLang(v.lang).startsWith('en-us'))
      .sort((a, b) => scoreVoiceQuality(b) - scoreVoiceQuality(a));
    if (accentCode === 'en-CA' && usList.length > 1) {
      return { voice: usList[1], exact: false };
    }
    const anyEn = cachedVoices
      .filter((v) => normLang(v.lang).startsWith('en'))
      .sort((a, b) => scoreVoiceQuality(b) - scoreVoiceQuality(a));
    return { voice: anyEn[0] || null, exact: false };
  }

  function resolveAccentCode(overrideAccent) {
    if (overrideAccent && TOEIC_ACCENT_CODES.includes(overrideAccent)) return overrideAccent;
    const pref = state.speechAccent || 'en-US';
    if (pref === 'random') {
      const pool = TOEIC_ACCENT_CODES.filter((c) => c !== lastSpokenAccent);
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
    if (!cachedVoices.length) {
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

  function buildAccentSelectHtml(extraClass = '') {
    const cur = state.speechAccent || 'en-US';
    const opts = ['en-US', 'en-GB', 'en-AU', 'en-CA', 'random'].map((code) => {
      const m = TOEIC_ACCENT_META[code];
      const text = code === 'random' ? `${m.flag} 4 giọng` : `${m.flag} ${m.short}`;
      return `<option value="${code}"${cur === code ? ' selected' : ''}>${text}</option>`;
    }).join('');
    return `<select class="select select-sm accent-inline-select ${extraClass}" data-accent-select="1" aria-label="Chọn giọng đọc TOEIC" title="Chọn giọng đọc TOEIC (US / UK / AU / CA / 4 giọng)">${opts}</select>`;
  }

  function syncAccentUI(spokenMeta = null) {
    const pref = state.speechAccent || 'en-US';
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

  function setSpeechAccent(nextAccent, opts = {}) {
    const valid = ['en-US', 'en-GB', 'en-AU', 'en-CA', 'random'].includes(nextAccent) ? nextAccent : 'en-US';
    state.speechAccent = valid;
    saveState();
    syncAccentUI();
    if (opts.toast) {
      const m = TOEIC_ACCENT_META[valid];
      showToast(`Đã chọn giọng đọc: ${m.flag} ${m.label}`);
    }
  }

  function stopAudio() {
    if (currentAudioObj) {
      currentAudioObj.pause();
      currentAudioObj = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function playAudio(audioUrl, fallbackText, opts = {}) {
    stopAudio();
    if (audioUrl && audioUrl.trim()) {
      currentAudioObj = new Audio(audioUrl.trim());
      currentAudioObj.play().catch(() => {
        showToast('Không phát được file audio URL, chuyển sang đọc TTS.', 'warning');
        speakText(fallbackText, opts);
      });
      return;
    }
    speakText(fallbackText, opts);
  }

  function speakText(text, opts = {}) {
    if (!text) {
      showToast('Không có nội dung audio để phát.', 'warning');
      return null;
    }
    if (!('speechSynthesis' in window)) {
      showToast('Trình duyệt không hỗ trợ đọc văn bản (Web Speech API).', 'warning');
      return null;
    }
    const accentCode = resolveAccentCode(opts.accent);
    lastSpokenAccent = accentCode;
    const meta = TOEIC_ACCENT_META[accentCode] || TOEIC_ACCENT_META['en-US'];
    const { voice } = findVoiceForAccent(accentCode);

    const clean = text.replace(/\n+/g, '. ');
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = accentCode;
    if (voice) utter.voice = voice;
    utter.rate = Number(opts.rate || state.speechRate) || 1.0;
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
    if (!cachedVoices.length && 'speechSynthesis' in window) {
      cachedVoices = window.speechSynthesis.getVoices() || [];
    }
    const viList = cachedVoices
      .filter((v) => normLang(v.lang).startsWith('vi'))
      .sort((a, b) => scoreVoiceQuality(b) - scoreVoiceQuality(a));
    return viList[0] || null;
  }

  function speakVietnamese(text, opts = {}) {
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
    utter.rate = Number(opts.rate || state.speechRate) || 1.0;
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

  // --- Flashcards Hands-free Audio Loop (Autoplay) ---
  function stopFlashcardAutoplay(silent = false) {
    const wasRunning = fcAutoplayActive;
    fcAutoplayActive = false;
    fcAutoplayRunId += 1;
    if (fcAutoplayTimer) { clearTimeout(fcAutoplayTimer); fcAutoplayTimer = null; }
    if (wasRunning) stopAudio();
    const btn = $('#btnFcAutoplay');
    if (btn) {
      btn.textContent = '🎧 Nghe thụ động (Autoplay)';
      btn.classList.remove('btn-danger-soft');
      btn.classList.add('btn-primary-soft');
    }
    const st = $('#fcAutoplayStatus');
    if (st) { st.textContent = ''; st.classList.add('hidden'); }
    if (wasRunning && !silent) showToast('Đã dừng chế độ nghe thụ động Flashcards.');
  }

  function runFlashcardAutoplayStep(runId) {
    if (!fcAutoplayActive || runId !== fcAutoplayRunId) return;
    if (!fcFiltered.length) {
      stopFlashcardAutoplay(true);
      showToast('Không có thẻ từ vựng nào khớp bộ lọc để phát.', 'warning');
      return;
    }
    if (fcIndex >= fcFiltered.length) fcIndex = 0;
    const w = fcFiltered[fcIndex];
    fcFlipped = false;
    renderFlashcard();

    const st = $('#fcAutoplayStatus');
    const readMeaning = Boolean($('#chkFcAutoMeaning') ? $('#chkFcAutoMeaning').checked : true);
    const readExample = Boolean($('#chkFcAutoExample')?.checked);
    const autoFlip = Boolean($('#chkFcAutoFlip')?.checked);
    const gapMs = Number($('#selFcAutoGap')?.value) || 2500;

    const scheduleNextCard = () => {
      if (!fcAutoplayActive || runId !== fcAutoplayRunId) return;
      fcAutoplayTimer = setTimeout(() => {
        if (!fcAutoplayActive || runId !== fcAutoplayRunId) return;
        fcIndex = (fcIndex + 1) % fcFiltered.length;
        runFlashcardAutoplayStep(runId);
      }, gapMs);
    };

    const speakExampleStep = (meta) => {
      if (!fcAutoplayActive || runId !== fcAutoplayRunId) return;
      if (readExample && w.example) {
        if (st) {
          st.textContent = `🔊 Ví dụ (${fcIndex + 1}/${fcFiltered.length}) ${meta ? '· ' + meta.flag + ' ' + meta.short : ''}`;
          st.classList.remove('hidden');
        }
        speakText(w.example, {
          accent: meta ? meta.code : undefined,
          onEnd: () => scheduleNextCard()
        });
      } else {
        scheduleNextCard();
      }
    };

    const afterWordSpoken = (meta) => {
      if (!fcAutoplayActive || runId !== fcAutoplayRunId) return;
      fcAutoplayTimer = setTimeout(() => {
        if (!fcAutoplayActive || runId !== fcAutoplayRunId) return;
        if (autoFlip) {
          fcFlipped = true;
          renderFlashcard();
        }
        if (readMeaning && w.meaning) {
          if (st) {
            st.textContent = `🇻🇳 Nghĩa (${fcIndex + 1}/${fcFiltered.length}): "${w.meaning}"`;
            st.classList.remove('hidden');
          }
          speakVietnamese(w.meaning, {
            onEnd: () => {
              if (!fcAutoplayActive || runId !== fcAutoplayRunId) return;
              fcAutoplayTimer = setTimeout(() => speakExampleStep(meta), 650);
            }
          });
        } else {
          speakExampleStep(meta);
        }
      }, 750);
    };

    stopAudio();
    const spokenMeta = speakText(w.word, { onEnd: afterWordSpoken });
    if (st) {
      st.textContent = `🔊 Thẻ ${fcIndex + 1}/${fcFiltered.length}: "${w.word}"${spokenMeta ? ` · ${spokenMeta.flag} ${spokenMeta.short}` : ''}`;
      st.classList.remove('hidden');
    }
  }

  function toggleFlashcardAutoplay() {
    if (fcAutoplayActive) {
      stopFlashcardAutoplay();
      return;
    }
    if (!fcFiltered.length) {
      showToast('Không có từ vựng nào trong bộ lọc hiện tại.', 'warning');
      return;
    }
    if (!('speechSynthesis' in window)) {
      showToast('Trình duyệt không hỗ trợ đọc tự động (Web Speech API).', 'warning');
      return;
    }
    fcAutoplayActive = true;
    fcAutoplayRunId += 1;
    const btn = $('#btnFcAutoplay');
    if (btn) {
      btn.textContent = '⏹ Dừng nghe thụ động';
      btn.classList.remove('btn-primary-soft');
      btn.classList.add('btn-danger-soft');
    }
    showToast('🎧 Bắt đầu nghe thụ động Flashcards!', 'success');
    runFlashcardAutoplayStep(fcAutoplayRunId);
  }

  // --- Data Loading ---
  function indexQuestionBank(bank) {
    questionBank = bank;
    groupMap = {};
    (bank.groups || []).forEach((g) => { groupMap[g.id] = g; });
  }

  function syncVocabList() {
    const map = new Map();
    baseVocabList.forEach((w) => map.set(w.word.toLowerCase(), w));
    (state.customVocab || []).forEach((w) => map.set(w.word.toLowerCase(), w));
    vocabList = Array.from(map.values());
  }

  async function initData() {
    let fetchFailed = false;
    try {
      const vr = await fetch('data/vocabulary.json', { cache: 'no-store' });
      if (!vr.ok) throw new Error('vocab HTTP error');
      baseVocabList = await vr.json();
    } catch {
      fetchFailed = true;
    }
    syncVocabList();

    if (state.customQuestions && Array.isArray(state.customQuestions.questions)) {
      indexQuestionBank(state.customQuestions);
    } else {
      try {
        const qr = await fetch('data/questions.json', { cache: 'no-store' });
        if (!qr.ok) throw new Error('questions HTTP error');
        indexQuestionBank(await qr.json());
      } catch {
        fetchFailed = true;
      }
    }

    try {
      const kr = await fetch('data/ets-answer-keys.json', { cache: 'no-store' });
      if (kr.ok) builtInEtsKeys = await kr.json();
    } catch {
      // Optional built-in answer keys
    }

    try {
      const gr = await fetch('data/grammar.json', { cache: 'no-store' });
      if (gr.ok) grammarList = await gr.json();
    } catch {
      // Optional grammar guide
    }

    try {
      const br = await fetch('data/booster.json', { cache: 'no-store' });
      if (br.ok) boosterData = await br.json();
    } catch {
      // Optional TOEIC booster data
    }

    try {
      const p5r = await fetch('data/part5-300.json', { cache: 'no-store' });
      if (p5r.ok) {
        const parsed = await p5r.json();
        part5300List = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.questions) ? parsed.questions : []);
      }
    } catch {
      // Optional 300 Part 5 grammar bank
    }

    // If an untouched Practice session was saved before new questions were added, sync its question list
    if (state.activePractice && !state.activePractice.submitted && Object.keys(state.activePractice.answers || {}).length === 0) {
      const latestIds = questionBank.questions.filter((q) => q.part === Number(state.activePractice.part)).map((q) => q.id);
      if (latestIds.length > state.activePractice.questionIds.length) {
        state.activePractice.questionIds = latestIds;
        saveState();
      }
    }

    if (fetchFailed && (!vocabList.length || !questionBank.questions.length)) {
      $('#offlineModal').classList.remove('hidden');
    }

    populateTopicFilters();
    rebuildFlashcardDeck(false);
    renderAll();
  }

  function setFocusMode(enabled) {
    const shell = $('.app-shell');
    const on = Boolean(enabled);
    if (shell) shell.classList.toggle('focus-mode', on);
    if (on) {
      etsMobileToolsOpen = false;
      etsFocusPdfBarOpen = false;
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
    if (activePdfViewer && typeof activePdfViewer.refit === 'function') {
      setTimeout(() => activePdfViewer && activePdfViewer.refit(), 80);
    }
  }

  function isFocusMode() {
    const shell = $('.app-shell');
    return Boolean(shell && shell.classList.contains('focus-mode'));
  }

  // --- Navigation & Session Persistence ---
  let pendingCloudView = null;

  function saveNavSession(viewId = activeView) {
    try {
      sessionStorage.setItem(NAV_SESSION_KEY, JSON.stringify({
        view: viewId,
        boosterTab,
        etsMenuMode,
        etsFocusedPart
      }));
    } catch {}
  }

  function loadNavSession() {
    try {
      const raw = sessionStorage.getItem(NAV_SESSION_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function getViewFromHash() {
    const raw = location.hash.slice(1);
    const viewId = raw.startsWith('/') ? raw.slice(1) : raw;
    return VIEW_META[viewId] ? viewId : null;
  }

  function navigateTo(viewId) {
    if (!VIEW_META[viewId]) return;
    if (!switchView(viewId)) return;
    const hash = `#/${viewId}`;
    if (location.hash !== hash) location.hash = `/${viewId}`;
  }

  function switchView(viewId, opts = {}) {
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
      activeEtsReviewId = null;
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
    activeView = viewId;
    saveNavSession(viewId);
    return true;
  }

  // --- Vocabulary Progress Helpers (SM-2) ---
  function getWordProg(id) {
    return state.vocabProgress[id] || {
      status: 'new',
      favorite: false,
      reps: 0,
      interval: 0,
      ease: 2.5,
      dueAt: null,
      lastReviewed: null
    };
  }

  function isWordDue(prog) {
    if (prog.status === 'new') return true;
    if (!prog.dueAt) return true;
    return prog.dueAt <= Date.now();
  }

  function rateWord(id, rating) {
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
    state.vocabProgress[id] = p;
    logDaily('flashcards', 1);
    saveState();
    touchStreak();
  }

  function getTodayLog() {
    const k = todayStr();
    if (!state.dailyLog || typeof state.dailyLog !== 'object') state.dailyLog = {};
    if (!state.dailyLog[k]) state.dailyLog[k] = { flashcards: 0, booster: 0, exams: 0 };
    return state.dailyLog[k];
  }

  function logDaily(field, amount = 1) {
    const log = getTodayLog();
    log[field] = (log[field] || 0) + amount;
  }

  function statusBadgeHTML(status) {
    if (status === 'mastered') return '<span class="badge badge-mastered">Đã thuộc</span>';
    if (status === 'learning') return '<span class="badge badge-learning">Đang học</span>';
    return '<span class="badge badge-new">Chưa học</span>';
  }

  function populateTopicFilters() {
    const topics = Array.from(new Set(vocabList.map((w) => w.topic))).sort();
    const html = '<option value="all">Tất cả chủ đề</option>' + topics.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    $('#fcTopic').innerHTML = html;
    $('#vocTopic').innerHTML = html;
    const qt = $('#quizTopic');
    if (qt) qt.innerHTML = html;
    const dl = $('#avTopicList');
    if (dl) dl.innerHTML = topics.map((t) => `<option value="${esc(t)}"></option>`).join('');
  }

  // --- Flashcards ---
  function rebuildFlashcardDeck(shuffle = false) {
    const q = ($('#fcSearch').value || '').trim().toLowerCase();
    const topic = $('#fcTopic').value || 'all';
    const st = $('#fcStatus').value || 'all';

    fcFiltered = vocabList.filter((w) => {
      const p = getWordProg(w.id);
      if (topic !== 'all' && w.topic !== topic) return false;
      if (st === 'favorite' && !p.favorite) return false;
      if (st === 'due' && !isWordDue(p)) return false;
      if (['new', 'learning', 'mastered'].includes(st) && p.status !== st) return false;
      if (q && !(`${w.word} ${w.meaning} ${w.example} ${w.exampleVi}`.toLowerCase().includes(q))) return false;
      return true;
    });

    if (shuffle) {
      for (let i = fcFiltered.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [fcFiltered[i], fcFiltered[j]] = [fcFiltered[j], fcFiltered[i]];
      }
    }
    fcIndex = 0;
    fcFlipped = false;
    renderFlashcard();
  }

  function renderFlashcard() {
    const inner = $('#fcCardInner');
    inner.classList.toggle('is-flipped', fcFlipped);

    if (!fcFiltered.length) {
      $('#fcWord').textContent = 'Không tìm thấy từ vựng';
      $('#fcIpa').textContent = '';
      $('#fcPos').textContent = '';
      $('#fcMeaning').textContent = 'Thử đổi bộ lọc';
      $('#fcExampleEn').textContent = '';
      $('#fcExampleVi').textContent = '';
      $('#fcCounter').textContent = '0 / 0';
      $('#fcProgressFill').style.width = '0%';
      $('#fcSrsMeta').textContent = '';
      return;
    }

    if (fcIndex >= fcFiltered.length) fcIndex = 0;
    if (fcIndex < 0) fcIndex = fcFiltered.length - 1;
    const w = fcFiltered[fcIndex];
    const p = getWordProg(w.id);

    $('#fcFrontTopic').textContent = w.topic;
    $('#fcBackTopic').textContent = w.topic;
    $('#fcBackPos').textContent = w.pos;
    $('#fcFrontStatus').textContent = p.status === 'mastered' ? 'Đã thuộc' : p.status === 'learning' ? 'Đang học' : 'Chưa học';
    $('#fcFrontStatus').className = `badge ${p.status === 'mastered' ? 'badge-mastered' : p.status === 'learning' ? 'badge-learning' : 'badge-new'}`;

    const favBtn = $('#btnFcFav');
    favBtn.textContent = p.favorite ? '★' : '☆';
    favBtn.classList.toggle('is-fav', p.favorite);

    $('#fcWord').textContent = w.word;
    $('#fcIpa').textContent = w.ipa;
    $('#fcPos').textContent = w.pos;
    $('#fcMeaning').textContent = w.meaning;
    $('#fcExampleEn').textContent = w.example;
    $('#fcExampleVi').textContent = w.exampleVi;

    const nextTxt = p.dueAt ? `Ôn lại: ${new Date(p.dueAt).toLocaleDateString('vi-VN')} · Interval: ${p.interval || 0} ngày` : 'Thẻ mới — chưa có lịch ôn';
    $('#fcSrsMeta').textContent = nextTxt;

    const pct = Math.round(((fcIndex + 1) / fcFiltered.length) * 100);
    $('#fcProgressFill').style.width = `${pct}%`;
    $('#fcCounter').textContent = `${fcIndex + 1} / ${fcFiltered.length}`;
  }

  // --- Vocabulary Table ---
  function renderVocabTable() {
    const q = ($('#vocSearch').value || '').trim().toLowerCase();
    const topic = $('#vocTopic').value || 'all';
    const st = $('#vocStatus').value || 'all';

    const list = vocabList.filter((w) => {
      const p = getWordProg(w.id);
      if (topic !== 'all' && w.topic !== topic) return false;
      if (st === 'favorite' && !p.favorite) return false;
      if (['new', 'learning', 'mastered'].includes(st) && p.status !== st) return false;
      if (q && !(`${w.word} ${w.meaning} ${w.example}`.toLowerCase().includes(q))) return false;
      return true;
    });

    $('#vocCount').textContent = `${list.length} từ`;
    $('#vocTableBody').innerHTML = list.length ? list.map((w) => {
      const p = getWordProg(w.id);
      return `
        <tr>
          <td><button class="icon-btn fav-btn ${p.favorite ? 'is-fav' : ''}" data-fav-word="${esc(w.id)}" aria-label="Yêu thích">${p.favorite ? '★' : '☆'}</button></td>
          <td><strong>${esc(w.word)}</strong><div class="small muted">${esc(w.ipa)}</div></td>
          <td><span class="badge badge-outline">${esc(w.pos)}</span></td>
          <td>${esc(w.meaning)}<div class="small muted">${esc(w.example)}</div><div class="small muted">${esc(w.exampleVi)}</div></td>
          <td><span class="badge">${esc(w.topic)}</span></td>
          <td class="vocab-status-cell">${statusBadgeHTML(p.status)}</td>
          <td><button class="btn btn-sm btn-primary-soft" data-speak-word="${esc(w.id)}">🔊</button></td>
        </tr>`;
    }).join('') : '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px;">Không có từ vựng khớp bộ lọc.</td></tr>';
  }

  // --- Score Conversion (Non-linear Table) ---
  function interpolateScore(table, pct) {
    if (!Array.isArray(table) || !table.length) {
      return Math.max(5, Math.min(495, Math.round((pct * 4.95) / 5) * 5));
    }
    const sorted = [...table].sort((a, b) => a.minPct - b.minPct);
    let score = sorted[0].score;
    for (let i = 0; i < sorted.length; i++) {
      if (pct >= sorted[i].minPct) {
        score = sorted[i].score;
        if (i + 1 < sorted.length && pct < sorted[i + 1].minPct) {
          const span = sorted[i + 1].minPct - sorted[i].minPct;
          const ratio = span > 0 ? (pct - sorted[i].minPct) / span : 0;
          score = sorted[i].score + ratio * (sorted[i + 1].score - sorted[i].score);
          break;
        }
      }
    }
    const rounded = Math.round(score / 5) * 5;
    return Math.max(5, Math.min(495, rounded));
  }

  function gradeSession(session) {
    const qs = session.questionIds.map((id) => questionBank.questions.find((q) => q.id === id)).filter(Boolean);
    let correct = 0, wrong = 0, blank = 0;
    let lCorrect = 0, lTotal = 0, rCorrect = 0, rTotal = 0;
    const partBreakdown = {};

    qs.forEach((q) => {
      if (!partBreakdown[q.part]) partBreakdown[q.part] = { total: 0, correct: 0, wrong: 0, blank: 0 };
      partBreakdown[q.part].total += 1;
      const ans = session.answers[q.id];
      const key = questionBank.answerKeys[q.id];
      const isL = q.section === 'listening';
      if (isL) lTotal += 1; else rTotal += 1;

      if (!ans) {
        blank += 1;
        partBreakdown[q.part].blank += 1;
      } else if (ans === key) {
        correct += 1;
        partBreakdown[q.part].correct += 1;
        if (isL) lCorrect += 1; else rCorrect += 1;
      } else {
        wrong += 1;
        partBreakdown[q.part].wrong += 1;
      }
    });

    const total = qs.length;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
    const lPct = lTotal > 0 ? (lCorrect / lTotal) * 100 : null;
    const rPct = rTotal > 0 ? (rCorrect / rTotal) * 100 : null;
    const listeningScore = lPct !== null ? interpolateScore(questionBank.scoreConversion?.listening, lPct) : null;
    const readingScore = rPct !== null ? interpolateScore(questionBank.scoreConversion?.reading, rPct) : null;
    const totalScore = (listeningScore !== null && readingScore !== null) ? (listeningScore + readingScore) : null;

    const record = {
      id: 'att_' + Date.now(),
      mode: session.mode,
      partLabel: session.label,
      submittedAt: new Date().toISOString(),
      questionIds: [...session.questionIds],
      answers: { ...session.answers },
      flagged: [...session.flagged],
      summary: { total, correct, wrong, blank, accuracy },
      partBreakdown,
      listeningScore,
      readingScore,
      totalScore
    };

    state.history.unshift(record);
    if (session.mode === 'practice') state.activePractice = null;
    if (session.mode === 'fulltest') state.activeFullTest = null;
    logDaily('exams', 1);
    saveState();
    touchStreak();
    selectedResultId = record.id;
    clearExamTimer();
    stopAudio();
    return record;
  }

  // --- Practice Test ---
  function getP5300ProgressMap() {
    if (!state.p5_300Progress || typeof state.p5_300Progress !== 'object') state.p5_300Progress = {};
    return state.p5_300Progress;
  }

  function startPart5300Session(title, questions, instantMode = true) {
    if (!questions || !questions.length) {
      showToast('Chưa có câu hỏi trong mục này.', 'warning');
      return;
    }
    p5300Session = {
      title,
      questions,
      index: 0,
      answers: {},
      instantMode: Boolean(instantMode),
      submitted: false
    };
    renderPracticeView();
  }

  function renderPart5300Hub() {
    const hub = $('#part5300Hub');
    if (!hub) return;
    if (!part5300List.length) {
      hub.classList.add('hidden');
      return;
    }
    hub.classList.remove('hidden');
    const prog = getP5300ProgressMap();
    let doneCount = 0;
    let correctCount = 0;
    const wrongItems = [];
    part5300List.forEach((q) => {
      const rec = prog[q.id];
      if (rec && rec.picked) {
        doneCount += 1;
        if (rec.correct) correctCount += 1;
        else wrongItems.push(q);
      }
    });
    let completedDays = 0;
    for (let d = 1; d <= 30; d++) {
      const dayQs = part5300List.filter((q) => q.day === d);
      if (dayQs.length && dayQs.every((q) => prog[q.id]?.picked)) completedDays += 1;
    }
    const pct = Math.round((correctCount / Math.max(part5300List.length, 1)) * 100);

    let pickerHtml = '';
    if (p5300HubMode === 'days') {
      const tiles = [];
      for (let d = 1; d <= 30; d++) {
        const dayQs = part5300List.filter((q) => q.day === d);
        const tNum = Math.floor((d - 1) / 3) + 1;
        const startQ = 101 + ((d - 1) % 3) * 10;
        const endQ = startQ + 9;
        const answered = dayQs.filter((q) => prog[q.id]?.picked).length;
        const ok = dayQs.filter((q) => prog[q.id]?.correct).length;
        const isDone = dayQs.length > 0 && answered === dayQs.length;
        tiles.push(`
          <button type="button" class="p5-300-tile${isDone ? ' is-done' : ''}" data-p5300-day="${d}">
            <div class="p5-300-tile-top">
              <span>Ngày ${d}</span>
              <span>${isDone ? `✅ ${ok}/${dayQs.length}` : answered ? `${answered}/${dayQs.length}` : '10 câu'}</span>
            </div>
            <div class="p5-300-tile-sub">Test ${tNum} · Câu ${startQ}–${endQ}</div>
          </button>
        `);
      }
      pickerHtml = `<div class="p5-300-picker-panel"><div class="small muted" style="margin-bottom:8px;">Chọn 1 ngày (10 câu/ngày — chấm ngay kèm giải thích, loại trừ &amp; dịch nghĩa):</div><div class="p5-300-days-grid">${tiles.join('')}</div></div>`;
    } else if (p5300HubMode === 'tests') {
      const tiles = [];
      for (let t = 1; t <= 10; t++) {
        const tQs = part5300List.filter((q) => q.test === t);
        const answered = tQs.filter((q) => prog[q.id]?.picked).length;
        const ok = tQs.filter((q) => prog[q.id]?.correct).length;
        const isDone = tQs.length > 0 && answered === tQs.length;
        tiles.push(`
          <button type="button" class="p5-300-tile${isDone ? ' is-done' : ''}" data-p5300-test="${t}">
            <div class="p5-300-tile-top">
              <span>📝 Test ${t}</span>
              <span>${answered ? `${ok}/${tQs.length} đúng` : '30 câu'}</span>
            </div>
            <div class="p5-300-tile-sub">Câu 101–130 · ${isDone ? `${Math.round((ok / tQs.length) * 100)}%` : 'Chưa xong'}</div>
          </button>
        `);
      }
      pickerHtml = `<div class="p5-300-picker-panel"><div class="small muted" style="margin-bottom:8px;">Chọn 1 bộ Test đầy đủ (30 câu Part 5):</div><div class="p5-300-tests-grid">${tiles.join('')}</div></div>`;
    }

    hub.innerHTML = `
      <div class="p5-300-head">
        <div>
          <span class="badge">🔥 Mới bổ sung · 10 Test · 30 Ngày</span>
          <h3 style="margin:6px 0 4px;">🎯 Luyện Ngữ Pháp qua 300 Câu Part 5 TOEIC</h3>
          <p class="small muted" style="margin:0;">Trọn bộ 300 câu Part 5 chuẩn format mới, mỗi câu đều có <strong>giải thích chi tiết</strong>, <strong>loại trừ 3 đáp án sai</strong> và <strong>dịch tiếng Việt</strong>.</p>
        </div>
        <div class="small" style="text-align:right;">
          <div><strong>${correctCount} / ${part5300List.length}</strong> câu đúng (${pct}%)</div>
          <div class="muted">Đã làm: ${doneCount}/300 · Xong ${completedDays}/30 ngày</div>
        </div>
      </div>
      <div class="progress-bar" style="margin-top:10px;"><div class="progress-fill" style="width:${pct}%"></div></div>
      <div class="p5-300-actions">
        <button type="button" class="btn btn-sm ${p5300HubMode === 'days' ? 'btn-primary' : 'btn-secondary'}" id="btnP5300Days">📅 Lộ trình 30 Ngày (10 câu/ngày)</button>
        <button type="button" class="btn btn-sm ${p5300HubMode === 'tests' ? 'btn-primary' : 'btn-secondary'}" id="btnP5300Tests">📝 Chọn theo 10 Test (30 câu)</button>
        <button type="button" class="btn btn-sm btn-primary-soft" id="btnP5300Random">🎲 Luyện nhanh 15 câu</button>
        ${wrongItems.length ? `<button type="button" class="btn btn-sm btn-danger-soft" id="btnP5300Wrong">🔁 Ôn lại ${wrongItems.length} câu sai</button>` : ''}
      </div>
      ${pickerHtml}
    `;

    $('#btnP5300Days', hub).onclick = () => { p5300HubMode = p5300HubMode === 'days' ? null : 'days'; renderPart5300Hub(); };
    $('#btnP5300Tests', hub).onclick = () => { p5300HubMode = p5300HubMode === 'tests' ? null : 'tests'; renderPart5300Hub(); };
    $('#btnP5300Random', hub).onclick = () => {
      const unseenOrWrong = part5300List.filter((q) => !prog[q.id] || !prog[q.id].correct);
      const pool = unseenOrWrong.length >= 15 ? unseenOrWrong : part5300List;
      startPart5300Session('🎲 15 Câu Part 5 Ngẫu nhiên', shuffleArr(pool).slice(0, 15), true);
    };
    const btnWrong = $('#btnP5300Wrong', hub);
    if (btnWrong) {
      btnWrong.onclick = () => startPart5300Session(`🔁 Ôn lại ${wrongItems.length} câu Part 5 làm sai`, wrongItems, true);
    }
    $$('[data-p5300-day]', hub).forEach((b) => {
      b.onclick = () => {
        const d = Number(b.dataset.p5300Day);
        const tNum = Math.floor((d - 1) / 3) + 1;
        const qs = part5300List.filter((q) => q.day === d);
        startPart5300Session(`📅 Ngày ${d} · Test ${tNum} (Câu ${qs[0]?.num}–${qs[qs.length - 1]?.num})`, qs, true);
      };
    });
    $$('[data-p5300-test]', hub).forEach((b) => {
      b.onclick = () => {
        const t = Number(b.dataset.p5300Test);
        const qs = part5300List.filter((q) => q.test === t);
        startPart5300Session(`📝 300 Part 5 — Test ${t} (30 câu)`, qs, true);
      };
    });
  }

  function renderPart5300Runner() {
    const host = $('#part5300Runner');
    if (!host || !p5300Session) return;
    const s = p5300Session;
    const q = s.questions[s.index];
    const total = s.questions.length;
    const picked = s.answers[q.id] || null;
    const showExplain = Boolean(s.submitted || (s.instantMode && picked));

    let okCount = 0;
    let badCount = 0;
    let answeredCount = 0;
    s.questions.forEach((item) => {
      const p = s.answers[item.id];
      if (p) {
        answeredCount += 1;
        if (p === item.answer) okCount += 1;
        else badCount += 1;
      }
    });

    const ansIdx = LETTERS.indexOf(q.answer);
    const ansWord = ansIdx >= 0 ? (q.options[ansIdx] || '') : '';
    const promptHtml = showExplain && ansWord
      ? esc(q.prompt).replace(/______/, `<span class="p5-300-blank-fill">${esc(ansWord)}</span>`)
      : esc(q.prompt);

    const navHtml = s.questions.map((item, idx) => {
      const p = s.answers[item.id];
      let cls = 'p5-300-nav-dot';
      if (idx === s.index) cls += ' current';
      if (p) {
        if (s.submitted || s.instantMode) cls += p === item.answer ? ' ok' : ' bad';
        else cls += ' answered';
      }
      return `<button type="button" class="${cls}" data-p5300-goto="${idx}">${item.num}</button>`;
    }).join('');

    const summaryBanner = s.submitted ? `
      <div class="card" style="margin-bottom:12px;border:1.5px solid var(--primary);background:var(--primary-soft);">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div>
            <strong>🎉 Kết quả: ${okCount} / ${total} câu đúng (${Math.round((okCount / Math.max(total, 1)) * 100)}%)</strong>
            <div class="small muted">Đúng: ${okCount} · Sai: ${badCount} · Bỏ trống: ${total - answeredCount}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${badCount > 0 ? `<button type="button" class="btn btn-sm btn-danger-soft" id="btnP5300RetryBad">🔁 Làm lại ${badCount} câu sai</button>` : ''}
            <button type="button" class="btn btn-sm btn-primary" id="btnP5300BackDone">← Chọn bài khác</button>
          </div>
        </div>
      </div>
    ` : '';

    host.innerHTML = `
      <div class="card">
        <div class="p5-300-runner-top">
          <div>
            <span class="badge">${esc(s.title)}</span>
            <span class="small muted" style="margin-left:8px;">Câu <strong>${s.index + 1}/${total}</strong></span>
            ${(s.instantMode || s.submitted) ? `<span class="small text-success" style="margin-left:8px;">✓ ${okCount}</span><span class="small text-danger" style="margin-left:6px;">✕ ${badCount}</span>` : `<span class="small muted" style="margin-left:8px;">Đã chọn: ${answeredCount}/${total}</span>`}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-sm ${s.instantMode ? 'btn-primary-soft' : 'btn-secondary'}" id="btnP5300ToggleMode" title="Chuyển giữa Chấm ngay từng câu và Nộp cuối bài">
              ${s.instantMode ? '⚡ Chấm ngay' : '📝 Nộp cuối bài'}
            </button>
            ${!s.submitted ? `<button type="button" class="btn btn-sm btn-primary" id="btnP5300Submit">Nộp &amp; Chấm</button>` : ''}
            <button type="button" class="btn btn-sm btn-ghost" id="btnP5300Exit">← Quay lại</button>
          </div>
        </div>

        ${summaryBanner}

        <div class="p5-300-nav-strip">${navHtml}</div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="small muted"><strong>Test ${q.test} · Câu ${q.num}</strong> (Ngày ${q.day})</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm btn-primary-soft" id="btnP5300Speak" title="Nghe phát âm câu tiếng Anh">🔊 Nghe câu</button>
            <button type="button" class="btn btn-sm btn-secondary" data-quick-add-vocab="Part 5 · Test ${q.test} Q${q.num}">+ Lưu từ</button>
          </div>
        </div>

        <div class="p5-300-prompt">${promptHtml}</div>

        <div class="options-list">
          ${q.options.map((opt, oi) => {
            const letter = LETTERS[oi];
            let cls = 'option-item';
            if (showExplain) {
              if (letter === q.answer) cls += ' correct';
              else if (letter === picked) cls += ' wrong';
            } else if (letter === picked) {
              cls += ' selected';
            }
            const locked = Boolean(s.submitted || (s.instantMode && picked));
            return `
              <button type="button" class="${cls}" data-p5300-pick="${letter}"${locked ? ' disabled' : ''}>
                <span class="opt-letter">${letter}</span>
                <span>${esc(opt)}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${showExplain ? `
          <div class="p5-300-explain-card">
            <div>
              <strong class="${picked === q.answer ? 'text-success' : 'text-danger'}">
                ${picked === q.answer ? '✓ Chính xác!' : picked ? `✕ Bạn chọn ${picked} — Đáp án đúng: ${q.answer}` : `Đáp án đúng: ${q.answer}`}
              </strong>
              — ${esc(q.explain)}
            </div>
            ${q.eliminate ? `<div><strong>🔎 Loại trừ:</strong> ${esc(q.eliminate)}</div>` : ''}
            ${q.translation ? `<div><strong>🇻🇳 Dịch nghĩa:</strong> ${esc(q.translation)}</div>` : ''}
          </div>
        ` : ''}

        <div class="p5-300-foot">
          <button type="button" class="btn btn-secondary btn-sm" id="btnP5300Prev"${s.index === 0 ? ' disabled' : ''}>← Câu trước</button>
          <span class="small muted">Phím tắt: chọn đáp án hoặc bấm Tiếp theo</span>
          <button type="button" class="btn btn-primary btn-sm" id="btnP5300Next">
            ${s.index < total - 1 ? 'Câu tiếp theo →' : (s.submitted ? '✓ Hoàn tất' : 'Nộp & Xem kết quả')}
          </button>
        </div>
      </div>
    `;

    $$('[data-p5300-pick]', host).forEach((btn) => {
      btn.onclick = () => {
        const letter = btn.dataset.p5300Pick;
        s.answers[q.id] = letter;
        const prog = getP5300ProgressMap();
        prog[q.id] = { picked: letter, correct: letter === q.answer, updatedAt: Date.now() };
        touchStreak();
        logDaily('questions', 1);
        saveState();
        renderPart5300Runner();
      };
    });

    $$('[data-p5300-goto]', host).forEach((btn) => {
      btn.onclick = () => { s.index = Number(btn.dataset.p5300Goto) || 0; renderPart5300Runner(); };
    });

    $('#btnP5300ToggleMode', host).onclick = () => {
      s.instantMode = !s.instantMode;
      showToast(s.instantMode ? '⚡ Đã bật Chấm ngay từng câu.' : '📝 Đã chuyển sang Nộp cuối bài.');
      renderPart5300Runner();
    };

    const submitBtn = $('#btnP5300Submit', host);
    if (submitBtn) {
      submitBtn.onclick = () => {
        s.submitted = true;
        const prog = getP5300ProgressMap();
        s.questions.forEach((item) => {
          const p = s.answers[item.id];
          if (p) prog[item.id] = { picked: p, correct: p === item.answer, updatedAt: Date.now() };
        });
        saveState();
        renderPart5300Runner();
      };
    }

    const exitFn = () => { p5300Session = null; renderPracticeView(); };
    $('#btnP5300Exit', host).onclick = exitFn;
    if ($('#btnP5300BackDone', host)) $('#btnP5300BackDone', host).onclick = exitFn;
    if ($('#btnP5300RetryBad', host)) {
      $('#btnP5300RetryBad', host).onclick = () => {
        const badQs = s.questions.filter((item) => s.answers[item.id] && s.answers[item.id] !== item.answer);
        startPart5300Session(`🔁 Làm lại ${badQs.length} câu sai`, badQs, true);
      };
    }
    $('#btnP5300Speak', host).onclick = () => {
      const sentence = showExplain && ansWord ? q.prompt.replace(/______/, ansWord) : q.prompt.replace(/______/, 'blank');
      speakText(sentence);
    };
    $('#btnP5300Prev', host).onclick = () => { if (s.index > 0) { s.index -= 1; renderPart5300Runner(); } };
    $('#btnP5300Next', host).onclick = () => {
      if (s.index < total - 1) {
        s.index += 1;
        renderPart5300Runner();
      } else if (!s.submitted) {
        s.submitted = true;
        renderPart5300Runner();
      } else {
        exitFn();
      }
    };
  }

  function renderPracticeView() {
    const p5Runner = $('#part5300Runner');
    if (p5300Session) {
      $('#practicePicker').classList.add('hidden');
      $('#practiceRunner').classList.add('hidden');
      if (p5Runner) p5Runner.classList.remove('hidden');
      renderPart5300Runner();
      return;
    }
    if (p5Runner) p5Runner.classList.add('hidden');

    if (state.activePractice && !state.activePractice.submitted) {
      $('#practicePicker').classList.add('hidden');
      $('#practiceRunner').classList.remove('hidden');
      renderExamRunner('#practiceRunner', state.activePractice);
      return;
    }

    $('#practicePicker').classList.remove('hidden');
    $('#practiceRunner').classList.add('hidden');
    renderPart5300Hub();

    const counts = {};
    questionBank.questions.forEach((q) => { counts[q.part] = (counts[q.part] || 0) + 1; });

    const makeCard = (p) => {
      const info = PART_INFO[p];
      const cnt = counts[p] || 0;
      return `
        <div class="part-card">
          <div class="part-card-meta">
            <span class="badge">${info.section === 'listening' ? 'Listening' : 'Reading'}</span>
            <span>${cnt} câu mẫu / ${info.std} chuẩn</span>
          </div>
          <h4>${info.name}</h4>
          <p>${info.desc}</p>
          <button class="btn btn-primary btn-sm" data-start-part="${p}" ${cnt === 0 ? 'disabled' : ''}>Bắt đầu luyện</button>
        </div>`;
    };

    $('#practiceListeningParts').innerHTML = [1, 2, 3, 4].map(makeCard).join('');
    $('#practiceReadingParts').innerHTML = [5, 6, 7].map(makeCard).join('');
  }

  function startPracticePart(partNum) {
    const qs = questionBank.questions.filter((q) => q.part === Number(partNum));
    if (!qs.length) { showToast('Part này chưa có câu hỏi.', 'warning'); return; }
    state.activePractice = {
      mode: 'practice',
      part: Number(partNum),
      label: PART_INFO[partNum].name,
      questionIds: qs.map((q) => q.id),
      answers: {},
      flagged: [],
      currentIndex: 0,
      submitted: false,
      startedAt: Date.now()
    };
    saveState();
    renderPracticeView();
  }

  // --- Full TOEIC Test ---
  function pickPartQuestionsForFullTest(partNum, targetCount) {
    const partQs = questionBank.questions.filter((q) => q.part === partNum);
    if (!targetCount || partQs.length <= targetCount) return partQs;
    const isGrouped = partQs.some((q) => q.groupId);
    if (!isGrouped) {
      // Independent items (Part 2 / Part 5): shuffle a copy so each Full Test feels fresh
      return shuffleArr(partQs).slice(0, targetCount);
    }
    // Grouped passages (Part 3 / 4 / 6 / 7): preserve passage groups intact
    const groupOrder = [];
    const byGroup = new Map();
    partQs.forEach((q) => {
      const gid = q.groupId || q.id;
      if (!byGroup.has(gid)) { byGroup.set(gid, []); groupOrder.push(gid); }
      byGroup.get(gid).push(q);
    });
    const picked = [];
    for (const gid of groupOrder) {
      const grp = byGroup.get(gid);
      if (picked.length + grp.length <= targetCount) {
        picked.push(...grp);
      }
      if (picked.length >= targetCount) break;
    }
    return picked;
  }

  function buildFullTestPool() {
    const std = questionBank.meta?.standardCounts || { 1: 6, 2: 25, 3: 39, 4: 30, 5: 30, 6: 16, 7: 54 };
    const listening = [];
    const reading = [];
    for (let p = 1; p <= 4; p++) listening.push(...pickPartQuestionsForFullTest(p, std[p]));
    for (let p = 5; p <= 7; p++) reading.push(...pickPartQuestionsForFullTest(p, std[p]));
    return { listening, reading };
  }

  function renderFullTestView() {
    const pool = buildFullTestPool();
    const isStd = pool.listening.length === 100 && pool.reading.length === 100;
    $('#ftSpecListening').textContent = `${pool.listening.length} câu${isStd ? ' chuẩn TOEIC' : ' mẫu'} · 45 phút`;
    $('#ftSpecReading').textContent = `${pool.reading.length} câu${isStd ? ' chuẩn TOEIC' : ' mẫu'} · 75 phút`;

    if (state.activeFullTest && !state.activeFullTest.submitted) {
      $('#fulltestIntro').classList.add('hidden');
      $('#fulltestRunner').classList.remove('hidden');
      $('#btnResumeFullTest').classList.remove('hidden');
      startExamTimer();
      renderExamRunner('#fulltestRunner', state.activeFullTest);
    } else {
      $('#fulltestIntro').classList.remove('hidden');
      $('#fulltestRunner').classList.add('hidden');
      $('#btnResumeFullTest').classList.add('hidden');
      clearExamTimer();
    }
  }

  function startFullTest() {
    const { listening: lQs, reading: rQs } = buildFullTestPool();
    if (!lQs.length && !rQs.length) {
      showToast('Chưa có câu hỏi để thi.', 'warning');
      return;
    }
    const ordered = [...lQs, ...rQs];
    const startSec = lQs.length > 0 ? 'listening' : 'reading';
    const lMin = questionBank.meta?.sectionTimeMinutes?.listening || 45;
    const rMin = questionBank.meta?.sectionTimeMinutes?.reading || 75;

    state.activeFullTest = {
      mode: 'fulltest',
      label: ordered.length === 200 ? 'Full TOEIC Test (200 câu chuẩn)' : 'Full TOEIC Test (Đề mẫu)',
      section: startSec,
      questionIds: ordered.map((q) => q.id),
      listeningCount: lQs.length,
      readingCount: rQs.length,
      remainingListeningSec: lMin * 60,
      remainingReadingSec: rMin * 60,
      warned10: { listening: false, reading: false },
      warned5: { listening: false, reading: false },
      answers: {},
      flagged: [],
      currentIndex: 0,
      submitted: false,
      startedAt: Date.now()
    };
    saveState();
    renderFullTestView();
  }

  function clearExamTimer() {
    if (examTimerHandle) {
      clearInterval(examTimerHandle);
      examTimerHandle = null;
    }
  }

  function startExamTimer() {
    clearExamTimer();
    examTimerHandle = setInterval(() => {
      const ft = state.activeFullTest;
      if (!ft || ft.submitted) { clearExamTimer(); return; }

      if (ft.section === 'listening') {
        ft.remainingListeningSec -= 1;
        if (ft.remainingListeningSec === 600 && !ft.warned10.listening) {
          ft.warned10.listening = true;
          showToast('⚠️ Cảnh báo: Còn 10 phút cho phần Listening!', 'warning');
        }
        if (ft.remainingListeningSec === 300 && !ft.warned5.listening) {
          ft.warned5.listening = true;
          showToast('⏰ Cảnh báo: Còn 5 phút cho phần Listening!', 'danger');
        }
        if (ft.remainingListeningSec <= 0) {
          ft.remainingListeningSec = 0;
          if (ft.readingCount > 0) {
            ft.section = 'reading';
            ft.currentIndex = ft.listeningCount;
            saveState();
            showToast('Hết giờ Listening — Đã tự động chuyển sang phần Reading (75 phút).', 'warning');
            renderExamRunner('#fulltestRunner', ft);
            return;
          } else {
            saveState();
            showToast('Hết giờ làm bài — Hệ thống tự động nộp bài!', 'warning');
            gradeSession(ft);
            navigateTo('results');
            return;
          }
        }
      } else {
        ft.remainingReadingSec -= 1;
        if (ft.remainingReadingSec === 600 && !ft.warned10.reading) {
          ft.warned10.reading = true;
          showToast('⚠️ Cảnh báo: Còn 10 phút cho phần Reading!', 'warning');
        }
        if (ft.remainingReadingSec === 300 && !ft.warned5.reading) {
          ft.warned5.reading = true;
          showToast('⏰ Cảnh báo: Còn 5 phút cho phần Reading!', 'danger');
        }
        if (ft.remainingReadingSec <= 0) {
          ft.remainingReadingSec = 0;
          saveState();
          showToast('Hết giờ làm bài — Hệ thống tự động nộp bài!', 'warning');
          gradeSession(ft);
          navigateTo('results');
          return;
        }
      }

      saveState();
      const timerEl = $('#ftTimer');
      if (timerEl) {
        const sec = ft.section === 'listening' ? ft.remainingListeningSec : ft.remainingReadingSec;
        timerEl.textContent = formatTime(sec);
        timerEl.className = `timer-pill ${sec <= 300 ? 'danger' : sec <= 600 ? 'warn' : ''}`;
      }
    }, 1000);
  }

  // --- Shared Exam Runner Renderer ---
  function renderExamRunner(containerSel, session) {
    const container = $(containerSel);
    const total = session.questionIds.length;
    const idx = Math.max(0, Math.min(total - 1, session.currentIndex || 0));
    session.currentIndex = idx;
    const qId = session.questionIds[idx];
    const q = questionBank.questions.find((item) => item.id === qId);
    if (!q) return;

    const grp = q.groupId ? groupMap[q.groupId] : null;
    const isFull = session.mode === 'fulltest';
    const isListeningSec = q.section === 'listening';
    const isFlagged = session.flagged.includes(q.id);
    const answeredCount = session.questionIds.filter((id) => session.answers[id]).length;
    const selectedOpt = session.answers[q.id] || null;
    const audioUrl = q.audioUrl || (grp ? grp.audioUrl : '');
    const audioTranscript = q.transcript || (grp ? grp.transcript : '');
    const allowTranscript = !isFull && state.practiceTranscript && Boolean(audioTranscript);

    const secSec = isFull ? (session.section === 'listening' ? session.remainingListeningSec : session.remainingReadingSec) : 0;
    const timerClass = secSec <= 300 ? 'danger' : secSec <= 600 ? 'warn' : '';

    const navButtons = session.questionIds.map((id, i) => {
      const item = questionBank.questions.find((x) => x.id === id);
      const locked = isFull && item && item.section !== session.section;
      const cls = [
        'p-btn',
        session.answers[id] ? 'answered' : '',
        i === idx ? 'current' : '',
        session.flagged.includes(id) ? 'flagged' : ''
      ].join(' ');
      return `<button class="${cls}" data-jump="${i}" ${locked ? 'disabled title="Không thể chuyển sang kỹ năng khác trong lúc thi"' : ''}>${i + 1}</button>`;
    }).join('');

    const canPrev = isFull
      ? (idx > 0 && questionBank.questions.find((x) => x.id === session.questionIds[idx - 1])?.section === session.section)
      : idx > 0;
    const canNext = isFull
      ? (idx < total - 1 && questionBank.questions.find((x) => x.id === session.questionIds[idx + 1])?.section === session.section)
      : idx < total - 1;

    container.innerHTML = `
      <div class="exam-topbar">
        <div class="exam-meta">
          <span class="badge">${esc(session.label)}</span>
          ${isFull ? `<span class="badge badge-learning">Kỹ năng: ${session.section === 'listening' ? 'LISTENING' : 'READING'}</span>` : ''}
          <span class="small muted">Đã làm: <strong>${answeredCount}/${total}</strong></span>
        </div>
        <div class="exam-meta">
          ${isFull ? `<span class="timer-pill ${timerClass}" id="ftTimer">${formatTime(secSec)}</span>` : ''}
          ${isFull && session.section === 'listening' && session.readingCount > 0 ? `<button class="btn btn-secondary btn-sm" id="btnNextSection">Chuyển sang Reading →</button>` : ''}
          <button class="btn btn-primary btn-sm" id="btnSubmitExam">Nộp bài</button>
          ${!isFull ? `<button class="btn btn-ghost btn-sm" id="btnExitPractice">Thoát</button>` : ''}
        </div>
      </div>

      <div class="exam-layout">
        <div class="question-card">
          <div class="q-header">
            <div>
              <strong>Câu ${idx + 1} / ${total}</strong>
              <span class="badge badge-outline" style="margin-left:8px;">Part ${q.part}</span>
              <span class="badge" style="margin-left:4px;">${esc(q.topic)}</span>
            </div>
            <button class="btn btn-sm ${isFlagged ? 'srs-hard' : 'btn-secondary'}" id="btnFlagQ">
              ${isFlagged ? '🚩 Đã đánh dấu' : '🏳 Đánh dấu xem lại'}
            </button>
          </div>

          ${grp && grp.title ? `<div class="small muted" style="font-weight:700;margin-bottom:6px;">${esc(grp.title)}</div>` : ''}
          ${grp && grp.passage ? `<div class="q-shared-box">${esc(grp.passage)}</div>` : ''}
          ${q.imageUrl ? `<div class="q-image-box"><img src="${esc(q.imageUrl)}" alt="Minh họa câu hỏi Part ${q.part}" /></div>` : ''}

          ${isListeningSec ? `
            <div class="audio-bar">
              <button class="btn btn-sm btn-primary-soft" id="btnPlayQAudio">🔊 Nghe Audio ${audioUrl ? '(File)' : '(TTS)'}</button>
              <button class="btn btn-sm btn-secondary" id="btnStopQAudio">⏹ Dừng</button>
              ${allowTranscript ? `<button class="btn btn-sm btn-ghost" id="btnToggleTranscript">Hiện/ẩn Transcript</button>` : `<span class="small muted">Transcript ẩn khi thi thử</span>`}
            </div>
            ${allowTranscript ? `<div class="q-shared-box hidden" id="transcriptBox">${esc(audioTranscript)}</div>` : ''}
          ` : ''}

          <p class="q-text">${esc(q.question)}</p>

          <div class="options-list">
            ${q.options.map((opt, oi) => {
              const letter = LETTERS[oi];
              return `
                <button class="option-item ${selectedOpt === letter ? 'selected' : ''}" data-pick="${letter}">
                  <span class="opt-letter">${letter}</span>
                  <span>${esc(opt)}</span>
                </button>`;
            }).join('')}
          </div>

          <div class="q-footer">
            <button class="btn btn-secondary" id="btnPrevQ" ${canPrev ? '' : 'disabled'}>← Câu trước</button>
            <button class="btn btn-secondary" id="btnNextQ" ${canNext ? '' : 'disabled'}>Câu tiếp →</button>
          </div>
        </div>

        <aside class="palette-card">
          <h4>Điều hướng nhanh</h4>
          <div class="palette-stats">Đã làm: ${answeredCount} · Chưa làm: ${total - answeredCount} · Đánh dấu: ${session.flagged.length}</div>
          <div class="palette-grid">${navButtons}</div>
          <div class="p-legend">
            <span>🟦 Đã trả lời</span>
            <span>🟠 Đánh dấu</span>
            <span>⬜ Chưa làm</span>
          </div>
          <button class="btn btn-primary" style="width:100%;" id="btnSubmitExamSide">Nộp bài (${answeredCount}/${total})</button>
        </aside>
      </div>
    `;

    // Bind events inside runner
    $$('[data-pick]', container).forEach((btn) => {
      btn.onclick = () => {
        session.answers[q.id] = btn.dataset.pick;
        saveState();
        renderExamRunner(containerSel, session);
      };
    });

    $$('[data-jump]', container).forEach((btn) => {
      btn.onclick = () => {
        stopAudio();
        session.currentIndex = Number(btn.dataset.jump);
        saveState();
        renderExamRunner(containerSel, session);
      };
    });

    const prevBtn = $('#btnPrevQ', container);
    if (prevBtn) prevBtn.onclick = () => { stopAudio(); session.currentIndex -= 1; saveState(); renderExamRunner(containerSel, session); };
    const nextBtn = $('#btnNextQ', container);
    if (nextBtn) nextBtn.onclick = () => { stopAudio(); session.currentIndex += 1; saveState(); renderExamRunner(containerSel, session); };

    const flagBtn = $('#btnFlagQ', container);
    if (flagBtn) flagBtn.onclick = () => {
      const pos = session.flagged.indexOf(q.id);
      if (pos >= 0) session.flagged.splice(pos, 1); else session.flagged.push(q.id);
      saveState();
      renderExamRunner(containerSel, session);
    };

    const playBtn = $('#btnPlayQAudio', container);
    if (playBtn) playBtn.onclick = () => playAudio(audioUrl, audioTranscript);
    const stopBtn = $('#btnStopQAudio', container);
    if (stopBtn) stopBtn.onclick = stopAudio;
    const toggleTr = $('#btnToggleTranscript', container);
    if (toggleTr) toggleTr.onclick = () => $('#transcriptBox', container).classList.toggle('hidden');

    const nextSecBtn = $('#btnNextSection', container);
    if (nextSecBtn) nextSecBtn.onclick = async () => {
      const ok = await confirmDialog('Chuyển sang Reading?', 'Sau khi chuyển sang Reading bạn không thể quay lại phần Listening.', 'Chuyển ngay');
      if (ok) {
        stopAudio();
        session.section = 'reading';
        session.currentIndex = session.listeningCount;
        saveState();
        renderExamRunner(containerSel, session);
      }
    };

    const doSubmit = async () => {
      const left = total - answeredCount;
      const msg = left > 0
        ? `Bạn còn ${left} câu chưa trả lời. Sau khi nộp bài sẽ không thể chỉnh sửa đáp án. Bạn chắc chắn muốn nộp?`
        : 'Bạn đã trả lời đầy đủ tất cả câu hỏi. Xác nhận nộp bài?';
      const ok = await confirmDialog('Xác nhận nộp bài', msg, 'Nộp bài ngay');
      if (ok) {
        gradeSession(session);
        showToast('Đã nộp bài và chấm điểm thành công!', 'success');
        navigateTo('results');
      }
    };

    $('#btnSubmitExam', container).onclick = doSubmit;
    $('#btnSubmitExamSide', container).onclick = doSubmit;

    const exitBtn = $('#btnExitPractice', container);
    if (exitBtn) exitBtn.onclick = async () => {
      const ok = await confirmDialog('Thoát luyện tập?', 'Bài làm dở sẽ bị hủy và không lưu vào lịch sử.', 'Thoát', true);
      if (ok) {
        stopAudio();
        state.activePractice = null;
        saveState();
        renderPracticeView();
      }
    };
  }

  // --- Results & Review ---
  function renderResultsView() {
    const area = $('#latestResultArea');
    const historyBody = $('#historyTableBody');

    historyBody.innerHTML = state.history.length ? state.history.map((h) => `
      <tr>
        <td>${new Date(h.submittedAt).toLocaleString('vi-VN')}</td>
        <td><span class="badge">${esc(h.partLabel)}</span></td>
        <td>${h.summary.correct} / ${h.summary.total}</td>
        <td><strong>${h.summary.accuracy}%</strong></td>
        <td>${h.totalScore !== null ? `<strong>${h.totalScore}</strong>/990` : (h.listeningScore !== null ? `L: ${h.listeningScore}` : `R: ${h.readingScore}`)}</td>
        <td><button class="btn btn-sm btn-secondary" data-view-result="${esc(h.id)}">Xem chi tiết</button></td>
      </tr>
    `).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:24px;">Chưa có lịch sử làm bài. Hãy thử Practice Test hoặc Full TOEIC Test!</td></tr>';

    const record = state.history.find((h) => h.id === selectedResultId) || state.history[0];
    if (!record) {
      area.innerHTML = `<div class="card" style="text-align:center;padding:34px;"><h3>Chưa có kết quả nào</h3><p class="muted">Hãy hoàn thành một bài Practice Test hoặc Full TOEIC Test để xem phân tích chi tiết.</p><button class="btn btn-primary" data-goto="practice">Đi tới Practice Test</button></div>`;
      drawAllCharts();
      return;
    }

    // Weak part recommendation
    const partRows = Object.keys(record.partBreakdown).sort((a, b) => Number(a) - Number(b)).map((p) => {
      const b = record.partBreakdown[p];
      const acc = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
      return { part: Number(p), ...b, acc };
    });
    const weakest = [...partRows].sort((a, b) => a.acc - b.acc)[0];

    const reviewCards = record.mode === 'ets2022'
      ? (record.questionIds && record.questionIds.length ? record.questionIds.map(Number) : Array.from({ length: 200 }, (_, i) => i + 1)).map((qNum) => {
          const part = etsPartOf(qNum);
          const userAns = record.answers[qNum] || null;
          const key = (record.answerKeySnapshot && record.answerKeySnapshot[qNum]) || null;
          const status = !userAns ? 'blank' : (key ? (userAns === key ? 'correct' : 'wrong') : 'blank');
          const note = (state.etsNotes && state.etsNotes[`${record.etsTestNum}:${qNum}`]) || '';
          return `
            <div class="review-card is-${status}" data-review-status="${status}" style="padding:10px 14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div>
                <strong>Câu ${qNum}</strong>
                <span class="badge badge-outline" style="margin-left:6px;">Part ${part}</span>
                <span class="badge ${status === 'correct' ? 'badge-mastered' : status === 'wrong' ? 'badge-danger' : 'badge-learning'}" style="margin-left:6px;">
                  ${!key ? 'Chưa có key' : status === 'correct' ? 'Đúng' : status === 'wrong' ? 'Sai' : 'Bỏ trống'}
                </span>
                ${note ? `<div class="small muted" style="margin-top:4px;">📝 ${esc(note)}</div>` : ''}
              </div>
              <span class="small muted">Bạn chọn: <strong>${userAns || '—'}</strong> · Đáp án đúng: <strong class="text-success">${key || '—'}</strong></span>
            </div>`;
        }).join('')
      : record.questionIds.map((qId, i) => {
      const q = questionBank.questions.find((x) => x.id === qId);
      if (!q) return '';
      const userAns = record.answers[qId] || null;
      const key = questionBank.answerKeys[qId];
      const exp = questionBank.explanations[qId] || {};
      const status = !userAns ? 'blank' : (userAns === key ? 'correct' : 'wrong');
      const wrongList = exp.wrongReasons ? Object.entries(exp.wrongReasons).map(([k, v]) => `<li><strong>${k}:</strong> ${esc(v)}</li>`).join('') : '';

      return `
        <div class="review-card is-${status}" data-review-status="${status}">
          <div class="q-header" style="margin-bottom:8px;">
            <div>
              <strong>Câu ${i + 1} (Part ${q.part})</strong>
              <span class="badge ${status === 'correct' ? 'badge-mastered' : status === 'wrong' ? 'badge-danger' : 'badge-learning'}" style="margin-left:6px;">
                ${status === 'correct' ? 'Đúng' : status === 'wrong' ? 'Sai' : 'Chưa trả lời'}
              </span>
            </div>
            <span class="small muted">Bạn chọn: <strong>${userAns || '—'}</strong> · Đáp án đúng: <strong class="text-success">${key}</strong></span>
          </div>
          <p style="margin:0 0 8px;font-weight:600;">${esc(q.question)}</p>
          <div class="small muted" style="margin-bottom:6px;">
            ${q.options.map((o, oi) => `<span style="margin-right:12px;${LETTERS[oi] === key ? 'color:var(--success);font-weight:700;' : ''}">${LETTERS[oi]}. ${esc(o)}</span>`).join('')}
          </div>
          <div class="explain-box">
            <div><strong>Giải thích đáp án đúng (${key}):</strong> ${esc(exp.correctReason || '—')}</div>
            ${wrongList ? `<ul style="margin:6px 0 6px 18px;padding:0;">${wrongList}</ul>` : ''}
            ${exp.grammarVocabNote ? `<div class="text-primary"><strong>Ghi chú từ vựng / ngữ pháp:</strong> ${esc(exp.grammarVocabNote)}</div>` : ''}
          </div>
        </div>`;
    }).join('');

    area.innerHTML = `
      <div class="score-hero">
        <div class="score-total-box">
          <div class="small" style="opacity:0.9;">${esc(record.partLabel)}</div>
          <div class="big-score">${record.totalScore !== null ? record.totalScore : `${record.summary.accuracy}%`}</div>
          <div class="small" style="opacity:0.9;">${record.totalScore !== null ? 'Điểm ước lượng / 990 (bảng quy đổi đề mẫu)' : 'Tỷ lệ chính xác bài luyện tập'}</div>
        </div>
        <div class="score-sub-box">
          <span>Listening (5–495)</span>
          <strong>${record.listeningScore !== null ? record.listeningScore : '—'}</strong>
        </div>
        <div class="score-sub-box">
          <span>Reading (5–495)</span>
          <strong>${record.readingScore !== null ? record.readingScore : '—'}</strong>
        </div>
      </div>

      <div class="stats-grid" style="grid-template-columns:repeat(4,1fr);">
        <div class="stat-card"><div class="stat-label">Đúng</div><div class="stat-value text-success">${record.summary.correct}</div></div>
        <div class="stat-card"><div class="stat-label">Sai</div><div class="stat-value text-danger">${record.summary.wrong}</div></div>
        <div class="stat-card"><div class="stat-label">Chưa trả lời</div><div class="stat-value text-warning">${record.summary.blank}</div></div>
        <div class="stat-card"><div class="stat-label">Độ chính xác</div><div class="stat-value text-primary">${record.summary.accuracy}%</div></div>
      </div>

      <div class="card info-callout">
        <strong>Lưu ý thang điểm:</strong> Điểm Listening/Reading được ước lượng theo bảng quy đổi phi tuyến riêng của bộ đề mẫu (không phải kết quả chính thức của ETS).
        ${weakest ? `<br/><strong>Đề xuất cải thiện:</strong> Ưu tiên ôn tập lại <strong>${PART_INFO[weakest.part].name}</strong> (đạt ${weakest.acc}%).` : ''}
      </div>

      <div class="card">
        <div class="card-header"><h3>Phân tích theo từng Part</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Part</th><th>Đúng</th><th>Sai</th><th>Bỏ trống</th><th>Chính xác</th></tr></thead>
            <tbody>
              ${partRows.map((r) => `
                <tr>
                  <td><strong>${PART_INFO[r.part].name}</strong></td>
                  <td class="text-success">${r.correct}</td>
                  <td class="text-danger">${r.wrong}</td>
                  <td class="text-warning">${r.blank}</td>
                  <td><span class="badge ${r.acc >= 75 ? 'badge-mastered' : r.acc >= 50 ? 'badge-learning' : 'badge-danger'}">${r.acc}%</span></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Xem lại &amp; Giải thích đáp án</h3>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${record.mode === 'ets2022' ? `<button class="btn btn-sm btn-primary" data-ets-review="${esc(record.id)}">📄 Chữa bài kèm PDF &amp; Ghi chú</button>` : ''}
            ${record.mode === 'ets2022' && (record.summary.wrong + record.summary.blank) > 0 ? `<button class="btn btn-sm btn-danger-soft" data-ets-retry-mistakes="${record.etsTestNum}">🔁 Làm lại câu sai</button>` : ''}
            <button class="btn btn-sm btn-secondary" data-rev-filter="all">Tất cả</button>
            <button class="btn btn-sm btn-danger-soft" data-rev-filter="wrong">Chỉ câu sai</button>
            <button class="btn btn-sm btn-ghost" data-rev-filter="blank">Bỏ trống</button>
          </div>
        </div>
        <div id="reviewCardsWrap">${reviewCards}</div>
      </div>
    `;

    $$('[data-rev-filter]', area).forEach((btn) => {
      btn.onclick = () => {
        const f = btn.dataset.revFilter;
        $$('.review-card', area).forEach((card) => {
          card.classList.toggle('hidden', f !== 'all' && card.dataset.reviewStatus !== f);
        });
      };
    });

    drawAllCharts();
  }

  // --- Dashboard ---
  function renderDashboard() {
    const totalVocab = vocabList.length;
    let learned = 0, mastered = 0;
    vocabList.forEach((w) => {
      const p = getWordProg(w.id);
      if (p.status === 'learning' || p.status === 'mastered') learned += 1;
      if (p.status === 'mastered') mastered += 1;
    });

    const pct = totalVocab > 0 ? Math.round((mastered / totalVocab) * 100) : 0;
    $('#dashGoalPct').textContent = `${pct}%`;
    $('#statLearned').textContent = learned;
    $('#statTotalVocab').textContent = `/ ${totalVocab} từ vựng`;
    $('#statMastered').textContent = mastered;
    updateStreakUI();

    $('#statTests').textContent = state.history.length;
    const scored = state.history.filter((h) => h.totalScore !== null).map((h) => h.totalScore);
    if (scored.length) {
      $('#statBestScore').textContent = Math.max(...scored);
      $('#statAvgScore').textContent = Math.round(scored.reduce((a, b) => a + b, 0) / scored.length);
    } else {
      $('#statBestScore').textContent = '—';
      $('#statAvgScore').textContent = '—';
    }

    // Priority review words
    const due = vocabList.filter((w) => getWordProg(w.id).status !== 'mastered').slice(0, 6);
    $('#dashReviewWords').innerHTML = due.length ? due.map((w) => {
      const p = getWordProg(w.id);
      return `
        <tr>
          <td><strong>${esc(w.word)}</strong> <span class="small muted">${esc(w.ipa)}</span></td>
          <td>${esc(w.meaning)}</td>
          <td><span class="badge">${esc(w.topic)}</span></td>
          <td>${statusBadgeHTML(p.status)}</td>
          <td><button class="btn btn-sm btn-primary-soft" data-speak-word="${esc(w.id)}">🔊 Nghe</button></td>
        </tr>`;
    }).join('') : '<tr><td colspan="5" class="muted" style="text-align:center;">Tuyệt vời! Bạn đã thuộc toàn bộ từ vựng.</td></tr>';

    renderDailyPlan();
    renderGoalTracker();
    drawAllCharts();
  }

  function renderDailyPlan() {
    const wrap = $('#dashDailyPlan');
    const badge = $('#dailyPlanBadge');
    if (!wrap) return;
    const log = getTodayLog();
    const tasks = [
      {
        title: 'Ôn 10 thẻ Flashcards (SM-2)',
        cur: Math.min(10, log.flashcards || 0),
        target: 10,
        unit: 'thẻ',
        goto: 'flashcards',
        cta: 'Học ngay'
      },
      {
        title: 'Luyện 3 lượt TOEIC Booster / Ngữ pháp',
        cur: Math.min(3, log.booster || 0),
        target: 3,
        unit: 'lượt',
        goto: 'booster',
        cta: 'Vào Booster'
      },
      {
        title: isCloudApproved() ? 'Hoàn thành 1 bài Practice / Đề ETS' : 'Hoàn thành 1 bài Practice Test',
        cur: Math.min(1, log.exams || 0),
        target: 1,
        unit: 'bài',
        goto: isCloudApproved() ? 'ets2022' : 'practice',
        cta: 'Làm đề'
      }
    ];

    const doneCount = tasks.filter((t) => t.cur >= t.target).length;
    if (badge) {
      badge.textContent = `${doneCount} / ${tasks.length} hoàn thành`;
      badge.className = `badge ${doneCount === tasks.length ? 'badge-mastered' : doneCount > 0 ? 'badge-learning' : ''}`;
    }

    wrap.innerHTML = `<div class="daily-task-list">${tasks.map((t) => {
      const isDone = t.cur >= t.target;
      const pct = Math.round((t.cur / t.target) * 100);
      return `
        <div class="daily-task ${isDone ? 'done' : ''}">
          <div class="daily-task-left">
            <span class="daily-check">${isDone ? '✓' : '○'}</span>
            <div class="daily-task-info">
              <div class="daily-task-title">${esc(t.title)}</div>
              <div class="daily-task-sub">Tiến độ hôm nay: <strong>${t.cur}/${t.target}</strong> ${t.unit}</div>
              <div class="daily-mini-bar"><div class="daily-mini-fill" style="width:${pct}%;"></div></div>
            </div>
          </div>
          <button type="button" class="btn btn-sm ${isDone ? 'btn-ghost' : 'btn-primary-soft'}" data-goto="${t.goto}">
            ${isDone ? 'Ôn thêm' : t.cta}
          </button>
        </div>`;
    }).join('')}</div>`;
  }

  function renderGoalTracker() {
    const wrap = $('#dashGoalTracker');
    if (!wrap) return;
    const goal = state.goal || { targetScore: 750, examDate: '' };
    const target = Number(goal.targetScore) || 750;
    const scored = state.history.filter((h) => h.totalScore !== null);
    const best = scored.length ? Math.max(...scored.map((h) => h.totalScore)) : 0;
    const latest = scored.length ? scored[0].totalScore : null;
    const pct = Math.min(100, Math.round((best / target) * 100));
    const gap = Math.max(0, target - best);

    let countdownHtml = `<div class="goal-countdown-pill ready">Chưa đặt ngày thi</div>`;
    if (goal.examDate) {
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      const targetDate = new Date(goal.examDate + 'T00:00:00');
      const diffDays = Math.ceil((targetDate - now) / 86400000);
      if (diffDays > 0) {
        countdownHtml = `<div class="goal-countdown-pill">⏳ Còn <strong>${diffDays} ngày</strong><div class="small" style="font-weight:500;">${targetDate.toLocaleDateString('vi-VN')}</div></div>`;
      } else if (diffDays === 0) {
        countdownHtml = `<div class="goal-countdown-pill" style="background:var(--success-soft);color:var(--success);">🎯 Hôm nay thi! Chúc tự tin!</div>`;
      } else {
        countdownHtml = `<div class="goal-countdown-pill ready">Đã qua ngày thi (${Math.abs(diffDays)} ngày)</div>`;
      }
    }

    // Find weakest Part across all history
    const agg = {};
    for (let p = 1; p <= 7; p++) agg[p] = { c: 0, t: 0 };
    state.history.forEach((h) => {
      Object.entries(h.partBreakdown || {}).forEach(([p, b]) => {
        if (agg[p]) { agg[p].c += b.correct; agg[p].t += b.total; }
      });
    });
    const ranked = Object.entries(agg)
      .filter(([, v]) => v.t > 0)
      .map(([p, v]) => ({ part: Number(p), acc: Math.round((v.c / v.t) * 100), total: v.t }))
      .sort((a, b) => a.acc - b.acc);
    const weakTip = ranked.length
      ? `<strong>Ưu tiên tuần này:</strong> Cải thiện <strong>${PART_INFO[ranked[0].part].name}</strong> (độ chính xác tích lũy <strong>${ranked[0].acc}%</strong> qua ${ranked[0].total} câu).`
      : `<strong>Gợi ý khởi đầu:</strong> Hãy làm thử 1 bài <em>Practice Test</em> hoặc 1 đề <em>ETS 2022</em> để hệ thống phân tích Part yếu nhất giúp bạn.`;

    wrap.innerHTML = `
      <div class="goal-hero-row">
        <div>
          <div class="small muted">Điểm TOEIC mục tiêu</div>
          <div class="goal-score-big">${target} <span class="small muted" style="font-weight:600;">/ 990</span></div>
        </div>
        ${countdownHtml}
      </div>
      <div class="goal-progress-wrap">
        <div class="goal-progress-meta">
          <span>Cao nhất: <strong>${best || '—'}</strong>${latest !== null ? ` · Gần nhất: <strong>${latest}</strong>` : ''}</span>
          <span>${best >= target ? '🎉 Đã đạt mục tiêu!' : `Còn thiếu <strong>${gap} điểm</strong> (${pct}%)`}</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
      </div>
      <div class="goal-weak-tip">${weakTip}</div>
    `;
  }

  // --- Lightweight Offline Canvas Charts ---
  function setupCanvas(canvas) {
    if (!canvas) return null;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(260, rect.width || 480);
    const height = 220;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return { ctx, width, height };
  }

  function chartColors() {
    const dark = state.theme === 'dark';
    return {
      text: dark ? '#94a6c2' : '#5b6b82',
      grid: dark ? '#243554' : '#e2e8f0',
      line: dark ? '#60a5fa' : '#2563eb',
      fill: dark ? 'rgba(96,165,250,0.18)' : 'rgba(37,99,235,0.12)',
      bar: dark ? '#3b82f6' : '#2563eb',
      barOk: '#16a34a',
      barWarn: '#f59e0b'
    };
  }

  function drawScoreLineChart(canvasId) {
    const c = setupCanvas($(canvasId));
    if (!c) return;
    const { ctx, width, height } = c;
    const col = chartColors();
    const items = [...state.history].reverse().slice(-8);
    if (!items.length) {
      ctx.fillStyle = col.text;
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Chưa có dữ liệu thi để vẽ biểu đồ', width / 2, height / 2);
      return;
    }

    const useScore = items.some((x) => x.totalScore !== null);
    const values = items.map((x) => (x.totalScore !== null ? x.totalScore : Math.round(x.summary.accuracy * 9.9)));
    const maxY = 990;
    const pad = { l: 42, r: 20, t: 22, b: 34 };
    const cw = width - pad.l - pad.r;
    const ch = height - pad.t - pad.b;

    ctx.strokeStyle = col.grid;
    ctx.lineWidth = 1;
    ctx.font = '11px sans-serif';
    ctx.fillStyle = col.text;
    ctx.textAlign = 'right';
    [0, 330, 660, 990].forEach((v) => {
      const y = pad.t + ch - (v / maxY) * ch;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(width - pad.r, y); ctx.stroke();
      ctx.fillText(useScore ? String(v) : `${Math.round(v / 9.9)}%`, pad.l - 6, y + 4);
    });

    const pts = values.map((v, i) => ({
      x: pad.l + (values.length === 1 ? cw / 2 : (i / (values.length - 1)) * cw),
      y: pad.t + ch - (v / maxY) * ch,
      v
    }));

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pad.t + ch);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, pad.t + ch);
    ctx.closePath();
    ctx.fillStyle = col.fill;
    ctx.fill();

    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.strokeStyle = col.line;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = col.line;
      ctx.fill();
      ctx.fillStyle = col.text;
      ctx.fillText(`#${i + 1}`, p.x, height - 12);
    });
  }

  function drawPartBarChart(canvasId) {
    const c = setupCanvas($(canvasId));
    if (!c) return;
    const { ctx, width, height } = c;
    const col = chartColors();
    const agg = {};
    for (let p = 1; p <= 7; p++) agg[p] = { c: 0, t: 0 };
    state.history.forEach((h) => {
      Object.entries(h.partBreakdown || {}).forEach(([p, b]) => {
        agg[p].c += b.correct;
        agg[p].t += b.total;
      });
    });

    const hasData = Object.values(agg).some((v) => v.t > 0);
    if (!hasData) {
      ctx.fillStyle = col.text;
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Làm ít nhất 1 bài thi để xem độ chính xác từng Part', width / 2, height / 2);
      return;
    }

    const pad = { l: 38, r: 16, t: 22, b: 32 };
    const cw = width - pad.l - pad.r;
    const ch = height - pad.t - pad.b;

    ctx.strokeStyle = col.grid;
    ctx.font = '11px sans-serif';
    ctx.fillStyle = col.text;
    ctx.textAlign = 'right';
    [0, 50, 100].forEach((v) => {
      const y = pad.t + ch - (v / 100) * ch;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(width - pad.r, y); ctx.stroke();
      ctx.fillText(`${v}%`, pad.l - 6, y + 4);
    });

    const step = cw / 7;
    const bw = Math.min(34, step * 0.56);
    ctx.textAlign = 'center';
    for (let p = 1; p <= 7; p++) {
      const pct = agg[p].t > 0 ? Math.round((agg[p].c / agg[p].t) * 100) : 0;
      const x = pad.l + (p - 1) * step + (step - bw) / 2;
      const bh = (pct / 100) * ch;
      const y = pad.t + ch - bh;
      ctx.fillStyle = pct >= 75 ? col.barOk : pct >= 50 ? col.bar : col.barWarn;
      ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = col.text;
      ctx.fillText(`P${p}`, x + bw / 2, height - 10);
      if (agg[p].t > 0) ctx.fillText(`${pct}%`, x + bw / 2, y - 5);
    }
  }

  function drawAllCharts() {
    drawScoreLineChart('#dashScoreChart');
    drawPartBarChart('#dashPartChart');
    drawScoreLineChart('#resScoreChart');
    drawPartBarChart('#resPartChart');
  }

  // --- Settings ---
  function renderSettingsStatus() {
    $('#chkDarkMode').checked = state.theme === 'dark';
    $('#selSpeechRate').value = String(state.speechRate || 1.0);
    if ($('#selSpeechAccent')) $('#selSpeechAccent').value = state.speechAccent || 'en-US';
    $('#chkPracticeTranscript').checked = Boolean(state.practiceTranscript);
    syncAccentUI();

    const grid = $('#dataStatusGrid');
    grid.innerHTML = `
      <div class="info-tile"><span>Từ vựng đang tải</span><strong>${vocabList.length} từ</strong></div>
      <div class="info-tile"><span>Ngân hàng câu hỏi</span><strong>${questionBank.questions.length} câu</strong></div>
      <div class="info-tile"><span>Lịch sử bài thi</span><strong>${state.history.length} lần</strong></div>
      <div class="info-tile"><span>Nguồn đề hiện tại</span><strong>${state.customQuestions ? 'JSON đã Import' : 'Đề mẫu mặc định'}</strong></div>
    `;
    updateOfflineCacheUI();
  }

  // --- Service Worker & Offline Cache ---
  function isSwSupportedContext() {
    if (!('serviceWorker' in navigator)) return false;
    const proto = location.protocol;
    const host = location.hostname;
    return proto === 'https:' || host === 'localhost' || host === '127.0.0.1';
  }

  function registerServiceWorker() {
    if (!isSwSupportedContext()) return;
    navigator.serviceWorker.register('./sw.js').then(() => {
      updateOfflineCacheUI();
    }).catch(() => {});
  }

  async function updateOfflineCacheUI() {
    const statusEl = $('#swStatusText');
    const countEl = $('#swPdfCount');
    if (!statusEl || !countEl) return;

    if (!('serviceWorker' in navigator)) {
      statusEl.textContent = 'Trình duyệt hiện tại không hỗ trợ Service Worker Offline.';
      return;
    }
    if (!isSwSupportedContext()) {
      statusEl.textContent = 'Service Worker chỉ hoạt động trên HTTPS (như GitHub Pages) hoặc localhost. Khi đẩy lên GitHub Pages, chế độ Offline trên iPad sẽ tự kích hoạt.';
      return;
    }

    const reg = await navigator.serviceWorker.getRegistration();
    statusEl.textContent = reg
      ? '✅ Service Worker đang hoạt động — Giao diện, 488 Flashcards, đáp án và các đề PDF đã mở đều dùng được khi tắt Wi-Fi.'
      : 'Đang khởi tạo Service Worker Offline...';

    if ('caches' in window) {
      try {
        const cache = await caches.open('toeic-master-pdfs-v1');
        const keys = await cache.keys();
        const pdfCount = keys.filter((k) => k.url.toLowerCase().endsWith('.pdf')).length;
        countEl.textContent = `Đã lưu Offline: ${pdfCount} / 10 đề PDF`;
      } catch {
        countEl.textContent = 'Chưa có đề PDF nào lưu Offline.';
      }
    }
  }

  async function prefetchAllEtsPdfs() {
    if (!('caches' in window) || !isSwSupportedContext()) {
      showToast('Cần chạy trên HTTPS (GitHub Pages) hoặc localhost để lưu PDF Offline.', 'warning');
      return;
    }
    const btn = $('#btnPrefetchPdfs');
    const countEl = $('#swPdfCount');
    if (btn) btn.disabled = true;
    try {
      const cache = await caches.open('toeic-master-pdfs-v1');
      let ok = 0;
      for (let t = 1; t <= 10; t++) {
        const url = getEtsPdfPath(t);
        if (countEl) countEl.textContent = `Đang tải Offline đề ${t} / 10...`;
        const existing = await cache.match(url, { ignoreSearch: true });
        if (existing) { ok++; continue; }
        const resp = await fetch(url);
        if (resp.ok) {
          await cache.put(url, resp);
          ok++;
        }
      }
      showToast(`Đã lưu sẵn ${ok}/10 đề PDF để học Offline!`, 'success');
    } catch {
      showToast('Tải Offline bị gián đoạn (kiểm tra kết nối hoặc dung lượng bộ nhớ).', 'danger');
    } finally {
      if (btn) btn.disabled = false;
      updateOfflineCacheUI();
    }
  }

  async function clearOfflineCache() {
    if (!('caches' in window)) return;
    const ok = await confirmDialog('Xóa bộ nhớ đệm Offline?', 'Các đề PDF đã tải sẵn Offline sẽ bị xóa khỏi cache trình duyệt (tiến độ học & đáp án vẫn giữ nguyên).', 'Xóa cache', true);
    if (!ok) return;
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    showToast('Đã xóa cache Offline. Tải lại trang để cập nhật bản mới nhất.', 'success');
    updateOfflineCacheUI();
  }

  function exportAllData() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'TOEIC Master',
      state
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `toeic-master-backup-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Đã xuất file backup JSON!', 'success');
  }

  function importProgressJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming = parsed.state || parsed;
        if (typeof incoming !== 'object') throw new Error('bad format');
        state = { ...defaultState(), ...incoming };
        saveState();
        applyTheme(state.theme);
        syncVocabList();
        populateTopicFilters();
        rebuildFlashcardDeck(false);
        if (state.customQuestions) indexQuestionBank(state.customQuestions);
        renderAll();
        showToast('Import tiến độ thành công!', 'success');
      } catch {
        showToast('File JSON tiến độ không hợp lệ.', 'danger');
      }
    };
    reader.readAsText(file);
  }

  function importQuestionBankJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed.questions) || typeof parsed.answerKeys !== 'object') {
          throw new Error('Missing questions or answerKeys');
        }
        state.customQuestions = parsed;
        saveState();
        indexQuestionBank(parsed);
        renderAll();
        showToast(`Đã import ngân hàng ${parsed.questions.length} câu hỏi!`, 'success');
      } catch {
        showToast('JSON câu hỏi cần có mảng "questions" và object "answerKeys".', 'danger');
      }
    };
    reader.readAsText(file);
  }

  function renderAll() {
    renderDashboard();
    renderFlashcard();
    renderVocabTable();
    renderGrammarView();
    renderBoosterView();
    renderPracticeView();
    renderFullTestView();
    renderEtsView();
    renderResultsView();
    renderSettingsStatus();
  }

  // --- Grammar & TOEIC Rules ---
  function renderGrammarView() {
    const listEl = $('#grammarList');
    const detailEl = $('#grammarDetail');
    if (!listEl || !detailEl) return;

    const masteredSet = new Set(state.grammarMastered || []);
    $('#gramProgressText').textContent = `Đã nắm vững: ${masteredSet.size} / ${grammarList.length}`;

    const q = ($('#gramSearch')?.value || '').trim().toLowerCase();
    const filtered = grammarList.filter((g) => {
      if (gramCategory === 'tenses' && g.category !== 'tenses') return false;
      if (gramCategory === 'rules' && g.category !== 'rules') return false;
      if (gramCategory === 'deep_tips' && g.category !== 'deep_tips') return false;
      if (gramCategory === 'listening_tips' && g.category !== 'listening_tips') return false;
      if (gramCategory === 'unmastered' && masteredSet.has(g.id)) return false;
      if (q) {
        const tblTxt = (g.tables || []).map((tb) => `${tb.title || ''} ${(tb.headers || []).join(' ')} ${(tb.rows || []).map((r) => r.join(' ')).join(' ')}`).join(' ');
        const hay = `${g.title} ${g.formula} ${g.usage} ${(g.signals || []).join(' ')} ${g.toeicTip} ${tblTxt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = '<div class="muted small" style="padding:14px;text-align:center;">Không có chủ đề khớp bộ lọc.</div>';
      detailEl.innerHTML = '<div class="card" style="text-align:center;padding:30px;"><p class="muted">Hãy đổi từ khóa hoặc chọn danh mục khác.</p></div>';
      return;
    }

    if (!selectedGramId || !filtered.some((g) => g.id === selectedGramId)) {
      selectedGramId = filtered[0].id;
    }

    listEl.innerHTML = filtered.map((g) => {
      const done = masteredSet.has(g.id);
      return `
        <button class="gram-nav-btn ${g.id === selectedGramId ? 'active' : ''}" data-gram-select="${esc(g.id)}">
          <div class="gram-nav-meta">
            <span>${esc(g.tag)}</span>
            <span>${done ? '✅ Đã thuộc' : '○ Chưa thuộc'}</span>
          </div>
          <strong>${esc(g.title)}</strong>
        </button>`;
    }).join('');

    const item = filtered.find((g) => g.id === selectedGramId) || filtered[0];
    const isDone = masteredSet.has(item.id);

    const quizHtml = (item.quiz || []).map((qz, qi) => {
      const key = `${item.id}_${qi}`;
      const picked = gramQuizState[key] || null;
      return `
        <div class="gram-quiz-box">
          <div class="small muted" style="font-weight:700;margin-bottom:6px;">Câu luyện nhanh ${qi + 1}</div>
          <p style="margin:0 0 10px;font-weight:600;">${esc(qz.q)}</p>
          <div class="options-list">
            ${qz.options.map((opt, oi) => {
              const letter = LETTERS[oi];
              let cls = 'option-item';
              if (picked) {
                if (letter === qz.answer) cls += ' correct';
                else if (letter === picked) cls += ' wrong';
              }
              return `
                <button class="${cls}" data-gram-quiz="${esc(key)}:${letter}" ${picked ? 'disabled' : ''}>
                  <span class="opt-letter">${letter}</span>
                  <span>${esc(opt)}</span>
                </button>`;
            }).join('')}
          </div>
          ${picked ? `
            <div class="explain-box">
              <strong class="${picked === qz.answer ? 'text-success' : 'text-danger'}">
                ${picked === qz.answer ? '✓ Chính xác!' : `✕ Chưa đúng (Đáp án: ${qz.answer})`}
              </strong> — ${esc(qz.explain)}
            </div>` : ''}
        </div>`;
    }).join('');

    detailEl.innerHTML = `
      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;">
          <div>
            <span class="badge">${esc(item.tag)}</span>
            <span class="badge badge-outline" style="margin-left:6px;">${esc(item.level)}</span>
            <h2 style="margin:8px 0 0;font-size:1.3rem;">${esc(item.title)}</h2>
          </div>
          <button class="btn btn-sm ${isDone ? 'srs-easy' : 'btn-primary'}" id="btnGramMaster">
            ${isDone ? '✓ Đã nắm vững' : 'Đánh dấu đã nắm vững'}
          </button>
        </div>

        <div class="gram-formula">${esc(item.formula)}</div>

        <p style="margin:0 0 12px;"><strong>Cách dùng:</strong> ${esc(item.usage)}</p>

        <div class="small muted"><strong>Dấu hiệu nhận biết / Công thức tủ:</strong></div>
        <div class="gram-chips">
          ${(item.signals || []).map((s) => `<span class="gram-chip">${esc(s)}</span>`).join('')}
        </div>

        <div class="gram-tip-box">
          <strong>💡 Mẹo ăn điểm nhanh TOEIC:</strong> ${esc(item.toeicTip)}
        </div>

        <div class="gram-mistake-box">
          <strong>⚠️ Lỗi sai hay gặp:</strong> ${esc(item.commonMistake)}
        </div>

        ${(item.tables && item.tables.length) ? `
          <div class="gram-tables-block">
            ${item.tables.map((tb) => `
              <div class="gram-table-card">
                ${tb.title ? `<div class="gram-table-title">📋 ${esc(tb.title)}</div>` : ''}
                <div class="gram-table-wrap">
                  <table class="gram-table">
                    ${tb.headers && tb.headers.length ? `<thead><tr>${tb.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>` : ''}
                    <tbody>
                      ${(tb.rows || []).map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div style="margin-top:14px;">
          <strong>Ví dụ chuẩn ngữ cảnh TOEIC:</strong>
          ${(item.examples || []).map((ex, ei) => `
            <div class="q-shared-box" style="margin-top:8px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div style="font-weight:600;">${esc(ex.en)}</div>
                <div class="small muted">${esc(ex.vi)}</div>
              </div>
              <button class="btn btn-sm btn-primary-soft" data-gram-speak="${ei}" title="Nghe ví dụ">🔊</button>
            </div>`).join('')}
        </div>

        ${quizHtml ? `<div style="margin-top:18px;"><strong>Bài tập áp dụng ngay:</strong>${quizHtml}</div>` : ''}
      </div>
    `;

    $$('[data-gram-select]', listEl).forEach((b) => {
      b.onclick = () => { selectedGramId = b.dataset.gramSelect; renderGrammarView(); };
    });

    const masterBtn = $('#btnGramMaster', detailEl);
    if (masterBtn) {
      masterBtn.onclick = () => {
        if (!Array.isArray(state.grammarMastered)) state.grammarMastered = [];
        const idx = state.grammarMastered.indexOf(item.id);
        if (idx >= 0) state.grammarMastered.splice(idx, 1);
        else { state.grammarMastered.push(item.id); touchStreak(); }
        saveState();
        renderGrammarView();
      };
    }

    $$('[data-gram-speak]', detailEl).forEach((b) => {
      b.onclick = () => {
        const ex = item.examples[Number(b.dataset.gramSpeak)];
        if (ex) playAudio('', ex.en);
      };
    });

    $$('[data-gram-quiz]', detailEl).forEach((b) => {
      b.onclick = () => {
        const [k, letter] = b.dataset.gramQuiz.split(':');
        gramQuizState[k] = letter;
        logDaily('booster', 1);
        saveState();
        touchStreak();
        renderGrammarView();
      };
    });
  }

  // --- TOEIC Booster (1: Paraphrase, 2: Traps Part 1-2, 3: Dictation, 4: Collocations) ---
  function shuffleArr(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function speakWithRate(text, rate, opts = {}) {
    stopAudio();
    return speakText(text, { ...opts, rate: Number(rate) || 1.0 });
  }

  function ensureBoosterStats() {
    if (!state.boosterStats) {
      state.boosterStats = { paraphraseRounds: 0, minimalCorrect: 0, dictationDone: [], collocationCorrect: 0, wordFamilyCorrect: 0, wordFamilyBestCombo: 0 };
    }
    if (!Array.isArray(state.boosterStats.dictationDone)) state.boosterStats.dictationDone = [];
    if (typeof state.boosterStats.wordFamilyCorrect !== 'number') state.boosterStats.wordFamilyCorrect = 0;
    if (typeof state.boosterStats.wordFamilyBestCombo !== 'number') state.boosterStats.wordFamilyBestCombo = 0;
    return state.boosterStats;
  }

  function clearWfTimer() {
    if (wfTimerHandle) { clearInterval(wfTimerHandle); wfTimerHandle = null; }
  }

  function initWordFamilyQuestion(advance = false) {
    clearWfTimer();
    const list = boosterData.wordFamilies || [];
    if (!list.length) return;
    if (!wfOrder.length || wfOrder.length !== list.length) {
      wfOrder = shuffleArr(list.map((_, idx) => idx));
      wfPos = 0;
    } else if (advance) {
      wfPos += 1;
      if (wfPos >= wfOrder.length) {
        wfOrder = shuffleArr(list.map((_, idx) => idx));
        wfPos = 0;
      }
    }
    wfPicked = null;
    wfTimeLeft = 12;
    const cur = list[wfOrder[wfPos]];
    wfOptions = shuffleArr([...(cur.options || [])]);
  }

  function startWfTimer(container) {
    clearWfTimer();
    if (!wfTimerEnabled || wfPicked !== null) return;
    wfTimerHandle = setInterval(() => {
      if (activeView !== 'booster' || boosterTab !== 'wordfamily' || wfPicked !== null) {
        clearWfTimer();
        return;
      }
      wfTimeLeft = Math.max(0, +(wfTimeLeft - 0.2).toFixed(1));
      const bar = $('#wfTimerFill', container);
      const lbl = $('#wfTimerLabel', container);
      if (bar) {
        bar.style.width = `${Math.round((wfTimeLeft / 12) * 100)}%`;
        bar.classList.toggle('is-warn', wfTimeLeft <= 5 && wfTimeLeft > 2.5);
        bar.classList.toggle('is-danger', wfTimeLeft <= 2.5);
      }
      if (lbl) lbl.textContent = `${Math.ceil(wfTimeLeft)}s`;
      if (wfTimeLeft <= 0) {
        clearWfTimer();
        wfPicked = '__TIMEOUT__';
        wfCombo = 0;
        renderBoosterView();
      }
    }, 200);
  }

  function initParaphraseMatch() {
    const pool = shuffleArr(boosterData.paraphrases || []).slice(0, 6);
    ppMatchState = {
      left: shuffleArr(pool.map((p) => ({ id: p.id, text: p.source }))),
      right: shuffleArr(pool.map((p) => ({ id: p.id, text: p.target }))),
      selectedLeft: null,
      matchedIds: [],
      mistakes: 0
    };
  }

  function initMinimalPairQuestion() {
    const list = boosterData.minimalPairs || [];
    if (!list.length) { mpQuiz = null; return; }
    const item = list[Math.floor(Math.random() * list.length)];
    const targetSide = Math.random() < 0.5 ? 'a' : 'b';
    mpQuiz = { item, targetSide, picked: null };
  }

  function initCollocationQuestion(idx) {
    const list = boosterData.collocations || [];
    if (!list.length) return;
    collQuizIdx = ((idx % list.length) + list.length) % list.length;
    collQuizPicked = null;
    const item = list[collQuizIdx];
    collQuizOptions = shuffleArr([item.missing, ...(item.distractors || [])]);
  }

  function renderBoosterView() {
    const container = $('#boosterContent');
    if (!container) return;
    clearWfTimer();
    $$('[data-booster-tab]').forEach((b) => {
      b.classList.toggle('btn-primary', b.dataset.boosterTab === boosterTab);
      b.classList.toggle('btn-secondary', b.dataset.boosterTab !== boosterTab);
    });

    if (boosterTab === 'paraphrase') renderBoosterParaphrase(container);
    else if (boosterTab === 'traps') renderBoosterTraps(container);
    else if (boosterTab === 'dictation') renderBoosterDictation(container);
    else if (boosterTab === 'collocations') renderBoosterCollocations(container);
    else if (boosterTab === 'wordfamily') renderBoosterWordFamily(container);
  }

  function renderBoosterParaphrase(container) {
    const stats = ensureBoosterStats();
    if (!ppMatchState && (boosterData.paraphrases || []).length) initParaphraseMatch();
    const list = (boosterData.paraphrases || []).filter((p) => {
      if (!ppSearchText) return true;
      return `${p.source} ${p.target} ${p.meaning}`.toLowerCase().includes(ppSearchText.toLowerCase());
    });
    const doneRound = ppMatchState && ppMatchState.matchedIds.length === ppMatchState.left.length && ppMatchState.left.length > 0;

    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;">
          <div>
            <h3>Game Ghép Cặp Paraphrase (Part 3, 4 &amp; 7)</h3>
            <span class="small muted">Chọn 1 cụm bên trái rồi ghép với cụm đồng nghĩa bên phải · Hoàn thành: <strong>${stats.paraphraseRounds}</strong> lượt</span>
          </div>
          <button class="btn btn-sm btn-primary-soft" id="btnPpNewRound">🔀 Đổi bộ 6 cặp mới</button>
        </div>
        ${ppMatchState ? `
          <div class="small muted">Đã ghép: <strong>${ppMatchState.matchedIds.length}/${ppMatchState.left.length}</strong> · Nhầm: <strong>${ppMatchState.mistakes}</strong> ${doneRound ? '<span class="badge badge-mastered" style="margin-left:8px;">🎉 Xuất sắc! Hoàn thành lượt</span>' : ''}</div>
          <div class="match-grid">
            <div class="match-col">
              ${ppMatchState.left.map((it) => {
                const isM = ppMatchState.matchedIds.includes(it.id);
                const isSel = ppMatchState.selectedLeft === it.id;
                return `<button class="match-btn ${isM ? 'matched' : isSel ? 'selected' : ''}" data-pp-left="${esc(it.id)}" ${isM ? 'disabled' : ''}>${esc(it.text)}</button>`;
              }).join('')}
            </div>
            <div class="match-col">
              ${ppMatchState.right.map((it) => {
                const isM = ppMatchState.matchedIds.includes(it.id);
                return `<button class="match-btn ${isM ? 'matched' : ''}" data-pp-right="${esc(it.id)}" ${isM ? 'disabled' : ''}>${esc(it.text)}</button>`;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;">
          <h3>Kho Paraphrase "Tủ" (${list.length} cặp)</h3>
          <input type="search" id="inpPpSearch" class="input" value="${esc(ppSearchText)}" placeholder="Tìm cụm từ hoặc nghĩa..." style="max-width:260px;" />
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Trong bài nghe / đọc</th><th>Đáp án hay Paraphrase thành</th><th>Nghĩa</th><th>Part</th><th>🔊</th></tr></thead>
            <tbody>
              ${list.map((p) => `
                <tr>
                  <td><strong>${esc(p.source)}</strong></td>
                  <td class="text-primary"><strong>${esc(p.target)}</strong></td>
                  <td>${esc(p.meaning)}</td>
                  <td><span class="badge badge-outline">${esc(p.part)}</span></td>
                  <td><button class="btn btn-sm btn-primary-soft" data-pp-speak="${esc(p.source + '. ' + p.target)}">🔊</button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $('#btnPpNewRound', container).onclick = () => { initParaphraseMatch(); renderBoosterView(); };
    $('#inpPpSearch', container).oninput = (e) => { ppSearchText = e.target.value; renderBoosterView(); };
    $$('[data-pp-speak]', container).forEach((b) => { b.onclick = () => playAudio('', b.dataset.ppSpeak); });
    $$('[data-pp-left]', container).forEach((b) => {
      b.onclick = () => { ppMatchState.selectedLeft = b.dataset.ppLeft; renderBoosterView(); };
    });
    $$('[data-pp-right]', container).forEach((b) => {
      b.onclick = () => {
        if (!ppMatchState.selectedLeft) { showToast('Hãy chọn 1 cụm ở cột bên trái trước.', 'warning'); return; }
        if (ppMatchState.selectedLeft === b.dataset.ppRight) {
          ppMatchState.matchedIds.push(b.dataset.ppRight);
          ppMatchState.selectedLeft = null;
          if (ppMatchState.matchedIds.length === ppMatchState.left.length) {
            stats.paraphraseRounds += 1;
            logDaily('booster', 1);
            saveState();
            touchStreak();
            showToast('🎉 Hoàn thành bộ ghép cặp Paraphrase!', 'success');
          }
          renderBoosterView();
        } else {
          ppMatchState.mistakes += 1;
          b.classList.add('shake');
          showToast('Chưa khớp! Thử cặp khác nhé.', 'danger');
          setTimeout(() => renderBoosterView(), 320);
        }
      };
    });
  }

  function renderBoosterTraps(container) {
    const stats = ensureBoosterStats();
    if (!mpQuiz && (boosterData.minimalPairs || []).length) initMinimalPairQuestion();
    const q = mpQuiz;
    const picked = q ? q.picked : null;

    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;">
          <div>
            <h3>Luyện nghe phân biệt cặp từ dễ nhầm (Minimal Pairs — Part 1 &amp; 2)</h3>
            <span class="small muted">Số câu nghe đúng tích lũy: <strong>${stats.minimalCorrect}</strong></span>
          </div>
          <button class="btn btn-sm btn-primary-soft" id="btnMpNext">Câu khác →</button>
        </div>
        ${q ? `
          <div class="pair-quiz-card">
            <div style="display:flex;justify-content:center;align-items:center;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-primary" id="btnMpPlayWord">🔊 Nghe từ mục tiêu</button>
              <button class="btn btn-secondary" id="btnMpPlaySent">🔊 Nghe trong câu</button>
              ${buildAccentSelectHtml()}
              <span class="badge accent-live-badge" data-accent-live="1"></span>
            </div>
            <div class="pair-choices">
              ${['a', 'b'].map((side) => {
                const word = q.item[side];
                const ipa = side === 'a' ? q.item.ipaA : q.item.ipaB;
                const vi = side === 'a' ? q.item.viA : q.item.viB;
                let cls = 'pair-choice-btn';
                if (picked) {
                  if (side === q.targetSide) cls += ' correct';
                  else if (side === picked) cls += ' wrong';
                }
                return `
                  <button class="${cls}" data-mp-pick="${side}" ${picked ? 'disabled' : ''}>
                    <strong style="font-size:1.25rem;">${esc(word)}</strong>
                    <span class="small muted">${esc(ipa)}</span>
                    ${picked ? `<span class="small">${esc(vi)}</span>` : ''}
                  </button>`;
              }).join('')}
            </div>
            ${picked ? `
              <div class="explain-box" style="max-width:520px;margin:14px auto 0;text-align:left;">
                <strong class="${picked === q.targetSide ? 'text-success' : 'text-danger'}">
                  ${picked === q.targetSide ? '✓ Chính xác!' : `✕ Đáp án là "${q.item[q.targetSide]}"`}
                </strong>
                <div class="small" style="margin-top:6px;">• <strong>${esc(q.item.a)}</strong> (${esc(q.item.viA)}): ${esc(q.item.sentenceA)}<div class="small muted">${esc(q.item.exampleViA)}</div></div>
                <div class="small">• <strong>${esc(q.item.b)}</strong> (${esc(q.item.viB)}): ${esc(q.item.sentenceB)}<div class="small muted">${esc(q.item.exampleViB)}</div></div>
              </div>` : ''}
          </div>
        ` : ''}
      </div>

      <div class="card">
        <div class="card-header">
          <h3>${(boosterData.indirectPart2 || []).length} Mẫu Câu Trả Lời Gián Tiếp kinh điển (Part 2)</h3>
          <span class="small muted">Đáp án hay đúng dù không trả lời thẳng câu hỏi</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Câu hỏi Part 2</th><th>Đáp án gián tiếp (Đúng)</th><th>Bẫy thường gặp (Sai)</th><th>Mẹo nhận diện</th></tr></thead>
            <tbody>
              ${(boosterData.indirectPart2 || []).map((it) => `
                <tr>
                  <td>
                    <strong>${esc(it.q)}</strong>
                    <div class="small muted">${esc(it.qVi)}</div>
                    <button class="btn btn-sm btn-ghost" data-ind-speak="${esc(it.q + ' ... ' + it.correct)}" style="padding:2px 6px;">🔊</button>
                  </td>
                  <td class="text-success"><strong>${esc(it.correct)}</strong><div class="small muted">${esc(it.exampleVi)}</div></td>
                  <td class="text-danger small">${esc(it.trap)}</td>
                  <td class="small muted">${esc(it.note)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $('#btnMpNext', container).onclick = () => { initMinimalPairQuestion(); renderBoosterView(); };
    $$('[data-accent-select]', container).forEach((s) => {
      s.onchange = (e) => setSpeechAccent(e.target.value, { toast: true });
    });
    syncAccentUI();
    if (q) {
      $('#btnMpPlayWord', container).onclick = () => speakWithRate(q.item[q.targetSide], 0.9);
      $('#btnMpPlaySent', container).onclick = () => speakWithRate(q.targetSide === 'a' ? q.item.sentenceA : q.item.sentenceB, 0.95);
      $$('[data-mp-pick]', container).forEach((b) => {
        b.onclick = () => {
          q.picked = b.dataset.mpPick;
          if (q.picked === q.targetSide) {
            stats.minimalCorrect += 1;
            logDaily('booster', 1);
            saveState();
            touchStreak();
          }
          renderBoosterView();
        };
      });
    }
    $$('[data-ind-speak]', container).forEach((b) => { b.onclick = () => playAudio('', b.dataset.indSpeak); });
  }

  function renderBoosterDictation(container) {
    const stats = ensureBoosterStats();
    const list = boosterData.dictations || [];
    if (!list.length) { container.innerHTML = '<div class="card">Chưa có dữ liệu Dictation.</div>'; return; }
    dictIdx = ((dictIdx % list.length) + list.length) % list.length;
    const item = list[dictIdx];
    const isDone = stats.dictationDone.includes(item.id);

    let blankHtml = '';
    if (dictMode === 'blanks') {
      const tokens = item.sentence.split(/(\s+)/);
      const lowerBlanks = item.blanks.map((w) => w.toLowerCase());
      let bIdx = 0;
      blankHtml = tokens.map((tok) => {
        const clean = tok.replace(/[^a-zA-Z0-9'-]/g, '');
        if (clean && lowerBlanks.includes(clean.toLowerCase())) {
          const k = bIdx++;
          const val = dictBlankVals[k] || '';
          const punct = tok.slice(clean.length);
          let cls = 'dict-blank';
          if (dictChecked) {
            cls += val.trim().toLowerCase() === clean.toLowerCase() ? ' ok' : ' bad';
          }
          return `<input type="text" class="${cls}" data-dict-blank="${k}" data-expected="${esc(clean)}" value="${esc(val)}" placeholder="___" autocomplete="off" />${esc(punct)}`;
        }
        return esc(tok);
      }).join('');
    }

    let diffHtml = '';
    if (dictChecked && dictMode === 'full') {
      const expectedWords = item.sentence.replace(/[.,!?]/g, '').split(/\s+/);
      const userWords = dictFullText.trim().replace(/[.,!?]/g, '').split(/\s+/).filter(Boolean);
      diffHtml = `<div class="explain-box" style="margin-top:10px;">
        <div><strong>So sánh từng từ:</strong></div>
        <div style="margin-top:6px;line-height:1.8;">
          ${expectedWords.map((ew, i) => {
            const uw = userWords[i] || '';
            if (uw.toLowerCase() === ew.toLowerCase()) return `<span class="word-diff-ok">${esc(ew)}</span>`;
            return `<span class="word-diff-bad">${esc(uw || '(thiếu)')}</span> <span class="text-primary">(${esc(ew)})</span>`;
          }).join(' ')}
        </div>
        <div class="small muted" style="margin-top:6px;">${esc(item.exampleVi)}</div>
      </div>`;
    }

    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;">
          <div>
            <h3>Luyện Nghe – Chép Chính Tả (Dictation)</h3>
            <span class="small muted">Câu ${dictIdx + 1}/${list.length} · Chủ đề: <strong>${esc(item.topic)}</strong> · Đã hoàn thành: <strong>${stats.dictationDone.length}/${list.length}</strong></span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm ${dictMode === 'blanks' ? 'btn-primary' : 'btn-secondary'}" data-dict-mode="blanks">Điền từ khuyết</button>
            <button class="btn btn-sm ${dictMode === 'full' ? 'btn-primary' : 'btn-secondary'}" data-dict-mode="full">Chép cả câu</button>
          </div>
        </div>

        <div class="audio-bar">
          <button class="btn btn-primary btn-sm" id="btnDictPlay">🔊 Nghe câu</button>
          <select id="selDictRate" class="select select-sm" aria-label="Tốc độ đọc">
            <option value="0.8" ${dictRate === 0.8 ? 'selected' : ''}>0.8x (Chậm)</option>
            <option value="0.95" ${dictRate === 0.95 ? 'selected' : ''}>0.95x (Vừa)</option>
            <option value="1.1" ${dictRate === 1.1 ? 'selected' : ''}>1.1x (Nhanh)</option>
          </select>
          ${buildAccentSelectHtml()}
          <span class="badge accent-live-badge" data-accent-live="1"></span>
          <button class="btn btn-ghost btn-sm" id="btnDictHint">Xem nghĩa gợi ý</button>
          ${isDone ? '<span class="badge badge-mastered" style="margin-left:auto;">✓ Đã hoàn thành</span>' : ''}
        </div>
        <div class="small muted hidden" id="dictHintBox" style="margin-bottom:8px;">💡 Nghĩa tiếng Việt: <em>${esc(item.vi)}</em></div>

        ${dictMode === 'blanks'
          ? `<div class="dictation-box">${blankHtml}</div>`
          : `<textarea id="inpDictFull" class="input" rows="3" style="width:100%;margin:10px 0;" placeholder="Nghe và gõ lại nguyên câu tiếng Anh...">${esc(dictFullText)}</textarea>`}

        ${dictChecked && dictMode === 'blanks' ? `<div class="explain-box"><strong>Câu gốc đầy đủ:</strong> ${esc(item.sentence)}<div class="small muted" style="margin-top:4px;">${esc(item.exampleVi)}</div></div>` : ''}
        ${diffHtml}

        <div class="q-footer">
          <button class="btn btn-secondary" id="btnDictPrev">← Câu trước</button>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-primary" id="btnDictCheck">Kiểm tra đáp án</button>
            <button class="btn btn-secondary" id="btnDictReset">Làm lại</button>
          </div>
          <button class="btn btn-secondary" id="btnDictNext">Câu tiếp →</button>
        </div>
      </div>
    `;

    $('#btnDictPlay', container).onclick = () => speakWithRate(item.sentence, dictRate);
    $('#selDictRate', container).onchange = (e) => { dictRate = Number(e.target.value); };
    $$('[data-accent-select]', container).forEach((s) => {
      s.onchange = (e) => setSpeechAccent(e.target.value, { toast: true });
    });
    syncAccentUI();
    $('#btnDictHint', container).onclick = () => $('#dictHintBox', container).classList.toggle('hidden');

    $$('[data-dict-mode]', container).forEach((b) => {
      b.onclick = () => { dictMode = b.dataset.dictMode; dictChecked = false; renderBoosterView(); };
    });

    $$('[data-dict-blank]', container).forEach((inp) => {
      inp.oninput = () => { dictBlankVals[inp.dataset.dictBlank] = inp.value; };
    });
    const fullInp = $('#inpDictFull', container);
    if (fullInp) fullInp.oninput = (e) => { dictFullText = e.target.value; };

    $('#btnDictCheck', container).onclick = () => {
      dictChecked = true;
      let allOk = false;
      if (dictMode === 'blanks') {
        const inputs = $$('[data-dict-blank]', container);
        allOk = inputs.length > 0 && inputs.every((el) => (dictBlankVals[el.dataset.dictBlank] || '').trim().toLowerCase() === el.dataset.expected.toLowerCase());
      } else {
        const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\s']/g, '').replace(/\s+/g, ' ').trim();
        allOk = norm(dictFullText) === norm(item.sentence);
      }
      if (allOk) {
        if (!stats.dictationDone.includes(item.id)) stats.dictationDone.push(item.id);
        logDaily('booster', 1);
        saveState();
        touchStreak();
        showToast('✓ Chính xác 100%! Rất tốt!', 'success');
      } else {
        showToast('Có chỗ chưa khớp — xem đối chiếu màu đỏ/xanh bên dưới.', 'warning');
      }
      renderBoosterView();
    };

    $('#btnDictReset', container).onclick = () => { dictChecked = false; dictBlankVals = {}; dictFullText = ''; renderBoosterView(); };
    $('#btnDictPrev', container).onclick = () => { dictIdx -= 1; dictChecked = false; dictBlankVals = {}; dictFullText = ''; renderBoosterView(); };
    $('#btnDictNext', container).onclick = () => { dictIdx += 1; dictChecked = false; dictBlankVals = {}; dictFullText = ''; renderBoosterView(); };
  }

  function renderBoosterCollocations(container) {
    const stats = ensureBoosterStats();
    const list = boosterData.collocations || [];
    if (!collQuizOptions.length && list.length) initCollocationQuestion(0);
    const cur = list[collQuizIdx];
    const filtered = list.filter((c) => {
      if (!collSearchText) return true;
      return `${c.phrase} ${c.meaning} ${c.topic} ${c.blankSentence}`.toLowerCase().includes(collSearchText.toLowerCase());
    });

    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;">
          <div>
            <h3>Luyện điền nhanh Collocations &amp; Phrasal Verbs (Part 5–6)</h3>
            <span class="small muted">Câu ${collQuizIdx + 1}/${list.length} · Số câu làm đúng tích lũy: <strong>${stats.collocationCorrect}</strong></span>
          </div>
          <button class="btn btn-sm btn-primary-soft" id="btnCollNext">Câu tiếp →</button>
        </div>
        ${cur ? `
          <div class="gram-quiz-box" style="margin-top:0;">
            <span class="badge">${esc(cur.topic)}</span>
            <p style="font-size:1.05rem;font-weight:700;margin:10px 0 12px;">${esc(cur.blankSentence)}</p>
            <div class="options-list">
              ${collQuizOptions.map((opt, oi) => {
                let cls = 'option-item';
                if (collQuizPicked) {
                  if (opt === cur.missing) cls += ' correct';
                  else if (opt === collQuizPicked) cls += ' wrong';
                }
                return `
                  <button class="${cls}" data-coll-pick="${esc(opt)}" ${collQuizPicked ? 'disabled' : ''}>
                    <span class="opt-letter">${LETTERS[oi]}</span>
                    <span>${esc(opt)}</span>
                  </button>`;
              }).join('')}
            </div>
            ${collQuizPicked ? `
              <div class="explain-box">
                <strong class="${collQuizPicked === cur.missing ? 'text-success' : 'text-danger'}">
                  ${collQuizPicked === cur.missing ? '✓ Chính xác!' : `✕ Đáp án đúng là "${cur.missing}"`}
                </strong> — Cụm cố định: <strong>${esc(cur.phrase)}</strong> (${esc(cur.meaning)}).
              </div>` : ''}
          </div>
        ` : ''}
      </div>

      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;">
          <h3>Bảng tra cứu Cụm từ cố định tủ TOEIC (${filtered.length} cụm)</h3>
          <input type="search" id="inpCollSearch" class="input" value="${esc(collSearchText)}" placeholder="Tìm cụm từ hoặc chủ đề..." style="max-width:260px;" />
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Cụm từ cố định</th><th>Nghĩa tiếng Việt</th><th>Chủ đề</th><th>Ví dụ</th><th>🔊</th></tr></thead>
            <tbody>
              ${filtered.map((c) => {
                const fullSent = c.blankSentence.replace('______', c.missing);
                return `
                  <tr>
                    <td><strong class="text-primary">${esc(c.phrase)}</strong></td>
                    <td>${esc(c.meaning)}</td>
                    <td><span class="badge badge-outline">${esc(c.topic)}</span></td>
                    <td class="small">${esc(fullSent)}<div class="small muted">${esc(c.exampleVi)}</div></td>
                    <td><button class="btn btn-sm btn-primary-soft" data-coll-speak="${esc(fullSent)}">🔊</button></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $('#btnCollNext', container).onclick = () => { initCollocationQuestion(collQuizIdx + 1); renderBoosterView(); };
    $('#inpCollSearch', container).oninput = (e) => { collSearchText = e.target.value; renderBoosterView(); };
    $$('[data-coll-speak]', container).forEach((b) => { b.onclick = () => playAudio('', b.dataset.collSpeak); });
    $$('[data-coll-pick]', container).forEach((b) => {
      b.onclick = () => {
        collQuizPicked = b.dataset.collPick;
        if (collQuizPicked === cur.missing) {
          stats.collocationCorrect += 1;
          logDaily('booster', 1);
          saveState();
          touchStreak();
        }
        renderBoosterView();
      };
    });
  }

  function renderBoosterWordFamily(container) {
    const stats = ensureBoosterStats();
    const list = boosterData.wordFamilies || [];
    if (!list.length) {
      container.innerHTML = '<div class="card">Chưa có dữ liệu Word Family Sprint.</div>';
      return;
    }
    if (!wfOrder.length || !wfOptions.length) initWordFamilyQuestion(false);
    const cur = list[wfOrder[wfPos]];
    const answered = wfPicked !== null;
    const isCorrect = wfPicked === cur.answer;
    const isTimeout = wfPicked === '__TIMEOUT__';
    const filledSentence = cur.sentence.replace('______', cur.answer);

    container.innerHTML = `
      <div class="card wf-sprint-card">
        <div class="card-header" style="flex-wrap:wrap;gap:8px;">
          <div>
            <h3>⚡ Word Family Sprint — Phản xạ Từ loại Part 5</h3>
            <span class="small muted">Câu ${wfPos + 1}/${list.length} · Chuỗi đúng: <strong class="text-warning">🔥 ${wfCombo}</strong> · Kỷ lục: <strong>${stats.wordFamilyBestCombo}</strong> · Tổng đúng: <strong class="text-success">${stats.wordFamilyCorrect}</strong></span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${wfTimerEnabled ? 'btn-primary' : 'btn-secondary'}" id="btnWfToggleTimer" title="Bật / Tắt đếm ngược 12 giây mỗi câu">⏱ 12s: ${wfTimerEnabled ? 'BẬT' : 'TẮT'}</button>
            <button type="button" class="btn btn-sm btn-primary-soft" id="btnWfNext">Câu tiếp →</button>
          </div>
        </div>

        ${wfTimerEnabled ? `
          <div class="wf-timer-row">
            <div class="wf-timer-track"><div class="wf-timer-fill${wfTimeLeft <= 2.5 ? ' is-danger' : wfTimeLeft <= 5 ? ' is-warn' : ''}" id="wfTimerFill" style="width:${Math.round((wfTimeLeft / 12) * 100)}%"></div></div>
            <span class="wf-timer-label" id="wfTimerLabel">${Math.ceil(wfTimeLeft)}s</span>
          </div>` : ''}

        <div class="wf-sentence-box">
          <div class="wf-sentence-text">${esc(cur.sentence).replace('______', `<span class="wf-blank${answered ? (isCorrect ? ' is-ok' : ' is-bad') : ''}">${answered ? esc(cur.answer) : '______'}</span>`)}</div>
          <div class="small muted" style="margin-top:6px;">Gốc từ: <strong>${esc(cur.root)}</strong>${answered ? ` · Cần từ loại: <span class="badge">${esc(cur.pos)}</span>` : ''}</div>
        </div>

        <div class="wf-options-grid">
          ${wfOptions.map((opt, idx) => {
            let cls = 'wf-opt-btn';
            if (answered) {
              if (opt === cur.answer) cls += ' is-correct';
              else if (opt === wfPicked) cls += ' is-wrong';
            }
            return `<button type="button" class="${cls}" data-wf-pick="${esc(opt)}" ${answered ? 'disabled' : ''}>
              <span class="wf-opt-letter">${LETTERS[idx]}</span>
              <span>${esc(opt)}</span>
            </button>`;
          }).join('')}
        </div>

        ${answered ? `
          <div class="explain-box" style="margin-top:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <strong class="${isCorrect ? 'text-success' : 'text-danger'}">
                ${isCorrect ? `✓ Chính xác! (+1 · Chuỗi 🔥 ${wfCombo})` : isTimeout ? `⏰ Hết 12 giây! Đáp án đúng: "${cur.answer}" (${cur.pos})` : `✕ Chưa đúng — Đáp án là "${cur.answer}" (${cur.pos})`}
              </strong>
              <button type="button" class="btn btn-sm btn-secondary" id="btnWfSpeak">🔊 Nghe câu hoàn chỉnh</button>
            </div>
            <div class="small" style="margin-top:6px;">💡 <strong>Mẹo vị trí:</strong> ${esc(cur.tip)}</div>
            <div class="small muted" style="margin-top:4px;">🇻🇳 ${esc(cur.vi)}</div>
          </div>` : ''}
      </div>

      <div class="card">
        <div class="card-header">
          <h3>📌 Bảng tra nhanh Hậu tố Từ loại ăn điểm Part 5</h3>
          <span class="small muted">Nhìn đuôi chọn đáp án trong 5 giây</span>
        </div>
        <div class="wf-cheat-grid">
          <div class="wf-cheat-item">
            <strong>Danh từ (Noun)</strong>
            <div class="small muted"><code>-tion / -sion</code> · <code>-ment</code> · <code>-ance / -ence</code> · <code>-ity</code> · <code>-al</code> (approval, renewal) · <code>-er / -or / -ist</code></div>
            <div class="small">Đứng sau mạo từ (<em>a/an/the</em>), tính từ sở hữu (<em>our, its</em>), giới từ, hoặc làm chủ ngữ.</div>
          </div>
          <div class="wf-cheat-item">
            <strong>Tính từ (Adjective)</strong>
            <div class="small muted"><code>-ive</code> · <code>-al</code> · <code>-able / -ible</code> · <code>-ous</code> · <code>-ful</code> · <code>-ic</code> · <code>-ed / -ing</code></div>
            <div class="small">Đứng trước Danh từ, sau <em>be / become / prove / seem</em>, hoặc sau <em>very / highly / fully</em>.</div>
          </div>
          <div class="wf-cheat-item">
            <strong>Trạng từ (Adverb)</strong>
            <div class="small muted"><code>-ly</code> (effectively, promptly, substantially, consistently)</div>
            <div class="small">Bổ nghĩa Động từ, Tính từ, hoặc đứng giữa trợ động từ và V3 (<em>has consistently earned</em>).</div>
          </div>
          <div class="wf-cheat-item">
            <strong>Động từ (Verb)</strong>
            <div class="small muted"><code>-ize / -ise</code> · <code>-ify</code> · <code>-ate</code> · <code>-en</code></div>
            <div class="small">Đứng sau chủ ngữ, sau <em>to</em> (nguyên thể), hoặc sau động từ khuyết thiếu (<em>must, will, can</em>).</div>
          </div>
        </div>
      </div>
    `;

    $('#btnWfNext', container).onclick = () => { initWordFamilyQuestion(true); renderBoosterView(); };
    $('#btnWfToggleTimer', container).onclick = () => {
      wfTimerEnabled = !wfTimerEnabled;
      wfTimeLeft = 12;
      renderBoosterView();
    };
    const speakBtn = $('#btnWfSpeak', container);
    if (speakBtn) speakBtn.onclick = () => playAudio('', filledSentence);

    $$('[data-wf-pick]', container).forEach((btn) => {
      btn.onclick = () => {
        if (wfPicked !== null) return;
        clearWfTimer();
        wfPicked = btn.dataset.wfPick;
        if (wfPicked === cur.answer) {
          wfCombo += 1;
          stats.wordFamilyCorrect += 1;
          if (wfCombo > stats.wordFamilyBestCombo) stats.wordFamilyBestCombo = wfCombo;
          logDaily('booster', 1);
          saveState();
          touchStreak();
        } else {
          wfCombo = 0;
        }
        renderBoosterView();
      };
    });

    if (wfTimerEnabled && !answered) startWfTimer(container);
  }

  // --- ETS 2022 (10 Đề PDF tách riêng + Phiếu trả lời 200 câu) ---
  function getEtsPdfPath(testNum) {
    const padded = String(Number(testNum)).padStart(2, '0');
    return `ets2022/ETS-2022-Test-${padded}.pdf`;
  }
  const ETS_AUDIO_R2_BASE = 'https://pub-f6c3fdbbfc31439fb17c54c59b0798a8.r2.dev/toeic/ets2022';
  const ETS_AUDIO_PART_TIMES = {
    1:  { 1: 0, 2: 264, 3: 812, 4: 1920 },
    2:  { 1: 0, 2: 271, 3: 807, 4: 1917 },
    3:  { 1: 0, 2: 269, 3: 803, 4: 1918 },
    4:  { 1: 0, 2: 261, 3: 796, 4: 1910 },
    5:  { 1: 0, 2: 267, 3: 795, 4: 1917 },
    6:  { 1: 0, 2: 265, 3: 794, 4: 1889 },
    7:  { 1: 0, 2: 264, 3: 798, 4: 1899 },
    8:  { 1: 0, 2: 263, 3: 805, 4: 1897 },
    9:  { 1: 0, 2: 271, 3: 818, 4: 1893 },
    10: { 1: 0, 2: 272, 3: 807, 4: 1904 }
  };
  function getEtsAudioR2Url(testNum) {
    const padded = String(Number(testNum)).padStart(2, '0');
    return `${ETS_AUDIO_R2_BASE}/ETS-2022-Test-${padded}.mp3`;
  }
  function getEtsAudioLocalUrl(testNum) {
    const padded = String(Number(testNum)).padStart(2, '0');
    return `ets2022-audio/Test${padded}.mp3`;
  }
  function getEtsAudioPartTime(testNum, part) {
    const map = ETS_AUDIO_PART_TIMES[Number(testNum)];
    return map && typeof map[Number(part)] === 'number' ? map[Number(part)] : 0;
  }
  const ETS_SCRIPT_PART_PAGES = { 1: 1, 2: 2, 3: 10, 4: 20 };
  let etsViewerDocState = { testNum: null, examPage: 1, scriptPage: 1 };
  function getEtsScriptR2Url(testNum) {
    const padded = String(Number(testNum)).padStart(2, '0');
    return `${ETS_AUDIO_R2_BASE}/ETS-2022-Test-${padded}-Script.pdf`;
  }
  function getEtsScriptPartStartPage(testNum, part) {
    return ETS_SCRIPT_PART_PAGES[Number(part)] || 1;
  }
  const ETS_PART_RANGES = [
    { part: 1, section: 'listening', start: 1, end: 6, label: 'Part 1: Photographs (1–6)' },
    { part: 2, section: 'listening', start: 7, end: 31, label: 'Part 2: Question-Response (7–31)' },
    { part: 3, section: 'listening', start: 32, end: 70, label: 'Part 3: Conversations (32–70)' },
    { part: 4, section: 'listening', start: 71, end: 100, label: 'Part 4: Talks (71–100)' },
    { part: 5, section: 'reading', start: 101, end: 130, label: 'Part 5: Incomplete Sentences (101–130)' },
    { part: 6, section: 'reading', start: 131, end: 146, label: 'Part 6: Text Completion (131–146)' },
    { part: 7, section: 'reading', start: 147, end: 200, label: 'Part 7: Reading Comprehension (147–200)' }
  ];

  const ETS_PART_MINUTES = { 1: 5, 2: 12, 3: 16, 4: 12, 5: 15, 6: 10, 7: 50 };
  const ETS_DEFAULT_PART_PAGES = { 1: 2, 2: 6, 3: 7, 4: 11, 5: 17, 6: 20, 7: 24 };
  const ETS_TEST_PART_PAGES = {
    3: { 1: 2, 2: 6, 3: 7, 4: 11, 5: 19, 6: 22, 7: 26 }
  };
  let etsSelectedParts = [1, 2, 3, 4, 5, 6, 7];

  function getEtsPartStartPage(testNum, part) {
    const map = ETS_TEST_PART_PAGES[Number(testNum)] || ETS_DEFAULT_PART_PAGES;
    return map[Number(part)] || 1;
  }

  function isPdfJsAvailable() {
    return typeof window !== 'undefined' && typeof window.pdfjsLib !== 'undefined';
  }

  function getEffectivePdfEngine() {
    if (state.etsPdfEngine === 'native') return 'native';
    return isPdfJsAvailable() ? 'pdfjs' : 'native';
  }

  // --- PDF Ink / Highlighter Storage (local-only, lightweight normalized SVG strokes) ---
  function loadAllPdfInk() {
    try {
      const raw = localStorage.getItem(PDF_INK_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function getTestPdfInk(inkKey) {
    const all = loadAllPdfInk();
    const key = typeof inkKey === 'string' && inkKey.trim() ? inkKey.trim() : String(Number(inkKey) || 1);
    return (all[key] && typeof all[key] === 'object') ? all[key] : {};
  }

  function saveTestPdfInk(inkKey, pagesMap) {
    try {
      const all = loadAllPdfInk();
      const key = typeof inkKey === 'string' && inkKey.trim() ? inkKey.trim() : String(Number(inkKey) || 1);
      const cleaned = {};
      Object.entries(pagesMap || {}).forEach(([pg, arr]) => {
        if (Array.isArray(arr) && arr.length) cleaned[pg] = arr;
      });
      if (Object.keys(cleaned).length) all[key] = cleaned;
      else delete all[key];
      localStorage.setItem(PDF_INK_STORAGE_KEY, JSON.stringify(all));
    } catch {
      // Ignore quota errors on ink storage
    }
  }

  function pdfPointsToSvgPath(points) {
    if (!Array.isArray(points) || !points.length) return '';
    if (points.length === 1) {
      const [x, y] = points[0];
      return `M ${x.toFixed(1)} ${y.toFixed(1)} L ${(x + 0.5).toFixed(1)} ${(y + 0.5).toFixed(1)}`;
    }
    let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
    for (let i = 1; i < points.length; i++) {
      d += ` L ${points[i][0].toFixed(1)} ${points[i][1].toFixed(1)}`;
    }
    return d;
  }

  function mountEtsPdfViewer(container, testNum, pdfSrcBase, initialPage, onPageChange, viewerOpts = {}) {
    if (!container) return null;
    const tNum = Number(testNum) || 1;
    const docMode = viewerOpts.docMode === 'script' ? 'script' : 'exam';
    const isScriptMode = docMode === 'script';
    const activePdfUrl = isScriptMode ? getEtsScriptR2Url(tNum) : pdfSrcBase;
    const inkStorageKey = isScriptMode ? `script_${tNum}` : String(tNum);

    if (etsViewerDocState.testNum !== tNum) {
      etsViewerDocState = { testNum: tNum, examPage: Math.max(1, Number(initialPage) || 1), scriptPage: 1 };
    }
    let currentPage = Math.max(1, Number(initialPage) || (isScriptMode ? etsViewerDocState.scriptPage : etsViewerDocState.examPage) || 1);
    if (isScriptMode) etsViewerDocState.scriptPage = currentPage;
    else etsViewerDocState.examPage = currentPage;

    let zoomScale = window.innerWidth <= 768 ? 1.0 : 1.15;
    let pdfDoc = null;
    let observer = null;
    let resizeObserver = null;
    let resizeTimer = null;
    let zoomRerenderTimer = null;
    let scrollRaf = null;
    let lastBuiltWidth = 0;
    let basePageW = 595;
    let basePageH = 842;
    let isAdjustingZoom = false;
    let renderGen = 0;
    let destroyed = false;
    let drawTool = 'none'; // 'none' | 'pen' | 'highlighter'
    const pageAnnotations = getTestPdfInk(inkStorageKey);
    const strokeHistory = []; // track page order for Undo
    const engine = getEffectivePdfEngine();

    const partList = isScriptMode ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6, 7];
    const getModePartPage = (p) => (isScriptMode ? getEtsScriptPartStartPage(tNum, p) : getEtsPartStartPage(tNum, p));
    const partButtons = partList.map((p) => {
      const pg = getModePartPage(p);
      return `<button type="button" class="ets-part-jump-btn" data-pdf-part="${p}" title="Nhảy tới Part ${p} (Trang ${pg})">P${p}</button>`;
    }).join('');

    const nativeUrl = (p) => `${activePdfUrl}#page=${p}&navpanes=0&pagemode=none&view=FitH`;

    container.innerHTML = `
      <div class="ets-pdf-toolbar">
        <div class="ets-part-jumps">
          <div class="ets-doc-switch" role="tablist" aria-label="Chuyển Đề thi và Script nghe">
            <button type="button" class="ets-doc-tab${!isScriptMode ? ' active' : ''}" data-pdf-docmode="exam" title="Xem đề thi ETS 2022 Test ${tNum}">📄 Đề</button>
            <button type="button" class="ets-doc-tab${isScriptMode ? ' active' : ''}" data-pdf-docmode="script" title="Xem Tapescript &amp; đáp án chi tiết Listening (P1–P4)">📜 Script</button>
          </div>
          <strong class="small" style="margin-right:2px;">Part:</strong>
          ${partButtons}
        </div>
        <div class="ets-pdf-controls">
          ${engine === 'pdfjs' ? `
            <div class="pdf-ink-group" role="group" aria-label="Công cụ gạch chân và tô sáng PDF">
              <button type="button" class="btn btn-sm btn-ghost pdf-tool-btn js-pdf-pen" title="Bút vẽ / gạch chân từ khóa trên PDF">✏️<span class="pdf-tool-label"> Bút</span></button>
              <button type="button" class="btn btn-sm btn-ghost pdf-tool-btn js-pdf-hl" title="Bút nhớ dòng (Highlight) trên PDF">🖍️<span class="pdf-tool-label"> Highlight</span></button>
              <button type="button" class="btn btn-sm btn-ghost pdf-tool-btn js-pdf-undo" title="Hoàn tác nét vẽ vừa rồi">↩</button>
              <button type="button" class="btn btn-sm btn-ghost pdf-tool-btn js-pdf-clear" title="Xóa toàn bộ nét vẽ trên trang hiện tại">🗑</button>
            </div>
          ` : ''}
          <input type="number" inputmode="numeric" autocomplete="off" class="input js-pdf-page-inp" min="1" value="${currentPage}" style="width:58px;padding:3px 6px;font-size:0.82rem;" title="Số trang" />
          <button type="button" class="btn btn-sm btn-secondary js-pdf-go">Tới</button>
          ${engine === 'pdfjs' ? `
            <button type="button" class="btn btn-sm btn-ghost js-pdf-zout" title="Thu nhỏ">−</button>
            <span class="small muted js-pdf-zlabel">${Math.round(zoomScale * 100)}%</span>
            <button type="button" class="btn btn-sm btn-ghost js-pdf-zin" title="Phóng to">+</button>
          ` : ''}
          <button type="button" class="btn btn-sm btn-ghost js-pdf-engine" title="Đổi trình xem PDF (PDF.js mượt cho iPad / Trình duyệt gốc)">
            ${engine === 'pdfjs' ? 'PDF.js' : 'Trình duyệt'}
          </button>
          <a class="btn btn-sm btn-ghost js-pdf-open" href="${esc(nativeUrl(currentPage))}" target="_blank" rel="noopener" title="Mở PDF ở tab mới">↗</a>
        </div>
      </div>
      ${engine === 'pdfjs' ? `
        <div class="pdf-draw-hint hidden js-pdf-draw-hint">
          <span class="js-pdf-draw-hint-text">✏️ Chế độ vẽ đang bật — vẽ trực tiếp lên trang PDF</span>
          <button type="button" class="pdf-draw-done-btn js-pdf-draw-done">Xong</button>
        </div>
        <div class="pdfjs-container js-pdfjs-box"><div class="pdfjs-loading">${isScriptMode ? `Đang tải Tapescript Listening Test ${tNum}...` : 'Đang tải đề PDF (tối ưu RAM cho PC, iPad &amp; iPhone)...'}</div></div>
      ` : `<iframe class="ets-pdf-frame" src="${esc(nativeUrl(currentPage))}" title="ETS 2022 Test ${tNum} ${isScriptMode ? 'Script' : 'PDF'}"></iframe>`}
    `;

    const pageInp = $('.js-pdf-page-inp', container);
    const openLink = $('.js-pdf-open', container);
    const penBtn = $('.js-pdf-pen', container);
    const hlBtn = $('.js-pdf-hl', container);
    const undoBtn = $('.js-pdf-undo', container);
    const clearBtn = $('.js-pdf-clear', container);
    const drawHint = $('.js-pdf-draw-hint', container);
    const drawHintText = $('.js-pdf-draw-hint-text', container);
    const drawDoneBtn = $('.js-pdf-draw-done', container);

    const setActivePartHighlight = (pg) => {
      let activeP = partList[0];
      for (const p of partList) {
        if (pg >= getModePartPage(p)) activeP = p;
      }
      $$('[data-pdf-part]', container).forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.pdfPart) === activeP);
      });
    };
    setActivePartHighlight(currentPage);

    const renderPageSvgStrokes = (pageNum, svgEl, draftPoints = null) => {
      if (!svgEl) return;
      const list = pageAnnotations[String(pageNum)] || [];
      let html = list.map((st) => (
        `<path d="${pdfPointsToSvgPath(st.points)}" class="${st.tool === 'highlighter' ? 'pdf-stroke-highlight' : 'pdf-stroke-pen'}"></path>`
      )).join('');
      if (draftPoints && draftPoints.length && drawTool !== 'none') {
        html += `<path d="${pdfPointsToSvgPath(draftPoints)}" class="${drawTool === 'highlighter' ? 'pdf-stroke-highlight' : 'pdf-stroke-pen'}"></path>`;
      }
      svgEl.innerHTML = html;
    };

    const syncDrawToolUI = () => {
      if (penBtn) penBtn.classList.toggle('is-pen-active', drawTool === 'pen');
      if (hlBtn) hlBtn.classList.toggle('is-hl-active', drawTool === 'highlighter');
      if (drawHint) {
        drawHint.classList.toggle('hidden', drawTool === 'none');
        if (drawHintText) {
          drawHintText.textContent = drawTool === 'highlighter'
            ? '🖍️ Chế độ Highlight đang bật — kéo trực tiếp lên chữ để tô sáng (bấm Xong để cuộn trang)'
            : '✏️ Chế độ Bút vẽ đang bật — gạch chân / khoanh từ khóa trực tiếp trên đề (bấm Xong để cuộn trang)';
        }
      }
      $$('.pdf-annotation-layer', container).forEach((svg) => {
        svg.classList.toggle('is-drawing', drawTool !== 'none');
      });
    };

    const attachSvgDrawEvents = (svgEl, pageNum, vbHeight) => {
      let activePts = null;
      const getPt = (e) => {
        const rect = svgEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        const x = Math.round(Math.min(1000, Math.max(0, ((e.clientX - rect.left) / rect.width) * 1000)) * 10) / 10;
        const y = Math.round(Math.min(vbHeight, Math.max(0, ((e.clientY - rect.top) / rect.height) * vbHeight)) * 10) / 10;
        return [x, y];
      };
      svgEl.addEventListener('pointerdown', (e) => {
        if (drawTool === 'none') return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const pt = getPt(e);
        if (!pt) return;
        e.preventDefault();
        try { svgEl.setPointerCapture(e.pointerId); } catch {}
        activePts = [pt];
        renderPageSvgStrokes(pageNum, svgEl, activePts);
      });
      svgEl.addEventListener('pointermove', (e) => {
        if (drawTool === 'none' || !activePts) return;
        const pt = getPt(e);
        if (!pt) return;
        const prev = activePts[activePts.length - 1];
        if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 3.5) return;
        e.preventDefault();
        activePts.push(pt);
        renderPageSvgStrokes(pageNum, svgEl, activePts);
      });
      const finish = () => {
        if (!activePts || !activePts.length || drawTool === 'none') {
          activePts = null;
          return;
        }
        const pts = activePts;
        activePts = null;
        const key = String(pageNum);
        if (!Array.isArray(pageAnnotations[key])) pageAnnotations[key] = [];
        pageAnnotations[key].push({ tool: drawTool, points: pts });
        strokeHistory.push(pageNum);
        saveTestPdfInk(inkStorageKey, pageAnnotations);
        renderPageSvgStrokes(pageNum, svgEl);
      };
      svgEl.addEventListener('pointerup', finish);
      svgEl.addEventListener('pointercancel', finish);
    };

    const fallbackToNative = (p) => {
      const box = $('.js-pdfjs-box', container);
      if (!box) return;
      const iframe = document.createElement('iframe');
      iframe.className = 'ets-pdf-frame';
      iframe.src = nativeUrl(p);
      iframe.title = `ETS 2022 Test ${testNum} PDF`;
      box.replaceWith(iframe);
    };

    const nearPages = new Set();
    const renderedPages = new Set();
    const renderingPages = new Set();
    const activeRenderTasks = new Map();
    let renderChain = Promise.resolve();

    const releasePdfJsPage = (pageNum, wrap) => {
      const task = activeRenderTasks.get(pageNum);
      if (task) {
        try { task.cancel(); } catch {}
        activeRenderTasks.delete(pageNum);
      }
      renderingPages.delete(pageNum);
      if (!renderedPages.has(pageNum)) return;
      renderedPages.delete(pageNum);
      const host = wrap ? wrap.querySelector('.pdfjs-canvas-host') : null;
      if (host) {
        const oldCanvas = host.querySelector('canvas');
        if (oldCanvas) {
          // Explicitly release backing bitmap memory for iOS / iPadOS WebKit
          oldCanvas.width = 0;
          oldCanvas.height = 0;
        }
        host.innerHTML = `<span class="small muted">Trang ${pageNum}</span>`;
      }
    };

    const getTargetPageDims = (box) => {
      const paneW = container ? container.clientWidth : 0;
      const boxW = box ? box.clientWidth : 0;
      const winW = typeof window !== 'undefined' ? window.innerWidth : 390;
      // Never allow measured base width to exceed the viewport width (prevents flex expansion feedback loops)
      const measuredW = Math.min(paneW || boxW || winW, boxW || paneW || winW, winW);
      const pad = winW <= 768 ? 14 : 24;
      const availWidth = Math.max(220, measuredW - pad);
      const fitScale = (availWidth / Math.max(basePageW, 1)) * zoomScale;
      return {
        fitScale,
        measuredW,
        width: Math.max(160, Math.floor(basePageW * fitScale)),
        height: Math.max(200, Math.floor(basePageH * fitScale))
      };
    };

    const renderPdfJsPage = (pageNum, wrap, expectedGen = renderGen) => {
      if (!pdfDoc || destroyed || renderedPages.has(pageNum) || renderingPages.has(pageNum)) return;
      renderingPages.add(pageNum);
      renderChain = renderChain.then(async () => {
        if (!pdfDoc || destroyed || expectedGen !== renderGen || renderedPages.has(pageNum) || !nearPages.has(pageNum)) {
          renderingPages.delete(pageNum);
          return;
        }
        try {
          const page = await pdfDoc.getPage(pageNum);
          if (destroyed || expectedGen !== renderGen || !nearPages.has(pageNum)) return;
          const box = $('.js-pdfjs-box', container);
          const { width: targetW } = getTargetPageDims(box);
          const baseVp = page.getViewport({ scale: 1 });
          const pageScale = targetW / Math.max(baseVp.width, 1);
          const vp = page.getViewport({ scale: pageScale });
          const maxDpr = window.innerWidth <= 900 ? 1.5 : 2;
          const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(vp.width * dpr));
          canvas.height = Math.max(1, Math.floor(vp.height * dpr));
          canvas.style.width = '100%';
          canvas.style.height = '100%';
          const ctx = canvas.getContext('2d', { alpha: false });
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(dpr, dpr);

          const task = page.render({ canvasContext: ctx, viewport: vp });
          activeRenderTasks.set(pageNum, task);
          await task.promise;
          activeRenderTasks.delete(pageNum);

          if (destroyed || expectedGen !== renderGen || !nearPages.has(pageNum)) {
            canvas.width = 0;
            canvas.height = 0;
            return;
          }

          const host = wrap.querySelector('.pdfjs-canvas-host');
          const nextW = Math.floor(vp.width);
          const nextH = Math.floor(vp.height);
          if (Math.abs(parseInt(wrap.style.width || '0', 10) - nextW) > 2) {
            wrap.style.width = `${nextW}px`;
          }
          if (Math.abs(parseInt(wrap.style.height || '0', 10) - nextH) > 2) {
            wrap.style.height = `${nextH}px`;
          }
          if (host) {
            // Double-buffered swap: release old bitmap only after new sharp canvas is ready
            const prevCanvas = host.querySelector('canvas');
            host.innerHTML = '';
            host.appendChild(canvas);
            if (prevCanvas) {
              prevCanvas.width = 0;
              prevCanvas.height = 0;
            }
          }
          renderedPages.add(pageNum);
        } catch (err) {
          activeRenderTasks.delete(pageNum);
          if (err && err.name === 'RenderingCancelledException') return;
          const host = wrap ? wrap.querySelector('.pdfjs-canvas-host') : null;
          if (!destroyed && host && nearPages.has(pageNum) && !host.querySelector('canvas')) {
            host.innerHTML = `<div class="small muted" style="padding:16px;text-align:center;">Không tải được trang ${pageNum}. <button type="button" class="btn btn-sm btn-secondary js-retry-pg">Thử lại</button></div>`;
            const retryBtn = host.querySelector('.js-retry-pg');
            if (retryBtn) retryBtn.onclick = () => { nearPages.add(pageNum); renderPdfJsPage(pageNum, wrap, renderGen); };
          }
        } finally {
          renderingPages.delete(pageNum);
        }
      });
    };

    const updateVisiblePageOnScroll = () => {
      if (isAdjustingZoom) return;
      const box = $('.js-pdfjs-box', container);
      if (!box || !pdfDoc || destroyed) return;
      const wraps = $$('.pdfjs-page-wrap', box);
      if (!wraps.length) return;
      const targetY = box.scrollTop + 40;
      let bestPg = currentPage;
      for (let i = 0; i < wraps.length; i++) {
        if (wraps[i].offsetTop <= targetY) {
          bestPg = Number(wraps[i].dataset.page) || 1;
        } else {
          break;
        }
      }
      if (bestPg !== currentPage) {
        currentPage = bestPg;
        if (isScriptMode) etsViewerDocState.scriptPage = currentPage;
        else etsViewerDocState.examPage = currentPage;
        if (pageInp && document.activeElement !== pageInp) pageInp.value = currentPage;
        if (openLink) openLink.href = nativeUrl(currentPage);
        setActivePartHighlight(currentPage);
        if (!isScriptMode && typeof onPageChange === 'function') onPageChange(currentPage);
      }
    };

    // Smooth in-place zoom: scales existing canvases instantaneously without wiping DOM, then crisp-rerenders after debounce
    const applySmoothZoom = () => {
      if (!pdfDoc || destroyed) return;
      const box = $('.js-pdfjs-box', container);
      if (!box) return;
      const wraps = $$('.pdfjs-page-wrap', box);
      if (!wraps.length) {
        rebuildPdfJsPages(currentPage);
        return;
      }

      const prevScrollH = Math.max(1, box.scrollHeight);
      const prevScrollW = Math.max(1, box.scrollWidth);
      const ratioY = (box.scrollTop + box.clientHeight / 2) / prevScrollH;
      const ratioX = (box.scrollLeft + box.clientWidth / 2) / prevScrollW;

      const { width: estW, height: estH, measuredW } = getTargetPageDims(box);
      lastBuiltWidth = measuredW || lastBuiltWidth;

      isAdjustingZoom = true;
      for (let i = 0; i < wraps.length; i++) {
        wraps[i].style.width = `${estW}px`;
        wraps[i].style.height = `${estH}px`;
      }
      box.scrollTop = Math.max(0, ratioY * box.scrollHeight - box.clientHeight / 2);
      box.scrollLeft = Math.max(0, ratioX * box.scrollWidth - box.clientWidth / 2);
      requestAnimationFrame(() => { isAdjustingZoom = false; });

      // Debounce crisp high-DPI re-render so rapid +/- taps stay 60fps with zero flicker
      if (zoomRerenderTimer) clearTimeout(zoomRerenderTimer);
      zoomRerenderTimer = setTimeout(() => {
        if (destroyed || !pdfDoc) return;
        renderGen += 1;
        const myGen = renderGen;
        activeRenderTasks.forEach((task) => { try { task.cancel(); } catch {} });
        activeRenderTasks.clear();
        renderedPages.clear();
        renderingPages.clear();
        renderChain = Promise.resolve();

        const sortedNear = Array.from(nearPages).sort((a, b) => Math.abs(a - currentPage) - Math.abs(b - currentPage));
        sortedNear.forEach((pg) => {
          const w = box.querySelector(`.pdfjs-page-wrap[data-page="${pg}"]`);
          if (w) renderPdfJsPage(pg, w, myGen);
        });
      }, 180);
    };

    const rebuildPdfJsPages = async (targetPage) => {
      if (!pdfDoc || destroyed) return;
      const box = $('.js-pdfjs-box', container);
      if (!box) return;
      if (observer) observer.disconnect();
      if (zoomRerenderTimer) clearTimeout(zoomRerenderTimer);
      renderGen += 1;
      const myGen = renderGen;
      activeRenderTasks.forEach((task) => { try { task.cancel(); } catch {} });
      activeRenderTasks.clear();
      $$('canvas', box).forEach((c) => { c.width = 0; c.height = 0; });
      nearPages.clear();
      renderedPages.clear();
      renderingPages.clear();
      renderChain = Promise.resolve();
      box.innerHTML = '';

      const firstPage = await pdfDoc.getPage(1);
      if (destroyed || myGen !== renderGen) return;
      const baseVp = firstPage.getViewport({ scale: 1 });
      basePageW = Math.max(1, baseVp.width);
      basePageH = Math.max(1, baseVp.height);
      const ratio = basePageH / basePageW;
      const { width: estW, height: estH, measuredW } = getTargetPageDims(box);
      lastBuiltWidth = measuredW || 340;
      const vbHeight = Math.max(200, Math.round(1000 * ratio));

      observer = new IntersectionObserver((entries) => {
        entries.forEach((ent) => {
          const pg = Number(ent.target.dataset.page);
          if (!pg) return;
          if (ent.isIntersecting) {
            nearPages.add(pg);
            renderPdfJsPage(pg, ent.target, renderGen);
          } else {
            nearPages.delete(pg);
            releasePdfJsPage(pg, ent.target);
          }
        });
      }, { root: box, rootMargin: '850px 0px', threshold: 0 });

      const frag = document.createDocumentFragment();
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const wrap = document.createElement('div');
        wrap.className = 'pdfjs-page-wrap';
        wrap.dataset.page = String(i);
        wrap.style.width = `${estW}px`;
        wrap.style.height = `${estH}px`;

        const host = document.createElement('div');
        host.className = 'pdfjs-canvas-host';
        host.innerHTML = `<span class="small muted">Trang ${i}</span>`;
        wrap.appendChild(host);

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', `pdf-annotation-layer${drawTool !== 'none' ? ' is-drawing' : ''}`);
        svg.setAttribute('viewBox', `0 0 1000 ${vbHeight}`);
        svg.setAttribute('preserveAspectRatio', 'none');
        renderPageSvgStrokes(i, svg);
        attachSvgDrawEvents(svg, i, vbHeight);
        wrap.appendChild(svg);

        const badge = document.createElement('span');
        badge.className = 'pdfjs-page-badge';
        badge.textContent = `Trang ${i} / ${pdfDoc.numPages}`;
        wrap.appendChild(badge);

        observer.observe(wrap);
        frag.appendChild(wrap);
      }
      box.appendChild(frag);

      box.onscroll = () => {
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = null;
          updateVisiblePageOnScroll();
        });
      };

      const safeP = Math.min(Math.max(1, targetPage), pdfDoc.numPages);
      const targetWrap = box.querySelector(`.pdfjs-page-wrap[data-page="${safeP}"]`);
      if (targetWrap) {
        box.scrollTop = Math.max(0, targetWrap.offsetTop - 8);
        nearPages.add(safeP);
        renderPdfJsPage(safeP, targetWrap);
        const nextWrap = box.querySelector(`.pdfjs-page-wrap[data-page="${safeP + 1}"]`);
        if (nextWrap) { nearPages.add(safeP + 1); renderPdfJsPage(safeP + 1, nextWrap); }
      }
    };

    const jumpToPage = (p) => {
      const safeP = Math.max(1, Number(p) || 1);
      currentPage = pdfDoc ? Math.min(safeP, pdfDoc.numPages) : safeP;
      if (isScriptMode) etsViewerDocState.scriptPage = currentPage;
      else etsViewerDocState.examPage = currentPage;
      if (pageInp) pageInp.value = currentPage;
      if (openLink) openLink.href = nativeUrl(currentPage);
      setActivePartHighlight(currentPage);
      if (!isScriptMode && typeof onPageChange === 'function') onPageChange(currentPage);

      const box = $('.js-pdfjs-box', container);
      if (box && pdfDoc) {
        const targetWrap = box.querySelector(`.pdfjs-page-wrap[data-page="${currentPage}"]`);
        if (targetWrap) {
          box.scrollTop = Math.max(0, targetWrap.offsetTop - 8);
          nearPages.add(currentPage);
          renderPdfJsPage(currentPage, targetWrap);
        }
        return;
      }
      const oldFrame = $('.ets-pdf-frame', container);
      if (oldFrame) {
        const newFrame = oldFrame.cloneNode(false);
        newFrame.src = nativeUrl(currentPage);
        oldFrame.replaceWith(newFrame);
      }
    };

    // Bind Đề thi / Script nghe switcher & Part jump controls & Ink tools
    $$('[data-pdf-docmode]', container).forEach((btn) => {
      btn.onclick = () => {
        const nextMode = btn.dataset.pdfDocmode === 'script' ? 'script' : 'exam';
        if (nextMode === docMode) return;
        const nextPage = nextMode === 'script' ? (etsViewerDocState.scriptPage || 1) : (etsViewerDocState.examPage || 1);
        destroy();
        activePdfViewer = mountEtsPdfViewer(container, tNum, pdfSrcBase, nextPage, onPageChange, { ...viewerOpts, docMode: nextMode });
        if (nextMode === 'script') {
          showToast(`📜 Đang xem Script nghe ETS Test ${tNum} (P1–P4) — Audio & OMR vẫn giữ nguyên`, 'success');
        }
      };
    });
    $$('[data-pdf-part]', container).forEach((btn) => {
      btn.onclick = () => jumpToPage(getModePartPage(btn.dataset.pdfPart));
    });
    if (penBtn) {
      penBtn.onclick = () => { drawTool = drawTool === 'pen' ? 'none' : 'pen'; syncDrawToolUI(); };
    }
    if (hlBtn) {
      hlBtn.onclick = () => { drawTool = drawTool === 'highlighter' ? 'none' : 'highlighter'; syncDrawToolUI(); };
    }
    if (drawDoneBtn) {
      drawDoneBtn.onclick = () => { drawTool = 'none'; syncDrawToolUI(); };
    }
    if (undoBtn) {
      undoBtn.onclick = () => {
        let targetPg = strokeHistory.length ? strokeHistory.pop() : currentPage;
        const key = String(targetPg);
        if (!Array.isArray(pageAnnotations[key]) || !pageAnnotations[key].length) {
          // Fallback: undo last stroke on currentPage if history empty after reload
          const curKey = String(currentPage);
          if (Array.isArray(pageAnnotations[curKey]) && pageAnnotations[curKey].length) {
            targetPg = currentPage;
          } else {
            showToast('Không có nét vẽ nào để hoàn tác.', 'warning');
            return;
          }
        }
        pageAnnotations[String(targetPg)].pop();
        saveTestPdfInk(inkStorageKey, pageAnnotations);
        const svg = container.querySelector(`.pdfjs-page-wrap[data-page="${targetPg}"] .pdf-annotation-layer`);
        renderPageSvgStrokes(targetPg, svg);
      };
    }
    if (clearBtn) {
      clearBtn.onclick = () => {
        const key = String(currentPage);
        const arr = pageAnnotations[key];
        if (!Array.isArray(arr) || !arr.length) {
          showToast(`Trang ${currentPage} chưa có nét vẽ nào.`, 'warning');
          return;
        }
        delete pageAnnotations[key];
        saveTestPdfInk(inkStorageKey, pageAnnotations);
        const svg = container.querySelector(`.pdfjs-page-wrap[data-page="${currentPage}"] .pdf-annotation-layer`);
        renderPageSvgStrokes(currentPage, svg);
        showToast(`Đã xóa nét vẽ trên Trang ${currentPage}.`);
      };
    }

    const goBtn = $('.js-pdf-go', container);
    if (goBtn) goBtn.onclick = () => { if (pageInp) pageInp.blur(); jumpToPage(pageInp.value); };
    if (pageInp) {
      pageInp.onkeydown = (e) => { if (e.key === 'Enter') { pageInp.blur(); jumpToPage(pageInp.value); } };
    }

    const zIn = $('.js-pdf-zin', container);
    const zOut = $('.js-pdf-zout', container);
    const zLbl = $('.js-pdf-zlabel', container);
    if (zIn) {
      zIn.onclick = () => {
        zoomScale = Math.min(2.2, +(zoomScale + 0.15).toFixed(2));
        if (zLbl) zLbl.textContent = `${Math.round(zoomScale * 100)}%`;
        applySmoothZoom();
      };
    }
    if (zOut) {
      zOut.onclick = () => {
        zoomScale = Math.max(0.65, +(zoomScale - 0.15).toFixed(2));
        if (zLbl) zLbl.textContent = `${Math.round(zoomScale * 100)}%`;
        applySmoothZoom();
      };
    }

    const engBtn = $('.js-pdf-engine', container);
    if (engBtn) {
      engBtn.onclick = () => {
        const nextEng = getEffectivePdfEngine() === 'pdfjs' ? 'native' : 'pdfjs';
        if (nextEng === 'pdfjs' && !isPdfJsAvailable()) {
          showToast('PDF.js cần kết nối mạng lần đầu — đang dùng trình xem trình duyệt.', 'warning');
          return;
        }
        state.etsPdfEngine = nextEng;
        saveState();
        destroy();
        activePdfViewer = mountEtsPdfViewer(container, tNum, pdfSrcBase, currentPage, onPageChange, viewerOpts);
      };
    }

    if (engine === 'pdfjs') {
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          if (destroyed || !pdfDoc || isAdjustingZoom) return;
          const w = Math.min(container.clientWidth || 0, window.innerWidth || 9999);
          if (w > 120 && Math.abs(w - lastBuiltWidth) >= 40) {
            if (resizeTimer) clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
              if (!destroyed && pdfDoc && !isAdjustingZoom) applySmoothZoom();
            }, 240);
          }
        });
        resizeObserver.observe(container);
      }

      try {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        window.pdfjsLib.getDocument({
          url: activePdfUrl,
          disableRange: true,
          disableStream: true
        }).promise
          .then((doc) => {
            if (destroyed) return;
            pdfDoc = doc;
            if (pageInp) pageInp.max = String(doc.numPages);
            rebuildPdfJsPages(currentPage);
          })
          .catch(() => {
            if (destroyed) return;
            if (isScriptMode) {
              const box = $('.js-pdfjs-box', container);
              if (box) {
                box.innerHTML = `
                  <div class="pdfjs-loading" style="display:flex;flex-direction:column;align-items:center;gap:10px;padding:24px;text-align:center;">
                    <div>⚠️ Chưa tải được file <strong>ETS-2022-Test-${String(tNum).padStart(2, '0')}-Script.pdf</strong> từ Cloudflare R2.</div>
                    <div class="small muted">Hãy đảm bảo đã upload 10 file <code>ETS-2022-Test-XX-Script.pdf</code> vào thư mục <code>toeic/ets2022/</code> trên R2 và kiểm tra mạng.</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
                      <button type="button" class="btn btn-sm btn-primary js-script-retry">🔄 Thử lại</button>
                      <a class="btn btn-sm btn-secondary" href="${esc(activePdfUrl)}" target="_blank" rel="noopener">↗ Mở trực tiếp</a>
                      <button type="button" class="btn btn-sm btn-ghost js-script-back">📄 Quay lại Đề thi</button>
                    </div>
                  </div>
                `;
                const rBtn = $('.js-script-retry', box);
                if (rBtn) rBtn.onclick = () => {
                  destroy();
                  activePdfViewer = mountEtsPdfViewer(container, tNum, pdfSrcBase, currentPage, onPageChange, { ...viewerOpts, docMode: 'script' });
                };
                const bBtn = $('.js-script-back', box);
                if (bBtn) bBtn.onclick = () => {
                  destroy();
                  activePdfViewer = mountEtsPdfViewer(container, tNum, pdfSrcBase, etsViewerDocState.examPage || 1, onPageChange, { ...viewerOpts, docMode: 'exam' });
                };
              }
              return;
            }
            fallbackToNative(currentPage);
          });
      } catch {
        fallbackToNative(currentPage);
      }
    }

    const destroy = () => {
      destroyed = true;
      if (observer) observer.disconnect();
      if (resizeObserver) resizeObserver.disconnect();
      if (resizeTimer) clearTimeout(resizeTimer);
      if (zoomRerenderTimer) clearTimeout(zoomRerenderTimer);
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      activeRenderTasks.forEach((task) => { try { task.cancel(); } catch {} });
      activeRenderTasks.clear();
      $$('canvas', container).forEach((c) => { c.width = 0; c.height = 0; });
    };

    const captureCurrentPageImage = () => {
      const box = $('.js-pdfjs-box', container);
      if (!box) return null;
      const curCanvas = box.querySelector(`.pdfjs-page-wrap[data-page="${currentPage}"] .pdfjs-canvas-host canvas`)
        || box.querySelector('.pdfjs-canvas-host canvas');
      if (!curCanvas || !curCanvas.width || !curCanvas.height) return null;
      try {
        const maxW = 1280;
        const scale = curCanvas.width > maxW ? (maxW / curCanvas.width) : 1;
        const out = document.createElement('canvas');
        out.width = Math.max(1, Math.round(curCanvas.width * scale));
        out.height = Math.max(1, Math.round(curCanvas.height * scale));
        const ctx = out.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(curCanvas, 0, 0, out.width, out.height);
        const dataUrl = out.toDataURL('image/jpeg', 0.82);
        const base64 = dataUrl.split(',')[1] || '';
        out.width = 0; out.height = 0;
        if (!base64) return null;
        return { base64, mimeType: 'image/jpeg', dataUrl, pageNum: currentPage };
      } catch {
        return null;
      }
    };

    return {
      jumpToPage,
      destroy,
      getPage: () => currentPage,
      refit: () => { if (!destroyed && pdfDoc) applySmoothZoom(); },
      captureCurrentPageImage
    };
  }

  // --- ETS Mistake Bank Helpers ---
  function getEtsMistakesByTest() {
    const map = {};
    // Walk oldest -> newest so correcting a question in a later attempt clears it
    const chronological = [...state.history].reverse();
    chronological.forEach((h) => {
      if (h.mode !== 'ets2022' || !h.etsTestNum) return;
      const t = Number(h.etsTestNum);
      if (!map[t]) map[t] = new Set();
      const keys = (h.answerKeySnapshot && Object.keys(h.answerKeySnapshot).length)
        ? h.answerKeySnapshot
        : getEtsKeyData(t).answers;
      const qList = (h.questionIds && h.questionIds.length)
        ? h.questionIds.map(Number)
        : Array.from({ length: 200 }, (_, i) => i + 1);
      qList.forEach((q) => {
        const key = keys && keys[q];
        if (!key) return;
        const ans = h.answers && h.answers[q];
        if (ans === key) map[t].delete(q);
        else map[t].add(q);
      });
    });
    const out = {};
    Object.entries(map).forEach(([t, set]) => {
      const arr = Array.from(set).sort((a, b) => a - b);
      if (arr.length) out[t] = arr;
    });
    return out;
  }

  function renderEtsMistakePanel(mistakesMap) {
    const panel = $('#etsMistakePanel');
    if (!panel) return;
    const entries = Object.entries(mistakesMap);
    if (!entries.length) {
      panel.classList.add('hidden');
      panel.innerHTML = '';
      return;
    }
    const totalMistakes = entries.reduce((sum, [, arr]) => sum + arr.length, 0);
    panel.classList.remove('hidden');
    panel.className = 'card ets-mistake-panel';
    panel.innerHTML = `
      <div class="ets-mistake-header">
        <div>
          <strong>📕 Sổ tay câu sai ETS 2022</strong>
          <span class="small muted" style="margin-left:8px;">Còn <strong>${totalMistakes}</strong> câu sai/bỏ trống chưa khắc phục</span>
        </div>
      </div>
      <div class="ets-mistake-chips">
        ${entries.map(([t, arr]) => `
          <button type="button" class="btn btn-sm btn-danger-soft" data-ets-retry-mistakes="${t}">
            🔁 Test ${t}: Làm lại ${arr.length} câu sai
          </button>
        `).join('')}
      </div>
    `;
  }

  function getEtsVocabStats(testNum) {
    const topic = `ETS 2022 Test ${testNum}`;
    const list = vocabList.filter((w) => w.topic === topic);
    const mastered = list.filter((w) => getWordProg(w.id).status === 'mastered').length;
    return { topic, total: list.length, mastered };
  }

  function openEtsVocabFlashcards(testNum) {
    const topic = `ETS 2022 Test ${testNum}`;
    navigateTo('flashcards');
    setFlashcardSubMode('deck');
    const sel = $('#fcTopic');
    if (sel) {
      sel.value = topic;
      $('#fcSearch').value = '';
      $('#fcStatus').value = 'all';
      rebuildFlashcardDeck(false);
    }
    showToast(`Đã mở Flashcards chủ đề ${topic}!`, 'success');
  }

  function startEtsMistakeTest(testNum, filterPart = null) {
    let mistakes = getEtsMistakesByTest()[Number(testNum)] || [];
    const targetPart = filterPart ? Number(filterPart) : null;
    if (targetPart) {
      mistakes = mistakes.filter((q) => etsPartOf(q) === targetPart);
    }
    if (!mistakes.length) {
      showToast(`Test ${testNum}${targetPart ? ` · Part ${targetPart}` : ''} không còn câu sai nào!`, 'success');
      return;
    }
    const parts = Array.from(new Set(mistakes.map((q) => etsPartOf(q)))).sort((a, b) => a - b);
    const hasListening = parts.some((p) => p <= 4);
    const mins = Math.max(5, Math.ceil(mistakes.length * 0.75));
    activeEtsReviewId = null;
    etsTeacherReveal = false;
    state.activeEts = {
      testNum: Number(testNum),
      selectedParts: parts,
      customQuestions: mistakes,
      isMistakeRetry: true,
      gradedParts: {},
      tab: hasListening ? 'listening' : 'reading',
      pdfPage: getEtsPartStartPage(testNum, parts[0]),
      remainingSec: mins * 60,
      timerRunning: false,
      hasStartedTimer: false,
      warned10: false,
      warned5: false,
      answers: {},
      flagged: [],
      startedAt: Date.now()
    };
    saveState();
    navigateTo('ets2022');
    showToast(`Ôn lại ${mistakes.length} câu sai của Test ${testNum}${targetPart ? ` (Part ${targetPart})` : ''}!`, 'success');
  }

  function openEtsReview(recordId) {
    activeEtsReviewId = recordId;
    navigateTo('ets2022');
  }

  function renderEtsReviewPane(record) {
    const pane = $('#etsReviewPane');
    if (!pane || !record) return;
    if (activePdfViewer) { activePdfViewer.destroy(); activePdfViewer = null; }

    const testNum = Number(record.etsTestNum || 1);
    const qNums = (record.questionIds && record.questionIds.length)
      ? record.questionIds.map(Number)
      : Array.from({ length: 200 }, (_, i) => i + 1);
    const keys = (record.answerKeySnapshot && Object.keys(record.answerKeySnapshot).length)
      ? record.answerKeySnapshot
      : getEtsKeyData(testNum).answers;
    const flaggedSet = new Set((record.flagged || []).map(Number));
    const pdfSrcBase = etsPdfBlobUrl || getEtsPdfPath(testNum);
    const firstPart = etsPartOf(qNums[0] || 1);

    let reviewViewMode = 'omr'; // 'omr' (graded OMR sheet) | 'list' (notes & list)
    let filterMode = 'all';

    const buildGradedOmrHtml = () => {
      const qSet = new Set(qNums);
      const isTwoCol = window.innerWidth > 480;
      const partsHtml = ETS_PART_RANGES.map((r) => {
        const partQs = [];
        for (let q = r.start; q <= r.end; q++) {
          if (!qSet.has(q)) continue;
          const uAns = record.answers[q] || '';
          const kAns = (keys && keys[q]) || '';
          const st = !uAns ? 'blank' : (kAns ? (uAns === kAns ? 'correct' : 'wrong') : 'blank');
          if (filterMode === 'wrong' && st !== 'wrong') continue;
          if (filterMode === 'blank' && st !== 'blank') continue;
          if (filterMode === 'flagged' && !flaggedSet.has(q)) continue;
          partQs.push(q);
        }
        if (!partQs.length) return '';
        const isPart2 = r.part === 2;
        const pCorrect = partQs.filter((q) => record.answers[q] && keys && record.answers[q] === keys[q]).length;

        const buildRow = (q, localIdx) => {
          const uAns = record.answers[q] || '';
          const kAns = (keys && keys[q]) || '';
          const st = !uAns ? 'blank' : (kAns ? (uAns === kAns ? 'correct' : 'wrong') : 'blank');
          const bandAlt = Math.floor(localIdx / 5) % 2 === 1 ? ' omr-band-alt' : '';
          const groupEnd = (localIdx + 1) % 5 === 0 ? ' omr-group-end' : '';
          const bubbles = LETTERS.map((l) => {
            if (isPart2 && l === 'D') return `<span class="omr-bubble omr-bubble-na" aria-hidden="true">·</span>`;
            let cls = 'omr-bubble';
            if (uAns === l && kAns === l) cls += ' omr-correct';
            else if (uAns === l && kAns && uAns !== kAns) cls += ' omr-wrong';
            else if (kAns === l && uAns !== kAns) cls += ' omr-key-hint';
            else if (uAns === l) cls += ' selected';
            return `<span class="${cls}" title="Câu ${q} · ${l}">${l}</span>`;
          }).join('');
          const mark = st === 'correct'
            ? '<span class="omr-status-mark ok" title="Đúng">✓</span>'
            : st === 'wrong'
              ? '<span class="omr-status-mark bad" title="Sai">✕</span>'
              : '<span class="omr-status-mark blank" title="Bỏ trống">–</span>';
          return `
            <div class="ets-row omr-row${bandAlt}${groupEnd}" data-ets-qrow="${q}">
              <button type="button" class="ets-qnum omr-qnum omr-qnum-btn" data-rev-jump-part="${r.part}" title="Nhảy tới trang PDF Part ${r.part}">${q}</button>
              <div class="omr-bubbles">${bubbles}</div>
              ${mark}
            </div>`;
        };

        let body = '';
        if (isTwoCol && partQs.length >= 6) {
          const half = Math.ceil(partQs.length / 2);
          body = `
            <div class="omr-columns omr-two-col">
              <div class="omr-col">
                <div class="omr-col-head"><span>#</span><div class="omr-col-letters"><span>A</span><span>B</span><span>C</span><span>${isPart2 ? '' : 'D'}</span></div><span></span></div>
                ${partQs.slice(0, half).map((q, idx) => buildRow(q, idx)).join('')}
              </div>
              <div class="omr-col">
                <div class="omr-col-head"><span>#</span><div class="omr-col-letters"><span>A</span><span>B</span><span>C</span><span>${isPart2 ? '' : 'D'}</span></div><span></span></div>
                ${partQs.slice(half).map((q, idx) => buildRow(q, idx + half)).join('')}
              </div>
            </div>`;
        } else {
          body = `
            <div class="omr-columns omr-one-col">
              <div class="omr-col">
                <div class="omr-col-head"><span>#</span><div class="omr-col-letters"><span>A</span><span>B</span><span>C</span><span>${isPart2 ? '' : 'D'}</span></div><span></span></div>
                ${partQs.map((q, idx) => buildRow(q, idx)).join('')}
              </div>
            </div>`;
        }

        return `
          <div class="omr-part-block">
            <div class="ets-part-divider omr-part-bar">
              <span>PART ${r.part} · ${r.label.replace(/^Part \d+:\s*/i, '')}</span>
              <span class="omr-part-progress">Đúng ${pCorrect}/${partQs.length}</span>
            </div>
            ${body}
          </div>`;
      }).filter(Boolean).join('');

      if (!partsHtml) return '<div class="empty-state">Không có câu nào khớp bộ lọc này.</div>';
      return `
        <div class="omr-sheet-paper">
          <div class="omr-paper-header">
            <div class="omr-brand-tag">PHIẾU ĐÃ CHẤM ĐIỂM · Bấm số câu để mở trang PDF</div>
            <div class="omr-review-legend">
              <span class="omr-dot-leg ok"><i></i> Bạn chọn đúng</span>
              <span class="omr-dot-leg bad"><i></i> Bạn chọn sai</span>
              <span class="omr-dot-leg key"><i></i> Đáp án đúng</span>
            </div>
          </div>
          ${partsHtml}
        </div>`;
    };

    const buildReviewList = () => {
      const items = qNums.map((q) => {
        const part = etsPartOf(q);
        const userAns = record.answers[q] || '';
        const key = (keys && keys[q]) || '';
        const status = !userAns ? 'blank' : (key ? (userAns === key ? 'correct' : 'wrong') : 'blank');
        const isFlag = flaggedSet.has(q);
        if (filterMode === 'wrong' && status !== 'wrong') return '';
        if (filterMode === 'blank' && status !== 'blank') return '';
        if (filterMode === 'flagged' && !isFlag) return '';
        const noteKey = `${testNum}:${q}`;
        const noteVal = (state.etsNotes && state.etsNotes[noteKey]) || '';
        return `
          <div class="ets-review-item is-${status}">
            <div class="ets-review-top">
              <div>
                <strong>Câu ${q}</strong>
                <button type="button" class="ets-part-jump-btn" style="margin-left:6px;" data-rev-jump-part="${part}" title="Mở trang PDF Part ${part}">Part ${part} ↗</button>
                <button type="button" class="ets-part-jump-btn ets-ai-mini-btn" style="margin-left:4px;" data-ets-ai-open="${testNum}" data-ets-ai-q="${q}" data-ets-ai-user="${esc(userAns)}" title="Hỏi Trợ lý AI giải thích câu ${q}">🤖 AI</button>
                <span class="badge ${status === 'correct' ? 'badge-mastered' : status === 'wrong' ? 'badge-danger' : 'badge-learning'}" style="margin-left:4px;">
                  ${!key ? 'Chưa có key' : status === 'correct' ? 'Đúng' : status === 'wrong' ? 'Sai' : 'Bỏ trống'}
                </span>
                ${isFlag ? '<span title="Đã đánh dấu">🚩</span>' : ''}
              </div>
              <span class="small muted">Chọn: <strong>${userAns || '—'}</strong> · Đúng: <strong class="text-success">${key || '—'}</strong></span>
            </div>
            <input type="text" class="ets-note-input" data-ets-note="${noteKey}" value="${esc(noteVal)}" placeholder="Ghi chú lý do sai / từ vựng cần nhớ cho câu ${q}..." />
          </div>`;
      }).filter(Boolean);
      return items.length ? items.join('') : '<div class="empty-state">Không có câu nào khớp bộ lọc này.</div>';
    };

    pane.innerHTML = `
      <div class="ets-workspace${etsMobileAudioOpen ? ' is-mobile-audio-open' : ''}${etsMobileToolsOpen ? ' is-mobile-tools-open' : ''}${etsFocusPdfBarOpen ? ' is-focus-pdfbar-open' : ''}" data-mobile-layout="${etsMobileLayout}">
        <div class="ets-focus-microbar">
          <div class="ets-fm-seg" role="group" aria-label="Bố cục toàn màn hình">
            <button type="button" class="ets-fm-btn${etsMobileLayout === 'split' ? ' active' : ''}" data-ets-layout="split" title="Chia 2/3 PDF – 1/3 OMR">◫</button>
            <button type="button" class="ets-fm-btn${etsMobileLayout === 'pdf' ? ' active' : ''}" data-ets-layout="pdf" title="Full PDF">📄</button>
            <button type="button" class="ets-fm-btn${etsMobileLayout === 'sheet' ? ' active' : ''}" data-ets-layout="sheet" title="Full OMR">📝</button>
          </div>
          <span class="ets-fm-stat">T${testNum} · ✓${record.summary.correct}</span>
          <div class="ets-fm-right">
            <button type="button" class="ets-fm-btn" id="btnEtsFocusAudio" title="Mở / Ẩn Audio">🎧</button>
            <button type="button" class="ets-fm-btn${etsFocusPdfBarOpen ? ' is-open' : ''}" id="btnEtsFocusPdfBar" title="Mở / Ẩn thanh Part, Bút vẽ, Zoom">🛠</button>
            <button type="button" class="ets-fm-btn" data-ets-ai-open="${testNum}" title="Hỏi Trợ lý AI">🤖</button>
            <button type="button" class="ets-fm-btn is-exit ets-focus-icon-btn" data-ets-focus="1" title="Thoát chế độ Mở rộng">⤢</button>
          </div>
        </div>

        <div class="ets-mobile-header">
          <span class="badge ets-mh-badge">Chữa T${testNum}</span>
          <span class="small text-success"><strong>✓${record.summary.correct}</strong></span>
          <span class="small text-danger"><strong>✕${record.summary.wrong}</strong></span>
          <button type="button" class="btn btn-primary btn-sm ets-mh-action" id="btnCloseEtsReviewMobile">← Kết quả</button>
          <button type="button" class="btn btn-secondary btn-sm ets-mh-more ets-focus-icon-btn" data-ets-focus="1" title="Mở rộng tối đa Đề &amp; OMR">${isFocusMode() ? '⤢' : '⛶'}</button>
          <button type="button" class="btn btn-secondary btn-sm ets-mh-more${etsMobileToolsOpen ? ' is-open' : ''}" id="btnEtsMobileToolsToggle" title="Mở / Thu gọn công cụ">⚙</button>
        </div>

        <div class="ets-topbar-collapse">
          <div class="exam-topbar">
            <div class="exam-meta">
              <span class="badge">📄 Chữa bài: ${esc(record.partLabel)}</span>
              <span class="small text-success">Đúng: <strong>${record.summary.correct}</strong></span>
              <span class="small text-danger">Sai: <strong>${record.summary.wrong}</strong></span>
              <span class="small text-warning">Trống: <strong>${record.summary.blank}</strong></span>
            </div>
            <div class="exam-meta">
              <button type="button" class="btn btn-primary-soft btn-sm" data-ets-ai-open="${testNum}" title="Hỏi Trợ lý AI giải thích câu hỏi &amp; lưu từ vựng 1 chạm">🤖 Hỏi AI</button>
              <button type="button" class="btn btn-secondary btn-sm" data-quick-add-vocab="ETS 2022 Test ${testNum}">+ Lưu từ</button>
              <button type="button" class="btn btn-secondary btn-sm" data-ets-focus="1">${isFocusMode() ? '⤢ Hiện menu' : '⛶ Mở rộng'}</button>
              ${(record.summary.wrong + record.summary.blank) > 0 ? `<button type="button" class="btn btn-danger-soft btn-sm" data-ets-retry-mistakes="${testNum}">🔁 Làm lại câu sai</button>` : ''}
              <button type="button" class="btn btn-primary btn-sm" id="btnCloseEtsReview">← Quay lại Kết quả</button>
            </div>
          </div>
        </div>

        ${buildEtsMobileBarHtml({ isReview: true })}

        <div class="ets-audio-collapse">
          ${buildEtsAudioBarHtml(testNum)}
        </div>

        <div class="ets-split">
          <div class="ets-pdf-pane" id="etsReviewPdfPane"></div>
          <div class="ets-sheet-pane">
            <div class="ets-sheet-tabs">
              <button type="button" class="ets-tab-btn active" data-ets-rev-view="omr">📝 Tờ phiếu OMR</button>
              <button type="button" class="ets-tab-btn" data-ets-rev-view="list">📋 Danh sách &amp; Ghi chú</button>
            </div>
            <div class="ets-sheet-tabs" style="background:var(--surface);">
              <button type="button" class="ets-tab-btn active" data-ets-rev-filter="all">Tất cả (${qNums.length})</button>
              <button type="button" class="ets-tab-btn" data-ets-rev-filter="wrong">Sai (${record.summary.wrong})</button>
              <button type="button" class="ets-tab-btn" data-ets-rev-filter="blank">Trống (${record.summary.blank})</button>
              <button type="button" class="ets-tab-btn" data-ets-rev-filter="flagged">🚩 (${flaggedSet.size})</button>
            </div>
            <div class="ets-sheet-scroll" id="etsReviewList">${buildGradedOmrHtml()}</div>
          </div>
        </div>

        <button type="button" class="ets-smart-sheet-fab" id="btnEtsSmartSheet" title="Mở nhanh phiếu OMR chữa bài">
          📝 Mở phiếu chữa bài ▾
        </button>
      </div>
    `;

    activePdfViewer = mountEtsPdfViewer($('#etsReviewPdfPane', pane), testNum, pdfSrcBase, getEtsPartStartPage(testNum, firstPart));
    const reviewListenPart = (record.selectedParts || []).find((p) => p <= 4) || 1;
    bindEtsAudioPlayer(pane, testNum, { initialPart: reviewListenPart });
    bindEtsMobileWorkspace(pane, { isReview: true });

    const bindReviewItems = () => {
      $$('[data-rev-jump-part]', pane).forEach((b) => {
        b.onclick = () => {
          if (activePdfViewer) activePdfViewer.jumpToPage(getEtsPartStartPage(testNum, b.dataset.revJumpPart));
        };
      });
      $$('[data-ets-note]', pane).forEach((inp) => {
        inp.oninput = () => {
          if (!state.etsNotes) state.etsNotes = {};
          const v = inp.value.trim();
          if (v) state.etsNotes[inp.dataset.etsNote] = inp.value;
          else delete state.etsNotes[inp.dataset.etsNote];
          saveState();
        };
      });
    };
    bindReviewItems();

    const refreshReviewBody = () => {
      const listEl = $('#etsReviewList', pane);
      if (listEl) {
        listEl.innerHTML = reviewViewMode === 'omr' ? buildGradedOmrHtml() : buildReviewList();
        listEl.scrollTop = 0;
        bindReviewItems();
      }
    };

    $$('[data-ets-rev-view]', pane).forEach((btn) => {
      btn.onclick = () => {
        reviewViewMode = btn.dataset.etsRevView;
        $$('[data-ets-rev-view]', pane).forEach((b) => b.classList.toggle('active', b === btn));
        refreshReviewBody();
      };
    });

    $$('[data-ets-rev-filter]', pane).forEach((btn) => {
      btn.onclick = () => {
        filterMode = btn.dataset.etsRevFilter;
        $$('[data-ets-rev-filter]', pane).forEach((b) => b.classList.toggle('active', b === btn));
        refreshReviewBody();
      };
    });

    const closeReview = () => {
      stopEtsAudio();
      activeEtsReviewId = null;
      if (activePdfViewer) { activePdfViewer.destroy(); activePdfViewer = null; }
      setFocusMode(false);
      navigateTo('results');
    };
    $('#btnCloseEtsReview', pane).onclick = closeReview;
    const closeRevMob = $('#btnCloseEtsReviewMobile', pane);
    if (closeRevMob) closeRevMob.onclick = closeReview;
  }

  function getEtsQuestionNumbers(parts) {
    const allowed = new Set(parts && parts.length ? parts : [1, 2, 3, 4, 5, 6, 7]);
    const nums = [];
    ETS_PART_RANGES.forEach((r) => {
      if (allowed.has(r.part)) {
        for (let q = r.start; q <= r.end; q++) nums.push(q);
      }
    });
    return nums;
  }

  function formatEtsScopeLabel(parts) {
    const sorted = [...new Set(parts && parts.length ? parts : [1, 2, 3, 4, 5, 6, 7])].sort((a, b) => a - b);
    if (sorted.length === 7) return 'Full Test';
    if (sorted.join(',') === '1,2,3,4') return 'Listening (P1–P4)';
    if (sorted.join(',') === '5,6,7') return 'Reading (P5–P7)';
    return `Part ${sorted.join(', ')}`;
  }

  function getEtsScopeMinutes(parts) {
    return (parts && parts.length ? parts : [1, 2, 3, 4, 5, 6, 7])
      .reduce((sum, p) => sum + (ETS_PART_MINUTES[p] || 0), 0);
  }

  function renderEtsScopeSelector() {
    const chipsEl = $('#etsScopeChips');
    const summaryEl = $('#etsScopeSummary');
    if (!chipsEl || !summaryEl) return;

    chipsEl.innerHTML = ETS_PART_RANGES.map((r) => {
      const active = etsSelectedParts.includes(r.part);
      const count = r.end - r.start + 1;
      return `<button type="button" class="ets-part-chip ${active ? 'active' : ''}" data-ets-chip="${r.part}">Part ${r.part} (${count} câu)</button>`;
    }).join('');

    const qCount = getEtsQuestionNumbers(etsSelectedParts).length;
    const mins = getEtsScopeMinutes(etsSelectedParts);
    summaryEl.innerHTML = `Đang chọn: <strong>${esc(formatEtsScopeLabel(etsSelectedParts))}</strong> (${qCount} câu · ${mins} phút)`;

    $$('[data-ets-chip]', chipsEl).forEach((btn) => {
      btn.onclick = () => {
        const p = Number(btn.dataset.etsChip);
        if (etsSelectedParts.includes(p)) {
          if (etsSelectedParts.length === 1) {
            showToast('Phải chọn ít nhất 1 Part để làm bài.', 'warning');
            return;
          }
          etsSelectedParts = etsSelectedParts.filter((x) => x !== p);
        } else {
          etsSelectedParts = [...etsSelectedParts, p].sort((a, b) => a - b);
        }
        renderEtsScopeSelector();
      };
    });

    $$('[data-ets-preset]').forEach((btn) => {
      btn.onclick = () => {
        const mode = btn.dataset.etsPreset;
        if (mode === 'all') etsSelectedParts = [1, 2, 3, 4, 5, 6, 7];
        else if (mode === 'listening') etsSelectedParts = [1, 2, 3, 4];
        else if (mode === 'reading') etsSelectedParts = [5, 6, 7];
        renderEtsScopeSelector();
      };
    });
  }

  function etsPartOf(qNum) {
    const found = ETS_PART_RANGES.find((r) => qNum >= r.start && qNum <= r.end);
    return found ? found.part : 7;
  }

  function getEtsKeyData(testNum) {
    const userEntry = state.etsKeys && state.etsKeys[testNum];
    const builtIn = builtInEtsKeys && builtInEtsKeys[testNum];
    const entry = (userEntry && Object.keys(userEntry.answers || {}).length > 0) ? userEntry : (builtIn || {});
    return { startPage: entry.startPage || '', answers: entry.answers || {} };
  }

  function parseEtsAnswerKeyText(raw) {
    const out = {};
    const text = String(raw || '').toUpperCase();
    // Try numbered pairs first: "1.A", "1 A", "1) A", "1-A"
    const numbered = [...text.matchAll(/(?:^|[\s,;|])(\d{1,3})\s*[.):\-]?\s*([ABCD])(?=$|[\s,;|])/g)];
    if (numbered.length >= 10) {
      numbered.forEach((m) => {
        const n = Number(m[1]);
        if (n >= 1 && n <= 200) out[n] = m[2];
      });
      return out;
    }
    // Fallback: sequential A/B/C/D tokens (supports continuous "ABCD..." or one per line)
    const letters = text.match(/[ABCD]/g) || [];
    letters.slice(0, 200).forEach((ch, idx) => { out[idx + 1] = ch; });
    return out;
  }

  function clearEtsTimer() {
    if (etsTimerHandle) {
      clearInterval(etsTimerHandle);
      etsTimerHandle = null;
    }
  }

  function startEtsTimer() {
    clearEtsTimer();
    etsTimerHandle = setInterval(() => {
      const s = state.activeEts;
      if (!s) { clearEtsTimer(); return; }
      s.remainingSec = Math.max(0, (s.remainingSec || 0) - 1);
      if (s.remainingSec === 600 && !s.warned10) {
        s.warned10 = true;
        showToast('⚠️ Cảnh báo ETS: Còn 10 phút làm bài!', 'warning');
      }
      if (s.remainingSec === 300 && !s.warned5) {
        s.warned5 = true;
        showToast('⏰ Cảnh báo ETS: Còn 5 phút làm bài!', 'danger');
      }
      saveState();
      const tEl = $('#etsTimer');
      const tCls = `timer-pill ${s.remainingSec <= 300 ? 'danger' : s.remainingSec <= 600 ? 'warn' : ''}`;
      if (tEl) {
        tEl.textContent = formatTime(s.remainingSec);
        tEl.className = tCls;
      }
      const mTimer = $('#btnEtsMobileTimer');
      if (mTimer) {
        mTimer.textContent = `${s.timerRunning ? '⏸' : '▶'} ${formatTime(s.remainingSec)}`;
        mTimer.className = `${tCls} ets-mh-timer`;
      }
      const fmTimer = $('#btnEtsFocusTimer');
      if (fmTimer) {
        fmTimer.textContent = `${s.timerRunning ? '⏸' : '▶'} ${formatTime(s.remainingSec)}`;
        fmTimer.className = `ets-fm-timer ${s.remainingSec <= 300 ? 'danger' : s.remainingSec <= 600 ? 'warn' : ''}`;
      }
      if (s.remainingSec <= 0) {
        clearEtsTimer();
        showToast('Hết giờ làm bài — Tự động nộp và chấm điểm!', 'warning');
        gradeEtsSession(s);
        navigateTo('results');
      }
    }, 1000);
  }

  function isTeacherOrAdmin() {
    return Boolean(cloudProfile && (cloudProfile.role === 'admin' || cloudProfile.role === 'teacher'));
  }

  function getEtsPartStatsMap() {
    // Returns map[testNum][part] = { attempts, bestPct, bestCorrect, total }
    const map = {};
    for (let t = 1; t <= 10; t++) {
      map[t] = {};
      for (let p = 1; p <= 7; p++) {
        const r = ETS_PART_RANGES[p - 1];
        map[t][p] = { attempts: 0, bestPct: null, bestCorrect: 0, total: r.end - r.start + 1 };
      }
    }
    (state.history || []).forEach((h) => {
      if (h.mode !== 'ets2022' || !h.etsTestNum || !h.partBreakdown) return;
      const t = Number(h.etsTestNum);
      if (!map[t]) return;
      for (let p = 1; p <= 7; p++) {
        const pb = h.partBreakdown[p];
        if (!pb || !pb.total) continue;
        // Only count as a part attempt if user actually answered at least 1 question in this part
        if ((pb.correct + pb.wrong) === 0) continue;
        const pct = Math.round((pb.correct / pb.total) * 100);
        const cur = map[t][p];
        cur.attempts += 1;
        if (cur.bestPct === null || pct > cur.bestPct) {
          cur.bestPct = pct;
          cur.bestCorrect = pb.correct;
          cur.total = pb.total;
        }
      }
    });
    return map;
  }

  function renderEtsByPartView(partStatsMap, mistakesMap) {
    const wrap = $('#etsByPartWrap');
    if (!wrap) return;
    const activePart = Math.min(7, Math.max(1, Number(etsFocusedPart) || 5));
    const range = ETS_PART_RANGES[activePart - 1];
    const partQCount = range.end - range.start + 1;
    const partMins = ETS_PART_MINUTES[activePart] || 15;
    const info = PART_INFO[activePart];

    const partTabsHtml = ETS_PART_RANGES.map((r) => {
      const doneTests = Array.from({ length: 10 }, (_, i) => partStatsMap[i + 1][r.part].bestPct !== null).filter(Boolean).length;
      const qCnt = r.end - r.start + 1;
      return `
        <button type="button" class="ets-bypart-tab ${r.part === activePart ? 'active' : ''}" data-ets-focus-part="${r.part}">
          <div class="ets-bypart-tab-top">
            <strong>Part ${r.part}</strong>
            <span class="ets-bypart-sec ${r.section === 'listening' ? 'is-l' : 'is-r'}">${r.section === 'listening' ? 'L' : 'R'}</span>
          </div>
          <div class="small muted">${qCnt} câu · ${ETS_PART_MINUTES[r.part]}p</div>
          <div class="ets-bypart-done">${doneTests}/10 đề</div>
        </button>`;
    }).join('');

    const testCardsHtml = Array.from({ length: 10 }, (_, idx) => {
      const t = idx + 1;
      const st = partStatsMap[t][activePart];
      const kd = getEtsKeyData(t);
      let partKeys = 0;
      for (let q = range.start; q <= range.end; q++) {
        if (kd.answers && kd.answers[q]) partKeys++;
      }
      const partMistakes = (mistakesMap[t] || []).filter((q) => q >= range.start && q <= range.end);
      const startPg = getEtsPartStartPage(t, activePart);
      const badgeCls = st.bestPct === null ? 'badge-new' : st.bestPct >= 70 ? 'badge-mastered' : 'badge-learning';
      const badgeTxt = st.bestPct === null ? 'Chưa luyện' : `Cao nhất: ${st.bestCorrect}/${st.total} (${st.bestPct}%)`;

      return `
        <div class="ets-card ets-part-drill-card">
          <div class="ets-card-top">
            <h4>Test ${t} — Part ${activePart}</h4>
            <span class="badge ${badgeCls}">${badgeTxt}</span>
          </div>
          <div class="small muted">
            <div>Câu <strong>${range.start}–${range.end}</strong> (${partQCount} câu · ${partMins} phút) · Trang PDF: <strong>${startPg}</strong></div>
            <div>Key: <strong>${partKeys}/${partQCount}</strong> · Đã làm: <strong>${st.attempts}</strong> lần${partMistakes.length ? ` · <span class="text-danger"><strong>🔴 ${partMistakes.length} câu sai</strong></span>` : ''}</div>
          </div>
          <div class="ets-card-actions" style="flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" data-ets-start="${t}" data-ets-parts="${activePart}">▶ Làm Part ${activePart}</button>
            ${partMistakes.length ? `<button type="button" class="btn btn-danger-soft btn-sm" data-ets-retry-mistakes="${t}" data-ets-retry-part="${activePart}">🔁 Ôn ${partMistakes.length} câu sai</button>` : ''}
          </div>
        </div>`;
    }).join('');

    wrap.innerHTML = `
      <div class="ets-bypart-tabs">${partTabsHtml}</div>
      <div class="card ets-bypart-banner">
        <div>
          <h3 style="margin:0 0 4px;">🎯 ${esc(info ? info.name : range.label)}</h3>
          <p class="small muted" style="margin:0;">${esc(info ? info.desc : '')} · Phạm vi <strong>câu ${range.start}–${range.end}</strong> (${partQCount} câu · gợi ý ${partMins} phút/đề). Chọn bất kỳ đề nào bên dưới để ôn tập trung đúng Part ${activePart}.</p>
        </div>
      </div>
      <div class="ets-grid">${testCardsHtml}</div>
    `;

    $$('[data-ets-focus-part]', wrap).forEach((btn) => {
      btn.onclick = () => {
        etsFocusedPart = Number(btn.dataset.etsFocusPart) || 1;
        saveNavSession();
        renderEtsByPartView(partStatsMap, mistakesMap);
      };
    });
  }

  function renderEtsView() {
    const menu = $('#etsMenu');
    const runner = $('#etsRunner');
    const reviewPane = $('#etsReviewPane');
    if (!menu || !runner) return;

    if (activeEtsReviewId) {
      const rec = state.history.find((h) => h.id === activeEtsReviewId && h.mode === 'ets2022');
      if (rec && reviewPane) {
        clearEtsTimer();
        stopEtsAudio();
        menu.classList.add('hidden');
        runner.classList.add('hidden');
        runner.innerHTML = '';
        reviewPane.classList.remove('hidden');
        renderEtsReviewPane(rec);
        return;
      }
      activeEtsReviewId = null;
    }

    if (reviewPane) {
      reviewPane.classList.add('hidden');
      reviewPane.innerHTML = '';
    }

    if (state.activeEts) {
      menu.classList.add('hidden');
      runner.classList.remove('hidden');
      if (state.activeEts.timerRunning) startEtsTimer(); else clearEtsTimer();
      renderEtsRunner();
      return;
    }

    clearEtsTimer();
    stopEtsAudio();
    etsAudioActions = null;
    etsTeacherReveal = false;
    if (activePdfViewer) { activePdfViewer.destroy(); activePdfViewer = null; }
    setFocusMode(false);
    menu.classList.remove('hidden');
    runner.classList.add('hidden');
    runner.innerHTML = '';

    const partStatsMap = getEtsPartStatsMap();
    const mistakesMap = getEtsMistakesByTest();

    // Sync menu mode tabs (By Test vs By Part)
    $$('[data-ets-menu-mode]').forEach((b) => {
      const active = b.dataset.etsMenuMode === etsMenuMode;
      b.classList.toggle('btn-primary', active);
      b.classList.toggle('btn-secondary', !active);
      b.onclick = () => {
        etsMenuMode = b.dataset.etsMenuMode;
        saveNavSession();
        renderEtsView();
      };
    });
    const byTestWrap = $('#etsByTestWrap');
    const byPartWrap = $('#etsByPartWrap');
    if (byTestWrap) byTestWrap.classList.toggle('hidden', etsMenuMode !== 'tests');
    if (byPartWrap) byPartWrap.classList.toggle('hidden', etsMenuMode !== 'bypart');

    if (etsMenuMode === 'bypart') {
      renderEtsByPartView(partStatsMap, mistakesMap);
      return;
    }

    renderEtsScopeSelector();
    renderEtsMistakePanel(mistakesMap);

    const grid = $('#etsTestsGrid');
    grid.innerHTML = Array.from({ length: 10 }, (_, idx) => {
      const t = idx + 1;
      const kd = getEtsKeyData(t);
      const pdfFile = getEtsPdfPath(t);
      const keyCount = Object.keys(kd.answers).length;
      const attempts = state.history.filter((h) => h.mode === 'ets2022' && h.etsTestNum === t);
      const best = attempts.length ? Math.max(...attempts.map((a) => a.totalScore || 0)) : null;
      const vStats = getEtsVocabStats(t);
      const mCount = (mistakesMap[t] || []).length;

      const quickPartBtns = ETS_PART_RANGES.map((r) => {
        const ps = partStatsMap[t][r.part];
        const stCls = ps.bestPct === null ? '' : ps.bestPct >= 70 ? ' is-good' : ' is-warn';
        const tip = ps.bestPct !== null
          ? `Part ${r.part} (${r.start}–${r.end}) · Cao nhất ${ps.bestCorrect}/${ps.total} (${ps.bestPct}%) — Bấm để làm riêng Part ${r.part}`
          : `Làm riêng Part ${r.part} (${r.start}–${r.end} · ${ETS_PART_MINUTES[r.part]} phút)`;
        return `<button type="button" class="ets-qpart-btn${stCls}" data-ets-start="${t}" data-ets-parts="${r.part}" title="${esc(tip)}">P${r.part}${ps.bestPct !== null ? `<span class="ets-qpart-pct">${ps.bestPct}%</span>` : ''}</button>`;
      }).join('');

      return `
        <div class="ets-card">
          <div class="ets-card-top">
            <h4>Test ${t}</h4>
            <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
              ${mCount > 0 ? `<span class="badge badge-danger" title="Số câu sai chưa khắc phục">🔴 ${mCount} sai</span>` : ''}
              <span class="badge ${keyCount === 200 ? 'badge-mastered' : keyCount > 0 ? 'badge-learning' : 'badge-new'}">
                ${keyCount}/200 Key
              </span>
            </div>
          </div>
          <div class="small muted">
            <div>File: <a href="${esc(pdfFile)}" target="_blank" rel="noopener"><strong>ETS-2022-Test-${String(t).padStart(2, '0')}.pdf</strong> ↗</a></div>
            <div>Đã làm: <strong>${attempts.length}</strong> lần · Full cao nhất: <strong>${best !== null && best > 0 ? best + '/990' : '—'}</strong></div>
            <div>Từ vựng: <strong>${vStats.mastered}/${vStats.total}</strong> đã thuộc</div>
          </div>
          <div class="ets-card-parts">
            <div class="ets-card-parts-head">
              <span class="small muted">Tách nhanh từng Part:</span>
              <div class="ets-card-cluster-btns">
                <button type="button" class="ets-cluster-btn" data-ets-start="${t}" data-ets-parts="1,2,3,4" title="Làm riêng cụm Listening (Part 1–4 · 100 câu · 45 phút)">🎧 L(1–4)</button>
                <button type="button" class="ets-cluster-btn" data-ets-start="${t}" data-ets-parts="5,6,7" title="Làm riêng cụm Reading (Part 5–7 · 100 câu · 75 phút)">📖 R(5–7)</button>
              </div>
            </div>
            <div class="ets-qpart-grid">${quickPartBtns}</div>
          </div>
          <div class="ets-card-actions" style="flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" data-ets-start="${t}">Làm đề</button>
            <button class="btn btn-secondary btn-sm" data-ets-vocab="${t}">📚 Ôn từ</button>
            <button class="btn btn-ghost btn-sm" data-ets-key="${t}" title="Xem / Sửa Answer Key">🔑 Key</button>
          </div>
        </div>`;
    }).join('');
  }

  function startEtsTest(testNum, overrideParts = null) {
    const kd = getEtsKeyData(testNum);
    let parts;
    if (Array.isArray(overrideParts) && overrideParts.length) {
      parts = [...new Set(overrideParts.map(Number).filter((p) => p >= 1 && p <= 7))].sort((a, b) => a - b);
    } else {
      parts = etsSelectedParts.length ? [...etsSelectedParts].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7];
    }
    const hasListening = parts.some((p) => p <= 4);
    const mins = getEtsScopeMinutes(parts);
    const isFull = parts.length === 7;
    const initialPage = isFull
      ? (kd.startPage ? Number(kd.startPage) : getEtsPartStartPage(testNum, 1))
      : getEtsPartStartPage(testNum, parts[0]);
    etsTeacherReveal = false;
    state.activeEts = {
      testNum: Number(testNum),
      selectedParts: parts,
      gradedParts: {},
      tab: hasListening ? 'listening' : 'reading',
      pdfPage: initialPage,
      remainingSec: mins * 60,
      timerRunning: false,
      hasStartedTimer: false,
      warned10: false,
      warned5: false,
      answers: {},
      flagged: [],
      startedAt: Date.now()
    };
    saveState();
    renderEtsView();
  }

  function openEtsKeyModal(testNum) {
    etsKeyEditingTest = Number(testNum);
    const kd = getEtsKeyData(testNum);
    $('#etsKeyTitle').textContent = `Nhập Answer Key — ETS 2022 Test ${testNum}`;
    $('#etsKeyStartPage').value = kd.startPage || '';
    const formatted = Object.keys(kd.answers)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => `${k}.${kd.answers[k]}`)
      .join(' ');
    $('#etsKeyTextarea').value = formatted;
    $('#etsKeyDetected').textContent = `Nhận diện: ${Object.keys(kd.answers).length} / 200`;
    $('#etsKeyModal').classList.remove('hidden');
  }

  function getSessionQuestionNumbers(session) {
    if (session && Array.isArray(session.customQuestions) && session.customQuestions.length) {
      return [...session.customQuestions].map(Number).sort((a, b) => a - b);
    }
    const parts = session && session.selectedParts && session.selectedParts.length ? session.selectedParts : [1, 2, 3, 4, 5, 6, 7];
    return getEtsQuestionNumbers(parts);
  }

  function gradeEtsSession(session) {
    const kd = getEtsKeyData(session.testNum);
    const keys = kd.answers || {};
    const parts = session.selectedParts && session.selectedParts.length ? session.selectedParts : [1, 2, 3, 4, 5, 6, 7];
    const qNums = getSessionQuestionNumbers(session);
    const totalQ = qNums.length;
    const isFull = totalQ === 200 && !session.isMistakeRetry;

    let correct = 0, wrong = 0, blank = 0;
    let lCorrect = 0, rCorrect = 0;
    const partBreakdown = {};
    for (let p = 1; p <= 7; p++) partBreakdown[p] = { total: 0, correct: 0, wrong: 0, blank: 0 };

    for (const q of qNums) {
      const part = etsPartOf(q);
      partBreakdown[part].total += 1;
      const userAns = session.answers[q];
      const key = keys[q];
      if (!userAns) {
        blank += 1;
        partBreakdown[part].blank += 1;
      } else if (key && userAns === key) {
        correct += 1;
        partBreakdown[part].correct += 1;
        if (q <= 100) lCorrect += 1; else rCorrect += 1;
      } else {
        wrong += 1;
        partBreakdown[part].wrong += 1;
      }
    }

    const accuracy = totalQ ? Math.round((correct / totalQ) * 100) : 0;
    const hasKeys = Object.keys(keys).length > 0;
    const listeningScore = (hasKeys && isFull) ? interpolateScore(questionBank.scoreConversion?.listening, (lCorrect / 100) * 100) : null;
    const readingScore = (hasKeys && isFull) ? interpolateScore(questionBank.scoreConversion?.reading, (rCorrect / 100) * 100) : null;
    const totalScore = (hasKeys && isFull) ? (listeningScore + readingScore) : null;
    const scopeLabel = session.isMistakeRetry ? `Làm lại ${totalQ} câu sai` : formatEtsScopeLabel(parts);

    const record = {
      id: 'ets_' + Date.now(),
      mode: 'ets2022',
      etsTestNum: session.testNum,
      partLabel: isFull ? `ETS 2022 — Test ${session.testNum}` : `ETS 2022 — Test ${session.testNum} (${scopeLabel})`,
      submittedAt: new Date().toISOString(),
      questionIds: qNums.map((n) => String(n)),
      answers: { ...session.answers },
      answerKeySnapshot: { ...keys },
      flagged: [...session.flagged],
      summary: { total: totalQ, correct, wrong, blank, accuracy },
      partBreakdown,
      listeningScore,
      readingScore,
      totalScore
    };

    state.history.unshift(record);
    state.activeEts = null;
    logDaily('exams', 1);
    saveState();
    touchStreak();
    clearEtsTimer();
    selectedResultId = record.id;
    return record;
  }

  function buildEtsSheetHtml(s) {
    const qSet = new Set(getSessionQuestionNumbers(s));
    const ranges = ETS_PART_RANGES.filter((r) => r.section === s.tab);
    const isTwoCol = s.sheetCols ? s.sheetCols === 2 : window.innerWidth > 480;
    const sectionTitle = s.tab === 'listening' ? 'LISTENING COMPREHENSION (1–100)' : 'READING COMPREHENSION (101–200)';
    const tabQs = Array.from(qSet).filter((q) => (s.tab === 'listening' ? q <= 100 : q >= 101));
    const tabAnswered = tabQs.filter((q) => Boolean(s.answers[q])).length;

    const headerHtml = `
      <div class="omr-paper-header">
        <div class="omr-paper-title-row">
          <div>
            <div class="omr-brand-tag">TOEIC® PRACTICE ANSWER SHEET</div>
            <div class="omr-section-title">${sectionTitle}</div>
          </div>
          <div class="omr-header-actions">
            <span class="omr-live-count" id="omrTabCount">${tabAnswered}/${tabQs.length}</span>
            <button type="button" class="btn btn-sm btn-secondary omr-col-toggle" id="btnOmrColToggle" title="Đổi bố cục 1 cột / 2 cột như tờ thi thật">
              ${isTwoCol ? '▤ 2 cột' : '☰ 1 cột'}
            </button>
          </div>
        </div>
        <div class="omr-instructions">
          <span class="omr-sample-bubble filled"></span> Tô chọn đáp án · Bấm lại để tẩy · Part 2 chỉ có A–C
        </div>
      </div>`;

    const partsHtml = ranges.map((r) => {
      const partQs = [];
      for (let q = r.start; q <= r.end; q++) {
        if (qSet.has(q)) partQs.push(q);
      }
      if (!partQs.length) return '';
      const partDone = partQs.filter((q) => Boolean(s.answers[q])).length;
      const isPart2 = r.part === 2;
      const gradedInfo = s.gradedParts && s.gradedParts[r.part];
      const keys = getEtsKeyData(s.testNum).answers || {};
      const hasPartKey = partQs.some((q) => Boolean(keys[q]));
      const showAnswers = Boolean(gradedInfo || etsTeacherReveal);
      const isSinglePartSession = !s.isMistakeRetry && Array.isArray(s.selectedParts) && s.selectedParts.length === 1;

      const buildRow = (q, localIdx) => {
        const picked = s.answers[q] || '';
        const kAns = keys[q] || '';
        const isFlag = s.flagged.includes(q);
        const bandAlt = Math.floor(localIdx / 5) % 2 === 1 ? ' omr-band-alt' : '';
        const groupEnd = (localIdx + 1) % 5 === 0 ? ' omr-group-end' : '';
        const answeredCls = picked ? ' is-answered' : '';
        const bubbles = LETTERS.map((l) => {
          if (isPart2 && l === 'D') {
            return `<span class="omr-bubble omr-bubble-na" aria-hidden="true">·</span>`;
          }
          let cls = 'ets-opt omr-bubble';
          if (showAnswers) {
            if (picked === l && kAns === l) cls += ' omr-correct';
            else if (picked === l && kAns && picked !== kAns) cls += ' omr-wrong';
            else if (kAns === l && picked !== kAns) cls += ' omr-key-hint';
            else if (picked === l) cls += ' selected';
          } else if (picked === l) {
            cls += ' selected';
          }
          const dis = gradedInfo ? ' disabled' : '';
          return `<button type="button" class="${cls}" data-ets-pick="${q}:${l}" aria-label="Câu ${q} đáp án ${l}"${dis}>${l}</button>`;
        }).join('');

        let tailHtml = `<button type="button" class="ets-flag omr-flag ${isFlag ? 'flagged' : ''}" data-ets-flag="${q}" title="Đánh dấu xem lại">⚑</button>`;
        if (gradedInfo) {
          const st = !picked ? 'blank' : (kAns ? (picked === kAns ? 'ok' : 'bad') : 'blank');
          tailHtml = st === 'ok'
            ? '<span class="omr-status-mark ok" title="Đúng">✓</span>'
            : st === 'bad'
              ? '<span class="omr-status-mark bad" title="Sai">✕</span>'
              : '<span class="omr-status-mark blank" title="Bỏ trống">–</span>';
        }

        return `
          <div class="ets-row omr-row${bandAlt}${groupEnd}${answeredCls}${gradedInfo ? ' is-part-graded' : ''}" data-omr-part="${r.part}" data-ets-qrow="${q}">
            <span class="ets-qnum omr-qnum" title="Câu ${q}">${q}</span>
            <div class="omr-bubbles">${bubbles}</div>
            ${tailHtml}
          </div>`;
      };

      let gridBody = '';
      if (isTwoCol && partQs.length >= 6) {
        const half = Math.ceil(partQs.length / 2);
        const leftQs = partQs.slice(0, half);
        const rightQs = partQs.slice(half);
        gridBody = `
          <div class="omr-columns omr-two-col">
            <div class="omr-col">
              <div class="omr-col-head"><span>#</span><div class="omr-col-letters"><span>A</span><span>B</span><span>C</span><span>${isPart2 ? '' : 'D'}</span></div><span></span></div>
              ${leftQs.map((q, idx) => buildRow(q, idx)).join('')}
            </div>
            <div class="omr-col">
              <div class="omr-col-head"><span>#</span><div class="omr-col-letters"><span>A</span><span>B</span><span>C</span><span>${isPart2 ? '' : 'D'}</span></div><span></span></div>
              ${rightQs.map((q, idx) => buildRow(q, idx + half)).join('')}
            </div>
          </div>`;
      } else {
        gridBody = `
          <div class="omr-columns omr-one-col">
            <div class="omr-col">
              <div class="omr-col-head"><span>#</span><div class="omr-col-letters"><span>A</span><span>B</span><span>C</span><span>${isPart2 ? '' : 'D'}</span></div><span></span></div>
              ${partQs.map((q, idx) => buildRow(q, idx)).join('')}
            </div>
          </div>`;
      }

      const partActionsHtml = gradedInfo
        ? `<div class="omr-part-actions">
            <span class="omr-part-score ${gradedInfo.accuracy >= 70 ? 'is-good' : 'is-warn'}">${gradedInfo.correct}/${gradedInfo.total} (${gradedInfo.accuracy}%)</span>
            <button type="button" class="omr-part-mini-btn" data-ets-reset-part="${r.part}" title="Xóa đáp án Part ${r.part} để làm lại riêng Part này">↻ Làm lại</button>
          </div>`
        : `<div class="omr-part-actions">
            <span class="omr-part-progress" data-omr-part-count="${r.part}">${partDone}/${partQs.length}</span>
            ${hasPartKey ? `<button type="button" class="omr-part-mini-btn is-grade" data-ets-grade-part="${r.part}" title="Chấm điểm ngay riêng Part ${r.part} mà không cần nộp toàn đề"${partDone === 0 ? ' disabled' : ''}>✓ Chấm P${r.part}</button>` : ''}
          </div>`;

      const nextContinueHtml = (gradedInfo && isSinglePartSession)
        ? `<div class="omr-part-next-bar">
            <span class="small">🎉 <strong>Part ${r.part}</strong>: Đúng <strong>${gradedInfo.correct}/${gradedInfo.total}</strong> (${gradedInfo.accuracy}%)</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${r.part < 7 ? `<button type="button" class="btn btn-primary btn-sm" data-ets-jump-next-part="${r.part + 1}">Làm tiếp Part ${r.part + 1} →</button>` : ''}
              ${s.testNum < 10 ? `<button type="button" class="btn btn-secondary btn-sm" data-ets-start="${s.testNum + 1}" data-ets-parts="${r.part}">Test ${s.testNum + 1} · P${r.part} →</button>` : ''}
            </div>
          </div>`
        : '';

      return `
        <div class="omr-part-block${gradedInfo ? ' is-graded-block' : ''}" data-omr-part-block="${r.part}">
          <div class="ets-part-divider omr-part-bar">
            <span>PART ${r.part} · ${r.label.replace(/^Part \d+:\s*/i, '')}${isPart2 ? ' (A–C)' : ''}</span>
            ${partActionsHtml}
          </div>
          ${gridBody}
          ${nextContinueHtml}
        </div>`;
    }).join('');

    return `<div class="omr-sheet-paper">${headerHtml}${partsHtml}</div>`;
  }

  function gradeSingleEtsPart(runner, s, partNum) {
    const p = Number(partNum);
    const range = ETS_PART_RANGES[p - 1];
    if (!range) return;
    const qSet = new Set(getSessionQuestionNumbers(s));
    const partQs = [];
    for (let q = range.start; q <= range.end; q++) {
      if (qSet.has(q)) partQs.push(q);
    }
    if (!partQs.length) return;
    const keys = getEtsKeyData(s.testNum).answers || {};
    let correct = 0, wrong = 0, blank = 0;
    const partAnswers = {};
    const partKeySnap = {};
    partQs.forEach((q) => {
      const u = s.answers[q];
      const k = keys[q];
      if (u) partAnswers[q] = u;
      if (k) partKeySnap[q] = k;
      if (!u) blank++;
      else if (k && u === k) correct++;
      else wrong++;
    });
    const total = partQs.length;
    const accuracy = total ? Math.round((correct / total) * 100) : 0;

    if (!s.gradedParts) s.gradedParts = {};
    s.gradedParts[p] = { correct, wrong, blank, total, accuracy, gradedAt: Date.now() };

    // Record this Part practice into history so Dashboard, Mistake Bank & Part badges update immediately
    const partBreakdown = {};
    for (let i = 1; i <= 7; i++) partBreakdown[i] = { total: 0, correct: 0, wrong: 0, blank: 0 };
    partBreakdown[p] = { total, correct, wrong, blank };
    const record = {
      id: `ets_p${p}_${Date.now()}`,
      mode: 'ets2022',
      etsTestNum: s.testNum,
      partLabel: `ETS 2022 — Test ${s.testNum} (Part ${p})`,
      submittedAt: new Date().toISOString(),
      questionIds: partQs.map(String),
      answers: partAnswers,
      answerKeySnapshot: partKeySnap,
      flagged: (s.flagged || []).filter((q) => q >= range.start && q <= range.end),
      summary: { total, correct, wrong, blank, accuracy },
      partBreakdown,
      listeningScore: null,
      readingScore: null,
      totalScore: null
    };
    state.history.unshift(record);
    logDaily('exams', 1);
    saveState();
    touchStreak();

    const scrollEl = $('#etsSheetScroll', runner);
    const prevTop = scrollEl ? scrollEl.scrollTop : 0;
    if (scrollEl) {
      scrollEl.innerHTML = buildEtsSheetHtml(s);
      scrollEl.scrollTop = prevTop;
      bindEtsSheetEvents(runner, s);
    }
    updateEtsSmartSheetLabels(runner, s);
    showToast(`✓ Đã chấm Part ${p}: ${correct}/${total} câu đúng (${accuracy}%)!`, accuracy >= 70 ? 'success' : 'warning');
  }

  async function resetSingleEtsPart(runner, s, partNum) {
    const p = Number(partNum);
    const range = ETS_PART_RANGES[p - 1];
    if (!range) return;
    const ok = await confirmDialog(`Làm lại Part ${p}?`, `Xóa toàn bộ đáp án bạn đã tô trong Part ${p} (câu ${range.start}–${range.end}) để làm lại riêng Part này? Các Part khác vẫn giữ nguyên.`, 'Làm lại');
    if (!ok) return;
    for (let q = range.start; q <= range.end; q++) {
      delete s.answers[q];
    }
    s.flagged = (s.flagged || []).filter((q) => q < range.start || q > range.end);
    if (s.gradedParts) delete s.gradedParts[p];
    saveState();

    const scrollEl = $('#etsSheetScroll', runner);
    const prevTop = scrollEl ? scrollEl.scrollTop : 0;
    if (scrollEl) {
      scrollEl.innerHTML = buildEtsSheetHtml(s);
      scrollEl.scrollTop = prevTop;
      bindEtsSheetEvents(runner, s);
    }
    const qSet = new Set(getSessionQuestionNumbers(s));
    const answeredInScope = Object.keys(s.answers).filter((k) => qSet.has(Number(k))).length;
    const countEl = $('.exam-topbar .exam-meta strong', runner);
    if (countEl) countEl.textContent = `${answeredInScope}/${qSet.size}`;
    const mobCountEl = $('#etsMobileCount', runner);
    if (mobCountEl) mobCountEl.textContent = `${answeredInScope}/${qSet.size}`;
    const fmCountEl = $('#etsFocusCount', runner);
    if (fmCountEl) fmCountEl.textContent = `${answeredInScope}/${qSet.size}`;
    updateEtsSmartSheetLabels(runner, s);
    showToast(`Đã đặt lại Part ${p} — bạn có thể làm lại ngay!`);
  }

  function bindEtsSheetEvents(runner, s) {
    const qSet = new Set(getSessionQuestionNumbers(s));
    const totalQ = qSet.size;
    const colToggle = $('#btnOmrColToggle', runner);
    if (colToggle) {
      colToggle.onclick = () => {
        const cur = s.sheetCols ? s.sheetCols === 2 : window.innerWidth > 480;
        s.sheetCols = cur ? 1 : 2;
        saveState();
        const scrollEl = $('#etsSheetScroll', runner);
        if (scrollEl) {
          scrollEl.innerHTML = buildEtsSheetHtml(s);
          bindEtsSheetEvents(runner, s);
        }
      };
    }

    $$('[data-ets-grade-part]', runner).forEach((btn) => {
      btn.onclick = () => gradeSingleEtsPart(runner, s, Number(btn.dataset.etsGradePart));
    });

    $$('[data-ets-reset-part]', runner).forEach((btn) => {
      btn.onclick = () => resetSingleEtsPart(runner, s, Number(btn.dataset.etsResetPart));
    });

    $$('[data-ets-jump-next-part]', runner).forEach((btn) => {
      btn.onclick = () => {
        const nextP = Number(btn.dataset.etsJumpNextPart);
        if (nextP >= 1 && nextP <= 7) startEtsTest(s.testNum, [nextP]);
      };
    });

    $$('[data-ets-pick]', runner).forEach((b) => {
      b.onclick = () => {
        const [qStr, letter] = b.dataset.etsPick.split(':');
        const q = Number(qStr);
        const part = etsPartOf(q);
        if (s.gradedParts && s.gradedParts[part]) return;
        if (s.answers[q] === letter) delete s.answers[q]; else s.answers[q] = letter;
        saveState();
        // Fast DOM update without reloading PDF or audio player
        const row = b.closest('.ets-row');
        if (row) {
          row.classList.toggle('is-answered', Boolean(s.answers[q]));
          $$('.ets-opt', row).forEach((ob) => ob.classList.toggle('selected', ob.dataset.etsPick === `${q}:${s.answers[q]}`));
        }
        const answeredInScope = Object.keys(s.answers).filter((k) => qSet.has(Number(k))).length;
        const countEl = $('.exam-topbar .exam-meta strong', runner);
        if (countEl) countEl.textContent = `${answeredInScope}/${totalQ}`;
        const mobCountEl = $('#etsMobileCount', runner);
        if (mobCountEl) mobCountEl.textContent = `${answeredInScope}/${totalQ}`;
        const fmCountEl = $('#etsFocusCount', runner);
        if (fmCountEl) fmCountEl.textContent = `${answeredInScope}/${totalQ}`;

        // Update section & per-part live counters
        const tabQs = Array.from(qSet).filter((n) => (s.tab === 'listening' ? n <= 100 : n >= 101));
        const tabDone = tabQs.filter((n) => Boolean(s.answers[n])).length;
        const tabCountEl = $('#omrTabCount', runner);
        if (tabCountEl) tabCountEl.textContent = `${tabDone}/${tabQs.length}`;

        const partRange = ETS_PART_RANGES.find((r) => r.part === part);
        if (partRange) {
          let pTot = 0, pDone = 0;
          for (let n = partRange.start; n <= partRange.end; n++) {
            if (qSet.has(n)) { pTot++; if (s.answers[n]) pDone++; }
          }
          const pCountEl = runner.querySelector(`[data-omr-part-count="${part}"]`);
          if (pCountEl) pCountEl.textContent = `${pDone}/${pTot}`;
          const gradeBtn = runner.querySelector(`[data-ets-grade-part="${part}"]`);
          if (gradeBtn) gradeBtn.disabled = pDone === 0;
        }
        updateEtsSmartSheetLabels(runner, s);
      };
    });

    $$('[data-ets-flag]', runner).forEach((b) => {
      b.onclick = () => {
        const q = Number(b.dataset.etsFlag);
        const idx = s.flagged.indexOf(q);
        if (idx >= 0) s.flagged.splice(idx, 1); else s.flagged.push(q);
        b.classList.toggle('flagged', s.flagged.includes(q));
        saveState();
      };
    });
  }

  function stopEtsAudio() {
    $$('#view-ets2022 audio').forEach((el) => {
      try { el.pause(); } catch {}
    });
  }

  let etsAudioActions = null;

  function getEtsBookmarks(testNum) {
    if (!state.etsAudioBookmarks || typeof state.etsAudioBookmarks !== 'object') {
      state.etsAudioBookmarks = {};
    }
    const list = state.etsAudioBookmarks[String(testNum)];
    return Array.isArray(list) ? [...list].sort((a, b) => a.time - b.time) : [];
  }

  function saveEtsBookmark(testNum, timeSec, customLabel) {
    if (!state.etsAudioBookmarks || typeof state.etsAudioBookmarks !== 'object') {
      state.etsAudioBookmarks = {};
    }
    const key = String(testNum);
    const list = Array.isArray(state.etsAudioBookmarks[key]) ? [...state.etsAudioBookmarks[key]] : [];
    const t = Math.max(0, Math.round((Number(timeSec) || 0) * 10) / 10);
    const label = (customLabel || '').trim() || `Mốc ${formatAudioTime(t)}`;
    list.push({ id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, time: t, label });
    list.sort((a, b) => a.time - b.time);
    state.etsAudioBookmarks[key] = list;
    saveState();
    return list;
  }

  function removeEtsBookmark(testNum, bmId) {
    const key = String(testNum);
    if (!state.etsAudioBookmarks || !Array.isArray(state.etsAudioBookmarks[key])) return;
    state.etsAudioBookmarks[key] = state.etsAudioBookmarks[key].filter((b) => b.id !== bmId);
    saveState();
  }

  function resetEtsAudioLoop() {
    etsAudioState.loopA = null;
    etsAudioState.loopB = null;
    etsAudioState.loopActive = false;
  }

  function buildEtsBookmarksHtml(testNum) {
    const list = getEtsBookmarks(testNum);
    if (!list.length) {
      return '<span class="small muted ets-bm-empty">Phím tắt: <code>Alt+Space</code> phát/dừng · <code>Alt+←/→</code> tua ±5s · <code>Alt+[</code> / <code>Alt+]</code> đặt A–B Loop · <code>Alt+B</code> lưu mốc</span>';
    }
    return list.map((bm) => `
      <span class="ets-bm-chip">
        <button type="button" class="ets-bm-jump" data-bm-jump="${bm.time}" title="Nhảy tới ${formatAudioTime(bm.time)}">🔖 <strong>${formatAudioTime(bm.time)}</strong> · ${esc(bm.label)}</button>
        <button type="button" class="ets-bm-del" data-bm-del="${esc(bm.id)}" title="Xóa mốc này" aria-label="Xóa mốc">×</button>
      </span>
    `).join('');
  }

  function buildEtsAudioBarHtml(testNum) {
    const tNum = Number(testNum) || 1;
    const padded = String(tNum).padStart(2, '0');
    const spd = Number(state.etsAudioSpeed) || 1;
    const speeds = [0.75, 0.85, 0.9, 1, 1.1, 1.15, 1.25, 1.5];
    const hasCustomForTest = Boolean(etsAudioBlobUrl && etsAudioCustomTestNum === tNum);
    const defaultSrc = hasCustomForTest ? etsAudioBlobUrl : getEtsAudioR2Url(tNum);
    const defaultLabel = hasCustomForTest
      ? `🎧 ${etsAudioName}`
      : `☁️ ETS 2022 Test ${padded} (Audio sẵn sàng)`;
    const partBtns = [1, 2, 3, 4].map((p) => {
      const sec = getEtsAudioPartTime(tNum, p);
      return `<button type="button" class="ets-audio-part-btn" data-audio-part="${p}" data-audio-time="${sec}" title="Nhảy Audio tới Part ${p} (${formatAudioTime(sec)})">P${p} <span>${formatAudioTime(sec)}</span></button>`;
    }).join('');
    return `
      <div class="ets-audio-bar" data-ets-audio-test="${tNum}">
        <div class="ets-audio-top">
          <div class="ets-audio-left">
            <label class="btn btn-secondary btn-sm file-label" title="Chọn file audio Listening khác từ máy (.mp3, .m4a, .wav...)">
              🎧 Chọn file
              <input type="file" id="inpEtsAudio" accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac" hidden />
            </label>
            <button type="button" class="btn btn-ghost btn-sm${hasCustomForTest ? '' : ' hidden'}" id="btnEtsAudioUseDefault" title="Quay lại Audio ETS 2022 mặc định">☁️ Audio gốc</button>
            <span class="ets-audio-name" id="etsAudioName" title="${esc(defaultLabel)}">${esc(defaultLabel)}</span>
          </div>
          <div class="ets-audio-player">
            <button class="btn btn-ghost btn-sm ets-seek-btn" id="btnEtsAudioBack10" type="button" title="Tua lùi 10 giây (Alt+Shift+←)">-10s</button>
            <button class="btn btn-ghost btn-sm ets-seek-btn" id="btnEtsAudioBack5" type="button" title="Tua lùi 5 giây (Alt+←)">-5s</button>
            <audio id="etsAudioEl" controls preload="metadata" src="${esc(defaultSrc)}"></audio>
            <button class="btn btn-ghost btn-sm ets-seek-btn" id="btnEtsAudioFwd5" type="button" title="Tua tới 5 giây (Alt+→)">+5s</button>
            <button class="btn btn-ghost btn-sm ets-seek-btn" id="btnEtsAudioFwd10" type="button" title="Tua tới 10 giây (Alt+Shift+→)">+10s</button>
            <select id="selEtsAudioSpeed" class="select ets-audio-speed" title="Tốc độ phát Audio">
              ${speeds.map((v) => `<option value="${v}"${Math.abs(spd - v) < 0.01 ? ' selected' : ''}>${v === 1 ? '1.0' : v}x</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="ets-audio-parts" role="group" aria-label="Nhảy nhanh Audio theo Part Listening">
          <span class="small muted ets-tools-label">Nghe nhanh:</span>
          ${partBtns}
        </div>

        <div class="ets-audio-tools">
          <div class="ets-ab-group" role="group" aria-label="Lặp đoạn A-B">
            <span class="small muted ets-tools-label">Lặp đoạn:</span>
            <button type="button" class="btn btn-secondary btn-sm ets-ab-btn" id="btnEtsLoopA" title="Đặt điểm đầu A tại giây hiện tại (Alt+[)">A</button>
            <button type="button" class="btn btn-secondary btn-sm ets-ab-btn" id="btnEtsLoopB" title="Đặt điểm cuối B &amp; tự bật lặp (Alt+])">B</button>
            <button type="button" class="btn btn-secondary btn-sm ets-ab-btn" id="btnEtsLoopToggle" title="Bật / Tắt lặp đoạn A–B (Alt+L)">🔁 Lặp A–B</button>
            <button type="button" class="btn btn-ghost btn-sm ets-ab-clear hidden" id="btnEtsLoopClear" title="Xóa đoạn lặp A–B">✕</button>
          </div>
          <div class="ets-bm-add-group">
            <input type="text" id="inpEtsBookmarkLabel" class="input ets-bm-input" autocomplete="off" placeholder="Nhãn mốc (vd: Part 2 · Q18)..." maxlength="40" />
            <button type="button" class="btn btn-primary-soft btn-sm" id="btnEtsAddBookmark" title="Lưu mốc thời gian hiện tại (Alt+B)">+ 🔖 Lưu mốc</button>
          </div>
        </div>

        <div class="ets-bookmark-strip" id="etsBookmarkStrip">${buildEtsBookmarksHtml(tNum)}</div>
      </div>
    `;
  }

  function bindEtsAudioPlayer(root, testNum, opts = {}) {
    const tNum = Number(testNum) || 1;
    const padded = String(tNum).padStart(2, '0');
    const audioEl = $('#etsAudioEl', root);
    const inpAudio = $('#inpEtsAudio', root);
    const btnUseDefault = $('#btnEtsAudioUseDefault', root);
    const nameEl = $('#etsAudioName', root);
    const speedSel = $('#selEtsAudioSpeed', root);
    const btnLoopA = $('#btnEtsLoopA', root);
    const btnLoopB = $('#btnEtsLoopB', root);
    const btnLoopToggle = $('#btnEtsLoopToggle', root);
    const btnLoopClear = $('#btnEtsLoopClear', root);
    const inpBmLabel = $('#inpEtsBookmarkLabel', root);
    const btnAddBm = $('#btnEtsAddBookmark', root);
    const bmStrip = $('#etsBookmarkStrip', root);
    const partBtns = $$('[data-audio-part]', root);
    if (!audioEl) return;

    if (etsAudioState.testNum !== tNum) {
      resetEtsAudioLoop();
      etsAudioState.testNum = tNum;
    }

    audioEl.playbackRate = Number(state.etsAudioSpeed) || 1;
    let audioSourceMode = (etsAudioBlobUrl && etsAudioCustomTestNum === tNum) ? 'custom' : 'r2';
    let pendingSeekSec = (opts.initialPart && opts.initialPart >= 2 && opts.initialPart <= 4)
      ? getEtsAudioPartTime(tNum, opts.initialPart)
      : null;
    let pendingAutoPlay = false;

    const setAudioStatus = (text, cls = '') => {
      if (!nameEl) return;
      nameEl.textContent = text;
      nameEl.title = text;
      nameEl.classList.remove('is-ready', 'is-error');
      if (cls) nameEl.classList.add(cls);
    };

    const highlightActiveAudioPart = (sec) => {
      const t = Number(sec) || 0;
      let activePart = 1;
      for (let p = 4; p >= 1; p--) {
        if (t + 0.5 >= getEtsAudioPartTime(tNum, p)) {
          activePart = p;
          break;
        }
      }
      partBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.audioPart) === activePart));
    };

    highlightActiveAudioPart(pendingSeekSec || 0);

    audioEl.addEventListener('loadedmetadata', () => {
      audioEl.playbackRate = Number(speedSel?.value || state.etsAudioSpeed || 1);
      const durStr = Number.isFinite(audioEl.duration) ? ` · ${formatAudioTime(audioEl.duration)}` : '';
      if (audioSourceMode === 'custom') {
        setAudioStatus(`🎧 ${etsAudioName}${durStr}`, 'is-ready');
      } else if (audioSourceMode === 'local') {
        setAudioStatus(`💾 ETS 2022 Test ${padded} (Cục bộ)${durStr}`, 'is-ready');
      } else {
        setAudioStatus(`☁️ ETS 2022 Test ${padded}${durStr}`, 'is-ready');
      }
      if (pendingSeekSec !== null) {
        const target = Math.min(audioEl.duration || pendingSeekSec, Math.max(0, pendingSeekSec));
        pendingSeekSec = null;
        try { audioEl.currentTime = target; } catch {}
        highlightActiveAudioPart(target);
        if (pendingAutoPlay) {
          pendingAutoPlay = false;
          audioEl.play().catch(() => {});
        }
      }
    });

    audioEl.addEventListener('error', () => {
      const isLocalHost = window.location.protocol === 'file:'
        || window.location.hostname === 'localhost'
        || window.location.hostname === '127.0.0.1';
      if (audioSourceMode === 'r2' && isLocalHost) {
        audioSourceMode = 'local';
        setAudioStatus(`💾 Đang nạp Audio cục bộ Test ${padded}...`);
        audioEl.src = getEtsAudioLocalUrl(tNum);
        audioEl.load();
        return;
      }
      setAudioStatus('Chưa nạp được audio trực tuyến — bấm 🎧 Chọn file để mở MP3', 'is-error');
    });

    partBtns.forEach((btn) => {
      btn.onclick = () => {
        const sec = Number(btn.dataset.audioTime) || 0;
        const p = Number(btn.dataset.audioPart) || 1;
        highlightActiveAudioPart(sec);
        if (audioEl.readyState >= 1) {
          audioEl.currentTime = Math.min(audioEl.duration || sec, Math.max(0, sec));
          audioEl.play().catch(() => {});
        } else {
          pendingSeekSec = sec;
          pendingAutoPlay = true;
          audioEl.load();
          audioEl.play().catch(() => {});
        }
        showToast(`🎧 Nhảy Audio tới Part ${p} (${formatAudioTime(sec)})`, 'success');
      };
    });

    const refreshLoopUI = () => {
      const { loopA, loopB, loopActive } = etsAudioState;
      if (btnLoopA) {
        btnLoopA.textContent = loopA !== null ? `A: ${formatAudioTime(loopA)}` : 'A';
        btnLoopA.classList.toggle('is-set', loopA !== null);
      }
      if (btnLoopB) {
        btnLoopB.textContent = loopB !== null ? `B: ${formatAudioTime(loopB)}` : 'B';
        btnLoopB.classList.toggle('is-set', loopB !== null);
      }
      if (btnLoopToggle) {
        btnLoopToggle.classList.toggle('btn-primary', loopActive);
        btnLoopToggle.classList.toggle('btn-secondary', !loopActive);
        btnLoopToggle.textContent = loopActive ? '🔁 Đang lặp A–B' : '🔁 Lặp A–B';
      }
      if (btnLoopClear) {
        btnLoopClear.classList.toggle('hidden', loopA === null && loopB === null);
      }
    };

    const refreshBookmarksUI = () => {
      if (!bmStrip) return;
      bmStrip.innerHTML = buildEtsBookmarksHtml(tNum);
      $$('[data-bm-jump]', bmStrip).forEach((btn) => {
        btn.onclick = () => {
          if (!audioEl.src) {
            showToast('Hãy chọn file Audio MP3 của đề trước khi nhảy tới mốc.', 'warning');
            return;
          }
          const t = Number(btn.dataset.bmJump) || 0;
          audioEl.currentTime = Math.min(audioEl.duration || t, Math.max(0, t));
          audioEl.play().catch(() => {});
        };
      });
      $$('[data-bm-del]', bmStrip).forEach((btn) => {
        btn.onclick = () => {
          removeEtsBookmark(tNum, btn.dataset.bmDel);
          refreshBookmarksUI();
          showToast('Đã xóa mốc thời gian.');
        };
      });
    };

    const requireAudioLoaded = () => {
      if (!audioEl.src) {
        showToast('Chưa nạp Audio MP3. Nhấn "🎧 Chọn file" trước nhé!', 'warning');
        return false;
      }
      return true;
    };

    const seekBy = (delta) => {
      if (!requireAudioLoaded()) return;
      const dur = Number.isFinite(audioEl.duration) ? audioEl.duration : Infinity;
      audioEl.currentTime = Math.min(dur, Math.max(0, audioEl.currentTime + delta));
    };

    const setLoopA = () => {
      if (!requireAudioLoaded()) return;
      etsAudioState.loopA = audioEl.currentTime;
      if (etsAudioState.loopB !== null && etsAudioState.loopB <= etsAudioState.loopA) {
        etsAudioState.loopB = null;
        etsAudioState.loopActive = false;
      }
      refreshLoopUI();
      showToast(`Đã đặt điểm A tại ${formatAudioTime(etsAudioState.loopA)}`);
    };

    const setLoopB = () => {
      if (!requireAudioLoaded()) return;
      const t = audioEl.currentTime;
      if (etsAudioState.loopA === null) {
        etsAudioState.loopA = Math.max(0, t - 5);
      }
      if (t <= etsAudioState.loopA + 0.3) {
        showToast('Điểm B cần nằm sau điểm A ít nhất 0.5 giây.', 'warning');
        return;
      }
      etsAudioState.loopB = t;
      etsAudioState.loopActive = true;
      audioEl.currentTime = etsAudioState.loopA;
      audioEl.play().catch(() => {});
      refreshLoopUI();
      showToast(`Đang lặp A–B: ${formatAudioTime(etsAudioState.loopA)} → ${formatAudioTime(etsAudioState.loopB)}`, 'success');
    };

    const toggleLoop = () => {
      if (!requireAudioLoaded()) return;
      if (etsAudioState.loopA === null || etsAudioState.loopB === null) {
        showToast('Hãy đặt cả điểm A và điểm B trước khi bật lặp.', 'warning');
        return;
      }
      etsAudioState.loopActive = !etsAudioState.loopActive;
      if (etsAudioState.loopActive) {
        if (audioEl.currentTime < etsAudioState.loopA || audioEl.currentTime >= etsAudioState.loopB) {
          audioEl.currentTime = etsAudioState.loopA;
        }
        audioEl.play().catch(() => {});
      }
      refreshLoopUI();
    };

    const clearLoop = () => {
      resetEtsAudioLoop();
      refreshLoopUI();
      showToast('Đã tắt và xóa đoạn lặp A–B.');
    };

    const addCurrentBookmark = () => {
      if (!requireAudioLoaded()) return;
      const label = inpBmLabel ? inpBmLabel.value.trim() : '';
      saveEtsBookmark(tNum, audioEl.currentTime, label);
      if (inpBmLabel) inpBmLabel.value = '';
      refreshBookmarksUI();
      showToast(`Đã lưu mốc tại ${formatAudioTime(audioEl.currentTime)}!`, 'success');
    };

    etsAudioActions = { setLoopA, setLoopB, toggleLoop, clearLoop, addCurrentBookmark, seekBy };

    if (inpAudio) {
      inpAudio.onchange = (e) => {
        const f = e.target.files[0];
        if (!f) return;
        if (etsAudioBlobUrl) URL.revokeObjectURL(etsAudioBlobUrl);
        etsAudioBlobUrl = URL.createObjectURL(f);
        etsAudioName = f.name;
        etsAudioCustomTestNum = tNum;
        audioSourceMode = 'custom';
        pendingSeekSec = null;
        resetEtsAudioLoop();
        audioEl.src = etsAudioBlobUrl;
        audioEl.playbackRate = Number(speedSel?.value || state.etsAudioSpeed || 1);
        audioEl.load();
        setAudioStatus(`🎧 ${f.name}`, 'is-ready');
        if (btnUseDefault) btnUseDefault.classList.remove('hidden');
        refreshLoopUI();
        showToast(`Đã nạp Audio từ máy: ${f.name}`, 'success');
      };
    }

    if (btnUseDefault) {
      btnUseDefault.onclick = () => {
        if (etsAudioBlobUrl) { URL.revokeObjectURL(etsAudioBlobUrl); etsAudioBlobUrl = null; }
        etsAudioName = '';
        etsAudioCustomTestNum = null;
        audioSourceMode = 'r2';
        pendingSeekSec = null;
        resetEtsAudioLoop();
        audioEl.src = getEtsAudioR2Url(tNum);
        audioEl.playbackRate = Number(speedSel?.value || state.etsAudioSpeed || 1);
        audioEl.load();
        setAudioStatus(`☁️ ETS 2022 Test ${padded} (Audio sẵn sàng)`);
        btnUseDefault.classList.add('hidden');
        refreshLoopUI();
        showToast(`Đã chuyển về Audio ETS 2022 Test ${padded} mặc định.`, 'success');
      };
    }

    audioEl.addEventListener('timeupdate', () => {
      highlightActiveAudioPart(audioEl.currentTime);
      const { loopA, loopB, loopActive } = etsAudioState;
      if (loopActive && loopA !== null && loopB !== null && loopB > loopA) {
        if (audioEl.currentTime >= loopB || audioEl.currentTime < loopA - 0.35) {
          audioEl.currentTime = loopA;
        }
      }
    });

    if ($('#btnEtsAudioBack10', root)) $('#btnEtsAudioBack10', root).onclick = () => seekBy(-10);
    if ($('#btnEtsAudioBack5', root)) $('#btnEtsAudioBack5', root).onclick = () => seekBy(-5);
    if ($('#btnEtsAudioFwd5', root)) $('#btnEtsAudioFwd5', root).onclick = () => seekBy(5);
    if ($('#btnEtsAudioFwd10', root)) $('#btnEtsAudioFwd10', root).onclick = () => seekBy(10);
    if (speedSel) {
      speedSel.onchange = () => {
        const spd = Number(speedSel.value) || 1;
        state.etsAudioSpeed = spd;
        audioEl.playbackRate = spd;
        saveState();
      };
    }
    if (btnLoopA) btnLoopA.onclick = setLoopA;
    if (btnLoopB) btnLoopB.onclick = setLoopB;
    if (btnLoopToggle) btnLoopToggle.onclick = toggleLoop;
    if (btnLoopClear) btnLoopClear.onclick = clearLoop;
    if (btnAddBm) btnAddBm.onclick = addCurrentBookmark;
    if (inpBmLabel) {
      inpBmLabel.onkeydown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); addCurrentBookmark(); }
      };
    }

    refreshLoopUI();
    refreshBookmarksUI();
  }

  function getNextUnansweredEtsQuestion(session) {
    if (!session) return null;
    const qNums = getSessionQuestionNumbers(session);
    for (let i = 0; i < qNums.length; i++) {
      const q = qNums[i];
      if (!session.answers || !session.answers[q]) return q;
    }
    return null;
  }

  function updateEtsSmartSheetLabels(root, session) {
    if (!root || !session) return;
    const nextQ = getNextUnansweredEtsQuestion(session);
    const fab = $('#btnEtsSmartSheet', root);
    if (fab) {
      fab.textContent = nextQ ? `📝 Tô câu ${nextQ} ▾` : '📝 Xem phiếu OMR (Đã đủ) ▾';
    }
    const jumpBtn = $('#btnOmrJumpNext', root);
    if (jumpBtn) {
      jumpBtn.textContent = nextQ ? `🎯 Câu ${nextQ}` : '✓ Đủ câu';
      jumpBtn.disabled = !nextQ;
    }
    const mobileQuick = $('#btnEtsMobileQuickNext', root);
    if (mobileQuick) {
      mobileQuick.textContent = nextQ ? `🎯 C.${nextQ}` : '✓ Đủ';
      mobileQuick.classList.toggle('hidden', !nextQ);
    }
  }

  function buildEtsMobileBarHtml() {
    return `
      <div class="ets-mobile-bar">
        <div class="ets-mobile-seg" role="group" aria-label="Chế độ chia màn hình Mobile/iPad">
          <button type="button" class="ets-seg-btn${etsMobileLayout === 'split' ? ' active' : ''}" data-ets-layout="split" title="Chia đôi 2/3 PDF – 1/3 Phiếu OMR">◫ 2/3–1/3</button>
          <button type="button" class="ets-seg-btn${etsMobileLayout === 'pdf' ? ' active' : ''}" data-ets-layout="pdf" title="Xem toàn màn hình đề PDF">📄 PDF</button>
          <button type="button" class="ets-seg-btn${etsMobileLayout === 'sheet' ? ' active' : ''}" data-ets-layout="sheet" title="Xem toàn màn hình phiếu OMR">📝 OMR</button>
        </div>
        <button type="button" class="btn btn-secondary btn-sm ets-mobile-audio-btn${etsMobileAudioOpen ? ' is-open' : ''}" id="btnEtsMobileAudioToggle" title="Mở / Thu gọn thanh Audio Listening">
          🎧 ${etsMobileAudioOpen ? 'Ẩn' : 'Audio'}
        </button>
      </div>
    `;
  }

  function bindEtsMobileWorkspace(root, { isReview = false, session = null, onSwitchTab = null } = {}) {
    const ws = $('.ets-workspace', root);
    if (!ws) return;

    const setLayout = (mode) => {
      const prev = etsMobileLayout;
      etsMobileLayout = ['split', 'pdf', 'sheet'].includes(mode) ? mode : 'split';
      ws.dataset.mobileLayout = etsMobileLayout;
      $$('[data-ets-layout]', root).forEach((b) => {
        b.classList.toggle('active', b.dataset.etsLayout === etsMobileLayout);
      });
      if (prev === 'sheet' && etsMobileLayout !== 'sheet' && activePdfViewer && typeof activePdfViewer.refit === 'function') {
        setTimeout(() => activePdfViewer && activePdfViewer.refit(), 60);
      }
    };

    const jumpToNextUnanswered = () => {
      if (etsMobileLayout === 'pdf') setLayout('split');
      if (isReview || !session) return;
      const nextQ = getNextUnansweredEtsQuestion(session);
      if (!nextQ) {
        showToast('Bạn đã tô hết tất cả câu trong phạm vi đề này!', 'success');
        return;
      }
      const targetTab = nextQ <= 100 ? 'listening' : 'reading';
      if (session.tab !== targetTab && typeof onSwitchTab === 'function') {
        onSwitchTab(targetTab);
      }
      requestAnimationFrame(() => {
        const row = root.querySelector(`[data-ets-qrow="${nextQ}"]`);
        if (row) {
          row.scrollIntoView({ behavior: 'smooth', block: 'center' });
          row.classList.remove('omr-row-pulse');
          void row.offsetWidth;
          row.classList.add('omr-row-pulse');
        }
      });
    };

    $$('[data-ets-layout]', root).forEach((btn) => {
      btn.onclick = () => setLayout(btn.dataset.etsLayout);
    });

    const toolsToggle = $('#btnEtsMobileToolsToggle', root);
    if (toolsToggle) {
      toolsToggle.onclick = () => {
        etsMobileToolsOpen = !etsMobileToolsOpen;
        ws.classList.toggle('is-mobile-tools-open', etsMobileToolsOpen);
        toolsToggle.classList.toggle('is-open', etsMobileToolsOpen);
      };
    }

    const audioToggle = $('#btnEtsMobileAudioToggle', root);
    const focusAudioBtn = $('#btnEtsFocusAudio', root);
    const audioEl = $('#etsAudioEl', root);
    const syncAudioBtn = () => {
      const playing = Boolean(audioEl && !audioEl.paused && audioEl.src);
      if (audioToggle) {
        audioToggle.classList.toggle('is-open', etsMobileAudioOpen);
        audioToggle.classList.toggle('is-playing', playing);
        if (etsMobileAudioOpen) {
          audioToggle.textContent = playing ? '🎧 Ẩn ▶' : '🎧 Ẩn';
        } else {
          audioToggle.textContent = playing ? '🎧 ▶' : '🎧 Audio';
        }
      }
      if (focusAudioBtn) {
        focusAudioBtn.classList.toggle('is-open', etsMobileAudioOpen);
        focusAudioBtn.classList.toggle('is-playing', playing);
      }
    };
    const toggleMobileAudio = () => {
      etsMobileAudioOpen = !etsMobileAudioOpen;
      ws.classList.toggle('is-mobile-audio-open', etsMobileAudioOpen);
      syncAudioBtn();
    };
    if (audioToggle) audioToggle.onclick = toggleMobileAudio;
    if (focusAudioBtn) focusAudioBtn.onclick = toggleMobileAudio;

    const focusPdfBtn = $('#btnEtsFocusPdfBar', root);
    if (focusPdfBtn) {
      focusPdfBtn.onclick = () => {
        etsFocusPdfBarOpen = !etsFocusPdfBarOpen;
        ws.classList.toggle('is-focus-pdfbar-open', etsFocusPdfBarOpen);
        focusPdfBtn.classList.toggle('is-open', etsFocusPdfBarOpen);
      };
    }
    if (audioEl) {
      audioEl.addEventListener('play', syncAudioBtn);
      audioEl.addEventListener('pause', syncAudioBtn);
      audioEl.addEventListener('ended', syncAudioBtn);
    }
    syncAudioBtn();

    const fab = $('#btnEtsSmartSheet', root);
    if (fab) {
      fab.onclick = () => {
        if (isReview) setLayout('split');
        else jumpToNextUnanswered();
      };
    }
    const quickNext = $('#btnEtsMobileQuickNext', root);
    if (quickNext) quickNext.onclick = jumpToNextUnanswered;
    const omrJumpNext = $('#btnOmrJumpNext', root);
    if (omrJumpNext) omrJumpNext.onclick = jumpToNextUnanswered;
  }

  function renderEtsRunner() {
    const s = state.activeEts;
    const runner = $('#etsRunner');
    if (!s || !runner) return;
    if (activePdfViewer) { activePdfViewer.destroy(); activePdfViewer = null; }

    const parts = s.selectedParts && s.selectedParts.length ? s.selectedParts : [1, 2, 3, 4, 5, 6, 7];
    const qNums = getSessionQuestionNumbers(s);
    const qSet = new Set(qNums);
    const totalQ = qNums.length;
    const hasListening = qNums.some((q) => q <= 100);
    const hasReading = qNums.some((q) => q >= 101);
    if (s.tab === 'listening' && !hasListening) s.tab = 'reading';
    if (s.tab === 'reading' && !hasReading) s.tab = 'listening';

    const scopeLabel = s.isMistakeRetry ? `Làm lại ${totalQ} câu sai` : formatEtsScopeLabel(parts);
    const pdfSrcBase = etsPdfBlobUrl || getEtsPdfPath(s.testNum);
    const answeredCount = Object.keys(s.answers).filter((k) => qSet.has(Number(k))).length;
    const keyCount = Object.keys(getEtsKeyData(s.testNum).answers).length;
    const timerCls = s.remainingSec <= 300 ? 'danger' : s.remainingSec <= 600 ? 'warn' : '';
    const nextUnanswered = getNextUnansweredEtsQuestion(s);

    runner.innerHTML = `
      <div class="ets-workspace${etsMobileAudioOpen ? ' is-mobile-audio-open' : ''}${etsMobileToolsOpen ? ' is-mobile-tools-open' : ''}${etsFocusPdfBarOpen ? ' is-focus-pdfbar-open' : ''}" data-mobile-layout="${etsMobileLayout}">
        <div class="ets-focus-microbar">
          <div class="ets-fm-seg" role="group" aria-label="Bố cục toàn màn hình">
            <button type="button" class="ets-fm-btn${etsMobileLayout === 'split' ? ' active' : ''}" data-ets-layout="split" title="Chia 2/3 PDF – 1/3 OMR">◫</button>
            <button type="button" class="ets-fm-btn${etsMobileLayout === 'pdf' ? ' active' : ''}" data-ets-layout="pdf" title="Full PDF">📄</button>
            <button type="button" class="ets-fm-btn${etsMobileLayout === 'sheet' ? ' active' : ''}" data-ets-layout="sheet" title="Full OMR">📝</button>
          </div>
          <button type="button" class="ets-fm-timer ${timerCls}" id="btnEtsFocusTimer" title="Chạm để Bắt đầu / Tạm dừng đồng hồ">${s.timerRunning ? '⏸' : '▶'} ${formatTime(s.remainingSec)}</button>
          <span class="ets-fm-stat" id="etsFocusCount">${answeredCount}/${totalQ}</span>
          <div class="ets-fm-right">
            <button type="button" class="ets-fm-btn" id="btnEtsFocusAudio" title="Mở / Ẩn Audio">🎧</button>
            <button type="button" class="ets-fm-btn${etsFocusPdfBarOpen ? ' is-open' : ''}" id="btnEtsFocusPdfBar" title="Mở / Ẩn thanh Part, Bút vẽ, Zoom">🛠</button>
            <button type="button" class="ets-fm-btn" data-ets-ai-open="${s.testNum}" title="Hỏi Trợ lý AI">🤖</button>
            <button type="button" class="ets-fm-btn is-exit ets-focus-icon-btn" data-ets-focus="1" title="Thoát chế độ Mở rộng">⤢</button>
          </div>
        </div>

        <div class="ets-mobile-header">
          <span class="badge ets-mh-badge">T${s.testNum}${parts.length === 1 ? '·P' + parts[0] : ''}</span>
          <button type="button" class="timer-pill ${timerCls} ets-mh-timer" id="btnEtsMobileTimer" title="Chạm để Bắt đầu / Tạm dừng đồng hồ">${s.timerRunning ? '⏸' : '▶'} ${formatTime(s.remainingSec)}</button>
          <span class="ets-mh-count" id="etsMobileCount">${answeredCount}/${totalQ}</span>
          <button type="button" class="btn btn-primary btn-sm ets-mh-action" id="btnEtsMobileSubmit">Nộp</button>
          <button type="button" class="btn btn-secondary btn-sm ets-mh-more ets-focus-icon-btn" data-ets-focus="1" title="Mở rộng tối đa Đề &amp; OMR">${isFocusMode() ? '⤢' : '⛶'}</button>
          <button type="button" class="btn btn-secondary btn-sm ets-mh-more${etsMobileToolsOpen ? ' is-open' : ''}" id="btnEtsMobileToolsToggle" title="Chọn Part, Lưu từ, Chữa bài GV, Mở rộng, Thoát">⚙</button>
        </div>

        <div class="ets-topbar-collapse">
          <div class="exam-topbar">
            <div class="exam-meta">
              <span class="badge">ETS 2022 — Test ${s.testNum}${totalQ < 200 || s.isMistakeRetry ? ' · ' + esc(scopeLabel) : ''}</span>
              ${!s.isMistakeRetry ? `
              <select id="selEtsRunnerScope" class="select" style="width:auto;padding:4px 8px;font-size:0.82rem;" title="Chọn Part muốn làm">
                <option value="all"${totalQ === 200 ? ' selected' : ''}>Full (200 câu)</option>
                <option value="listening"${parts.join(',') === '1,2,3,4' ? ' selected' : ''}>Listening (P1–P4)</option>
                <option value="reading"${parts.join(',') === '5,6,7' ? ' selected' : ''}>Reading (P5–P7)</option>
                ${[1, 2, 3, 4, 5, 6, 7].map((p) => `<option value="p${p}"${parts.length === 1 && parts[0] === p ? ' selected' : ''}>Part ${p} (${ETS_PART_RANGES[p - 1].start}–${ETS_PART_RANGES[p - 1].end})</option>`).join('')}
                ${totalQ < 200 && parts.length > 1 && parts.join(',') !== '1,2,3,4' && parts.join(',') !== '5,6,7' ? `<option value="custom" selected>${esc(scopeLabel)} (${totalQ} câu)</option>` : ''}
              </select>` : ''}
              <span class="small muted">Đã chọn: <strong>${answeredCount}/${totalQ}</strong></span>
              <span class="small ${keyCount === 200 ? 'text-success' : 'text-warning'}">Key: <strong>${keyCount}/200</strong></span>
            </div>
            <div class="exam-meta">
              <span class="timer-pill ${timerCls}" id="etsTimer">${formatTime(s.remainingSec)}</span>
              <button class="btn ${s.timerRunning ? 'btn-secondary' : 'btn-primary'} btn-sm" id="btnEtsTimerToggle">${s.timerRunning ? '⏸ Tạm dừng' : s.hasStartedTimer ? '▶ Tiếp tục' : '▶ Bắt đầu'}</button>
              <button class="btn btn-primary-soft btn-sm" data-ets-ai-open="${s.testNum}" title="Hỏi Trợ lý AI giải thích câu hỏi ETS &amp; lưu Flashcard 1 chạm">🤖 Hỏi AI</button>
              <button class="btn btn-secondary btn-sm" data-quick-add-vocab="ETS 2022 Test ${s.testNum}" title="Lưu nhanh từ mới vào Flashcards">+ Lưu từ</button>
              <button class="btn btn-secondary btn-sm" data-ets-focus="1" title="Ẩn/hiện thanh menu (Alt+F)">${isFocusMode() ? '⤢ Hiện menu' : '⛶ Mở rộng'}</button>
              ${isTeacherOrAdmin() ? `<button class="btn ${etsTeacherReveal ? 'btn-primary' : 'btn-secondary'} btn-sm" id="btnEtsTeacherReveal" title="Chế độ Giáo viên: hiện/ẩn đáp án đúng trực tiếp trên phiếu OMR">${etsTeacherReveal ? '🙈 Ẩn đáp án GV' : '👁 Chữa bài (GV)'}</button>` : ''}
              <button class="btn btn-secondary btn-sm" data-ets-key="${s.testNum}" title="Sửa Answer Key">🔑</button>
              <button class="btn btn-primary btn-sm" id="btnEtsSubmit">Nộp bài</button>
              <button class="btn btn-ghost btn-sm" id="btnEtsExit">Thoát</button>
            </div>
          </div>
        </div>

        ${buildEtsMobileBarHtml()}

        <div class="ets-audio-collapse">
          ${buildEtsAudioBarHtml(s.testNum)}
        </div>

        <div class="ets-split">
          <div class="ets-pdf-pane" id="etsRunnerPdfPane"></div>

          <div class="ets-sheet-pane">
            <div class="ets-sheet-tabs">
              ${hasListening ? `<button class="ets-tab-btn ${s.tab === 'listening' ? 'active' : ''}" data-ets-tab="listening">Listening</button>` : ''}
              ${hasReading ? `<button class="ets-tab-btn ${s.tab === 'reading' ? 'active' : ''}" data-ets-tab="reading">Reading</button>` : ''}
              <button type="button" class="ets-tab-jump-btn" id="btnOmrJumpNext" title="Cuộn nhanh tới câu chưa tô tiếp theo"${nextUnanswered ? '' : ' disabled'}>${nextUnanswered ? `🎯 Câu ${nextUnanswered}` : '✓ Đủ câu'}</button>
            </div>
            <div class="ets-sheet-scroll" id="etsSheetScroll">${buildEtsSheetHtml(s)}</div>
          </div>
        </div>

        <button type="button" class="ets-smart-sheet-fab" id="btnEtsSmartSheet" title="Mở nhanh phiếu OMR và cuộn tới câu chưa tô tiếp theo">
          ${nextUnanswered ? `📝 Tô câu ${nextUnanswered} ▾` : '📝 Xem phiếu OMR (Đã đủ) ▾'}
        </button>
      </div>
    `;

    // Mount PDF.js (or native iframe fallback) with P1–P7 jump buttons
    activePdfViewer = mountEtsPdfViewer(
      $('#etsRunnerPdfPane', runner),
      s.testNum,
      pdfSrcBase,
      s.pdfPage || 1,
      (pg) => { s.pdfPage = pg; saveState(); }
    );

    // Quick Part switcher right inside the test screen
    const runnerScopeSel = $('#selEtsRunnerScope', runner);
    if (runnerScopeSel) {
      runnerScopeSel.onchange = () => {
        const val = runnerScopeSel.value;
        if (val === 'custom') return;
        let nextParts;
        if (val === 'all') nextParts = [1, 2, 3, 4, 5, 6, 7];
        else if (val === 'listening') nextParts = [1, 2, 3, 4];
        else if (val === 'reading') nextParts = [5, 6, 7];
        else if (/^p[1-7]$/.test(val)) nextParts = [Number(val.slice(1))];
        else return;
        s.selectedParts = nextParts;
        etsSelectedParts = [...nextParts];
        if (!s.hasStartedTimer) s.remainingSec = getEtsScopeMinutes(nextParts) * 60;
        const hasL = nextParts.some((p) => p <= 4);
        s.tab = hasL ? 'listening' : 'reading';
        s.pdfPage = getEtsPartStartPage(s.testNum, nextParts[0]);
        saveState();
        renderEtsRunner();
        showToast(`Đã chuyển sang: ${formatEtsScopeLabel(nextParts)} (Trang ${s.pdfPage})`, 'success');
      };
    }

    // Start / Pause / Resume timer toggle (shared between desktop & mobile compact strip)
    const timerToggleBtn = $('#btnEtsTimerToggle', runner);
    const mobileTimerBtn = $('#btnEtsMobileTimer', runner);
    const focusTimerBtn = $('#btnEtsFocusTimer', runner);
    const handleTimerToggle = () => {
      if (s.timerRunning) {
        s.timerRunning = false;
        clearEtsTimer();
        if (timerToggleBtn) {
          timerToggleBtn.textContent = '▶ Tiếp tục';
          timerToggleBtn.className = 'btn btn-primary btn-sm';
        }
        if (mobileTimerBtn) mobileTimerBtn.textContent = `▶ ${formatTime(s.remainingSec)}`;
        if (focusTimerBtn) focusTimerBtn.textContent = `▶ ${formatTime(s.remainingSec)}`;
        showToast('Đã tạm dừng đồng hồ làm bài.', 'warning');
      } else {
        s.timerRunning = true;
        s.hasStartedTimer = true;
        startEtsTimer();
        if (timerToggleBtn) {
          timerToggleBtn.textContent = '⏸ Tạm dừng';
          timerToggleBtn.className = 'btn btn-secondary btn-sm';
        }
        if (mobileTimerBtn) mobileTimerBtn.textContent = `⏸ ${formatTime(s.remainingSec)}`;
        if (focusTimerBtn) focusTimerBtn.textContent = `⏸ ${formatTime(s.remainingSec)}`;
        showToast('Bắt đầu tính giờ làm bài!', 'success');
      }
      saveState();
    };
    if (timerToggleBtn) timerToggleBtn.onclick = handleTimerToggle;
    if (mobileTimerBtn) mobileTimerBtn.onclick = handleTimerToggle;
    if (focusTimerBtn) focusTimerBtn.onclick = handleTimerToggle;

    // Bind upgraded ETS audio player (auto-load R2 + Part 1-4 jumps + seek ±5s/±10s + speed + A-B loop + bookmarks)
    const runnerListenPart = (s.selectedParts || []).find((p) => p <= 4) || 1;
    bindEtsAudioPlayer(runner, s.testNum, { initialPart: runnerListenPart });

    // Switch Listening / Reading tab WITHOUT reloading PDF or interrupting Audio
    const switchEtsSheetTab = (tabName) => {
      if (tabName === 'listening' && !hasListening) return;
      if (tabName === 'reading' && !hasReading) return;
      s.tab = tabName;
      saveState();
      $$('[data-ets-tab]', runner).forEach((tb) => tb.classList.toggle('active', tb.dataset.etsTab === s.tab));
      const scroll = $('#etsSheetScroll', runner);
      if (scroll) {
        scroll.innerHTML = buildEtsSheetHtml(s);
        scroll.scrollTop = 0;
        bindEtsSheetEvents(runner, s);
      }
    };
    $$('[data-ets-tab]', runner).forEach((b) => {
      b.onclick = () => switchEtsSheetTab(b.dataset.etsTab);
    });

    bindEtsSheetEvents(runner, s);
    bindEtsMobileWorkspace(runner, { isReview: false, session: s, onSwitchTab: switchEtsSheetTab });

    const btnTeacherRev = $('#btnEtsTeacherReveal', runner);
    if (btnTeacherRev) {
      btnTeacherRev.onclick = () => {
        etsTeacherReveal = !etsTeacherReveal;
        btnTeacherRev.textContent = etsTeacherReveal ? '🙈 Ẩn đáp án GV' : '👁 Chữa bài (GV)';
        btnTeacherRev.classList.toggle('btn-primary', etsTeacherReveal);
        btnTeacherRev.classList.toggle('btn-secondary', !etsTeacherReveal);
        const scrollEl = $('#etsSheetScroll', runner);
        if (scrollEl) {
          const prevTop = scrollEl.scrollTop;
          scrollEl.innerHTML = buildEtsSheetHtml(s);
          scrollEl.scrollTop = prevTop;
          bindEtsSheetEvents(runner, s);
        }
      };
    }

    const handleEtsSubmit = async () => {
      const answeredInScope = Object.keys(s.answers).filter((k) => qSet.has(Number(k))).length;
      const left = totalQ - answeredInScope;
      const warnKey = keyCount === 0 ? ' (Lưu ý: Bạn chưa nhập Answer Key nên điểm sẽ hiện sau khi nhập đáp án.)' : '';
      const ok = await confirmDialog('Nộp bài ETS 2022?', `Bạn còn ${left} câu chưa chọn.${warnKey} Xác nhận nộp bài và chấm điểm?`, 'Nộp bài');
      if (ok) {
        stopEtsAudio();
        setFocusMode(false);
        if (activePdfViewer) { activePdfViewer.destroy(); activePdfViewer = null; }
        gradeEtsSession(s);
        showToast('Đã nộp bài và chấm điểm thành công!', 'success');
        navigateTo('results');
      }
    };
    $('#btnEtsSubmit', runner).onclick = handleEtsSubmit;
    const mobSubmitBtn = $('#btnEtsMobileSubmit', runner);
    if (mobSubmitBtn) mobSubmitBtn.onclick = handleEtsSubmit;

    $('#btnEtsExit', runner).onclick = async () => {
      const ok = await confirmDialog('Thoát đề hiện tại?', 'Bài làm dở sẽ bị hủy và không lưu vào lịch sử.', 'Thoát', true);
      if (ok) {
        stopEtsAudio();
        clearEtsTimer();
        setFocusMode(false);
        if (activePdfViewer) { activePdfViewer.destroy(); activePdfViewer = null; }
        state.activeEts = null;
        saveState();
        renderEtsView();
      }
    };
  }

  // --- Quick Add Vocabulary Modal ---
  function openAddVocabModal(defaultTopic = '') {
    const modal = $('#addVocabModal');
    if (!modal) return;
    $('#avWord').value = '';
    $('#avPos').value = 'Noun';
    $('#avIpa').value = '';
    $('#avMeaning').value = '';
    $('#avExample').value = '';
    $('#avExampleVi').value = '';
    $('#avTopic').value = defaultTopic || ($('#fcTopic')?.value !== 'all' ? $('#fcTopic').value : 'ETS 2022 Test 1');
    modal.classList.remove('hidden');
    setTimeout(() => $('#avWord').focus(), 40);
  }

  function saveQuickVocab() {
    const word = ($('#avWord').value || '').trim();
    const meaning = ($('#avMeaning').value || '').trim();
    const pos = $('#avPos').value || 'Noun';
    const ipa = ($('#avIpa').value || '').trim();
    const topic = ($('#avTopic').value || '').trim() || 'Từ vựng của tôi';
    const example = ($('#avExample').value || '').trim();
    const exampleVi = ($('#avExampleVi').value || '').trim();

    if (!word || !meaning) {
      showToast('Vui lòng nhập ít nhất Từ tiếng Anh và Nghĩa tiếng Việt.', 'warning');
      return;
    }

    if (!Array.isArray(state.customVocab)) state.customVocab = [];
    const existingIdx = state.customVocab.findIndex((x) => x.word.toLowerCase() === word.toLowerCase());
    const rec = {
      id: existingIdx >= 0 ? state.customVocab[existingIdx].id : 'u_' + Date.now(),
      word,
      ipa: ipa || '',
      pos,
      meaning,
      example: example || `Example with "${word}".`,
      exampleVi: exampleVi || meaning,
      topic,
      audioUrl: ''
    };
    if (existingIdx >= 0) state.customVocab[existingIdx] = rec;
    else state.customVocab.push(rec);

    saveState();
    syncVocabList();
    syncAccentUI();
    populateTopicFilters();
    rebuildFlashcardDeck(false);
    renderDashboard();
    if ($('#view-vocabulary').classList.contains('active')) renderVocabTable();
    if ($('#view-ets2022').classList.contains('active') && !state.activeEts && !activeEtsReviewId) renderEtsView();

    $('#addVocabModal').classList.add('hidden');
    showToast(`Đã lưu "${word}" vào Flashcards (${topic})!`, 'success');
  }

  // --- Flashcards Sub-mode & Vocab Quiz ---
  function setFlashcardSubMode(mode) {
    const deckArea = $('#fcDeckArea');
    const quizArea = $('#fcQuizArea');
    const btnDeck = $('#btnFcTabDeck');
    const btnQuiz = $('#btnFcTabQuiz');
    if (!deckArea || !quizArea) return;
    const isQuiz = mode === 'quiz';
    deckArea.classList.toggle('hidden', isQuiz);
    quizArea.classList.toggle('hidden', !isQuiz);
    if (btnDeck) btnDeck.className = `btn btn-sm ${isQuiz ? 'btn-secondary' : 'btn-primary'}`;
    if (btnQuiz) btnQuiz.className = `btn btn-sm ${isQuiz ? 'btn-primary' : 'btn-secondary'}`;
    if (!isQuiz) renderFlashcard();
  }

  function shuffleArr(arr) {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function startVocabQuiz() {
    const topic = ($('#quizTopic')?.value) || 'all';
    const mode = ($('#quizMode')?.value) || 'en-vi';
    const count = Number($('#quizCount')?.value || 20);
    const pool = topic === 'all' ? vocabList : vocabList.filter((w) => w.topic === topic);
    if (pool.length < 4) {
      showToast('Chủ đề này cần ít nhất 4 từ để tạo trắc nghiệm 4 đáp án.', 'warning');
      return;
    }
    const picked = shuffleArr(pool).slice(0, Math.min(count, pool.length));
    const questions = picked.map((target) => {
      const distractors = shuffleArr(vocabList.filter((w) => w.id !== target.id && w.meaning !== target.meaning)).slice(0, 3);
      const options = shuffleArr([target, ...distractors]);
      return { target, options, pickedId: null };
    });

    vocabQuiz = { mode, topic, questions, idx: 0, correct: 0, wrongItems: [] };
    $('#quizSetupCard').classList.add('hidden');
    $('#quizRunnerArea').classList.remove('hidden');
    renderVocabQuizStep();
  }

  function renderVocabQuizStep() {
    const area = $('#quizRunnerArea');
    if (!area || !vocabQuiz) return;

    if (vocabQuiz.idx >= vocabQuiz.questions.length) {
      renderVocabQuizSummary();
      return;
    }

    const q = vocabQuiz.questions[vocabQuiz.idx];
    const w = q.target;
    const total = vocabQuiz.questions.length;
    const pct = Math.round(((vocabQuiz.idx) / total) * 100);
    const answered = q.pickedId !== null;
    const isCorrect = answered && q.pickedId === w.id;

    let promptHtml = '';
    if (vocabQuiz.mode === 'en-vi') {
      promptHtml = `
        <div class="quiz-prompt-word">${esc(w.word)}</div>
        <div class="small muted">${esc(w.ipa || '')} · <span class="badge badge-outline">${esc(w.pos)}</span></div>
        <div style="margin-top:10px;"><button type="button" class="btn btn-sm btn-primary-soft" id="btnQuizSpeak">🔊 Nghe phát âm</button></div>`;
    } else if (vocabQuiz.mode === 'vi-en') {
      promptHtml = `
        <div class="quiz-prompt-word" style="font-size:1.5rem;">${esc(w.meaning)}</div>
        <div class="small muted"><span class="badge badge-outline">${esc(w.pos)}</span> · ${esc(w.topic)}</div>`;
    } else {
      promptHtml = `
        <div class="quiz-prompt-word" style="font-size:1.4rem;">${answered ? esc(w.word) : '🎧 Nghe và chọn đúng từ'}</div>
        <div style="margin-top:10px;"><button type="button" class="btn btn-primary" id="btnQuizSpeak">🔊 Phát lại âm thanh</button></div>`;
    }

    area.innerHTML = `
      <div class="card quiz-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <span class="badge">Câu ${vocabQuiz.idx + 1} / ${total}</span>
          <span class="small muted">Đúng: <strong class="text-success">${vocabQuiz.correct}</strong></span>
          <button type="button" class="btn btn-ghost btn-sm" id="btnQuizQuit">Thoát Quiz</button>
        </div>
        <div class="progress-track" style="margin-bottom:12px;"><div class="progress-fill" style="width:${pct}%;"></div></div>

        <div class="quiz-prompt-box">${promptHtml}</div>

        <div class="quiz-opts">
          ${q.options.map((opt, oi) => {
            let cls = 'quiz-opt';
            if (answered) {
              if (opt.id === w.id) cls += ' correct';
              else if (opt.id === q.pickedId) cls += ' wrong';
            }
            const label = vocabQuiz.mode === 'en-vi' ? opt.meaning : opt.word;
            return `<button type="button" class="${cls}" data-quiz-opt="${esc(opt.id)}" ${answered ? 'disabled' : ''}>${LETTERS[oi]}. ${esc(label)}</button>`;
          }).join('')}
        </div>

        ${answered ? `
          <div class="quiz-feedback">
            <div><strong class="${isCorrect ? 'text-success' : 'text-danger'}">${isCorrect ? '✔ Chính xác!' : '✘ Chưa đúng!'}</strong>
              — <strong>${esc(w.word)}</strong> ${esc(w.ipa || '')} (${esc(w.pos)}): <strong>${esc(w.meaning)}</strong>
            </div>
            ${w.example ? `<div class="small muted" style="margin-top:4px;"><em>${esc(w.example)}</em> — ${esc(w.exampleVi || '')}</div>` : ''}
            <div style="margin-top:10px;text-align:right;">
              <button type="button" class="btn btn-primary btn-sm" id="btnQuizNext">${vocabQuiz.idx + 1 < total ? 'Câu tiếp theo →' : 'Xem kết quả'}</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    const speakBtn = $('#btnQuizSpeak', area);
    if (speakBtn) speakBtn.onclick = () => playAudio(w.audioUrl, w.word);
    if (vocabQuiz.mode === 'audio-en' && !answered) {
      playAudio(w.audioUrl, w.word);
    }

    $$('[data-quiz-opt]', area).forEach((btn) => {
      btn.onclick = () => {
        if (q.pickedId !== null) return;
        q.pickedId = btn.dataset.quizOpt;
        if (q.pickedId === w.id) {
          vocabQuiz.correct += 1;
          rateWord(w.id, 'good');
        } else {
          vocabQuiz.wrongItems.push(w);
          rateWord(w.id, 'again');
        }
        renderVocabQuizStep();
      };
    });

    const nextBtn = $('#btnQuizNext', area);
    if (nextBtn) {
      nextBtn.onclick = () => {
        vocabQuiz.idx += 1;
        renderVocabQuizStep();
      };
    }

    $('#btnQuizQuit', area).onclick = () => {
      vocabQuiz = null;
      $('#quizRunnerArea').classList.add('hidden');
      $('#quizSetupCard').classList.remove('hidden');
    };
  }

  function renderVocabQuizSummary() {
    const area = $('#quizRunnerArea');
    if (!area || !vocabQuiz) return;
    const total = vocabQuiz.questions.length;
    const acc = Math.round((vocabQuiz.correct / total) * 100);
    area.innerHTML = `
      <div class="card quiz-card" style="text-align:center;">
        <h3 style="margin:0 0 8px;">🎉 Hoàn thành Vocab Quiz!</h3>
        <div class="big-score" style="color:var(--primary);margin:8px 0;">${vocabQuiz.correct} / ${total} (${acc}%)</div>
        <p class="small muted">Tiến độ Spaced Repetition đã được cập nhật tự động theo kết quả của bạn.</p>
        ${vocabQuiz.wrongItems.length ? `
          <div style="text-align:left;margin-top:16px;">
            <strong class="small text-danger">Các từ cần ôn lại (${vocabQuiz.wrongItems.length}):</strong>
            <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
              ${vocabQuiz.wrongItems.map((w) => `
                <div class="ets-review-item is-wrong" style="margin:0;">
                  <strong>${esc(w.word)}</strong> <span class="small muted">${esc(w.ipa || '')}</span> — ${esc(w.meaning)}
                  <button type="button" class="btn btn-ghost btn-sm" style="float:right;" data-speak-word="${esc(w.id)}">🔊</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : '<div class="badge badge-mastered" style="margin-top:10px;">Tuyệt vời! Không sai câu nào!</div>'}
        <div style="margin-top:18px;display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="btnQuizRestart">Làm lại lượt mới</button>
          <button type="button" class="btn btn-secondary" id="btnQuizBackSetup">Đổi chủ đề / chế độ</button>
        </div>
      </div>
    `;
    $('#btnQuizRestart', area).onclick = startVocabQuiz;
    $('#btnQuizBackSetup', area).onclick = () => {
      vocabQuiz = null;
      $('#quizRunnerArea').classList.add('hidden');
      $('#quizSetupCard').classList.remove('hidden');
    };
  }

  // --- Global Event Binding ---
  function bindEvents() {
    // Sidebar nav
    $$('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.view));
    });
    // Mobile & iPad Bottom Nav
    $$('.mbn-item[data-mobile-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigateTo(btn.dataset.mobileView);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    const btnMobileMore = $('#btnMobileMore');
    if (btnMobileMore) {
      btnMobileMore.addEventListener('click', () => {
        $('#sidebar').classList.add('open');
        $('#sidebarBackdrop').classList.add('open');
      });
    }
    // Prevent iOS Safari stuck keyboard / AutoFill popup when tapping non-input elements
    document.addEventListener('pointerdown', (e) => {
      const ae = document.activeElement;
      if (!ae || !['INPUT', 'TEXTAREA'].includes(ae.tagName)) return;
      if (e.target && e.target.closest('input, textarea, select, label')) return;
      ae.blur();
    }, { passive: true });

    document.body.addEventListener('click', (e) => {
      const goto = e.target.closest('[data-goto]');
      if (goto) { navigateTo(goto.dataset.goto); return; }

      const startPart = e.target.closest('[data-start-part]');
      if (startPart) { startPracticePart(startPart.dataset.startPart); return; }

      const etsStart = e.target.closest('[data-ets-start]');
      if (etsStart) {
        const rawParts = etsStart.dataset.etsParts;
        const parsedParts = rawParts ? rawParts.split(',').map(Number).filter((n) => n >= 1 && n <= 7) : null;
        startEtsTest(etsStart.dataset.etsStart, parsedParts);
        return;
      }

      const etsKey = e.target.closest('[data-ets-key]');
      if (etsKey) { openEtsKeyModal(etsKey.dataset.etsKey); return; }

      const etsVocab = e.target.closest('[data-ets-vocab]');
      if (etsVocab) { openEtsVocabFlashcards(etsVocab.dataset.etsVocab); return; }

      const etsReview = e.target.closest('[data-ets-review]');
      if (etsReview) { openEtsReview(etsReview.dataset.etsReview); return; }

      const etsRetry = e.target.closest('[data-ets-retry-mistakes]');
      if (etsRetry) { startEtsMistakeTest(etsRetry.dataset.etsRetryMistakes, etsRetry.dataset.etsRetryPart || null); return; }

      const etsFocus = e.target.closest('[data-ets-focus]');
      if (etsFocus) { setFocusMode(!isFocusMode()); return; }

      const aiOpen = e.target.closest('[data-ets-ai-open]');
      if (aiOpen) {
        openAiExplainModal({
          testNum: Number(aiOpen.dataset.etsAiOpen) || 1,
          questionNum: aiOpen.dataset.etsAiQ ? Number(aiOpen.dataset.etsAiQ) : null,
          userAnswer: aiOpen.dataset.etsAiUser || ''
        });
        return;
      }

      const quickAdd = e.target.closest('[data-quick-add-vocab]');
      if (quickAdd) { openAddVocabModal(quickAdd.dataset.quickAddVocab); return; }

      const favWord = e.target.closest('[data-fav-word]');
      if (favWord) {
        const id = favWord.dataset.favWord;
        const p = { ...getWordProg(id) };
        p.favorite = !p.favorite;
        state.vocabProgress[id] = p;
        saveState();
        renderVocabTable();
        renderFlashcard();
        return;
      }

      const speakWord = e.target.closest('[data-speak-word]');
      if (speakWord) {
        const w = vocabList.find((x) => x.id === speakWord.dataset.speakWord);
        if (w) playAudio(w.audioUrl, w.word);
        return;
      }

      const viewRes = e.target.closest('[data-view-result]');
      if (viewRes) {
        selectedResultId = viewRes.dataset.viewResult;
        renderResultsView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    // Sidebar open/close (works on both Desktop collapse & Mobile drawer)
    const toggleDesktopOrMobileSidebar = () => {
      if (window.innerWidth > 960) {
        const shell = $('.app-shell');
        if (shell) shell.classList.toggle('sidebar-collapsed');
        setTimeout(() => drawAllCharts(), 260);
      } else {
        const isOpen = $('#sidebar').classList.toggle('open');
        $('#sidebarBackdrop').classList.toggle('open', isOpen);
      }
    };
    const closeSidebar = () => {
      if (window.innerWidth > 960) {
        const shell = $('.app-shell');
        if (shell) shell.classList.add('sidebar-collapsed');
        setTimeout(() => drawAllCharts(), 260);
      } else {
        $('#sidebar').classList.remove('open');
        $('#sidebarBackdrop').classList.remove('open');
      }
    };
    $('#btnOpenSidebar').onclick = toggleDesktopOrMobileSidebar;
    $('#btnCloseSidebar').onclick = closeSidebar;
    $('#sidebarBackdrop').onclick = () => {
      $('#sidebar').classList.remove('open');
      $('#sidebarBackdrop').classList.remove('open');
    };

    // Theme
    $('#btnThemeToggle').onclick = () => applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    $('#chkDarkMode').onchange = (e) => applyTheme(e.target.checked ? 'dark' : 'light');
    $('#selSpeechRate').onchange = (e) => { state.speechRate = Number(e.target.value); saveState(); };
    if ($('#selSpeechAccent')) {
      $('#selSpeechAccent').onchange = (e) => setSpeechAccent(e.target.value, { toast: true });
    }
    if ($('#btnTestAccent')) {
      $('#btnTestAccent').onclick = () => {
        const pref = state.speechAccent || 'en-US';
        const resolved = resolveAccentCode();
        const m = TOEIC_ACCENT_META[resolved] || TOEIC_ACCENT_META['en-US'];
        stopAudio();
        speakText(m.sample, { accent: resolved });
        showToast(`Đang đọc thử ${m.flag} ${m.label}${pref === 'random' ? ' (ngẫu nhiên)' : ''}`);
      };
    }
    $('#chkPracticeTranscript').onchange = (e) => { state.practiceTranscript = e.target.checked; saveState(); };

    // Flashcards
    $('#fcSearch').oninput = () => rebuildFlashcardDeck(false);
    $('#fcTopic').onchange = () => rebuildFlashcardDeck(false);
    $('#fcStatus').onchange = () => rebuildFlashcardDeck(false);
    $('#btnFcShuffle').onclick = () => { rebuildFlashcardDeck(true); showToast('Đã xáo trộn bộ thẻ!'); };
    $('#btnFcResetFilter').onclick = () => {
      $('#fcSearch').value = ''; $('#fcTopic').value = 'all'; $('#fcStatus').value = 'all';
      rebuildFlashcardDeck(false);
    };

    const toggleFlip = () => { fcFlipped = !fcFlipped; renderFlashcard(); };
    let fcSwipeStartX = 0, fcSwipeStartY = 0, fcSwiped = false;
    $('#fcCardWrap').addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      fcSwipeStartX = e.touches[0].clientX;
      fcSwipeStartY = e.touches[0].clientY;
      fcSwiped = false;
    }, { passive: true });
    $('#fcCardWrap').addEventListener('touchend', (e) => {
      if (!e.changedTouches.length || !fcFiltered.length) return;
      const dx = e.changedTouches[0].clientX - fcSwipeStartX;
      const dy = e.changedTouches[0].clientY - fcSwipeStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        fcSwiped = true;
        fcIndex += dx < 0 ? 1 : -1;
        fcFlipped = false;
        renderFlashcard();
      }
    }, { passive: true });
    $('#fcCardWrap').onclick = (e) => {
      if (fcSwiped) { fcSwiped = false; return; }
      if (e.target.closest('#btnFcFav') || e.target.closest('#btnFcSpeak') || e.target.closest('.fc-accent-bar')) return;
      toggleFlip();
    };
    $('#fcCardWrap').onkeydown = (e) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggleFlip(); }
    };
    $('#btnFcFlip').onclick = () => { stopFlashcardAutoplay(true); toggleFlip(); };
    $('#btnFcPrev').onclick = () => { stopFlashcardAutoplay(true); fcIndex -= 1; fcFlipped = false; renderFlashcard(); };
    $('#btnFcNext').onclick = () => { stopFlashcardAutoplay(true); fcIndex += 1; fcFlipped = false; renderFlashcard(); };
    const btnFcAutoplay = $('#btnFcAutoplay');
    if (btnFcAutoplay) btnFcAutoplay.onclick = toggleFlashcardAutoplay;

    $('#btnFcFav').onclick = (e) => {
      e.stopPropagation();
      if (!fcFiltered.length) return;
      const w = fcFiltered[fcIndex];
      const p = { ...getWordProg(w.id) };
      p.favorite = !p.favorite;
      p.favUpdatedAt = Date.now();
      state.vocabProgress[w.id] = p;
      saveState();
      renderFlashcard();
      showToast(p.favorite ? 'Đã thêm vào Yêu thích ★' : 'Đã bỏ Yêu thích');
    };

    $('#btnFcSpeak').onclick = (e) => {
      e.stopPropagation();
      if (!fcFiltered.length) return;
      const w = fcFiltered[fcIndex];
      playAudio(w.audioUrl, `${w.word}. ${w.example}`);
    };

    $$('[data-accent-pick]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const pick = btn.dataset.accentPick;
        setSpeechAccent(pick);
        if (fcFiltered.length) {
          const w = fcFiltered[fcIndex];
          playAudio(w.audioUrl, `${w.word}. ${w.example}`);
        }
      };
    });

    $$('[data-rate]').forEach((btn) => {
      btn.onclick = () => {
        if (!fcFiltered.length) return;
        const w = fcFiltered[fcIndex];
        rateWord(w.id, btn.dataset.rate);
        showToast(`Đã lưu mức độ "${btn.dataset.rate.toUpperCase()}" cho "${w.word}"`, 'success');
        fcIndex = (fcIndex + 1) % fcFiltered.length;
        fcFlipped = false;
        renderFlashcard();
      };
    });

    // Keyboard shortcuts on Flashcards & ETS 2022 views
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      const inField = ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag);

      if ($('#view-flashcards').classList.contains('active') && !inField && !$('#fcDeckArea').classList.contains('hidden')) {
        if (e.key === 'ArrowRight') { fcIndex += 1; fcFlipped = false; renderFlashcard(); }
        if (e.key === 'ArrowLeft') { fcIndex -= 1; fcFlipped = false; renderFlashcard(); }
      }

      if ($('#view-ets2022').classList.contains('active') && !inField) {
        const audioEl = $('#etsAudioEl');
        if (e.altKey && e.code === 'Space' && audioEl && audioEl.src) {
          e.preventDefault();
          if (audioEl.paused) audioEl.play(); else audioEl.pause();
        } else if (e.altKey && e.key === 'ArrowLeft' && audioEl && audioEl.src) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 5;
          audioEl.currentTime = Math.max(0, audioEl.currentTime - step);
        } else if (e.altKey && e.key === 'ArrowRight' && audioEl && audioEl.src) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 5;
          audioEl.currentTime = Math.min(audioEl.duration || Infinity, audioEl.currentTime + step);
        } else if (e.altKey && e.code === 'BracketLeft' && etsAudioActions) {
          e.preventDefault();
          etsAudioActions.setLoopA();
        } else if (e.altKey && e.code === 'BracketRight' && etsAudioActions) {
          e.preventDefault();
          etsAudioActions.setLoopB();
        } else if (e.altKey && (e.key === 'l' || e.key === 'L') && etsAudioActions) {
          e.preventDefault();
          etsAudioActions.toggleLoop();
        } else if (e.altKey && (e.key === 'b' || e.key === 'B') && etsAudioActions) {
          e.preventDefault();
          etsAudioActions.addCurrentBookmark();
        } else if (e.altKey && (e.key === 'f' || e.key === 'F')) {
          e.preventDefault();
          if (state.activeEts || activeEtsReviewId) setFocusMode(!isFocusMode());
        }
      }
    });

    // Flashcards mode switcher, Vocab Quiz & Quick Add Modal
    const btnFcTabDeck = $('#btnFcTabDeck');
    const btnFcTabQuiz = $('#btnFcTabQuiz');
    if (btnFcTabDeck) btnFcTabDeck.onclick = () => setFlashcardSubMode('deck');
    if (btnFcTabQuiz) btnFcTabQuiz.onclick = () => { stopFlashcardAutoplay(true); setFlashcardSubMode('quiz'); };
    const btnStartQuiz = $('#btnStartVocabQuiz');
    if (btnStartQuiz) btnStartQuiz.onclick = startVocabQuiz;
    const btnQuickAddFc = $('#btnQuickAddVocabFc');
    if (btnQuickAddFc) btnQuickAddFc.onclick = () => openAddVocabModal();
    const btnAvCancel = $('#btnAvCancel');
    if (btnAvCancel) btnAvCancel.onclick = () => $('#addVocabModal').classList.add('hidden');
    const btnAvSave = $('#btnAvSave');
    if (btnAvSave) btnAvSave.onclick = saveQuickVocab;

    // Vocabulary filters
    $('#vocSearch').oninput = renderVocabTable;
    $('#vocTopic').onchange = renderVocabTable;
    $('#vocStatus').onchange = renderVocabTable;

    // Grammar filters
    const gramSearch = $('#gramSearch');
    if (gramSearch) gramSearch.oninput = renderGrammarView;
    $$('[data-gram-cat]').forEach((btn) => {
      btn.onclick = () => {
        gramCategory = btn.dataset.gramCat;
        $$('[data-gram-cat]').forEach((b) => {
          b.classList.toggle('btn-primary', b.dataset.gramCat === gramCategory);
          b.classList.toggle('btn-secondary', b.dataset.gramCat !== gramCategory);
        });
        renderGrammarView();
      };
    });

    // TOEIC Booster tabs
    $$('[data-booster-tab]').forEach((btn) => {
      btn.onclick = () => {
        boosterTab = btn.dataset.boosterTab;
        saveNavSession();
        renderBoosterView();
      };
    });

    // Full Test
    $('#btnStartFullTest').onclick = startFullTest;
    $('#btnResumeFullTest').onclick = () => renderFullTestView();

    // Goal & Exam Countdown Modal
    const btnEditGoal = $('#btnEditGoal');
    if (btnEditGoal) {
      btnEditGoal.onclick = () => {
        const g = state.goal || { targetScore: 750, examDate: '' };
        $('#inpGoalScore').value = g.targetScore || 750;
        $('#inpGoalDate').value = g.examDate || '';
        $('#goalModal').classList.remove('hidden');
      };
    }
    $$('[data-goal-preset]').forEach((b) => {
      b.onclick = () => { $('#inpGoalScore').value = b.dataset.goalPreset; };
    });
    const btnGoalCancel = $('#btnGoalCancel');
    if (btnGoalCancel) btnGoalCancel.onclick = () => $('#goalModal').classList.add('hidden');
    const btnGoalSave = $('#btnGoalSave');
    if (btnGoalSave) {
      btnGoalSave.onclick = () => {
        const score = Math.max(450, Math.min(990, Math.round((Number($('#inpGoalScore').value) || 750) / 5) * 5));
        const examDate = $('#inpGoalDate').value || '';
        state.goal = { targetScore: score, examDate };
        saveState();
        $('#goalModal').classList.add('hidden');
        renderGoalTracker();
        showToast(`Đã lưu mục tiêu ${score}/990!`, 'success');
      };
    }

    // ETS 2022 PDF selector & Answer Key Modal
    const inpEtsPdf = $('#inpEtsPdf');
    if (inpEtsPdf) {
      inpEtsPdf.onchange = (e) => {
        const f = e.target.files[0];
        if (!f) return;
        if (etsPdfBlobUrl) URL.revokeObjectURL(etsPdfBlobUrl);
        etsPdfBlobUrl = URL.createObjectURL(f);
        $('#etsPdfStatus').textContent = `Đã chọn PDF: ${f.name}`;
        showToast(`Đã nạp file PDF: ${f.name}`, 'success');
      };
    }

    const etsTa = $('#etsKeyTextarea');
    if (etsTa) {
      etsTa.oninput = () => {
        const parsed = parseEtsAnswerKeyText(etsTa.value);
        $('#etsKeyDetected').textContent = `Nhận diện: ${Object.keys(parsed).length} / 200`;
      };
    }
    $('#btnEtsKeyCancel').onclick = () => $('#etsKeyModal').classList.add('hidden');
    $('#btnEtsKeyClear').onclick = () => {
      if (!etsKeyEditingTest) return;
      delete state.etsKeys[etsKeyEditingTest];
      saveState();
      $('#etsKeyModal').classList.add('hidden');
      renderEtsView();
      showToast(`Đã xóa Answer Key của Test ${etsKeyEditingTest}.`, 'warning');
    };
    $('#btnEtsKeySave').onclick = () => {
      if (!etsKeyEditingTest) return;
      const answers = parseEtsAnswerKeyText($('#etsKeyTextarea').value);
      const startPage = $('#etsKeyStartPage').value.trim();
      state.etsKeys[etsKeyEditingTest] = { startPage: startPage ? Number(startPage) : '', answers };
      saveState();
      $('#etsKeyModal').classList.add('hidden');
      renderEtsView();
      showToast(`Đã lưu ${Object.keys(answers).length}/200 đáp án cho Test ${etsKeyEditingTest}!`, 'success');
    };

    // Settings Backup/Import/Reset & Offline Cache
    $('#btnExportData').onclick = exportAllData;
    const btnPrefetch = $('#btnPrefetchPdfs');
    if (btnPrefetch) btnPrefetch.onclick = prefetchAllEtsPdfs;
    const btnClearCache = $('#btnClearSwCache');
    if (btnClearCache) btnClearCache.onclick = clearOfflineCache;
    $('#inpImportData').onchange = (e) => { if (e.target.files[0]) importProgressJSON(e.target.files[0]); e.target.value = ''; };
    $('#inpImportQuestions').onchange = (e) => { if (e.target.files[0]) importQuestionBankJSON(e.target.files[0]); e.target.value = ''; };
    $('#btnResetData').onclick = async () => {
      const ok = await confirmDialog('Reset toàn bộ dữ liệu?', 'Mọi tiến độ Flashcards, lịch sử thi, bài làm dở và cài đặt sẽ bị xóa vĩnh viễn.', 'Xóa toàn bộ', true);
      if (ok) {
        clearExamTimer();
        stopAudio();
        localStorage.removeItem(STORAGE_KEY);
        state = defaultState();
        applyTheme('light');
        initData();
        showToast('Đã đặt lại toàn bộ dữ liệu.', 'warning');
      }
    };

    // Offline JSON fallback inputs
    $('#offlineVocabInput').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          baseVocabList = JSON.parse(String(r.result));
          syncVocabList();
          populateTopicFilters(); rebuildFlashcardDeck(false); renderAll();
          showToast(`Đã nạp ${vocabList.length} từ vựng!`, 'success');
        } catch { showToast('File vocabulary.json không hợp lệ.', 'danger'); }
      };
      r.readAsText(f);
    };
    $('#offlineQuestionsInput').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      importQuestionBankJSON(f);
    };
    $('#btnOfflineClose').onclick = () => $('#offlineModal').classList.add('hidden');

    // Redraw charts on resize
    window.addEventListener('resize', () => drawAllCharts());
  }

  // --- Supabase Cloud Sync (nihongo-hajime -> public.toeic_progress) ---
  let sbClient = null;
  let cloudUser = null;
  let cloudProfile = null; // { approval_status, is_active, role, display_name }
  let cloudPushTimer = null;
  let cloudSyncing = false;
  let cloudLastSyncedAt = null;
  let cloudLastRemoteTs = 0;

  function isCloudApproved() {
    return Boolean(cloudUser && cloudProfile && cloudProfile.approval_status === 'approved' && cloudProfile.is_active !== false);
  }

  async function fetchCloudProfile() {
    if (!sbClient || !cloudUser) { cloudProfile = null; return null; }
    try {
      const { data, error } = await sbClient
        .from('profiles')
        .select('approval_status, is_active, role, display_name')
        .eq('id', cloudUser.id)
        .maybeSingle();
      if (error) throw error;
      cloudProfile = data || { approval_status: 'pending', is_active: true, role: 'student', display_name: '' };
      return cloudProfile;
    } catch {
      cloudProfile = null;
      return null;
    }
  }

  function setCloudUIStatus(status, labelText) {
    const pill = $('#btnCloudSync');
    const lbl = $('#cloudStatusLabel');
    const badge = $('#cloudBadgeState');
    if (pill) {
      pill.classList.remove('is-synced', 'is-syncing', 'is-error');
      if (status === 'synced') pill.classList.add('is-synced');
      if (status === 'syncing') pill.classList.add('is-syncing');
      if (status === 'error') pill.classList.add('is-error');
    }
    if (lbl) lbl.textContent = labelText;
    if (badge) {
      badge.textContent = status === 'synced' ? 'Đã đồng bộ' : status === 'syncing' ? 'Đang đồng bộ...' : status === 'error' ? 'Lỗi đồng bộ' : 'Chưa kết nối';
      badge.className = `badge ${status === 'synced' ? 'badge-mastered' : status === 'error' ? 'badge-danger' : 'badge-learning'}`;
    }
  }

  function syncEtsMenuVisibility() {
    const allowed = isCloudApproved();
    $$('.nav-item[data-view="ets2022"], .mbn-item[data-mobile-view="ets2022"]').forEach((el) => {
      el.classList.toggle('hidden', !allowed);
    });
    const prefetchBtn = $('#btnPrefetchPdfs');
    if (prefetchBtn) prefetchBtn.classList.toggle('hidden', !allowed);
    if (!allowed && $('#view-ets2022')?.classList.contains('active')) {
      navigateTo('dashboard');
    }
    renderDailyPlan();
  }

  // --- Admin Panel state (uses shared nihongo-hajime Edge Function: admin-users) ---
  let cloudModalTab = 'sync'; // 'sync' | 'admin'
  let adminUsersCache = [];
  let adminFilter = 'pending';
  let adminBusyId = null;

  function syncCloudAuthInputState() {
    const modal = $('#cloudSyncModal');
    const isModalOpen = Boolean(modal && !modal.classList.contains('hidden'));
    const enableInputs = isModalOpen && !cloudUser;
    if (modal) modal.inert = !isModalOpen;
    [$('#inpCloudEmail'), $('#inpCloudPassword')].forEach((inp) => {
      if (!inp) return;
      if (!enableInputs && document.activeElement === inp) inp.blur();
      inp.disabled = !enableInputs;
      inp.tabIndex = enableInputs ? 0 : -1;
    });
  }

  function renderCloudModalState() {
    syncEtsMenuVisibility();
    syncCloudAuthInputState();
    const authBox = $('#cloudAuthBox');
    const accBox = $('#cloudAccountBox');
    const emailEl = $('#cloudUserEmail');
    const lastEl = $('#cloudLastSyncText');
    const noticeEl = $('#cloudPendingNotice');
    const syncBtn = $('#btnCloudSyncNow');
    const manualRow = $('#cloudManualRow');
    const badge = $('#cloudBadgeState');
    const adminTabs = $('#cloudAdminTabs');
    const syncPane = $('#cloudSyncPane');
    const adminPane = $('#cloudAdminPane');
    const modalBox = $('#cloudModalBox');
    if (!authBox || !accBox) return;

    const isAdmin = Boolean(cloudUser && cloudProfile && cloudProfile.role === 'admin' && isCloudApproved());
    if (adminTabs) adminTabs.classList.toggle('hidden', !isAdmin);
    if (!isAdmin) {
      cloudModalTab = 'sync';
      if (syncPane) syncPane.classList.remove('hidden');
      if (adminPane) adminPane.classList.add('hidden');
      if (modalBox) modalBox.style.maxWidth = '480px';
    } else {
      $$('[data-cloud-tab]').forEach((b) => {
        const active = b.dataset.cloudTab === cloudModalTab;
        b.classList.toggle('btn-primary', active);
        b.classList.toggle('btn-secondary', !active);
      });
      if (syncPane) syncPane.classList.toggle('hidden', cloudModalTab !== 'sync');
      if (adminPane) adminPane.classList.toggle('hidden', cloudModalTab !== 'admin');
      if (modalBox) modalBox.style.maxWidth = cloudModalTab === 'admin' ? '580px' : '480px';
    }

    if (cloudUser) {
      authBox.classList.add('hidden');
      accBox.classList.remove('hidden');
      if (emailEl) emailEl.textContent = cloudUser.email || cloudUser.id;

      const approved = isCloudApproved();
      const status = cloudProfile ? cloudProfile.approval_status : 'pending';
      const active = cloudProfile ? cloudProfile.is_active !== false : true;

      if (!approved) {
        if (noticeEl) {
          noticeEl.classList.remove('hidden');
          if (!active || status === 'rejected') {
            noticeEl.innerHTML = '⛔ <strong>Tài khoản chưa được cấp quyền hoặc đã bị từ chối.</strong> Vui lòng liên hệ Admin để kích hoạt đồng bộ Cloud. Bạn vẫn có thể học cục bộ trên máy này.';
          } else {
            noticeEl.innerHTML = '⏳ <strong>Tài khoản đang chờ Admin duyệt.</strong> Sau khi Admin phê duyệt trên hệ thống <code>nihongo-hajime</code>, bấm nút bên dưới để kích hoạt đồng bộ Cloud.';
          }
        }
        if (manualRow) manualRow.classList.add('hidden');
        if (syncBtn) syncBtn.textContent = '🔄 Kiểm tra lại trạng thái duyệt';
        if (lastEl) lastEl.textContent = 'Đồng bộ Cloud tạm khóa cho đến khi Admin duyệt.';
        if (badge) {
          badge.textContent = !active || status === 'rejected' ? 'Chưa cấp quyền' : 'Chờ Admin duyệt';
          badge.className = `badge ${!active || status === 'rejected' ? 'badge-danger' : 'badge-learning'}`;
        }
        setCloudUIStatus(!active || status === 'rejected' ? 'error' : 'idle', !active || status === 'rejected' ? '☁ Bị khóa' : '☁ Chờ duyệt');
        return;
      }

      if (noticeEl) noticeEl.classList.add('hidden');
      if (manualRow) manualRow.classList.remove('hidden');
      if (syncBtn) syncBtn.textContent = '🔄 Đồng bộ tự động ngay';
      if (lastEl) {
        const localFmt = state.updatedAt ? new Date(state.updatedAt).toLocaleString('vi-VN') : 'Chưa có';
        const cloudFmt = cloudLastRemoteTs ? new Date(cloudLastRemoteTs).toLocaleString('vi-VN') : '—';
        lastEl.innerHTML = cloudLastSyncedAt
          ? `Đồng bộ gần nhất: <strong>${new Date(cloudLastSyncedAt).toLocaleString('vi-VN')}</strong><br><span style="font-size:0.78rem;">Máy này: ${localFmt} · Cloud: ${cloudFmt} · Chế độ: Smart Merge</span>`
          : 'Đã được duyệt — sẵn sàng đồng bộ tự động (Smart Merge).';
      }
    } else {
      authBox.classList.remove('hidden');
      accBox.classList.add('hidden');
      setCloudUIStatus('idle', '☁ Sync');
    }
  }

  async function invokeAdminUsers(body) {
    if (!sbClient) throw new Error('Chưa kết nối Supabase.');
    const { data, error } = await sbClient.functions.invoke('admin-users', { body });
    if (error || !data || !data.ok) {
      const msg = (data && data.error) || (error && error.message) || 'Thao tác quản trị thất bại.';
      throw new Error(msg);
    }
    return data;
  }

  function showAdminFeedback(msg, type = 'success') {
    const el = $('#cloudAdminFeedback');
    if (!el) return;
    if (!msg) { el.classList.add('hidden'); return; }
    el.textContent = msg;
    el.className = `small ${type === 'error' ? 'text-danger' : 'text-success'}`;
    el.classList.remove('hidden');
  }

  function renderAdminUsersList() {
    const listEl = $('#cloudAdminUserList');
    const badgeEl = $('#cloudAdminPendingBadge');
    if (!listEl) return;

    const pendingCount = adminUsersCache.filter((u) => u.approvalStatus === 'pending').length;
    if (badgeEl) {
      badgeEl.textContent = String(pendingCount);
      badgeEl.classList.toggle('hidden', pendingCount === 0);
    }

    $$('[data-admin-filter]').forEach((b) => {
      const active = b.dataset.adminFilter === adminFilter;
      b.classList.toggle('btn-primary', active);
      b.classList.toggle('btn-secondary', !active);
    });

    const q = ($('#inpAdminSearch')?.value || '').trim().toLowerCase();
    const filtered = adminUsersCache.filter((u) => {
      if (adminFilter === 'pending' && u.approvalStatus !== 'pending') return false;
      if (adminFilter === 'approved' && u.approvalStatus !== 'approved') return false;
      if (q) {
        const hay = `${u.displayName || ''} ${u.email || ''} ${u.username || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="small muted" style="text-align:center;padding:18px;">${adminFilter === 'pending' ? '✓ Hiện không có tài khoản nào đang chờ duyệt.' : 'Không tìm thấy tài khoản phù hợp.'}</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((u) => {
      const isSelf = cloudUser && u.id === cloudUser.id;
      const busy = adminBusyId === u.id;
      const roleLbl = u.role === 'admin' ? 'Admin' : u.role === 'teacher' ? 'Giáo viên' : 'Học viên';
      const stBadge = u.approvalStatus === 'pending'
        ? '<span class="badge badge-learning">Chờ duyệt</span>'
        : u.approvalStatus === 'rejected'
          ? '<span class="badge badge-danger">Đã từ chối</span>'
          : u.isActive === false
            ? '<span class="badge badge-danger">Đang khóa</span>'
            : '<span class="badge badge-mastered">Đã duyệt</span>';

      let actions = '';
      if (u.approvalStatus === 'pending' || u.approvalStatus === 'rejected') {
        actions = `
          <button type="button" class="btn btn-primary btn-sm" data-admin-approve="${esc(u.id)}" data-admin-role="student" ${busy ? 'disabled' : ''}>✓ Duyệt HV</button>
          <button type="button" class="btn btn-secondary btn-sm" data-admin-approve="${esc(u.id)}" data-admin-role="teacher" ${busy ? 'disabled' : ''}>✓ Duyệt GV</button>
          ${u.approvalStatus === 'pending' ? `<button type="button" class="btn btn-danger-soft btn-sm" data-admin-reject="${esc(u.id)}" ${busy ? 'disabled' : ''}>✕ Từ chối</button>` : ''}
        `;
      } else if (!isSelf) {
        actions = `
          <button type="button" class="btn ${u.isActive === false ? 'btn-primary' : 'btn-danger-soft'} btn-sm" data-admin-toggle="${esc(u.id)}" data-admin-next="${u.isActive === false ? '1' : '0'}" ${busy ? 'disabled' : ''}>
            ${u.isActive === false ? '🔓 Mở khóa' : '🔒 Tạm khóa'}
          </button>
        `;
      }

      return `
        <div class="cloud-admin-item">
          <div class="cloud-admin-meta">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong>${esc(u.displayName || u.username || u.email)}</strong>
              <span class="badge">${roleLbl}</span>
              ${stBadge}
            </div>
            <div class="small muted">${esc(u.email || u.username || '')}</div>
          </div>
          ${actions ? `<div class="cloud-admin-actions">${actions}</div>` : ''}
        </div>
      `;
    }).join('');

    $$('[data-admin-approve]', listEl).forEach((btn) => {
      btn.onclick = async () => {
        const uid = btn.dataset.adminApprove;
        const role = btn.dataset.adminRole || 'student';
        const target = adminUsersCache.find((x) => x.id === uid);
        adminBusyId = uid;
        renderAdminUsersList();
        try {
          await invokeAdminUsers({
            action: 'approve_user',
            userId: uid,
            role,
            allowedLevels: (target && Array.isArray(target.allowedLevels) && target.allowedLevels.length) ? target.allowedLevels : ['N5']
          });
          if (target) {
            target.approvalStatus = 'approved';
            target.role = role;
            target.isActive = true;
          }
          showAdminFeedback(`✓ Đã duyệt ${target?.displayName || target?.email || 'tài khoản'} (${role === 'teacher' ? 'Giáo viên' : 'Học viên'})!`);
          showToast('Đã duyệt tài khoản thành công!', 'success');
        } catch (err) {
          showAdminFeedback(err.message || 'Không duyệt được tài khoản.', 'error');
        } finally {
          adminBusyId = null;
          renderAdminUsersList();
        }
      };
    });

    $$('[data-admin-reject]', listEl).forEach((btn) => {
      btn.onclick = async () => {
        const uid = btn.dataset.adminReject;
        const target = adminUsersCache.find((x) => x.id === uid);
        adminBusyId = uid;
        renderAdminUsersList();
        try {
          await invokeAdminUsers({ action: 'reject_user', userId: uid });
          if (target) target.approvalStatus = 'rejected';
          showAdminFeedback(`Đã từ chối yêu cầu của ${target?.displayName || target?.email || 'tài khoản'}.`);
        } catch (err) {
          showAdminFeedback(err.message || 'Không từ chối được.', 'error');
        } finally {
          adminBusyId = null;
          renderAdminUsersList();
        }
      };
    });

    $$('[data-admin-toggle]', listEl).forEach((btn) => {
      btn.onclick = async () => {
        const uid = btn.dataset.adminToggle;
        const nextActive = btn.dataset.adminNext === '1';
        const target = adminUsersCache.find((x) => x.id === uid);
        adminBusyId = uid;
        renderAdminUsersList();
        try {
          await invokeAdminUsers({ action: 'toggle_active', userId: uid, isActive: nextActive });
          if (target) target.isActive = nextActive;
          showAdminFeedback(nextActive ? `✓ Đã mở khóa ${target?.displayName || ''}.` : `🔒 Đã tạm khóa ${target?.displayName || ''}.`);
        } catch (err) {
          showAdminFeedback(err.message || 'Thao tác thất bại.', 'error');
        } finally {
          adminBusyId = null;
          renderAdminUsersList();
        }
      };
    });
  }

  async function loadAdminUsers(silent = false) {
    if (!cloudUser || !cloudProfile || cloudProfile.role !== 'admin') return;
    const listEl = $('#cloudAdminUserList');
    if (listEl && !silent) {
      listEl.innerHTML = '<div class="small muted" style="text-align:center;padding:18px;">Đang tải danh sách tài khoản...</div>';
    }
    try {
      const res = await invokeAdminUsers({ action: 'list_users' });
      adminUsersCache = Array.isArray(res.users) ? res.users : [];
      if (!silent) showAdminFeedback('');
      renderAdminUsersList();
    } catch (err) {
      if (!silent) {
        showAdminFeedback(err.message || 'Không tải được danh sách quản trị.', 'error');
        if (listEl) listEl.innerHTML = '<div class="small text-danger" style="text-align:center;padding:14px;">Lỗi tải danh sách tài khoản.</div>';
      }
    }
  }

  function buildCloudPayload() {
    const {
      theme, speechRate, speechAccent, practiceTranscript, vocabProgress, customVocab,
      grammarMastered, boosterStats, dailyLog, goal, streak, history,
      activeEts, etsNotes, etsKeys, etsAudioSpeed, etsAudioBookmarks, etsPdfEngine, updatedAt
    } = state;
    const scored = (history || []).filter((h) => h.totalScore !== null).map((h) => h.totalScore);
    const bestScore = scored.length ? Math.max(...scored) : 0;
    const masteredCount = Object.values(vocabProgress || {}).filter((p) => p && p.status === 'mastered').length;
    const syncedActiveEts = activeEts ? { ...activeEts, timerRunning: false } : null;
    return {
      user_id: cloudUser.id,
      state_data: {
        theme, speechRate, speechAccent, practiceTranscript, vocabProgress, customVocab,
        grammarMastered, boosterStats, dailyLog, goal, streak, history,
        activeEts: syncedActiveEts, etsNotes, etsKeys, etsAudioSpeed, etsAudioBookmarks, etsPdfEngine,
        updatedAt: updatedAt || Date.now()
      },
      best_score: Math.min(990, Math.max(0, Number(bestScore) || 0)),
      streak_days: Math.max(0, Number(streak?.count) || 0),
      mastered_vocab_count: masteredCount,
      client_updated_at: updatedAt || Date.now(),
      updated_at: new Date().toISOString()
    };
  }

  function hasMeaningfulLocalProgress() {
    const vCount = Object.keys(state.vocabProgress || {}).length;
    const hCount = (state.history || []).length;
    const gCount = (state.grammarMastered || []).length;
    const bmCount = Object.values(state.etsAudioBookmarks || {}).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
    return vCount > 0 || hCount > 0 || gCount > 0 || (state.customVocab || []).length > 0 || bmCount > 0 || Boolean(state.activeEts);
  }

  function mergeCloudAndLocalState(localSt, cloudSt, localTs, cloudTs) {
    const cloudNewer = cloudTs > localTs;
    const primary = cloudNewer ? cloudSt : localSt;
    const secondary = cloudNewer ? localSt : cloudSt;
    const summary = { addedHistory: 0, updatedVocab: 0, addedBookmarks: 0, localHadExtra: false, cloudHadExtra: false };

    // 1. Vocab progress: per-word merge using latest review/favorite timestamp
    const statusRank = { new: 0, learning: 1, mastered: 2 };
    const localVP = localSt.vocabProgress || {};
    const cloudVP = cloudSt.vocabProgress || {};
    const mergedVP = {};
    const allWordIds = new Set([...Object.keys(localVP), ...Object.keys(cloudVP)]);
    for (const id of allWordIds) {
      const lp = localVP[id];
      const cp = cloudVP[id];
      if (lp && !cp) {
        mergedVP[id] = lp;
        summary.localHadExtra = true;
      } else if (cp && !lp) {
        mergedVP[id] = cp;
        summary.updatedVocab += 1;
        summary.cloudHadExtra = true;
      } else {
        const lRev = Math.max(Number(lp.lastReviewed) || 0, Number(lp.favUpdatedAt) || 0);
        const cRev = Math.max(Number(cp.lastReviewed) || 0, Number(cp.favUpdatedAt) || 0);
        let chosen;
        if (cRev > lRev) {
          chosen = { ...lp, ...cp };
          summary.updatedVocab += 1;
          summary.cloudHadExtra = true;
        } else if (lRev > cRev) {
          chosen = { ...cp, ...lp };
          summary.localHadExtra = true;
        } else {
          const lScore = (statusRank[lp.status] || 0) * 1000 + (Number(lp.reps) || 0) * 10 + (Number(lp.interval) || 0);
          const cScore = (statusRank[cp.status] || 0) * 1000 + (Number(cp.reps) || 0) * 10 + (Number(cp.interval) || 0);
          chosen = cScore > lScore ? { ...lp, ...cp } : { ...cp, ...lp };
          if (cScore > lScore) { summary.updatedVocab += 1; summary.cloudHadExtra = true; }
          else if (lScore > cScore) summary.localHadExtra = true;
        }
        // Preserve favorite from whichever side toggled favorite more recently
        const lFavTs = Number(lp.favUpdatedAt) || lRev;
        const cFavTs = Number(cp.favUpdatedAt) || cRev;
        if (cFavTs !== lFavTs) {
          chosen.favorite = cFavTs > lFavTs ? Boolean(cp.favorite) : Boolean(lp.favorite);
        } else {
          chosen.favorite = Boolean(lp.favorite || cp.favorite);
        }
        mergedVP[id] = chosen;
      }
    }

    // 2. History: union by record id, newest first
    const histMap = new Map();
    const localHistIds = new Set();
    const cloudHistIds = new Set();
    (localSt.history || []).forEach((h) => { if (h && h.id) { localHistIds.add(h.id); histMap.set(h.id, h); } });
    (cloudSt.history || []).forEach((h) => {
      if (h && h.id) {
        cloudHistIds.add(h.id);
        if (!histMap.has(h.id)) {
          histMap.set(h.id, h);
          summary.addedHistory += 1;
          summary.cloudHadExtra = true;
        }
      }
    });
    for (const id of localHistIds) {
      if (!cloudHistIds.has(id)) summary.localHadExtra = true;
    }
    const mergedHistory = Array.from(histMap.values()).sort((a, b) => {
      const ta = Date.parse(a.submittedAt || '') || 0;
      const tb = Date.parse(b.submittedAt || '') || 0;
      return tb - ta;
    });

    // 3. Custom vocabulary: union by lowercase word
    const cvMap = new Map();
    (secondary.customVocab || []).forEach((w) => { if (w && w.word) cvMap.set(w.word.toLowerCase(), w); });
    (primary.customVocab || []).forEach((w) => { if (w && w.word) cvMap.set(w.word.toLowerCase(), w); });
    const mergedCustomVocab = Array.from(cvMap.values());
    if (mergedCustomVocab.length > (cloudSt.customVocab || []).length) summary.localHadExtra = true;
    if (mergedCustomVocab.length > (localSt.customVocab || []).length) summary.cloudHadExtra = true;

    // 4. Grammar mastered: set union
    const mergedGrammar = Array.from(new Set([...(localSt.grammarMastered || []), ...(cloudSt.grammarMastered || [])]));
    if (mergedGrammar.length > (cloudSt.grammarMastered || []).length) summary.localHadExtra = true;
    if (mergedGrammar.length > (localSt.grammarMastered || []).length) summary.cloudHadExtra = true;

    // 4b. 300 Part 5 progress: per-question merge by latest updatedAt (tie-break by correct=true)
    const lP5 = localSt.p5_300Progress || {};
    const cP5 = cloudSt.p5_300Progress || {};
    const mergedP5 = {};
    for (const qid of new Set([...Object.keys(lP5), ...Object.keys(cP5)])) {
      const lp = lP5[qid];
      const cp = cP5[qid];
      if (lp && !cp) { mergedP5[qid] = lp; summary.localHadExtra = true; }
      else if (cp && !lp) { mergedP5[qid] = cp; summary.cloudHadExtra = true; }
      else {
        const lt = Number(lp.updatedAt) || 0;
        const ct = Number(cp.updatedAt) || 0;
        if (ct > lt) { mergedP5[qid] = cp; summary.cloudHadExtra = true; }
        else if (lt > ct) { mergedP5[qid] = lp; summary.localHadExtra = true; }
        else mergedP5[qid] = cp.correct && !lp.correct ? cp : lp;
      }
    }

    // 5. Booster stats: max counts & dictation union
    const lb = localSt.boosterStats || {};
    const cb = cloudSt.boosterStats || {};
    const mergedDictDone = Array.from(new Set([...(lb.dictationDone || []), ...(cb.dictationDone || [])]));
    const mergedBooster = {
      paraphraseRounds: Math.max(Number(lb.paraphraseRounds) || 0, Number(cb.paraphraseRounds) || 0),
      minimalCorrect: Math.max(Number(lb.minimalCorrect) || 0, Number(cb.minimalCorrect) || 0),
      collocationCorrect: Math.max(Number(lb.collocationCorrect) || 0, Number(cb.collocationCorrect) || 0),
      wordFamilyCorrect: Math.max(Number(lb.wordFamilyCorrect) || 0, Number(cb.wordFamilyCorrect) || 0),
      wordFamilyBestCombo: Math.max(Number(lb.wordFamilyBestCombo) || 0, Number(cb.wordFamilyBestCombo) || 0),
      dictationDone: mergedDictDone
    };
    if (mergedDictDone.length > (cb.dictationDone || []).length || mergedBooster.paraphraseRounds > (Number(cb.paraphraseRounds) || 0) || mergedBooster.minimalCorrect > (Number(cb.minimalCorrect) || 0) || mergedBooster.collocationCorrect > (Number(cb.collocationCorrect) || 0) || mergedBooster.wordFamilyCorrect > (Number(cb.wordFamilyCorrect) || 0) || mergedBooster.wordFamilyBestCombo > (Number(cb.wordFamilyBestCombo) || 0)) {
      summary.localHadExtra = true;
    }

    // 6. Daily log: union by date, max per metric
    const mergedDaily = {};
    const lDaily = localSt.dailyLog || {};
    const cDaily = cloudSt.dailyLog || {};
    for (const day of new Set([...Object.keys(lDaily), ...Object.keys(cDaily)])) {
      const ld = lDaily[day] || {};
      const cd = cDaily[day] || {};
      const mergedDay = {};
      for (const k of new Set([...Object.keys(ld), ...Object.keys(cd)])) {
        const lv = Number(ld[k]) || 0;
        const cv = Number(cd[k]) || 0;
        mergedDay[k] = Math.max(lv, cv);
        if (lv > cv) summary.localHadExtra = true;
        if (cv > lv) summary.cloudHadExtra = true;
      }
      mergedDaily[day] = mergedDay;
    }

    // 7. Streak: latest lastStudyDate (tie-break by higher count)
    const ls = localSt.streak || { count: 0, lastStudyDate: null };
    const cs = cloudSt.streak || { count: 0, lastStudyDate: null };
    let mergedStreak = ls;
    if ((cs.lastStudyDate || '') > (ls.lastStudyDate || '')) {
      mergedStreak = cs;
    } else if ((cs.lastStudyDate || '') === (ls.lastStudyDate || '')) {
      mergedStreak = (Number(cs.count) || 0) >= (Number(ls.count) || 0) ? cs : ls;
    }

    // 8. ETS notes & custom keys: union with newer side winning conflicts
    const mergedNotes = { ...(secondary.etsNotes || {}), ...(primary.etsNotes || {}) };
    const mergedKeys = { ...(secondary.etsKeys || {}), ...(primary.etsKeys || {}) };
    if (Object.keys(mergedNotes).length > Object.keys(cloudSt.etsNotes || {}).length) summary.localHadExtra = true;
    if (Object.keys(mergedKeys).length > Object.keys(cloudSt.etsKeys || {}).length) summary.localHadExtra = true;

    // 9. ETS Audio Bookmarks: per-test union by id / (time+label), sorted by time
    const mergedBookmarks = {};
    const lBm = localSt.etsAudioBookmarks || {};
    const cBm = cloudSt.etsAudioBookmarks || {};
    for (const tKey of new Set([...Object.keys(lBm), ...Object.keys(cBm)])) {
      const lArr = Array.isArray(lBm[tKey]) ? lBm[tKey] : [];
      const cArr = Array.isArray(cBm[tKey]) ? cBm[tKey] : [];
      const seenId = new Set();
      const seenSig = new Set();
      const combined = [];
      const pushBm = (b) => {
        if (!b) return;
        const sig = `${Math.round(Number(b.time) || 0)}|${(b.label || '').trim().toLowerCase()}`;
        if ((b.id && seenId.has(b.id)) || seenSig.has(sig)) return;
        if (b.id) seenId.add(b.id);
        seenSig.add(sig);
        combined.push(b);
      };
      lArr.forEach(pushBm);
      const beforeCloud = combined.length;
      cArr.forEach(pushBm);
      if (combined.length > beforeCloud) {
        summary.addedBookmarks += combined.length - beforeCloud;
        summary.cloudHadExtra = true;
      }
      if (combined.length > cArr.length) summary.localHadExtra = true;
      combined.sort((a, b) => (Number(a.time) || 0) - (Number(b.time) || 0));
      mergedBookmarks[tKey] = combined;
    }

    // 10. In-progress ETS attempt (activeEts): merge answers/gradedParts if same Test, ignore if already submitted later
    const lEts = localSt.activeEts || null;
    const cEts = cloudSt.activeEts || null;
    const wasTestSubmittedAfter = (etsObj) => {
      if (!etsObj || !etsObj.testNum || !etsObj.startedAt) return false;
      return mergedHistory.some((h) => h.mode === 'ets2022' && Number(h.etsTestNum) === Number(etsObj.testNum) && (Date.parse(h.submittedAt || '') || 0) > Number(etsObj.startedAt) && (h.questionIds || []).length >= getSessionQuestionNumbers(etsObj).length);
    };
    let mergedActiveEts = null;
    if (lEts && cEts && Number(lEts.testNum) === Number(cEts.testNum)) {
      const pEts = cloudNewer ? cEts : lEts;
      const sEts = cloudNewer ? lEts : cEts;
      const mergedAns = { ...(sEts.answers || {}), ...(pEts.answers || {}) };
      const mergedGraded = { ...(sEts.gradedParts || {}), ...(pEts.gradedParts || {}) };
      const mergedFlags = Array.from(new Set([...(sEts.flagged || []), ...(pEts.flagged || [])]));
      const mergedParts = Array.from(new Set([...(sEts.selectedParts || []), ...(pEts.selectedParts || [])])).sort((a, b) => a - b);
      mergedActiveEts = {
        ...pEts,
        selectedParts: mergedParts.length ? mergedParts : pEts.selectedParts,
        answers: mergedAns,
        gradedParts: mergedGraded,
        flagged: mergedFlags,
        timerRunning: false
      };
      if (Object.keys(mergedAns).length > Object.keys(cEts.answers || {}).length) summary.localHadExtra = true;
      if (Object.keys(mergedAns).length > Object.keys(lEts.answers || {}).length) summary.cloudHadExtra = true;
    } else if (lEts && !cEts) {
      mergedActiveEts = wasTestSubmittedAfter(lEts) ? null : lEts;
      if (mergedActiveEts) summary.localHadExtra = true;
    } else if (cEts && !lEts) {
      mergedActiveEts = wasTestSubmittedAfter(cEts) ? null : { ...cEts, timerRunning: false };
      if (mergedActiveEts) summary.cloudHadExtra = true;
    } else if (lEts && cEts) {
      mergedActiveEts = cloudNewer ? { ...cEts, timerRunning: false } : lEts;
    }

    const mergedTs = Math.max(localTs, cloudTs, Date.now());
    const merged = {
      theme: primary.theme ?? localSt.theme ?? 'light',
      speechRate: primary.speechRate ?? localSt.speechRate ?? 1.0,
      speechAccent: primary.speechAccent ?? localSt.speechAccent ?? 'en-US',
      practiceTranscript: primary.practiceTranscript ?? localSt.practiceTranscript ?? true,
      goal: primary.goal ?? localSt.goal ?? { targetScore: 750, examDate: '' },
      etsAudioSpeed: primary.etsAudioSpeed ?? localSt.etsAudioSpeed ?? 1.0,
      etsPdfEngine: primary.etsPdfEngine ?? localSt.etsPdfEngine ?? 'auto',
      vocabProgress: mergedVP,
      customVocab: mergedCustomVocab,
      grammarMastered: mergedGrammar,
      p5_300Progress: mergedP5,
      boosterStats: mergedBooster,
      dailyLog: mergedDaily,
      streak: mergedStreak,
      history: mergedHistory,
      activeEts: mergedActiveEts,
      etsNotes: mergedNotes,
      etsKeys: mergedKeys,
      etsAudioBookmarks: mergedBookmarks,
      updatedAt: mergedTs
    };

    if (localTs > cloudTs) summary.localHadExtra = true;
    if (cloudTs > localTs) summary.cloudHadExtra = true;
    return { merged, summary, mergedTs };
  }

  function applyCloudState(cloudStateData, cloudTs) {
    if (!cloudStateData || typeof cloudStateData !== 'object') return;
    state = {
      ...defaultState(),
      ...state,
      ...cloudStateData,
      updatedAt: Number(cloudTs) || Number(cloudStateData.updatedAt) || Date.now()
    };
    saveState({ skipCloud: true, preserveTimestamp: true });
    document.documentElement.setAttribute('data-theme', state.theme === 'dark' ? 'dark' : 'light');
    $('#themeIcon').textContent = state.theme === 'dark' ? '☀️' : '🌙';
    syncVocabList();
    syncAccentUI();
    populateTopicFilters();
    rebuildFlashcardDeck(false);
    renderAll();
  }

  async function pushStateToCloud(silent = false) {
    if (!sbClient || !cloudUser || !isCloudApproved()) return false;
    if (!navigator.onLine) {
      setCloudUIStatus('idle', '☁ Offline');
      return false;
    }
    cloudSyncing = true;
    setCloudUIStatus('syncing', '☁ Đang lưu...');
    try {
      const payload = buildCloudPayload();
      const { error } = await sbClient
        .from('toeic_progress')
        .upsert(payload, { onConflict: 'user_id' });
      if (error) throw error;
      cloudLastSyncedAt = Date.now();
      cloudLastRemoteTs = payload.client_updated_at || Date.now();
      setCloudUIStatus('synced', '☁ Đã đồng bộ');
      renderCloudModalState();
      if (!silent) showToast('☁ Đã đẩy tiến độ lên Cloud!', 'success');
      return true;
    } catch (err) {
      setCloudUIStatus('error', '☁ Lỗi sync');
      if (!silent) showToast(`Lỗi đẩy Cloud: ${err.message || 'Thử lại sau'}`, 'danger');
      return false;
    } finally {
      cloudSyncing = false;
    }
  }

  async function pullStateFromCloud(silent = false) {
    if (!sbClient || !cloudUser || !isCloudApproved()) return false;
    if (!navigator.onLine) {
      setCloudUIStatus('idle', '☁ Offline');
      return false;
    }
    cloudSyncing = true;
    setCloudUIStatus('syncing', '☁ Đang tải...');
    try {
      const { data, error } = await sbClient
        .from('toeic_progress')
        .select('state_data, client_updated_at, updated_at')
        .eq('user_id', cloudUser.id)
        .maybeSingle();
      if (error) throw error;
      if (!data || !data.state_data) {
        if (!silent) showToast('Trên Cloud chưa có dữ liệu TOEIC nào.', 'warning');
        setCloudUIStatus('synced', '☁ Đã đồng bộ');
        return false;
      }
      applyCloudState(data.state_data, data.client_updated_at);
      cloudLastSyncedAt = Date.now();
      cloudLastRemoteTs = Number(data.client_updated_at || 0);
      setCloudUIStatus('synced', '☁ Đã đồng bộ');
      renderCloudModalState();
      if (!silent) showToast('☁ Đã tải tiến độ từ Cloud về máy!', 'success');
      return true;
    } catch (err) {
      setCloudUIStatus('error', '☁ Lỗi sync');
      if (!silent) showToast(`Lỗi tải Cloud: ${err.message || 'Thử lại sau'}`, 'danger');
      return false;
    } finally {
      cloudSyncing = false;
    }
  }

  async function smartCloudSync(silent = true) {
    if (!sbClient || !cloudUser || cloudSyncing) return;
    await fetchCloudProfile();
    if (!isCloudApproved()) {
      renderCloudModalState();
      if (!silent) showToast('⏳ Tài khoản đang chờ Admin duyệt — chưa thể đồng bộ Cloud.', 'warning');
      return;
    }
    if (!navigator.onLine) {
      setCloudUIStatus('idle', '☁ Offline');
      return;
    }
    cloudSyncing = true;
    setCloudUIStatus('syncing', '☁ Đang đồng bộ...');
    try {
      const { data, error } = await sbClient
        .from('toeic_progress')
        .select('state_data, client_updated_at, updated_at')
        .eq('user_id', cloudUser.id)
        .maybeSingle();
      if (error) throw error;

      const localTs = Number(state.updatedAt) || 0;
      const cloudTs = data ? Number(data.client_updated_at || 0) : 0;
      cloudLastRemoteTs = cloudTs;

      if (!data || !data.state_data) {
        cloudSyncing = false;
        await pushStateToCloud(silent);
        return;
      }

      if (!hasMeaningfulLocalProgress()) {
        applyCloudState(data.state_data, cloudTs);
        cloudLastSyncedAt = Date.now();
        setCloudUIStatus('synced', '☁ Đã đồng bộ');
        renderCloudModalState();
        showToast('☁ Đã tải tiến độ từ Cloud về thiết bị này!', 'success');
        return;
      }

      if (localTs === cloudTs) {
        cloudLastSyncedAt = Date.now();
        setCloudUIStatus('synced', '☁ Đã đồng bộ');
        renderCloudModalState();
        if (!silent) showToast('☁ Tiến độ trên máy và Cloud đã đồng bộ mới nhất!', 'success');
        return;
      }

      // Smart Merge: combine progress from both devices without overwriting each other
      const { merged, summary, mergedTs } = mergeCloudAndLocalState(state, data.state_data, localTs, cloudTs);
      const nextTs = summary.localHadExtra ? mergedTs : cloudTs;
      applyCloudState(merged, nextTs);

      const parts = [];
      if (summary.addedHistory > 0) parts.push(`+${summary.addedHistory} lịch sử thi`);
      if (summary.updatedVocab > 0) parts.push(`+${summary.updatedVocab} từ vựng`);
      if (summary.addedBookmarks > 0) parts.push(`+${summary.addedBookmarks} mốc audio`);

      if (summary.localHadExtra) {
        cloudSyncing = false;
        const ok = await pushStateToCloud(true);
        if (ok) {
          if (parts.length) {
            showToast(`☁ Smart Merge hoàn tất (${parts.join(', ')}) và đã đồng bộ lên Cloud!`, 'success');
          } else if (!silent) {
            showToast('☁ Đã trộn và đẩy tiến độ mới nhất lên Cloud!', 'success');
          }
        }
        return;
      }

      cloudLastSyncedAt = Date.now();
      setCloudUIStatus('synced', '☁ Đã đồng bộ');
      renderCloudModalState();
      if (parts.length) {
        showToast(`☁ Đã nhận tiến độ mới từ thiết bị khác (${parts.join(', ')})!`, 'success');
      } else if (!silent) {
        showToast('☁ Đã cập nhật tiến độ mới nhất từ Cloud!', 'success');
      }
    } catch (err) {
      setCloudUIStatus('error', '☁ Lỗi sync');
      if (!silent) showToast(`Lỗi đồng bộ: ${err.message || 'Thử lại sau'}`, 'danger');
    } finally {
      cloudSyncing = false;
    }
  }

  function scheduleCloudPush() {
    if (!sbClient || !cloudUser || !isCloudApproved()) return;
    if (cloudPushTimer) clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(() => {
      pushStateToCloud(true);
    }, 1500);
  }

  function bindCloudEvents() {
    const openModal = () => {
      const m = $('#cloudSyncModal');
      if (m) {
        m.classList.remove('hidden');
        m.inert = false;
      }
      renderCloudModalState();
      const errEl = $('#cloudAuthError');
      if (errEl) errEl.classList.add('hidden');
    };
    const closeModal = () => {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      const m = $('#cloudSyncModal');
      if (m) {
        m.classList.add('hidden');
        m.inert = true;
      }
      syncCloudAuthInputState();
    };

    const btnTop = $('#btnCloudSync');
    if (btnTop) btnTop.onclick = openModal;
    const btnSet = $('#btnOpenCloudFromSettings');
    if (btnSet) btnSet.onclick = openModal;
    const btnClose = $('#btnCloudClose');
    if (btnClose) btnClose.onclick = closeModal;

    const showAuthErr = (msg) => {
      const el = $('#cloudAuthError');
      if (!el) return;
      el.textContent = msg;
      el.classList.remove('hidden');
    };

    const btnSignIn = $('#btnCloudSignIn');
    if (btnSignIn) {
      btnSignIn.onclick = async () => {
        if (!sbClient) { showAuthErr('Không tải được Supabase SDK (kiểm tra kết nối mạng).'); return; }
        const email = ($('#inpCloudEmail').value || '').trim();
        const password = $('#inpCloudPassword').value || '';
        if (!email || !password) { showAuthErr('Vui lòng nhập đầy đủ Email và Mật khẩu.'); return; }
        btnSignIn.disabled = true;
        try {
          const { data, error } = await sbClient.auth.signInWithPassword({ email, password });
          if (error) throw error;
          cloudUser = data.user;
          if ($('#inpCloudPassword')) $('#inpCloudPassword').value = '';
          if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
          $('#cloudAuthError').classList.add('hidden');
          await fetchCloudProfile();
          renderCloudModalState();
          if (isCloudApproved()) {
            await smartCloudSync(false);
          } else {
            showToast('⏳ Đăng nhập thành công — tài khoản đang chờ Admin duyệt để bật Cloud Sync.', 'warning');
          }
        } catch (err) {
          showAuthErr(err.message || 'Đăng nhập thất bại. Kiểm tra lại email/mật khẩu.');
        } finally {
          btnSignIn.disabled = false;
        }
      };
    }

    const btnSignUp = $('#btnCloudSignUp');
    if (btnSignUp) {
      btnSignUp.onclick = async () => {
        if (!sbClient) { showAuthErr('Không tải được Supabase SDK.'); return; }
        const email = ($('#inpCloudEmail').value || '').trim();
        const password = $('#inpCloudPassword').value || '';
        if (!email || password.length < 6) { showAuthErr('Nhập Email hợp lệ và Mật khẩu tối thiểu 6 ký tự.'); return; }
        btnSignUp.disabled = true;
        try {
          const { data, error } = await sbClient.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin + window.location.pathname }
          });
          if (error) throw error;
          if (data.session && data.user) {
            cloudUser = data.user;
            await fetchCloudProfile();
            renderCloudModalState();
            if (isCloudApproved()) {
              await smartCloudSync(false);
            } else {
              showToast('Đã đăng ký! Tài khoản của bạn đang chờ Admin phê duyệt.', 'success');
            }
          } else {
            showToast('Đã tạo tài khoản! Hãy xác nhận email (nếu có) và chờ Admin duyệt.', 'success');
          }
        } catch (err) {
          showAuthErr(err.message || 'Không thể đăng ký tài khoản.');
        } finally {
          btnSignUp.disabled = false;
        }
      };
    }

    const btnSyncNow = $('#btnCloudSyncNow');
    if (btnSyncNow) btnSyncNow.onclick = () => smartCloudSync(false);
    const btnForcePush = $('#btnCloudForcePush');
    if (btnForcePush) btnForcePush.onclick = () => pushStateToCloud(false);
    const btnForcePull = $('#btnCloudForcePull');
    if (btnForcePull) btnForcePull.onclick = async () => {
      const ok = await confirmDialog('Tải từ Cloud về?', 'Dữ liệu cục bộ trên máy này sẽ được thay bằng bản lưu trên Cloud.', 'Tải về');
      if (ok) pullStateFromCloud(false);
    };
    const btnSignOut = $('#btnCloudSignOut');
    if (btnSignOut) btnSignOut.onclick = async () => {
      if (sbClient) await sbClient.auth.signOut();
      cloudUser = null;
      cloudProfile = null;
      cloudLastSyncedAt = null;
      cloudModalTab = 'sync';
      adminUsersCache = [];
      renderCloudModalState();
      showToast('Đã đăng xuất Cloud Sync (tiến độ cục bộ vẫn được giữ).', 'warning');
    };

    // Cloud Modal Admin tab switcher & filters
    $$('[data-cloud-tab]').forEach((btn) => {
      btn.onclick = () => {
        cloudModalTab = btn.dataset.cloudTab;
        renderCloudModalState();
        if (cloudModalTab === 'admin') loadAdminUsers(false);
      };
    });
    $$('[data-admin-filter]').forEach((btn) => {
      btn.onclick = () => {
        adminFilter = btn.dataset.adminFilter;
        renderAdminUsersList();
      };
    });
    const btnAdminRefresh = $('#btnAdminRefresh');
    if (btnAdminRefresh) btnAdminRefresh.onclick = () => loadAdminUsers(false);
    const inpAdminSearch = $('#inpAdminSearch');
    if (inpAdminSearch) inpAdminSearch.oninput = () => renderAdminUsersList();

    window.addEventListener('online', () => { if (cloudUser) smartCloudSync(true); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && cloudUser) smartCloudSync(true);
    });
    bindAiExplainEvents();
  }

  // --- AI Assistant Modal (ETS 2022 Explain via Supabase Edge Function + 1-click Flashcard Save) ---
  let aiCaptureState = null; // { base64, mimeType, dataUrl, label }
  let aiCurrentUserAns = '';
  let aiLastVocabItems = [];

  function syncAiKeySummary() {
    const t = Number($('#selAiTestNum')?.value) || 1;
    const q = Math.min(200, Math.max(1, Number($('#inpAiQuestionNum')?.value) || 1));
    const kd = getEtsKeyData(t);
    const k = (kd.answers && kd.answers[q]) || '';
    const part = etsPartOf(q);
    const el = $('#aiKeySummary');
    if (el) {
      el.innerHTML = `<span>Part ${part}</span> · Key: <strong class="text-success">${k || '—'}</strong>${aiCurrentUserAns ? ` · Chọn: <strong class="${aiCurrentUserAns === k ? 'text-success' : 'text-danger'}">${esc(aiCurrentUserAns)}</strong>` : ''}`;
    }
    const refreshBtn = $('#btnAiForceRefresh');
    if (refreshBtn) refreshBtn.classList.toggle('hidden', !isTeacherOrAdmin());
  }

  function setAiCapturedImage(cap) {
    aiCaptureState = cap || null;
    const wrap = $('#aiImgPreviewWrap');
    const img = $('#aiImgPreview');
    const lbl = $('#aiImgLabel');
    if (!wrap || !img) return;
    if (aiCaptureState && aiCaptureState.dataUrl) {
      img.src = aiCaptureState.dataUrl;
      if (lbl) lbl.textContent = aiCaptureState.label || '📸 Đã đính kèm ảnh đề';
      wrap.classList.remove('hidden');
    } else {
      img.removeAttribute('src');
      wrap.classList.add('hidden');
    }
  }

  function capturePdfForAi(silent = false) {
    if (!activePdfViewer || typeof activePdfViewer.captureCurrentPageImage !== 'function') {
      if (!silent) showToast('Không thấy trang PDF.js đang mở — hãy dán text hoặc Ctrl+V ảnh chụp màn hình.', 'warning');
      return false;
    }
    const cap = activePdfViewer.captureCurrentPageImage();
    if (!cap) {
      if (!silent) showToast('Trang PDF đang tải, hãy đợi 1 giây rồi bấm Chụp lại.', 'warning');
      return false;
    }
    setAiCapturedImage({
      base64: cap.base64,
      mimeType: cap.mimeType,
      dataUrl: cap.dataUrl,
      label: `📸 Đã chụp Trang ${cap.pageNum} từ PDF`
    });
    if (!silent) showToast(`Đã chụp Trang ${cap.pageNum} từ đề PDF!`, 'success');
    return true;
  }

  function guessQuestionNumForCurrentPage(testNum) {
    const pg = activePdfViewer && typeof activePdfViewer.getPage === 'function' ? activePdfViewer.getPage() : 1;
    let activeP = 1;
    for (let p = 1; p <= 7; p++) {
      if (pg >= getEtsPartStartPage(testNum, p)) activeP = p;
    }
    return ETS_PART_RANGES[activeP - 1]?.start || 101;
  }

  function openAiExplainModal({ testNum = 1, questionNum = null, userAnswer = '' } = {}) {
    if (!isCloudApproved()) {
      showToast('🔒 Vui lòng đăng nhập tài khoản đã được Admin duyệt để dùng Trợ lý AI.', 'warning');
      const m = $('#cloudSyncModal');
      if (m) { m.classList.remove('hidden'); m.inert = false; renderCloudModalState(); }
      return;
    }
    const t = Math.min(10, Math.max(1, Number(testNum) || (state.activeEts ? state.activeEts.testNum : 1)));
    let q = questionNum ? Number(questionNum) : null;
    if (!q && state.activeEts && Number(state.activeEts.testNum) === t) {
      q = getNextUnansweredEtsQuestion(state.activeEts) || guessQuestionNumForCurrentPage(t);
    }
    if (!q) q = guessQuestionNumForCurrentPage(t);

    aiCurrentUserAns = userAnswer || (state.activeEts && Number(state.activeEts.testNum) === t && state.activeEts.answers[q]) || '';
    if ($('#selAiTestNum')) $('#selAiTestNum').value = String(t);
    if ($('#inpAiQuestionNum')) $('#inpAiQuestionNum').value = String(q);
    if ($('#inpAiQuestionText')) $('#inpAiQuestionText').value = '';
    if ($('#aiExplainError')) $('#aiExplainError').classList.add('hidden');
    if ($('#aiExplainLoading')) $('#aiExplainLoading').classList.add('hidden');
    if ($('#aiExplainResult')) { $('#aiExplainResult').classList.add('hidden'); $('#aiExplainResult').innerHTML = ''; }

    syncAiKeySummary();
    setAiCapturedImage(null);
    capturePdfForAi(true);
    const aiModal = $('#aiExplainModal');
    if (aiModal) { aiModal.classList.remove('hidden'); aiModal.inert = false; }
  }

  function saveVocabFromAi(item, testNum) {
    if (!item || !item.word) return false;
    const word = String(item.word).trim();
    const exists = vocabList.some((v) => v.word.toLowerCase() === word.toLowerCase());
    if (exists) return false;
    const entry = {
      id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      word,
      ipa: String(item.ipa || '').trim() || `/${word}/`,
      pos: String(item.pos || 'Noun').trim(),
      meaning: String(item.meaning || '').trim(),
      example: String(item.example || '').trim(),
      exampleVi: String(item.exampleVi || '').trim(),
      topic: `ETS 2022 Test ${testNum}`,
      audioUrl: ''
    };
    if (!Array.isArray(state.customVocab)) state.customVocab = [];
    state.customVocab.unshift(entry);
    syncVocabList();
    populateTopicFilters();
    rebuildFlashcardDeck(false);
    saveState();
    return true;
  }

  function renderAiExplanationResult(payload, testNum, qNum) {
    const resEl = $('#aiExplainResult');
    if (!resEl) return;
    const exp = payload.explanation || {};
    const ans = String(exp.correctAnswer || getEtsKeyData(testNum).answers?.[qNum] || '').toUpperCase();
    const wr = exp.wrongReasons && typeof exp.wrongReasons === 'object' ? exp.wrongReasons : {};
    const vocabItems = Array.isArray(exp.vocab) ? exp.vocab : [];
    aiLastVocabItems = vocabItems;

    const wrongHtml = LETTERS
      .filter((l) => l !== ans && wr[l] && String(wr[l]).trim())
      .map((l) => {
        const isUserPick = aiCurrentUserAns && aiCurrentUserAns === l;
        return `<li${isUserPick ? ' class="ai-wrong-picked"' : ''}><strong>(${l})${isUserPick ? ' [Bạn chọn nhầm]' : ''}:</strong> ${esc(wr[l])}</li>`;
      }).join('');

    const vocabHtml = vocabItems.length ? `
      <div class="ai-vocab-section">
        <div class="ai-vocab-head">
          <strong>📚 Từ vựng ăn điểm (${vocabItems.length} từ)</strong>
          <button type="button" class="btn btn-primary-soft btn-sm" id="btnAiSaveAllVocab">+ Lưu tất cả vào Flashcards</button>
        </div>
        <div class="ai-vocab-list">
          ${vocabItems.map((v, idx) => {
            const already = vocabList.some((x) => x.word.toLowerCase() === String(v.word || '').trim().toLowerCase());
            return `
              <div class="ai-vocab-card">
                <div class="ai-vocab-top">
                  <div>
                    <strong class="text-primary">${esc(v.word)}</strong>
                    <span class="small muted">${esc(v.ipa || '')}</span>
                    <span class="badge">${esc(v.pos || '')}</span>
                  </div>
                  <div style="display:flex;gap:4px;align-items:center;">
                    <button type="button" class="btn btn-ghost btn-sm" data-ai-speak="${idx}" title="Nghe phát âm (4 giọng TOEIC)">🔊</button>
                    <button type="button" class="btn btn-sm ${already ? 'btn-secondary' : 'btn-primary'}" data-ai-save-vocab="${idx}" ${already ? 'disabled' : ''}>${already ? '✓ Đã có' : '+ Lưu Flashcard'}</button>
                  </div>
                </div>
                <div class="small"><strong>${esc(v.meaning)}</strong></div>
                ${v.example ? `<div class="small muted" style="margin-top:2px;"><em>${esc(v.example)}</em>${v.exampleVi ? ` — ${esc(v.exampleVi)}` : ''}</div>` : ''}
              </div>`;
          }).join('')}
        </div>
      </div>` : '';

    resEl.innerHTML = `
      <div class="ai-res-header">
        <span class="badge ${payload.cached ? 'badge-mastered' : ''}">
          ${payload.cached ? '⚡ Từ bộ nhớ chung (0đ · tức thì)' : `🤖 AI vừa phân tích (${esc(payload.model || 'Gemini')})`}
        </span>
        <span class="badge badge-mastered">Đáp án đúng: ${esc(ans || '—')}</span>
      </div>
      ${exp.questionSummary ? `<div class="ai-block"><div class="small muted"><strong>Câu ${qNum} — Test ${testNum}:</strong></div><div class="small">${esc(exp.questionSummary)}</div></div>` : ''}
      ${exp.translationVi ? `<div class="ai-block"><strong>🇻🇳 Dịch nghĩa</strong><div class="small" style="white-space:pre-line;margin-top:4px;">${esc(exp.translationVi)}</div></div>` : ''}
      ${exp.correctReason ? `<div class="ai-block is-correct"><strong>✅ Vì sao chọn (${esc(ans)})?</strong><div class="small" style="margin-top:4px;">${esc(exp.correctReason)}</div></div>` : ''}
      ${wrongHtml ? `<div class="ai-block"><strong>❌ Loại trừ đáp án sai</strong><ul class="ai-wrong-list">${wrongHtml}</ul></div>` : ''}
      ${exp.grammarTip ? `<div class="ai-block is-tip"><strong>💡 Mẹo ăn điểm &amp; Ngữ pháp / Paraphrase</strong><div class="small" style="margin-top:4px;">${esc(exp.grammarTip)}</div></div>` : ''}
      ${vocabHtml}
    `;
    resEl.classList.remove('hidden');

    $$('[data-ai-speak]', resEl).forEach((b) => {
      b.onclick = () => {
        const it = aiLastVocabItems[Number(b.dataset.aiSpeak)];
        if (it) playAudio('', `${it.word}. ${it.example || ''}`);
      };
    });
    $$('[data-ai-save-vocab]', resEl).forEach((b) => {
      b.onclick = () => {
        const it = aiLastVocabItems[Number(b.dataset.aiSaveVocab)];
        if (it && saveVocabFromAi(it, testNum)) {
          b.textContent = '✓ Đã lưu';
          b.className = 'btn btn-sm btn-secondary';
          b.disabled = true;
          showToast(`Đã lưu "${it.word}" vào Flashcards (ETS 2022 Test ${testNum})!`, 'success');
        }
      };
    });
    const saveAllBtn = $('#btnAiSaveAllVocab', resEl);
    if (saveAllBtn) {
      saveAllBtn.onclick = () => {
        let added = 0;
        aiLastVocabItems.forEach((it) => { if (saveVocabFromAi(it, testNum)) added += 1; });
        $$('[data-ai-save-vocab]', resEl).forEach((b) => {
          b.textContent = '✓ Đã lưu';
          b.className = 'btn btn-sm btn-secondary';
          b.disabled = true;
        });
        saveAllBtn.disabled = true;
        saveAllBtn.textContent = added > 0 ? `✓ Đã lưu +${added} từ` : '✓ Đã có sẵn tất cả';
        showToast(added > 0 ? `Đã lưu +${added} từ vào Flashcards (ETS 2022 Test ${testNum})!` : 'Các từ này đã có sẵn trong Flashcards.', 'success');
      };
    }
  }

  async function requestAiExplanation(forceRefresh = false) {
    if (!sbClient || !isCloudApproved()) {
      showToast('Vui lòng đăng nhập tài khoản đã duyệt để gọi AI.', 'warning');
      return;
    }
    const testNum = Number($('#selAiTestNum')?.value) || 1;
    const questionNum = Math.min(200, Math.max(1, Number($('#inpAiQuestionNum')?.value) || 1));
    const questionText = ($('#inpAiQuestionText')?.value || '').trim();
    const answerKey = (getEtsKeyData(testNum).answers && getEtsKeyData(testNum).answers[questionNum]) || '';

    const errEl = $('#aiExplainError');
    const loadEl = $('#aiExplainLoading');
    const resEl = $('#aiExplainResult');
    const askBtn = $('#btnAiAsk');
    if (errEl) errEl.classList.add('hidden');
    if (resEl) resEl.classList.add('hidden');
    if (loadEl) loadEl.classList.remove('hidden');
    if (askBtn) askBtn.disabled = true;

    try {
      const { data, error } = await sbClient.functions.invoke('toeic-ai-explain', {
        body: {
          testNum,
          questionNum,
          answerKey,
          userAnswer: aiCurrentUserAns,
          questionText,
          imageBase64: aiCaptureState ? aiCaptureState.base64 : '',
          imageMimeType: aiCaptureState ? aiCaptureState.mimeType : 'image/jpeg',
          forceRefresh: Boolean(forceRefresh)
        }
      });
      if (error || !data || !data.ok) {
        const msg = (data && data.error) || (error && error.message) || 'Không thể gọi Trợ lý AI.';
        throw new Error(msg);
      }
      renderAiExplanationResult(data, testNum, questionNum);
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Lỗi kết nối Trợ lý AI.';
        errEl.classList.remove('hidden');
      }
    } finally {
      if (loadEl) loadEl.classList.add('hidden');
      if (askBtn) askBtn.disabled = false;
    }
  }

  function bindAiExplainEvents() {
    const close = () => {
      if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
      const m = $('#aiExplainModal');
      if (m) { m.classList.add('hidden'); m.inert = true; }
    };
    const btnClose = $('#btnAiClose');
    if (btnClose) btnClose.onclick = close;
    const selT = $('#selAiTestNum');
    const inpQ = $('#inpAiQuestionNum');
    if (selT) selT.onchange = () => { aiCurrentUserAns = ''; syncAiKeySummary(); };
    if (inpQ) inpQ.oninput = () => { aiCurrentUserAns = ''; syncAiKeySummary(); };
    const btnCap = $('#btnAiCapturePdf');
    if (btnCap) btnCap.onclick = () => capturePdfForAi(false);
    const btnClearImg = $('#btnAiClearImg');
    if (btnClearImg) btnClearImg.onclick = () => setAiCapturedImage(null);
    const btnAsk = $('#btnAiAsk');
    if (btnAsk) btnAsk.onclick = () => requestAiExplanation(false);
    const btnRef = $('#btnAiForceRefresh');
    if (btnRef) btnRef.onclick = () => requestAiExplanation(true);

    // Support Ctrl+V pasting a screenshot directly into AI Explain Modal
    document.addEventListener('paste', (e) => {
      const modal = $('#aiExplainModal');
      if (!modal || modal.classList.contains('hidden')) return;
      const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];
      const imgItem = items.find((it) => it.type && it.type.startsWith('image/'));
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const base64 = dataUrl.split(',')[1] || '';
        if (base64) {
          setAiCapturedImage({ base64, mimeType: file.type || 'image/png', dataUrl, label: '📋 Ảnh vừa dán từ Clipboard' });
          showToast('Đã dán ảnh câu hỏi vào Trợ lý AI!', 'success');
        }
      };
      reader.readAsDataURL(file);
    });
  }

  async function initCloudSync() {
    bindCloudEvents();
    if (typeof window.supabase === 'undefined' || !window.supabase.createClient) {
      setCloudUIStatus('idle', '☁ Offline');
      return;
    }
    try {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      const { data } = await sbClient.auth.getSession();
      if (data && data.session && data.session.user) {
        cloudUser = data.session.user;
        await fetchCloudProfile();
        renderCloudModalState();
        if (isCloudApproved()) {
          await smartCloudSync(true);
          if (pendingCloudView === 'ets2022') {
            pendingCloudView = null;
            navigateTo('ets2022');
          }
          if (cloudProfile && cloudProfile.role === 'admin') {
            loadAdminUsers(true);
          }
        }
      } else {
        renderCloudModalState();
      }
      sbClient.auth.onAuthStateChange(async (_event, session) => {
        cloudUser = session ? session.user : null;
        if (cloudUser) await fetchCloudProfile(); else cloudProfile = null;
        renderCloudModalState();
        if (isCloudApproved() && pendingCloudView === 'ets2022') {
          pendingCloudView = null;
          navigateTo('ets2022');
        }
      });
    } catch {
      setCloudUIStatus('idle', '☁ Sync');
    }
  }

  // --- Boot ---
  const savedNav = loadNavSession();
  if (savedNav.boosterTab && ['paraphrase', 'traps', 'dictation', 'collocations', 'wordfamily'].includes(savedNav.boosterTab)) {
    boosterTab = savedNav.boosterTab;
  }
  if (savedNav.etsMenuMode && ['tests', 'bypart'].includes(savedNav.etsMenuMode)) {
    etsMenuMode = savedNav.etsMenuMode;
  }
  if (savedNav.etsFocusedPart >= 1 && savedNav.etsFocusedPart <= 7) {
    etsFocusedPart = Number(savedNav.etsFocusedPart);
  }

  applyTheme(state.theme);
  syncAccentUI();
  bindEvents();
  const requestedView = getViewFromHash() || savedNav.view || 'dashboard';
  if (requestedView === 'ets2022' && !isCloudApproved()) {
    // Wait for initCloudSync() to restore Supabase session before opening ETS 2022 on reload
    pendingCloudView = 'ets2022';
    switchView('dashboard', { silentGate: true });
  } else if (switchView(requestedView, { silentGate: true })) {
    if (location.hash !== `#/${requestedView}`) history.replaceState(null, '', `#/${requestedView}`);
  } else {
    switchView('dashboard', { silentGate: true });
    history.replaceState(null, '', '#/dashboard');
  }
  window.addEventListener('hashchange', () => {
    const viewId = getViewFromHash() || 'dashboard';
    if (switchView(viewId)) {
      if (location.hash !== `#/${viewId}`) history.replaceState(null, '', `#/${viewId}`);
    } else {
      history.replaceState(null, '', `#/${activeView}`);
    }
  });
  initData();
  initCloudSync();
  registerServiceWorker();
})();
