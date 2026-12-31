/* TOEIC Master — charts.js (extracted verbatim from app.js) */
import { store } from './store.js';
import { $ } from './utils.js';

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
  const dark = store.state.theme === 'dark';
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
  const items = [...store.state.history].reverse().slice(-8);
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
  store.state.history.forEach((h) => {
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

export function drawAllCharts() {
  drawScoreLineChart('#dashScoreChart');
  drawPartBarChart('#dashPartChart');
  drawScoreLineChart('#resScoreChart');
  drawPartBarChart('#resPartChart');
}

