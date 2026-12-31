/* TOEIC Master — main.js (extracted verbatim from app.js) */
import { store } from './store.js';
import { $, $$, applyTheme, confirmDialog, getViewFromHash, getWordProg, indexQuestionBank, isFocusMode, loadNavSession, loadState, navigateTo, playAudio, populateTopicFilters, rateWord, resolveAccentCode, saveNavSession, saveState, setFocusMode, setSpeechAccent, showToast, speakText, stopAudio, switchView, syncAccentUI, syncVocabList, todayStr } from './utils.js';
import { rebuildFlashcardDeck, renderFlashcard, renderVocabTable, setFlashcardSubMode, startVocabQuiz, stopFlashcardAutoplay, toggleFlashcardAutoplay } from './flashcards.js';
import { STORAGE_KEY, TOEIC_ACCENT_META, defaultState, getEtsPdfPath } from './config.js';
import { renderDashboard, renderGoalTracker } from './dashboard.js';
import { renderBoosterView, renderGrammarView } from './grammar-booster.js';
import { clearExamTimer, renderFullTestView, renderPracticeView, renderResultsView, startFullTest, startPracticePart } from './exams.js';
import { openEtsKeyModal, openEtsReview, openEtsVocabFlashcards, parseEtsAnswerKeyText, renderEtsView, startEtsMistakeTest, startEtsTest } from './ets.js';
import { initCloudSync, isCloudApproved, openAiExplainModal } from './cloud-ai.js';
import { drawAllCharts } from './charts.js';

async function initData() {
  let fetchFailed = false;
  try {
    const vr = await fetch('data/vocabulary.json', { cache: 'no-store' });
    if (!vr.ok) throw new Error('vocab HTTP error');
    store.baseVocabList = await vr.json();
  } catch {
    fetchFailed = true;
  }
  syncVocabList();

  if (store.state.customQuestions && Array.isArray(store.state.customQuestions.questions)) {
    indexQuestionBank(store.state.customQuestions);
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
    if (kr.ok) store.builtInEtsKeys = await kr.json();
  } catch {
    // Optional built-in answer keys
  }

  try {
    const gr = await fetch('data/grammar.json', { cache: 'no-store' });
    if (gr.ok) store.grammarList = await gr.json();
  } catch {
    // Optional grammar guide
  }

  try {
    const br = await fetch('data/booster.json', { cache: 'no-store' });
    if (br.ok) store.boosterData = await br.json();
  } catch {
    // Optional TOEIC booster data
  }

  try {
    const p5r = await fetch('data/part5-300.json', { cache: 'no-store' });
    if (p5r.ok) {
      const parsed = await p5r.json();
      store.part5300List = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.questions) ? parsed.questions : []);
    }
  } catch {
    // Optional 300 Part 5 grammar bank
  }

  // If an untouched Practice session was saved before new questions were added, sync its question list
  if (store.state.activePractice && !store.state.activePractice.submitted && Object.keys(store.state.activePractice.answers || {}).length === 0) {
    const latestIds = store.questionBank.questions.filter((q) => q.part === Number(store.state.activePractice.part)).map((q) => q.id);
    if (latestIds.length > store.state.activePractice.questionIds.length) {
      store.state.activePractice.questionIds = latestIds;
      saveState();
    }
  }

  if (fetchFailed && (!store.vocabList.length || !store.questionBank.questions.length)) {
    $('#offlineModal').classList.remove('hidden');
  }

  populateTopicFilters();
  rebuildFlashcardDeck(false);
  renderAll();
}


