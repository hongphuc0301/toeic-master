/* TOEIC Master — flashcards.js (extracted verbatim from app.js) */
import { store } from './store.js';
import { $, $$, esc, getWordProg, isWordDue, playAudio, rateWord, showToast, shuffleArr, speakText, speakVietnamese, statusBadgeHTML, stopAudio } from './utils.js';
import { LETTERS } from './config.js';

// --- Flashcards Hands-free Audio Loop (Autoplay) ---
export function stopFlashcardAutoplay(silent = false) {
  const wasRunning = store.fcAutoplayActive;
  store.fcAutoplayActive = false;
  store.fcAutoplayRunId += 1;
  if (store.fcAutoplayTimer) { clearTimeout(store.fcAutoplayTimer); store.fcAutoplayTimer = null; }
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
  if (!store.fcAutoplayActive || runId !== store.fcAutoplayRunId) return;
  if (!store.fcFiltered.length) {
    stopFlashcardAutoplay(true);
    showToast('Không có thẻ từ vựng nào khớp bộ lọc để phát.', 'warning');
    return;
  }
  if (store.fcIndex >= store.fcFiltered.length) store.fcIndex = 0;
  const w = store.fcFiltered[store.fcIndex];
  store.fcFlipped = false;
  renderFlashcard();

  const st = $('#fcAutoplayStatus');
  const readMeaning = Boolean($('#chkFcAutoMeaning') ? $('#chkFcAutoMeaning').checked : true);
  const readExample = Boolean($('#chkFcAutoExample')?.checked);
  const autoFlip = Boolean($('#chkFcAutoFlip')?.checked);
  const gapMs = Number($('#selFcAutoGap')?.value) || 2500;

  const scheduleNextCard = () => {
    if (!store.fcAutoplayActive || runId !== store.fcAutoplayRunId) return;
    store.fcAutoplayTimer = setTimeout(() => {
      if (!store.fcAutoplayActive || runId !== store.fcAutoplayRunId) return;
      store.fcIndex = (store.fcIndex + 1) % store.fcFiltered.length;
      runFlashcardAutoplayStep(runId);
    }, gapMs);
  };

  const speakExampleStep = (meta) => {
    if (!store.fcAutoplayActive || runId !== store.fcAutoplayRunId) return;
    if (readExample && w.example) {
      if (st) {
        st.textContent = `🔊 Ví dụ (${store.fcIndex + 1}/${store.fcFiltered.length}) ${meta ? '· ' + meta.flag + ' ' + meta.short : ''}`;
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
    if (!store.fcAutoplayActive || runId !== store.fcAutoplayRunId) return;
    store.fcAutoplayTimer = setTimeout(() => {
      if (!store.fcAutoplayActive || runId !== store.fcAutoplayRunId) return;
      if (autoFlip) {
        store.fcFlipped = true;
        renderFlashcard();
      }
      if (readMeaning && w.meaning) {
        if (st) {
          st.textContent = `🇻🇳 Nghĩa (${store.fcIndex + 1}/${store.fcFiltered.length}): "${w.meaning}"`;
          st.classList.remove('hidden');
        }
        speakVietnamese(w.meaning, {
          onEnd: () => {
            if (!store.fcAutoplayActive || runId !== store.fcAutoplayRunId) return;
            store.fcAutoplayTimer = setTimeout(() => speakExampleStep(meta), 650);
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
    st.textContent = `🔊 Thẻ ${store.fcIndex + 1}/${store.fcFiltered.length}: "${w.word}"${spokenMeta ? ` · ${spokenMeta.flag} ${spokenMeta.short}` : ''}`;
    st.classList.remove('hidden');
  }
}

export function toggleFlashcardAutoplay() {
  if (store.fcAutoplayActive) {
    stopFlashcardAutoplay();
    return;
  }
  if (!store.fcFiltered.length) {
    showToast('Không có từ vựng nào trong bộ lọc hiện tại.', 'warning');
    return;
  }
  if (!('speechSynthesis' in window)) {
    showToast('Trình duyệt không hỗ trợ đọc tự động (Web Speech API).', 'warning');
    return;
  }
  store.fcAutoplayActive = true;
  store.fcAutoplayRunId += 1;
  const btn = $('#btnFcAutoplay');
  if (btn) {
    btn.textContent = '⏹ Dừng nghe thụ động';
    btn.classList.remove('btn-primary-soft');
    btn.classList.add('btn-danger-soft');
  }
  showToast('🎧 Bắt đầu nghe thụ động Flashcards!', 'success');
  runFlashcardAutoplayStep(store.fcAutoplayRunId);
}


// --- Flashcards ---
export function rebuildFlashcardDeck(shuffle = false) {
  const q = ($('#fcSearch').value || '').trim().toLowerCase();
  const topic = $('#fcTopic').value || 'all';
  const st = $('#fcStatus').value || 'all';

  store.fcFiltered = store.vocabList.filter((w) => {
    const p = getWordProg(w.id);
    if (topic !== 'all' && w.topic !== topic) return false;
    if (st === 'favorite' && !p.favorite) return false;
    if (st === 'due' && !isWordDue(p)) return false;
    if (['new', 'learning', 'mastered'].includes(st) && p.status !== st) return false;
    if (q && !(`${w.word} ${w.meaning} ${w.example} ${w.exampleVi}`.toLowerCase().includes(q))) return false;
    return true;
  });

  if (shuffle) {
    for (let i = store.fcFiltered.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [store.fcFiltered[i], store.fcFiltered[j]] = [store.fcFiltered[j], store.fcFiltered[i]];
    }
  }
  store.fcIndex = 0;
  store.fcFlipped = false;
  renderFlashcard();
}

export function renderFlashcard() {
  const inner = $('#fcCardInner');
  inner.classList.toggle('is-flipped', store.fcFlipped);

  if (!store.fcFiltered.length) {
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

  if (store.fcIndex >= store.fcFiltered.length) store.fcIndex = 0;
  if (store.fcIndex < 0) store.fcIndex = store.fcFiltered.length - 1;
  const w = store.fcFiltered[store.fcIndex];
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

  const pct = Math.round(((store.fcIndex + 1) / store.fcFiltered.length) * 100);
  $('#fcProgressFill').style.width = `${pct}%`;
  $('#fcCounter').textContent = `${store.fcIndex + 1} / ${store.fcFiltered.length}`;
}

// --- Vocabulary Table ---
export function renderVocabTable() {
  const q = ($('#vocSearch').value || '').trim().toLowerCase();
  const topic = $('#vocTopic').value || 'all';
  const st = $('#vocStatus').value || 'all';

  const list = store.vocabList.filter((w) => {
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


// --- Flashcards Sub-mode & Vocab Quiz ---
export function setFlashcardSubMode(mode) {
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


export function startVocabQuiz() {
  const topic = ($('#quizTopic')?.value) || 'all';
  const mode = ($('#quizMode')?.value) || 'en-vi';
  const count = Number($('#quizCount')?.value || 20);
  const pool = topic === 'all' ? store.vocabList : store.vocabList.filter((w) => w.topic === topic);
  if (pool.length < 4) {
    showToast('Chủ đề này cần ít nhất 4 từ để tạo trắc nghiệm 4 đáp án.', 'warning');
    return;
  }
  const picked = shuffleArr(pool).slice(0, Math.min(count, pool.length));
  const questions = picked.map((target) => {
    const distractors = shuffleArr(store.vocabList.filter((w) => w.id !== target.id && w.meaning !== target.meaning)).slice(0, 3);
    const options = shuffleArr([target, ...distractors]);
    return { target, options, pickedId: null };
  });

  store.vocabQuiz = { mode, topic, questions, idx: 0, correct: 0, wrongItems: [] };
  $('#quizSetupCard').classList.add('hidden');
  $('#quizRunnerArea').classList.remove('hidden');
  renderVocabQuizStep();
}

function renderVocabQuizStep() {
  const area = $('#quizRunnerArea');
  if (!area || !store.vocabQuiz) return;

  if (store.vocabQuiz.idx >= store.vocabQuiz.questions.length) {
    renderVocabQuizSummary();
    return;
  }

  const q = store.vocabQuiz.questions[store.vocabQuiz.idx];
  const w = q.target;
  const total = store.vocabQuiz.questions.length;
  const pct = Math.round(((store.vocabQuiz.idx) / total) * 100);
  const answered = q.pickedId !== null;
  const isCorrect = answered && q.pickedId === w.id;

  let promptHtml = '';
  if (store.vocabQuiz.mode === 'en-vi') {
    promptHtml = `
      <div class="quiz-prompt-word">${esc(w.word)}</div>
      <div class="small muted">${esc(w.ipa || '')} · <span class="badge badge-outline">${esc(w.pos)}</span></div>
      <div style="margin-top:10px;"><button type="button" class="btn btn-sm btn-primary-soft" id="btnQuizSpeak">🔊 Nghe phát âm</button></div>`;
  } else if (store.vocabQuiz.mode === 'vi-en') {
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
        <span class="badge">Câu ${store.vocabQuiz.idx + 1} / ${total}</span>
        <span class="small muted">Đúng: <strong class="text-success">${store.vocabQuiz.correct}</strong></span>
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
          const label = store.vocabQuiz.mode === 'en-vi' ? opt.meaning : opt.word;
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
            <button type="button" class="btn btn-primary btn-sm" id="btnQuizNext">${store.vocabQuiz.idx + 1 < total ? 'Câu tiếp theo →' : 'Xem kết quả'}</button>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  const speakBtn = $('#btnQuizSpeak', area);
  if (speakBtn) speakBtn.onclick = () => playAudio(w.audioUrl, w.word);
  if (store.vocabQuiz.mode === 'audio-en' && !answered) {
    playAudio(w.audioUrl, w.word);
  }

  $$('[data-quiz-opt]', area).forEach((btn) => {
    btn.onclick = () => {
      if (q.pickedId !== null) return;
      q.pickedId = btn.dataset.quizOpt;
      if (q.pickedId === w.id) {
        store.vocabQuiz.correct += 1;
        rateWord(w.id, 'good');
      } else {
        store.vocabQuiz.wrongItems.push(w);
        rateWord(w.id, 'again');
      }
      renderVocabQuizStep();
    };
  });

  const nextBtn = $('#btnQuizNext', area);
  if (nextBtn) {
    nextBtn.onclick = () => {
      store.vocabQuiz.idx += 1;
      renderVocabQuizStep();
    };
  }

  $('#btnQuizQuit', area).onclick = () => {
    store.vocabQuiz = null;
    $('#quizRunnerArea').classList.add('hidden');
    $('#quizSetupCard').classList.remove('hidden');
  };
}

function renderVocabQuizSummary() {
  const area = $('#quizRunnerArea');
  if (!area || !store.vocabQuiz) return;
  const total = store.vocabQuiz.questions.length;
  const acc = Math.round((store.vocabQuiz.correct / total) * 100);
  area.innerHTML = `
    <div class="card quiz-card" style="text-align:center;">
      <h3 style="margin:0 0 8px;">🎉 Hoàn thành Vocab Quiz!</h3>
      <div class="big-score" style="color:var(--primary);margin:8px 0;">${store.vocabQuiz.correct} / ${total} (${acc}%)</div>
      <p class="small muted">Tiến độ Spaced Repetition đã được cập nhật tự động theo kết quả của bạn.</p>
      ${store.vocabQuiz.wrongItems.length ? `
        <div style="text-align:left;margin-top:16px;">
          <strong class="small text-danger">Các từ cần ôn lại (${store.vocabQuiz.wrongItems.length}):</strong>
          <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
            ${store.vocabQuiz.wrongItems.map((w) => `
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
    store.vocabQuiz = null;
    $('#quizRunnerArea').classList.add('hidden');
    $('#quizSetupCard').classList.remove('hidden');
  };
}

