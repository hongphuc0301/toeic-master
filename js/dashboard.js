/* TOEIC Master — dashboard.js (extracted verbatim from app.js) */
import { store } from './store.js';
import { PART_INFO } from './config.js';
import { $, esc, getTodayLog, getWordProg, statusBadgeHTML, updateStreakUI } from './utils.js';
import { drawAllCharts } from './charts.js';
import { isCloudApproved } from './cloud-ai.js';

// --- Dashboard ---
export function renderDashboard() {
  const totalVocab = store.vocabList.length;
  let learned = 0, mastered = 0;
  store.vocabList.forEach((w) => {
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

  $('#statTests').textContent = store.state.history.length;
  const scored = store.state.history.filter((h) => h.totalScore !== null).map((h) => h.totalScore);
  if (scored.length) {
    $('#statBestScore').textContent = Math.max(...scored);
    $('#statAvgScore').textContent = Math.round(scored.reduce((a, b) => a + b, 0) / scored.length);
  } else {
    $('#statBestScore').textContent = '—';
    $('#statAvgScore').textContent = '—';
  }

  // Priority review words
  const due = store.vocabList.filter((w) => getWordProg(w.id).status !== 'mastered').slice(0, 6);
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

export function renderDailyPlan() {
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

export function renderGoalTracker() {
  const wrap = $('#dashGoalTracker');
  if (!wrap) return;
  const goal = store.state.goal || { targetScore: 750, examDate: '' };
  const target = Number(goal.targetScore) || 750;
  const scored = store.state.history.filter((h) => h.totalScore !== null);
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
  store.state.history.forEach((h) => {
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