// --- Settings ---
export function renderSettingsStatus() {
  $('#chkDarkMode').checked = store.state.theme === 'dark';
  $('#selSpeechRate').value = String(store.state.speechRate || 1.0);
  if ($('#selSpeechAccent')) $('#selSpeechAccent').value = store.state.speechAccent || 'en-US';
  $('#chkPracticeTranscript').checked = Boolean(store.state.practiceTranscript);
  syncAccentUI();

  const grid = $('#dataStatusGrid');
  grid.innerHTML = `
    <div class="info-tile"><span>Từ vựng đang tải</span><strong>${store.vocabList.length} từ</strong></div>
    <div class="info-tile"><span>Ngân hàng câu hỏi</span><strong>${store.questionBank.questions.length} câu</strong></div>
    <div class="info-tile"><span>Lịch sử bài thi</span><strong>${store.state.history.length} lần</strong></div>
    <div class="info-tile"><span>Nguồn đề hiện tại</span><strong>${store.state.customQuestions ? 'JSON đã Import' : 'Đề mẫu mặc định'}</strong></div>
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
    state: store.state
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
      store.state = { ...defaultState(), ...incoming };
      saveState();
      applyTheme(store.state.theme);
      syncVocabList();
      populateTopicFilters();
      rebuildFlashcardDeck(false);
      if (store.state.customQuestions) indexQuestionBank(store.state.customQuestions);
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
      store.state.customQuestions = parsed;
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

export function renderAll() {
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

  if (!Array.isArray(store.state.customVocab)) store.state.customVocab = [];
  const existingIdx = store.state.customVocab.findIndex((x) => x.word.toLowerCase() === word.toLowerCase());
  const rec = {
    id: existingIdx >= 0 ? store.state.customVocab[existingIdx].id : 'u_' + Date.now(),
    word,
    ipa: ipa || '',
    pos,
    meaning,
    example: example || `Example with "${word}".`,
    exampleVi: exampleVi || meaning,
    topic,
    audioUrl: ''
  };
  if (existingIdx >= 0) store.state.customVocab[existingIdx] = rec;
  else store.state.customVocab.push(rec);

  saveState();
  syncVocabList();
  syncAccentUI();
  populateTopicFilters();
  rebuildFlashcardDeck(false);
  renderDashboard();
  if ($('#view-vocabulary').classList.contains('active')) renderVocabTable();
  if ($('#view-ets2022').classList.contains('active') && !store.state.activeEts && !store.activeEtsReviewId) renderEtsView();

  $('#addVocabModal').classList.add('hidden');
  showToast(`Đã lưu "${word}" vào Flashcards (${topic})!`, 'success');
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
      store.state.vocabProgress[id] = p;
      saveState();
      renderVocabTable();
      renderFlashcard();
      return;
    }

    const speakWord = e.target.closest('[data-speak-word]');
    if (speakWord) {
      const w = store.vocabList.find((x) => x.id === speakWord.dataset.speakWord);
      if (w) playAudio(w.audioUrl, w.word);
      return;
    }

    const viewRes = e.target.closest('[data-view-result]');
    if (viewRes) {
      store.selectedResultId = viewRes.dataset.viewResult;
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
  $('#btnThemeToggle').onclick = () => applyTheme(store.state.theme === 'dark' ? 'light' : 'dark');
  $('#chkDarkMode').onchange = (e) => applyTheme(e.target.checked ? 'dark' : 'light');
  $('#selSpeechRate').onchange = (e) => { store.state.speechRate = Number(e.target.value); saveState(); };
  if ($('#selSpeechAccent')) {
    $('#selSpeechAccent').onchange = (e) => setSpeechAccent(e.target.value, { toast: true });
  }
  if ($('#btnTestAccent')) {
    $('#btnTestAccent').onclick = () => {
      const pref = store.state.speechAccent || 'en-US';
      const resolved = resolveAccentCode();
      const m = TOEIC_ACCENT_META[resolved] || TOEIC_ACCENT_META['en-US'];
      stopAudio();
      speakText(m.sample, { accent: resolved });
      showToast(`Đang đọc thử ${m.flag} ${m.label}${pref === 'random' ? ' (ngẫu nhiên)' : ''}`);
    };
  }
  $('#chkPracticeTranscript').onchange = (e) => { store.state.practiceTranscript = e.target.checked; saveState(); };

  // Flashcards
  $('#fcSearch').oninput = () => rebuildFlashcardDeck(false);
  $('#fcTopic').onchange = () => rebuildFlashcardDeck(false);
  $('#fcStatus').onchange = () => rebuildFlashcardDeck(false);
  $('#btnFcShuffle').onclick = () => { rebuildFlashcardDeck(true); showToast('Đã xáo trộn bộ thẻ!'); };
  $('#btnFcResetFilter').onclick = () => {
    $('#fcSearch').value = ''; $('#fcTopic').value = 'all'; $('#fcStatus').value = 'all';
    rebuildFlashcardDeck(false);
  };

  const toggleFlip = () => { store.fcFlipped = !store.fcFlipped; renderFlashcard(); };
  let fcSwipeStartX = 0, fcSwipeStartY = 0, fcSwiped = false;
  $('#fcCardWrap').addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    fcSwipeStartX = e.touches[0].clientX;
    fcSwipeStartY = e.touches[0].clientY;
    fcSwiped = false;
  }, { passive: true });
  $('#fcCardWrap').addEventListener('touchend', (e) => {
    if (!e.changedTouches.length || !store.fcFiltered.length) return;
    const dx = e.changedTouches[0].clientX - fcSwipeStartX;
    const dy = e.changedTouches[0].clientY - fcSwipeStartY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      fcSwiped = true;
      store.fcIndex += dx < 0 ? 1 : -1;
      store.fcFlipped = false;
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
  $('#btnFcPrev').onclick = () => { stopFlashcardAutoplay(true); store.fcIndex -= 1; store.fcFlipped = false; renderFlashcard(); };
  $('#btnFcNext').onclick = () => { stopFlashcardAutoplay(true); store.fcIndex += 1; store.fcFlipped = false; renderFlashcard(); };
  const btnFcAutoplay = $('#btnFcAutoplay');
  if (btnFcAutoplay) btnFcAutoplay.onclick = toggleFlashcardAutoplay;

  $('#btnFcFav').onclick = (e) => {
    e.stopPropagation();
    if (!store.fcFiltered.length) return;
    const w = store.fcFiltered[store.fcIndex];
    const p = { ...getWordProg(w.id) };
    p.favorite = !p.favorite;
    p.favUpdatedAt = Date.now();
    store.state.vocabProgress[w.id] = p;
    saveState();
    renderFlashcard();
    showToast(p.favorite ? 'Đã thêm vào Yêu thích ★' : 'Đã bỏ Yêu thích');
  };

  $('#btnFcSpeak').onclick = (e) => {
    e.stopPropagation();
    if (!store.fcFiltered.length) return;
    const w = store.fcFiltered[store.fcIndex];
    playAudio(w.audioUrl, `${w.word}. ${w.example}`);
  };

  $$('[data-accent-pick]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const pick = btn.dataset.accentPick;
      setSpeechAccent(pick);
      if (store.fcFiltered.length) {
        const w = store.fcFiltered[store.fcIndex];
        playAudio(w.audioUrl, `${w.word}. ${w.example}`);
      }
    };
  });

  $$('[data-rate]').forEach((btn) => {
    btn.onclick = () => {
      if (!store.fcFiltered.length) return;
      const w = store.fcFiltered[store.fcIndex];
      rateWord(w.id, btn.dataset.rate);
      showToast(`Đã lưu mức độ "${btn.dataset.rate.toUpperCase()}" cho "${w.word}"`, 'success');
      store.fcIndex = (store.fcIndex + 1) % store.fcFiltered.length;
      store.fcFlipped = false;
      renderFlashcard();
    };
  });

  // Keyboard shortcuts on Flashcards & ETS 2022 views
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement ? document.activeElement.tagName : '';
    const inField = ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag);

    if ($('#view-flashcards').classList.contains('active') && !inField && !$('#fcDeckArea').classList.contains('hidden')) {
      if (e.key === 'ArrowRight') { store.fcIndex += 1; store.fcFlipped = false; renderFlashcard(); }
      if (e.key === 'ArrowLeft') { store.fcIndex -= 1; store.fcFlipped = false; renderFlashcard(); }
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
      } else if (e.altKey && e.code === 'BracketLeft' && store.etsAudioActions) {
        e.preventDefault();
        store.etsAudioActions.setLoopA();
      } else if (e.altKey && e.code === 'BracketRight' && store.etsAudioActions) {
        e.preventDefault();
        store.etsAudioActions.setLoopB();
      } else if (e.altKey && (e.key === 'l' || e.key === 'L') && store.etsAudioActions) {
        e.preventDefault();
        store.etsAudioActions.toggleLoop();
      } else if (e.altKey && (e.key === 'b' || e.key === 'B') && store.etsAudioActions) {
        e.preventDefault();
        store.etsAudioActions.addCurrentBookmark();
      } else if (e.altKey && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        if (store.state.activeEts || store.activeEtsReviewId) setFocusMode(!isFocusMode());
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
      store.gramCategory = btn.dataset.gramCat;
      $$('[data-gram-cat]').forEach((b) => {
        b.classList.toggle('btn-primary', b.dataset.gramCat === store.gramCategory);
        b.classList.toggle('btn-secondary', b.dataset.gramCat !== store.gramCategory);
      });
      renderGrammarView();
    };
  });

  // TOEIC Booster tabs
  $$('[data-booster-tab]').forEach((btn) => {
    btn.onclick = () => {
      store.boosterTab = btn.dataset.boosterTab;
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
      const g = store.state.goal || { targetScore: 750, examDate: '' };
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
      store.state.goal = { targetScore: score, examDate };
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
      if (store.etsPdfBlobUrl) URL.revokeObjectURL(store.etsPdfBlobUrl);
      store.etsPdfBlobUrl = URL.createObjectURL(f);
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
    if (!store.etsKeyEditingTest) return;
    delete store.state.etsKeys[store.etsKeyEditingTest];
    saveState();
    $('#etsKeyModal').classList.add('hidden');
    renderEtsView();
    showToast(`Đã xóa Answer Key của Test ${store.etsKeyEditingTest}.`, 'warning');
  };
  $('#btnEtsKeySave').onclick = () => {
    if (!store.etsKeyEditingTest) return;
    const answers = parseEtsAnswerKeyText($('#etsKeyTextarea').value);
    const startPage = $('#etsKeyStartPage').value.trim();
    store.state.etsKeys[store.etsKeyEditingTest] = { startPage: startPage ? Number(startPage) : '', answers };
    saveState();
    $('#etsKeyModal').classList.add('hidden');
    renderEtsView();
    showToast(`Đã lưu ${Object.keys(answers).length}/200 đáp án cho Test ${store.etsKeyEditingTest}!`, 'success');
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
      store.state = defaultState();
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
        store.baseVocabList = JSON.parse(String(r.result));
        syncVocabList();
        populateTopicFilters(); rebuildFlashcardDeck(false); renderAll();
        showToast(`Đã nạp ${store.vocabList.length} từ vựng!`, 'success');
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


// --- Boot ---
function boot() {
  store.state = loadState();
  const savedNav = loadNavSession();
  if (savedNav.boosterTab && ['paraphrase', 'traps', 'dictation', 'collocations', 'wordfamily'].includes(savedNav.boosterTab)) {
    store.boosterTab = savedNav.boosterTab;
  }
  if (savedNav.etsMenuMode && ['tests', 'bypart'].includes(savedNav.etsMenuMode)) {
    store.etsMenuMode = savedNav.etsMenuMode;
  }
  if (savedNav.etsFocusedPart >= 1 && savedNav.etsFocusedPart <= 7) {
    store.etsFocusedPart = Number(savedNav.etsFocusedPart);
  }

  applyTheme(store.state.theme);
  syncAccentUI();
  bindEvents();
  const requestedView = getViewFromHash() || savedNav.view || 'dashboard';
  if (requestedView === 'ets2022' && !isCloudApproved()) {
    // Wait for initCloudSync() to restore Supabase session before opening ETS 2022 on reload
    store.pendingCloudView = 'ets2022';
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
      history.replaceState(null, '', `#/${store.activeView}`);
    }
  });
  initData();
  initCloudSync();
  registerServiceWorker();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  queueMicrotask(boot);
}
