/* TOEIC Master — grammar-booster.js (extracted verbatim from app.js) */
import { store } from './store.js';
import { $, $$, buildAccentSelectHtml, esc, logDaily, playAudio, saveState, setSpeechAccent, showToast, shuffleArr, speakWithRate, syncAccentUI, touchStreak } from './utils.js';
import { LETTERS } from './config.js';

// --- Grammar & TOEIC Rules ---
export function renderGrammarView() {
  const listEl = $('#grammarList');
  const detailEl = $('#grammarDetail');
  if (!listEl || !detailEl) return;

  const masteredSet = new Set(store.state.grammarMastered || []);
  $('#gramProgressText').textContent = `Đã nắm vững: ${masteredSet.size} / ${store.grammarList.length}`;

  const q = ($('#gramSearch')?.value || '').trim().toLowerCase();
  const filtered = store.grammarList.filter((g) => {
    if (store.gramCategory === 'tenses' && g.category !== 'tenses') return false;
    if (store.gramCategory === 'rules' && g.category !== 'rules') return false;
    if (store.gramCategory === 'deep_tips' && g.category !== 'deep_tips') return false;
    if (store.gramCategory === 'listening_tips' && g.category !== 'listening_tips') return false;
    if (store.gramCategory === 'unmastered' && masteredSet.has(g.id)) return false;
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

  if (!store.selectedGramId || !filtered.some((g) => g.id === store.selectedGramId)) {
    store.selectedGramId = filtered[0].id;
  }

  listEl.innerHTML = filtered.map((g) => {
    const done = masteredSet.has(g.id);
    return `
      <button class="gram-nav-btn ${g.id === store.selectedGramId ? 'active' : ''}" data-gram-select="${esc(g.id)}">
        <div class="gram-nav-meta">
          <span>${esc(g.tag)}</span>
          <span>${done ? '✅ Đã thuộc' : '○ Chưa thuộc'}</span>
        </div>
        <strong>${esc(g.title)}</strong>
      </button>`;
  }).join('');

  const item = filtered.find((g) => g.id === store.selectedGramId) || filtered[0];
  const isDone = masteredSet.has(item.id);

  const quizHtml = (item.quiz || []).map((qz, qi) => {
    const key = `${item.id}_${qi}`;
    const picked = store.gramQuizState[key] || null;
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
    b.onclick = () => { store.selectedGramId = b.dataset.gramSelect; renderGrammarView(); };
  });

  const masterBtn = $('#btnGramMaster', detailEl);
  if (masterBtn) {
    masterBtn.onclick = () => {
      if (!Array.isArray(store.state.grammarMastered)) store.state.grammarMastered = [];
      const idx = store.state.grammarMastered.indexOf(item.id);
      if (idx >= 0) store.state.grammarMastered.splice(idx, 1);
      else { store.state.grammarMastered.push(item.id); touchStreak(); }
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
      store.gramQuizState[k] = letter;
      logDaily('booster', 1);
      saveState();
      touchStreak();
      renderGrammarView();
    };
  });
}


// --- TOEIC Booster (Paraphrase, Traps Part 1-2, Dictation, Collocations, Word Family Sprint) ---
function ensureBoosterStats() {
  if (!store.state.boosterStats) {
    store.state.boosterStats = { paraphraseRounds: 0, minimalCorrect: 0, dictationDone: [], collocationCorrect: 0, wordFamilyCorrect: 0, wordFamilyBestCombo: 0 };
  }
  if (!Array.isArray(store.state.boosterStats.dictationDone)) store.state.boosterStats.dictationDone = [];
  if (typeof store.state.boosterStats.wordFamilyCorrect !== 'number') store.state.boosterStats.wordFamilyCorrect = 0;
  if (typeof store.state.boosterStats.wordFamilyBestCombo !== 'number') store.state.boosterStats.wordFamilyBestCombo = 0;
  return store.state.boosterStats;
}

export function clearWfTimer() {
  if (store.wfTimerHandle) { clearInterval(store.wfTimerHandle); store.wfTimerHandle = null; }
}

function initWordFamilyQuestion(advance = false) {
  clearWfTimer();
  const list = store.boosterData.wordFamilies || [];
  if (!list.length) return;
  if (!store.wfOrder.length || store.wfOrder.length !== list.length) {
    store.wfOrder = shuffleArr(list.map((_, idx) => idx));
    store.wfPos = 0;
  } else if (advance) {
    store.wfPos += 1;
    if (store.wfPos >= store.wfOrder.length) {
      store.wfOrder = shuffleArr(list.map((_, idx) => idx));
      store.wfPos = 0;
    }
  }
  store.wfPicked = null;
  store.wfTimeLeft = 12;
  const cur = list[store.wfOrder[store.wfPos]];
  store.wfOptions = shuffleArr([...(cur.options || [])]);
}

function startWfTimer(container) {
  clearWfTimer();
  if (!store.wfTimerEnabled || store.wfPicked !== null) return;
  store.wfTimerHandle = setInterval(() => {
    if (store.activeView !== 'booster' || store.boosterTab !== 'wordfamily' || store.wfPicked !== null) {
      clearWfTimer();
      return;
    }
    store.wfTimeLeft = Math.max(0, +(store.wfTimeLeft - 0.2).toFixed(1));
    const bar = $('#wfTimerFill', container);
    const lbl = $('#wfTimerLabel', container);
    if (bar) {
      bar.style.width = `${Math.round((store.wfTimeLeft / 12) * 100)}%`;
      bar.classList.toggle('is-warn', store.wfTimeLeft <= 5 && store.wfTimeLeft > 2.5);
      bar.classList.toggle('is-danger', store.wfTimeLeft <= 2.5);
    }
    if (lbl) lbl.textContent = `${Math.ceil(store.wfTimeLeft)}s`;
    if (store.wfTimeLeft <= 0) {
      clearWfTimer();
      store.wfPicked = '__TIMEOUT__';
      store.wfCombo = 0;
      renderBoosterView();
    }
  }, 200);
}

function initParaphraseMatch() {
  const pool = shuffleArr(store.boosterData.paraphrases || []).slice(0, 6);
  store.ppMatchState = {
    left: shuffleArr(pool.map((p) => ({ id: p.id, text: p.source }))),
    right: shuffleArr(pool.map((p) => ({ id: p.id, text: p.target }))),
    selectedLeft: null,
    matchedIds: [],
    mistakes: 0
  };
}

function initMinimalPairQuestion() {
  const list = store.boosterData.minimalPairs || [];
  if (!list.length) { store.mpQuiz = null; return; }
  const item = list[Math.floor(Math.random() * list.length)];
  const targetSide = Math.random() < 0.5 ? 'a' : 'b';
  store.mpQuiz = { item, targetSide, picked: null };
}

function initCollocationQuestion(idx) {
  const list = store.boosterData.collocations || [];
  if (!list.length) return;
  store.collQuizIdx = ((idx % list.length) + list.length) % list.length;
  store.collQuizPicked = null;
  const item = list[store.collQuizIdx];
  store.collQuizOptions = shuffleArr([item.missing, ...(item.distractors || [])]);
}

export function renderBoosterView() {
  const container = $('#boosterContent');
  if (!container) return;
  clearWfTimer();
  $$('[data-booster-tab]').forEach((b) => {
    b.classList.toggle('btn-primary', b.dataset.boosterTab === store.boosterTab);
    b.classList.toggle('btn-secondary', b.dataset.boosterTab !== store.boosterTab);
  });

  if (store.boosterTab === 'paraphrase') renderBoosterParaphrase(container);
  else if (store.boosterTab === 'traps') renderBoosterTraps(container);
  else if (store.boosterTab === 'dictation') renderBoosterDictation(container);
  else if (store.boosterTab === 'collocations') renderBoosterCollocations(container);
  else if (store.boosterTab === 'wordfamily') renderBoosterWordFamily(container);
}

function renderBoosterParaphrase(container) {
  const stats = ensureBoosterStats();
  if (!store.ppMatchState && (store.boosterData.paraphrases || []).length) initParaphraseMatch();
  const list = (store.boosterData.paraphrases || []).filter((p) => {
    if (!store.ppSearchText) return true;
    return `${p.source} ${p.target} ${p.meaning}`.toLowerCase().includes(store.ppSearchText.toLowerCase());
  });
  const doneRound = store.ppMatchState && store.ppMatchState.matchedIds.length === store.ppMatchState.left.length && store.ppMatchState.left.length > 0;

  container.innerHTML = `
    <div class="card">
      <div class="card-header" style="flex-wrap:wrap;">
        <div>
          <h3>Game Ghép Cặp Paraphrase (Part 3, 4 &amp; 7)</h3>
          <span class="small muted">Chọn 1 cụm bên trái rồi ghép với cụm đồng nghĩa bên phải · Hoàn thành: <strong>${stats.paraphraseRounds}</strong> lượt</span>
        </div>
        <button class="btn btn-sm btn-primary-soft" id="btnPpNewRound">🔀 Đổi bộ 6 cặp mới</button>
      </div>
      ${store.ppMatchState ? `
        <div class="small muted">Đã ghép: <strong>${store.ppMatchState.matchedIds.length}/${store.ppMatchState.left.length}</strong> · Nhầm: <strong>${store.ppMatchState.mistakes}</strong> ${doneRound ? '<span class="badge badge-mastered" style="margin-left:8px;">🎉 Xuất sắc! Hoàn thành lượt</span>' : ''}</div>
        <div class="match-grid">
          <div class="match-col">
            ${store.ppMatchState.left.map((it) => {
              const isM = store.ppMatchState.matchedIds.includes(it.id);
              const isSel = store.ppMatchState.selectedLeft === it.id;
              return `<button class="match-btn ${isM ? 'matched' : isSel ? 'selected' : ''}" data-pp-left="${esc(it.id)}" ${isM ? 'disabled' : ''}>${esc(it.text)}</button>`;
            }).join('')}
          </div>
          <div class="match-col">
            ${store.ppMatchState.right.map((it) => {
              const isM = store.ppMatchState.matchedIds.includes(it.id);
              return `<button class="match-btn ${isM ? 'matched' : ''}" data-pp-right="${esc(it.id)}" ${isM ? 'disabled' : ''}>${esc(it.text)}</button>`;
            }).join('')}
          </div>
        </div>
      ` : ''}
    </div>

    <div class="card">
      <div class="card-header" style="flex-wrap:wrap;">
        <h3>Kho Paraphrase "Tủ" (${list.length} cặp)</h3>
        <input type="search" id="inpPpSearch" class="input" value="${esc(store.ppSearchText)}" placeholder="Tìm cụm từ hoặc nghĩa..." style="max-width:260px;" />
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
  $('#inpPpSearch', container).oninput = (e) => { store.ppSearchText = e.target.value; renderBoosterView(); };
  $$('[data-pp-speak]', container).forEach((b) => { b.onclick = () => playAudio('', b.dataset.ppSpeak); });
  $$('[data-pp-left]', container).forEach((b) => {
    b.onclick = () => { store.ppMatchState.selectedLeft = b.dataset.ppLeft; renderBoosterView(); };
  });
  $$('[data-pp-right]', container).forEach((b) => {
    b.onclick = () => {
      if (!store.ppMatchState.selectedLeft) { showToast('Hãy chọn 1 cụm ở cột bên trái trước.', 'warning'); return; }
      if (store.ppMatchState.selectedLeft === b.dataset.ppRight) {
        store.ppMatchState.matchedIds.push(b.dataset.ppRight);
        store.ppMatchState.selectedLeft = null;
        if (store.ppMatchState.matchedIds.length === store.ppMatchState.left.length) {
          stats.paraphraseRounds += 1;
          logDaily('booster', 1);
          saveState();
          touchStreak();
          showToast('🎉 Hoàn thành bộ ghép cặp Paraphrase!', 'success');
        }
        renderBoosterView();
      } else {
        store.ppMatchState.mistakes += 1;
        b.classList.add('shake');
        showToast('Chưa khớp! Thử cặp khác nhé.', 'danger');
        setTimeout(() => renderBoosterView(), 320);
      }
    };
  });
}

function renderBoosterTraps(container) {
  const stats = ensureBoosterStats();
  if (!store.mpQuiz && (store.boosterData.minimalPairs || []).length) initMinimalPairQuestion();
  const q = store.mpQuiz;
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
        <h3>${(store.boosterData.indirectPart2 || []).length} Mẫu Câu Trả Lời Gián Tiếp kinh điển (Part 2)</h3>
        <span class="small muted">Đáp án hay đúng dù không trả lời thẳng câu hỏi</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Câu hỏi Part 2</th><th>Đáp án gián tiếp (Đúng)</th><th>Bẫy thường gặp (Sai)</th><th>Mẹo nhận diện</th></tr></thead>
          <tbody>
            ${(store.boosterData.indirectPart2 || []).map((it) => `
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
  const list = store.boosterData.dictations || [];
  if (!list.length) { container.innerHTML = '<div class="card">Chưa có dữ liệu Dictation.</div>'; return; }
  store.dictIdx = ((store.dictIdx % list.length) + list.length) % list.length;
  const item = list[store.dictIdx];
  const isDone = stats.dictationDone.includes(item.id);

  let blankHtml = '';
  if (store.dictMode === 'blanks') {
    const tokens = item.sentence.split(/(\s+)/);
    const lowerBlanks = item.blanks.map((w) => w.toLowerCase());
    let bIdx = 0;
    blankHtml = tokens.map((tok) => {
      const clean = tok.replace(/[^a-zA-Z0-9'-]/g, '');
      if (clean && lowerBlanks.includes(clean.toLowerCase())) {
        const k = bIdx++;
        const val = store.dictBlankVals[k] || '';
        const punct = tok.slice(clean.length);
        let cls = 'dict-blank';
        if (store.dictChecked) {
          cls += val.trim().toLowerCase() === clean.toLowerCase() ? ' ok' : ' bad';
        }
        return `<input type="text" class="${cls}" data-dict-blank="${k}" data-expected="${esc(clean)}" value="${esc(val)}" placeholder="___" autocomplete="off" />${esc(punct)}`;
      }
      return esc(tok);
    }).join('');
  }

  let diffHtml = '';
  if (store.dictChecked && store.dictMode === 'full') {
    const expectedWords = item.sentence.replace(/[.,!?]/g, '').split(/\s+/);
    const userWords = store.dictFullText.trim().replace(/[.,!?]/g, '').split(/\s+/).filter(Boolean);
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
          <span class="small muted">Câu ${store.dictIdx + 1}/${list.length} · Chủ đề: <strong>${esc(item.topic)}</strong> · Đã hoàn thành: <strong>${stats.dictationDone.length}/${list.length}</strong></span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-sm ${store.dictMode === 'blanks' ? 'btn-primary' : 'btn-secondary'}" data-dict-mode="blanks">Điền từ khuyết</button>
          <button class="btn btn-sm ${store.dictMode === 'full' ? 'btn-primary' : 'btn-secondary'}" data-dict-mode="full">Chép cả câu</button>
        </div>
      </div>

      <div class="audio-bar">
        <button class="btn btn-primary btn-sm" id="btnDictPlay">🔊 Nghe câu</button>
        <select id="selDictRate" class="select select-sm" aria-label="Tốc độ đọc">
          <option value="0.8" ${store.dictRate === 0.8 ? 'selected' : ''}>0.8x (Chậm)</option>
          <option value="0.95" ${store.dictRate === 0.95 ? 'selected' : ''}>0.95x (Vừa)</option>
          <option value="1.1" ${store.dictRate === 1.1 ? 'selected' : ''}>1.1x (Nhanh)</option>
        </select>
        ${buildAccentSelectHtml()}
        <span class="badge accent-live-badge" data-accent-live="1"></span>
        <button class="btn btn-ghost btn-sm" id="btnDictHint">Xem nghĩa gợi ý</button>
        ${isDone ? '<span class="badge badge-mastered" style="margin-left:auto;">✓ Đã hoàn thành</span>' : ''}
      </div>
      <div class="small muted hidden" id="dictHintBox" style="margin-bottom:8px;">💡 Nghĩa tiếng Việt: <em>${esc(item.vi)}</em></div>

      ${store.dictMode === 'blanks'
        ? `<div class="dictation-box">${blankHtml}</div>`
        : `<textarea id="inpDictFull" class="input" rows="3" style="width:100%;margin:10px 0;" placeholder="Nghe và gõ lại nguyên câu tiếng Anh...">${esc(store.dictFullText)}</textarea>`}

      ${store.dictChecked && store.dictMode === 'blanks' ? `<div class="explain-box"><strong>Câu gốc đầy đủ:</strong> ${esc(item.sentence)}<div class="small muted" style="margin-top:4px;">${esc(item.exampleVi)}</div></div>` : ''}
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

  $('#btnDictPlay', container).onclick = () => speakWithRate(item.sentence, store.dictRate);
  $('#selDictRate', container).onchange = (e) => { store.dictRate = Number(e.target.value); };
  $$('[data-accent-select]', container).forEach((s) => {
    s.onchange = (e) => setSpeechAccent(e.target.value, { toast: true });
  });
  syncAccentUI();
  $('#btnDictHint', container).onclick = () => $('#dictHintBox', container).classList.toggle('hidden');

  $$('[data-dict-mode]', container).forEach((b) => {
    b.onclick = () => { store.dictMode = b.dataset.dictMode; store.dictChecked = false; renderBoosterView(); };
  });

  $$('[data-dict-blank]', container).forEach((inp) => {
    inp.oninput = () => { store.dictBlankVals[inp.dataset.dictBlank] = inp.value; };
  });
  const fullInp = $('#inpDictFull', container);
  if (fullInp) fullInp.oninput = (e) => { store.dictFullText = e.target.value; };

  $('#btnDictCheck', container).onclick = () => {
    store.dictChecked = true;
    let allOk = false;
    if (store.dictMode === 'blanks') {
      const inputs = $$('[data-dict-blank]', container);
      allOk = inputs.length > 0 && inputs.every((el) => (store.dictBlankVals[el.dataset.dictBlank] || '').trim().toLowerCase() === el.dataset.expected.toLowerCase());
    } else {
      const norm = (s) => s.toLowerCase().replace(/[^a-z0-9\s']/g, '').replace(/\s+/g, ' ').trim();
      allOk = norm(store.dictFullText) === norm(item.sentence);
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

  $('#btnDictReset', container).onclick = () => { store.dictChecked = false; store.dictBlankVals = {}; store.dictFullText = ''; renderBoosterView(); };
  $('#btnDictPrev', container).onclick = () => { store.dictIdx -= 1; store.dictChecked = false; store.dictBlankVals = {}; store.dictFullText = ''; renderBoosterView(); };
  $('#btnDictNext', container).onclick = () => { store.dictIdx += 1; store.dictChecked = false; store.dictBlankVals = {}; store.dictFullText = ''; renderBoosterView(); };
}

function renderBoosterCollocations(container) {
  const stats = ensureBoosterStats();
  const list = store.boosterData.collocations || [];
  if (!store.collQuizOptions.length && list.length) initCollocationQuestion(0);
  const cur = list[store.collQuizIdx];
  const filtered = list.filter((c) => {
    if (!store.collSearchText) return true;
    return `${c.phrase} ${c.meaning} ${c.topic} ${c.blankSentence}`.toLowerCase().includes(store.collSearchText.toLowerCase());
  });

  container.innerHTML = `
    <div class="card">
      <div class="card-header" style="flex-wrap:wrap;">
        <div>
          <h3>Luyện điền nhanh Collocations &amp; Phrasal Verbs (Part 5–6)</h3>
          <span class="small muted">Câu ${store.collQuizIdx + 1}/${list.length} · Số câu làm đúng tích lũy: <strong>${stats.collocationCorrect}</strong></span>
        </div>
        <button class="btn btn-sm btn-primary-soft" id="btnCollNext">Câu tiếp →</button>
      </div>
      ${cur ? `
        <div class="gram-quiz-box" style="margin-top:0;">
          <span class="badge">${esc(cur.topic)}</span>
          <p style="font-size:1.05rem;font-weight:700;margin:10px 0 12px;">${esc(cur.blankSentence)}</p>
          <div class="options-list">
            ${store.collQuizOptions.map((opt, oi) => {
              let cls = 'option-item';
              if (store.collQuizPicked) {
                if (opt === cur.missing) cls += ' correct';
                else if (opt === store.collQuizPicked) cls += ' wrong';
              }
              return `
                <button class="${cls}" data-coll-pick="${esc(opt)}" ${store.collQuizPicked ? 'disabled' : ''}>
                  <span class="opt-letter">${LETTERS[oi]}</span>
                  <span>${esc(opt)}</span>
                </button>`;
            }).join('')}
          </div>
          ${store.collQuizPicked ? `
            <div class="explain-box">
              <strong class="${store.collQuizPicked === cur.missing ? 'text-success' : 'text-danger'}">
                ${store.collQuizPicked === cur.missing ? '✓ Chính xác!' : `✕ Đáp án đúng là "${cur.missing}"`}
              </strong> — Cụm cố định: <strong>${esc(cur.phrase)}</strong> (${esc(cur.meaning)}).
            </div>` : ''}
        </div>
      ` : ''}
    </div>

    <div class="card">
      <div class="card-header" style="flex-wrap:wrap;">
        <h3>Bảng tra cứu Cụm từ cố định tủ TOEIC (${filtered.length} cụm)</h3>
        <input type="search" id="inpCollSearch" class="input" value="${esc(store.collSearchText)}" placeholder="Tìm cụm từ hoặc chủ đề..." style="max-width:260px;" />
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

  $('#btnCollNext', container).onclick = () => { initCollocationQuestion(store.collQuizIdx + 1); renderBoosterView(); };
  $('#inpCollSearch', container).oninput = (e) => { store.collSearchText = e.target.value; renderBoosterView(); };
  $$('[data-coll-speak]', container).forEach((b) => { b.onclick = () => playAudio('', b.dataset.collSpeak); });
  $$('[data-coll-pick]', container).forEach((b) => {
    b.onclick = () => {
      store.collQuizPicked = b.dataset.collPick;
      if (store.collQuizPicked === cur.missing) {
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
  const list = store.boosterData.wordFamilies || [];
  if (!list.length) {
    container.innerHTML = '<div class="card">Chưa có dữ liệu Word Family Sprint.</div>';
    return;
  }
  if (!store.wfOrder.length || !store.wfOptions.length) initWordFamilyQuestion(false);
  const cur = list[store.wfOrder[store.wfPos]];
  const answered = store.wfPicked !== null;
  const isCorrect = store.wfPicked === cur.answer;
  const isTimeout = store.wfPicked === '__TIMEOUT__';
  const filledSentence = cur.sentence.replace('______', cur.answer);

  container.innerHTML = `
    <div class="card wf-sprint-card">
      <div class="card-header" style="flex-wrap:wrap;gap:8px;">
        <div>
          <h3>⚡ Word Family Sprint — Phản xạ Từ loại Part 5</h3>
          <span class="small muted">Câu ${store.wfPos + 1}/${list.length} · Chuỗi đúng: <strong class="text-warning">🔥 ${store.wfCombo}</strong> · Kỷ lục: <strong>${stats.wordFamilyBestCombo}</strong> · Tổng đúng: <strong class="text-success">${stats.wordFamilyCorrect}</strong></span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm ${store.wfTimerEnabled ? 'btn-primary' : 'btn-secondary'}" id="btnWfToggleTimer" title="Bật / Tắt đếm ngược 12 giây mỗi câu">⏱ 12s: ${store.wfTimerEnabled ? 'BẬT' : 'TẮT'}</button>
          <button type="button" class="btn btn-sm btn-primary-soft" id="btnWfNext">Câu tiếp →</button>
        </div>
      </div>

      ${store.wfTimerEnabled ? `
        <div class="wf-timer-row">
          <div class="wf-timer-track"><div class="wf-timer-fill${store.wfTimeLeft <= 2.5 ? ' is-danger' : store.wfTimeLeft <= 5 ? ' is-warn' : ''}" id="wfTimerFill" style="width:${Math.round((store.wfTimeLeft / 12) * 100)}%"></div></div>
          <span class="wf-timer-label" id="wfTimerLabel">${Math.ceil(store.wfTimeLeft)}s</span>
        </div>` : ''}

      <div class="wf-sentence-box">
        <div class="wf-sentence-text">${esc(cur.sentence).replace('______', `<span class="wf-blank${answered ? (isCorrect ? ' is-ok' : ' is-bad') : ''}">${answered ? esc(cur.answer) : '______'}</span>`)}</div>
        <div class="small muted" style="margin-top:6px;">Gốc từ: <strong>${esc(cur.root)}</strong>${answered ? ` · Cần từ loại: <span class="badge">${esc(cur.pos)}</span>` : ''}</div>
      </div>

      <div class="wf-options-grid">
        ${store.wfOptions.map((opt, idx) => {
          let cls = 'wf-opt-btn';
          if (answered) {
            if (opt === cur.answer) cls += ' is-correct';
            else if (opt === store.wfPicked) cls += ' is-wrong';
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
              ${isCorrect ? `✓ Chính xác! (+1 · Chuỗi 🔥 ${store.wfCombo})` : isTimeout ? `⏰ Hết 12 giây! Đáp án đúng: "${cur.answer}" (${cur.pos})` : `✕ Chưa đúng — Đáp án là "${cur.answer}" (${cur.pos})`}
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
    store.wfTimerEnabled = !store.wfTimerEnabled;
    store.wfTimeLeft = 12;
    renderBoosterView();
  };
  const speakBtn = $('#btnWfSpeak', container);
  if (speakBtn) speakBtn.onclick = () => playAudio('', filledSentence);

  $$('[data-wf-pick]', container).forEach((btn) => {
    btn.onclick = () => {
      if (store.wfPicked !== null) return;
      clearWfTimer();
      store.wfPicked = btn.dataset.wfPick;
      if (store.wfPicked === cur.answer) {
        store.wfCombo += 1;
        stats.wordFamilyCorrect += 1;
        if (store.wfCombo > stats.wordFamilyBestCombo) stats.wordFamilyBestCombo = store.wfCombo;
        logDaily('booster', 1);
        saveState();
        touchStreak();
      } else {
        store.wfCombo = 0;
      }
      renderBoosterView();
    };
  });

  if (store.wfTimerEnabled && !answered) startWfTimer(container);
}

