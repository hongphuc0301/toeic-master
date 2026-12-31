/* TOEIC Master — exams.js (extracted verbatim from app.js) */
import { store } from './store.js';
import { $, $$, confirmDialog, esc, formatTime, logDaily, navigateTo, playAudio, saveState, showToast, shuffleArr, speakText, stopAudio, touchStreak } from './utils.js';
import { LETTERS, PART_INFO } from './config.js';
import { drawAllCharts } from './charts.js';
import { etsPartOf } from './ets.js';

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
  const qs = session.questionIds.map((id) => store.questionBank.questions.find((q) => q.id === id)).filter(Boolean);
  let correct = 0, wrong = 0, blank = 0;
  let lCorrect = 0, lTotal = 0, rCorrect = 0, rTotal = 0;
  const partBreakdown = {};

  qs.forEach((q) => {
    if (!partBreakdown[q.part]) partBreakdown[q.part] = { total: 0, correct: 0, wrong: 0, blank: 0 };
    partBreakdown[q.part].total += 1;
    const ans = session.answers[q.id];
    const key = store.questionBank.answerKeys[q.id];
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
  const listeningScore = lPct !== null ? interpolateScore(store.questionBank.scoreConversion?.listening, lPct) : null;
  const readingScore = rPct !== null ? interpolateScore(store.questionBank.scoreConversion?.reading, rPct) : null;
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

  store.state.history.unshift(record);
  if (session.mode === 'practice') store.state.activePractice = null;
  if (session.mode === 'fulltest') store.state.activeFullTest = null;
  logDaily('exams', 1);
  saveState();
  touchStreak();
  store.selectedResultId = record.id;
  clearExamTimer();
  stopAudio();
  return record;
}

// --- Practice Test ---
function getP5300ProgressMap() {
  if (!store.state.p5_300Progress || typeof store.state.p5_300Progress !== 'object') store.state.p5_300Progress = {};
  return store.state.p5_300Progress;
}

function startPart5300Session(title, questions, instantMode = true) {
  if (!questions || !questions.length) {
    showToast('Chưa có câu hỏi trong mục này.', 'warning');
    return;
  }
  store.p5300Session = {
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
  if (!store.part5300List.length) {
    hub.classList.add('hidden');
    return;
  }
  hub.classList.remove('hidden');
  const prog = getP5300ProgressMap();
  let doneCount = 0;
  let correctCount = 0;
  const wrongItems = [];
  store.part5300List.forEach((q) => {
    const rec = prog[q.id];
    if (rec && rec.picked) {
      doneCount += 1;
      if (rec.correct) correctCount += 1;
      else wrongItems.push(q);
    }
  });
  let completedDays = 0;
  for (let d = 1; d <= 30; d++) {
    const dayQs = store.part5300List.filter((q) => q.day === d);
    if (dayQs.length && dayQs.every((q) => prog[q.id]?.picked)) completedDays += 1;
  }
  const pct = Math.round((correctCount / Math.max(store.part5300List.length, 1)) * 100);

  let pickerHtml = '';
  if (store.p5300HubMode === 'days') {
    const tiles = [];
    for (let d = 1; d <= 30; d++) {
      const dayQs = store.part5300List.filter((q) => q.day === d);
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
  } else if (store.p5300HubMode === 'tests') {
    const tiles = [];
    for (let t = 1; t <= 10; t++) {
      const tQs = store.part5300List.filter((q) => q.test === t);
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
        <div><strong>${correctCount} / ${store.part5300List.length}</strong> câu đúng (${pct}%)</div>
        <div class="muted">Đã làm: ${doneCount}/300 · Xong ${completedDays}/30 ngày</div>
      </div>
    </div>
    <div class="progress-bar" style="margin-top:10px;"><div class="progress-fill" style="width:${pct}%"></div></div>
    <div class="p5-300-actions">
      <button type="button" class="btn btn-sm ${store.p5300HubMode === 'days' ? 'btn-primary' : 'btn-secondary'}" id="btnP5300Days">📅 Lộ trình 30 Ngày (10 câu/ngày)</button>
      <button type="button" class="btn btn-sm ${store.p5300HubMode === 'tests' ? 'btn-primary' : 'btn-secondary'}" id="btnP5300Tests">📝 Chọn theo 10 Test (30 câu)</button>
      <button type="button" class="btn btn-sm btn-primary-soft" id="btnP5300Random">🎲 Luyện nhanh 15 câu</button>
      ${wrongItems.length ? `<button type="button" class="btn btn-sm btn-danger-soft" id="btnP5300Wrong">🔁 Ôn lại ${wrongItems.length} câu sai</button>` : ''}
    </div>
    ${pickerHtml}
  `;

  $('#btnP5300Days', hub).onclick = () => { store.p5300HubMode = store.p5300HubMode === 'days' ? null : 'days'; renderPart5300Hub(); };
  $('#btnP5300Tests', hub).onclick = () => { store.p5300HubMode = store.p5300HubMode === 'tests' ? null : 'tests'; renderPart5300Hub(); };
  $('#btnP5300Random', hub).onclick = () => {
    const unseenOrWrong = store.part5300List.filter((q) => !prog[q.id] || !prog[q.id].correct);
    const pool = unseenOrWrong.length >= 15 ? unseenOrWrong : store.part5300List;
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
      const qs = store.part5300List.filter((q) => q.day === d);
      startPart5300Session(`📅 Ngày ${d} · Test ${tNum} (Câu ${qs[0]?.num}–${qs[qs.length - 1]?.num})`, qs, true);
    };
  });
  $$('[data-p5300-test]', hub).forEach((b) => {
    b.onclick = () => {
      const t = Number(b.dataset.p5300Test);
      const qs = store.part5300List.filter((q) => q.test === t);
      startPart5300Session(`📝 300 Part 5 — Test ${t} (30 câu)`, qs, true);
    };
  });
}

function renderPart5300Runner() {
  const host = $('#part5300Runner');
  if (!host || !store.p5300Session) return;
  const s = store.p5300Session;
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

  const exitFn = () => { store.p5300Session = null; renderPracticeView(); };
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

export function renderPracticeView() {
  const p5Runner = $('#part5300Runner');
  if (store.p5300Session) {
    $('#practicePicker').classList.add('hidden');
    $('#practiceRunner').classList.add('hidden');
    if (p5Runner) p5Runner.classList.remove('hidden');
    renderPart5300Runner();
    return;
  }
  if (p5Runner) p5Runner.classList.add('hidden');

  if (store.state.activePractice && !store.state.activePractice.submitted) {
    $('#practicePicker').classList.add('hidden');
    $('#practiceRunner').classList.remove('hidden');
    renderExamRunner('#practiceRunner', store.state.activePractice);
    return;
  }

  $('#practicePicker').classList.remove('hidden');
  $('#practiceRunner').classList.add('hidden');
  renderPart5300Hub();

  const counts = {};
  store.questionBank.questions.forEach((q) => { counts[q.part] = (counts[q.part] || 0) + 1; });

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

export function startPracticePart(partNum) {
  const qs = store.questionBank.questions.filter((q) => q.part === Number(partNum));
  if (!qs.length) { showToast('Part này chưa có câu hỏi.', 'warning'); return; }
  store.state.activePractice = {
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
  const partQs = store.questionBank.questions.filter((q) => q.part === partNum);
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
  const std = store.questionBank.meta?.standardCounts || { 1: 6, 2: 25, 3: 39, 4: 30, 5: 30, 6: 16, 7: 54 };
  const listening = [];
  const reading = [];
  for (let p = 1; p <= 4; p++) listening.push(...pickPartQuestionsForFullTest(p, std[p]));
  for (let p = 5; p <= 7; p++) reading.push(...pickPartQuestionsForFullTest(p, std[p]));
  return { listening, reading };
}

export function renderFullTestView() {
  const pool = buildFullTestPool();
  const isStd = pool.listening.length === 100 && pool.reading.length === 100;
  $('#ftSpecListening').textContent = `${pool.listening.length} câu${isStd ? ' chuẩn TOEIC' : ' mẫu'} · 45 phút`;
  $('#ftSpecReading').textContent = `${pool.reading.length} câu${isStd ? ' chuẩn TOEIC' : ' mẫu'} · 75 phút`;

  if (store.state.activeFullTest && !store.state.activeFullTest.submitted) {
    $('#fulltestIntro').classList.add('hidden');
    $('#fulltestRunner').classList.remove('hidden');
    $('#btnResumeFullTest').classList.remove('hidden');
    startExamTimer();
    renderExamRunner('#fulltestRunner', store.state.activeFullTest);
  } else {
    $('#fulltestIntro').classList.remove('hidden');
    $('#fulltestRunner').classList.add('hidden');
    $('#btnResumeFullTest').classList.add('hidden');
    clearExamTimer();
  }
}

export function startFullTest() {
  const { listening: lQs, reading: rQs } = buildFullTestPool();
  if (!lQs.length && !rQs.length) {
    showToast('Chưa có câu hỏi để thi.', 'warning');
    return;
  }
  const ordered = [...lQs, ...rQs];
  const startSec = lQs.length > 0 ? 'listening' : 'reading';
  const lMin = store.questionBank.meta?.sectionTimeMinutes?.listening || 45;
  const rMin = store.questionBank.meta?.sectionTimeMinutes?.reading || 75;

  store.state.activeFullTest = {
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

export function clearExamTimer() {
  if (store.examTimerHandle) {
    clearInterval(store.examTimerHandle);
    store.examTimerHandle = null;
  }
}

function startExamTimer() {
  clearExamTimer();
  store.examTimerHandle = setInterval(() => {
    const ft = store.state.activeFullTest;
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
  const q = store.questionBank.questions.find((item) => item.id === qId);
  if (!q) return;

  const grp = q.groupId ? store.groupMap[q.groupId] : null;
  const isFull = session.mode === 'fulltest';
  const isListeningSec = q.section === 'listening';
  const isFlagged = session.flagged.includes(q.id);
  const answeredCount = session.questionIds.filter((id) => session.answers[id]).length;
  const selectedOpt = session.answers[q.id] || null;
  const audioUrl = q.audioUrl || (grp ? grp.audioUrl : '');
  const audioTranscript = q.transcript || (grp ? grp.transcript : '');
  const allowTranscript = !isFull && store.state.practiceTranscript && Boolean(audioTranscript);

  const secSec = isFull ? (session.section === 'listening' ? session.remainingListeningSec : session.remainingReadingSec) : 0;
  const timerClass = secSec <= 300 ? 'danger' : secSec <= 600 ? 'warn' : '';

  const navButtons = session.questionIds.map((id, i) => {
    const item = store.questionBank.questions.find((x) => x.id === id);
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
    ? (idx > 0 && store.questionBank.questions.find((x) => x.id === session.questionIds[idx - 1])?.section === session.section)
    : idx > 0;
  const canNext = isFull
    ? (idx < total - 1 && store.questionBank.questions.find((x) => x.id === session.questionIds[idx + 1])?.section === session.section)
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
      store.state.activePractice = null;
      saveState();
      renderPracticeView();
    }
  };
}

// --- Results & Review ---
export function renderResultsView() {
  const area = $('#latestResultArea');
  const historyBody = $('#historyTableBody');

  historyBody.innerHTML = store.state.history.length ? store.state.history.map((h) => `
    <tr>
      <td>${new Date(h.submittedAt).toLocaleString('vi-VN')}</td>
      <td><span class="badge">${esc(h.partLabel)}</span></td>
      <td>${h.summary.correct} / ${h.summary.total}</td>
      <td><strong>${h.summary.accuracy}%</strong></td>
      <td>${h.totalScore !== null ? `<strong>${h.totalScore}</strong>/990` : (h.listeningScore !== null ? `L: ${h.listeningScore}` : `R: ${h.readingScore}`)}</td>
      <td><button class="btn btn-sm btn-secondary" data-view-result="${esc(h.id)}">Xem chi tiết</button></td>
    </tr>
  `).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:24px;">Chưa có lịch sử làm bài. Hãy thử Practice Test hoặc Full TOEIC Test!</td></tr>';

  const record = store.state.history.find((h) => h.id === store.selectedResultId) || store.state.history[0];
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
        const note = (store.state.etsNotes && store.state.etsNotes[`${record.etsTestNum}:${qNum}`]) || '';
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
    const q = store.questionBank.questions.find((x) => x.id === qId);
    if (!q) return '';
    const userAns = record.answers[qId] || null;
    const key = store.questionBank.answerKeys[qId];
    const exp = store.questionBank.explanations[qId] || {};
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

