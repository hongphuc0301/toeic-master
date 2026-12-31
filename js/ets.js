/* TOEIC Master — ets.js (extracted verbatim from app.js) */
import { store } from './store.js';
import { ETS_PART_MINUTES, ETS_PART_RANGES, LETTERS, PART_INFO, PDF_INK_STORAGE_KEY, getEtsAudioLocalUrl, getEtsAudioPartTime, getEtsAudioR2Url, getEtsPartStartPage, getEtsPdfPath, getEtsScriptPartStartPage, getEtsScriptR2Url } from './config.js';
import { $, $$, confirmDialog, esc, formatAudioTime, formatTime, getWordProg, isFocusMode, logDaily, navigateTo, saveNavSession, saveState, setFocusMode, showToast, touchStreak } from './utils.js';
import { rebuildFlashcardDeck, setFlashcardSubMode } from './flashcards.js';

function isPdfJsAvailable() {
  return typeof window !== 'undefined' && typeof window.pdfjsLib !== 'undefined';
}

function getEffectivePdfEngine() {
  if (store.state.etsPdfEngine === 'native') return 'native';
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

  if (store.etsViewerDocState.testNum !== tNum) {
    store.etsViewerDocState = { testNum: tNum, examPage: Math.max(1, Number(initialPage) || 1), scriptPage: 1 };
  }
  let currentPage = Math.max(1, Number(initialPage) || (isScriptMode ? store.etsViewerDocState.scriptPage : store.etsViewerDocState.examPage) || 1);
  if (isScriptMode) store.etsViewerDocState.scriptPage = currentPage;
  else store.etsViewerDocState.examPage = currentPage;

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
      if (isScriptMode) store.etsViewerDocState.scriptPage = currentPage;
      else store.etsViewerDocState.examPage = currentPage;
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
    if (isScriptMode) store.etsViewerDocState.scriptPage = currentPage;
    else store.etsViewerDocState.examPage = currentPage;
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
      const nextPage = nextMode === 'script' ? (store.etsViewerDocState.scriptPage || 1) : (store.etsViewerDocState.examPage || 1);
      destroy();
      store.activePdfViewer = mountEtsPdfViewer(container, tNum, pdfSrcBase, nextPage, onPageChange, { ...viewerOpts, docMode: nextMode });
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
      store.state.etsPdfEngine = nextEng;
      saveState();
      destroy();
      store.activePdfViewer = mountEtsPdfViewer(container, tNum, pdfSrcBase, currentPage, onPageChange, viewerOpts);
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
                store.activePdfViewer = mountEtsPdfViewer(container, tNum, pdfSrcBase, currentPage, onPageChange, { ...viewerOpts, docMode: 'script' });
              };
              const bBtn = $('.js-script-back', box);
              if (bBtn) bBtn.onclick = () => {
                destroy();
                store.activePdfViewer = mountEtsPdfViewer(container, tNum, pdfSrcBase, store.etsViewerDocState.examPage || 1, onPageChange, { ...viewerOpts, docMode: 'exam' });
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
  const chronological = [...store.state.history].reverse();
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
  const list = store.vocabList.filter((w) => w.topic === topic);
  const mastered = list.filter((w) => getWordProg(w.id).status === 'mastered').length;
  return { topic, total: list.length, mastered };
}

export function openEtsVocabFlashcards(testNum) {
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

export function startEtsMistakeTest(testNum, filterPart = null) {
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
  store.activeEtsReviewId = null;
  store.etsTeacherReveal = false;
  store.state.activeEts = {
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

export function openEtsReview(recordId) {
  store.activeEtsReviewId = recordId;
  navigateTo('ets2022');
}

function renderEtsReviewPane(record) {
  const pane = $('#etsReviewPane');
  if (!pane || !record) return;
  if (store.activePdfViewer) { store.activePdfViewer.destroy(); store.activePdfViewer = null; }

  const testNum = Number(record.etsTestNum || 1);
  const qNums = (record.questionIds && record.questionIds.length)
    ? record.questionIds.map(Number)
    : Array.from({ length: 200 }, (_, i) => i + 1);
  const keys = (record.answerKeySnapshot && Object.keys(record.answerKeySnapshot).length)
    ? record.answerKeySnapshot
    : getEtsKeyData(testNum).answers;
  const flaggedSet = new Set((record.flagged || []).map(Number));
  const pdfSrcBase = store.etsPdfBlobUrl || getEtsPdfPath(testNum);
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
      const noteVal = (store.state.etsNotes && store.state.etsNotes[noteKey]) || '';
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
    <div class="ets-workspace${store.etsMobileAudioOpen ? ' is-mobile-audio-open' : ''}${store.etsMobileToolsOpen ? ' is-mobile-tools-open' : ''}${store.etsFocusPdfBarOpen ? ' is-focus-pdfbar-open' : ''}" data-mobile-layout="${store.etsMobileLayout}">
      <div class="ets-focus-microbar">
        <div class="ets-fm-seg" role="group" aria-label="Bố cục toàn màn hình">
          <button type="button" class="ets-fm-btn${store.etsMobileLayout === 'split' ? ' active' : ''}" data-ets-layout="split" title="Chia 2/3 PDF – 1/3 OMR">◫</button>
          <button type="button" class="ets-fm-btn${store.etsMobileLayout === 'pdf' ? ' active' : ''}" data-ets-layout="pdf" title="Full PDF">📄</button>
          <button type="button" class="ets-fm-btn${store.etsMobileLayout === 'sheet' ? ' active' : ''}" data-ets-layout="sheet" title="Full OMR">📝</button>
        </div>
        <span class="ets-fm-stat">T${testNum} · ✓${record.summary.correct}</span>
        <div class="ets-fm-right">
          <button type="button" class="ets-fm-btn" id="btnEtsFocusAudio" title="Mở / Ẩn Audio">🎧</button>
          <button type="button" class="ets-fm-btn${store.etsFocusPdfBarOpen ? ' is-open' : ''}" id="btnEtsFocusPdfBar" title="Mở / Ẩn thanh Part, Bút vẽ, Zoom">🛠</button>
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
        <button type="button" class="btn btn-secondary btn-sm ets-mh-more${store.etsMobileToolsOpen ? ' is-open' : ''}" id="btnEtsMobileToolsToggle" title="Mở / Thu gọn công cụ">⚙</button>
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

  store.activePdfViewer = mountEtsPdfViewer($('#etsReviewPdfPane', pane), testNum, pdfSrcBase, getEtsPartStartPage(testNum, firstPart));
  const reviewListenPart = (record.selectedParts || []).find((p) => p <= 4) || 1;
  bindEtsAudioPlayer(pane, testNum, { initialPart: reviewListenPart });
  bindEtsMobileWorkspace(pane, { isReview: true });

  const bindReviewItems = () => {
    $$('[data-rev-jump-part]', pane).forEach((b) => {
      b.onclick = () => {
        if (store.activePdfViewer) store.activePdfViewer.jumpToPage(getEtsPartStartPage(testNum, b.dataset.revJumpPart));
      };
    });
    $$('[data-ets-note]', pane).forEach((inp) => {
      inp.oninput = () => {
        if (!store.state.etsNotes) store.state.etsNotes = {};
        const v = inp.value.trim();
        if (v) store.state.etsNotes[inp.dataset.etsNote] = inp.value;
        else delete store.state.etsNotes[inp.dataset.etsNote];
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
    store.activeEtsReviewId = null;
    if (store.activePdfViewer) { store.activePdfViewer.destroy(); store.activePdfViewer = null; }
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
    const active = store.etsSelectedParts.includes(r.part);
    const count = r.end - r.start + 1;
    return `<button type="button" class="ets-part-chip ${active ? 'active' : ''}" data-ets-chip="${r.part}">Part ${r.part} (${count} câu)</button>`;
  }).join('');

  const qCount = getEtsQuestionNumbers(store.etsSelectedParts).length;
  const mins = getEtsScopeMinutes(store.etsSelectedParts);
  summaryEl.innerHTML = `Đang chọn: <strong>${esc(formatEtsScopeLabel(store.etsSelectedParts))}</strong> (${qCount} câu · ${mins} phút)`;

  $$('[data-ets-chip]', chipsEl).forEach((btn) => {
    btn.onclick = () => {
      const p = Number(btn.dataset.etsChip);
      if (store.etsSelectedParts.includes(p)) {
        if (store.etsSelectedParts.length === 1) {
          showToast('Phải chọn ít nhất 1 Part để làm bài.', 'warning');
          return;
        }
        store.etsSelectedParts = store.etsSelectedParts.filter((x) => x !== p);
      } else {
        store.etsSelectedParts = [...store.etsSelectedParts, p].sort((a, b) => a - b);
      }
      renderEtsScopeSelector();
    };
  });

  $$('[data-ets-preset]').forEach((btn) => {
    btn.onclick = () => {
      const mode = btn.dataset.etsPreset;
      if (mode === 'all') store.etsSelectedParts = [1, 2, 3, 4, 5, 6, 7];
      else if (mode === 'listening') store.etsSelectedParts = [1, 2, 3, 4];
      else if (mode === 'reading') store.etsSelectedParts = [5, 6, 7];
      renderEtsScopeSelector();
    };
  });
}

export function etsPartOf(qNum) {
  const found = ETS_PART_RANGES.find((r) => qNum >= r.start && qNum <= r.end);
  return found ? found.part : 7;
}

export function getEtsKeyData(testNum) {
  const userEntry = store.state.etsKeys && store.state.etsKeys[testNum];
  const builtIn = store.builtInEtsKeys && store.builtInEtsKeys[testNum];
  const entry = (userEntry && Object.keys(userEntry.answers || {}).length > 0) ? userEntry : (builtIn || {});
  return { startPage: entry.startPage || '', answers: entry.answers || {} };
}

export function parseEtsAnswerKeyText(raw) {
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
  if (store.etsTimerHandle) {
    clearInterval(store.etsTimerHandle);
    store.etsTimerHandle = null;
  }
}

function startEtsTimer() {
  clearEtsTimer();
  store.etsTimerHandle = setInterval(() => {
    const s = store.state.activeEts;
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

export function isTeacherOrAdmin() {
  return Boolean(store.cloudProfile && (store.cloudProfile.role === 'admin' || store.cloudProfile.role === 'teacher'));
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
  (store.state.history || []).forEach((h) => {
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
  const activePart = Math.min(7, Math.max(1, Number(store.etsFocusedPart) || 5));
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
      store.etsFocusedPart = Number(btn.dataset.etsFocusPart) || 1;
      saveNavSession();
      renderEtsByPartView(partStatsMap, mistakesMap);
    };
  });
}

export function renderEtsView() {
  const menu = $('#etsMenu');
  const runner = $('#etsRunner');
  const reviewPane = $('#etsReviewPane');
  if (!menu || !runner) return;

  if (store.activeEtsReviewId) {
    const rec = store.state.history.find((h) => h.id === store.activeEtsReviewId && h.mode === 'ets2022');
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
    store.activeEtsReviewId = null;
  }

  if (reviewPane) {
    reviewPane.classList.add('hidden');
    reviewPane.innerHTML = '';
  }

  if (store.state.activeEts) {
    menu.classList.add('hidden');
    runner.classList.remove('hidden');
    if (store.state.activeEts.timerRunning) startEtsTimer(); else clearEtsTimer();
    renderEtsRunner();
    return;
  }

  clearEtsTimer();
  stopEtsAudio();
  store.etsAudioActions = null;
  store.etsTeacherReveal = false;
  if (store.activePdfViewer) { store.activePdfViewer.destroy(); store.activePdfViewer = null; }
  setFocusMode(false);
  menu.classList.remove('hidden');
  runner.classList.add('hidden');
  runner.innerHTML = '';

  const partStatsMap = getEtsPartStatsMap();
  const mistakesMap = getEtsMistakesByTest();

  // Sync menu mode tabs (By Test vs By Part)
  $$('[data-ets-menu-mode]').forEach((b) => {
    const active = b.dataset.etsMenuMode === store.etsMenuMode;
    b.classList.toggle('btn-primary', active);
    b.classList.toggle('btn-secondary', !active);
    b.onclick = () => {
      store.etsMenuMode = b.dataset.etsMenuMode;
      saveNavSession();
      renderEtsView();
    };
  });
  const byTestWrap = $('#etsByTestWrap');
  const byPartWrap = $('#etsByPartWrap');
  if (byTestWrap) byTestWrap.classList.toggle('hidden', store.etsMenuMode !== 'tests');
  if (byPartWrap) byPartWrap.classList.toggle('hidden', store.etsMenuMode !== 'bypart');

  if (store.etsMenuMode === 'bypart') {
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
    const attempts = store.state.history.filter((h) => h.mode === 'ets2022' && h.etsTestNum === t);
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

export function startEtsTest(testNum, overrideParts = null) {
  const kd = getEtsKeyData(testNum);
  let parts;
  if (Array.isArray(overrideParts) && overrideParts.length) {
    parts = [...new Set(overrideParts.map(Number).filter((p) => p >= 1 && p <= 7))].sort((a, b) => a - b);
  } else {
    parts = store.etsSelectedParts.length ? [...store.etsSelectedParts].sort((a, b) => a - b) : [1, 2, 3, 4, 5, 6, 7];
  }
  const hasListening = parts.some((p) => p <= 4);
  const mins = getEtsScopeMinutes(parts);
  const isFull = parts.length === 7;
  const initialPage = isFull
    ? (kd.startPage ? Number(kd.startPage) : getEtsPartStartPage(testNum, 1))
    : getEtsPartStartPage(testNum, parts[0]);
  store.etsTeacherReveal = false;
  store.state.activeEts = {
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

export function openEtsKeyModal(testNum) {
  store.etsKeyEditingTest = Number(testNum);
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

export function getSessionQuestionNumbers(session) {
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
  const listeningScore = (hasKeys && isFull) ? interpolateScore(store.questionBank.scoreConversion?.listening, (lCorrect / 100) * 100) : null;
  const readingScore = (hasKeys && isFull) ? interpolateScore(store.questionBank.scoreConversion?.reading, (rCorrect / 100) * 100) : null;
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

  store.state.history.unshift(record);
  store.state.activeEts = null;
  logDaily('exams', 1);
  saveState();
  touchStreak();
  clearEtsTimer();
  store.selectedResultId = record.id;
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
    const showAnswers = Boolean(gradedInfo || store.etsTeacherReveal);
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
  store.state.history.unshift(record);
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



function getEtsBookmarks(testNum) {
  if (!store.state.etsAudioBookmarks || typeof store.state.etsAudioBookmarks !== 'object') {
    store.state.etsAudioBookmarks = {};
  }
  const list = store.state.etsAudioBookmarks[String(testNum)];
  return Array.isArray(list) ? [...list].sort((a, b) => a.time - b.time) : [];
}

function saveEtsBookmark(testNum, timeSec, customLabel) {
  if (!store.state.etsAudioBookmarks || typeof store.state.etsAudioBookmarks !== 'object') {
    store.state.etsAudioBookmarks = {};
  }
  const key = String(testNum);
  const list = Array.isArray(store.state.etsAudioBookmarks[key]) ? [...store.state.etsAudioBookmarks[key]] : [];
  const t = Math.max(0, Math.round((Number(timeSec) || 0) * 10) / 10);
  const label = (customLabel || '').trim() || `Mốc ${formatAudioTime(t)}`;
  list.push({ id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, time: t, label });
  list.sort((a, b) => a.time - b.time);
  store.state.etsAudioBookmarks[key] = list;
  saveState();
  return list;
}

function removeEtsBookmark(testNum, bmId) {
  const key = String(testNum);
  if (!store.state.etsAudioBookmarks || !Array.isArray(store.state.etsAudioBookmarks[key])) return;
  store.state.etsAudioBookmarks[key] = store.state.etsAudioBookmarks[key].filter((b) => b.id !== bmId);
  saveState();
}

function resetEtsAudioLoop() {
  store.etsAudioState.loopA = null;
  store.etsAudioState.loopB = null;
  store.etsAudioState.loopActive = false;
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
  const spd = Number(store.state.etsAudioSpeed) || 1;
  const speeds = [0.75, 0.85, 0.9, 1, 1.1, 1.15, 1.25, 1.5];
  const hasCustomForTest = Boolean(store.etsAudioBlobUrl && store.etsAudioCustomTestNum === tNum);
  const defaultSrc = hasCustomForTest ? store.etsAudioBlobUrl : getEtsAudioR2Url(tNum);
  const defaultLabel = hasCustomForTest
    ? `🎧 ${store.etsAudioName}`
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

  if (store.etsAudioState.testNum !== tNum) {
    resetEtsAudioLoop();
    store.etsAudioState.testNum = tNum;
  }

  audioEl.playbackRate = Number(store.state.etsAudioSpeed) || 1;
  let audioSourceMode = (store.etsAudioBlobUrl && store.etsAudioCustomTestNum === tNum) ? 'custom' : 'r2';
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
    audioEl.playbackRate = Number(speedSel?.value || store.state.etsAudioSpeed || 1);
    const durStr = Number.isFinite(audioEl.duration) ? ` · ${formatAudioTime(audioEl.duration)}` : '';
    if (audioSourceMode === 'custom') {
      setAudioStatus(`🎧 ${store.etsAudioName}${durStr}`, 'is-ready');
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
    const { loopA, loopB, loopActive } = store.etsAudioState;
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
    store.etsAudioState.loopA = audioEl.currentTime;
    if (store.etsAudioState.loopB !== null && store.etsAudioState.loopB <= store.etsAudioState.loopA) {
      store.etsAudioState.loopB = null;
      store.etsAudioState.loopActive = false;
    }
    refreshLoopUI();
    showToast(`Đã đặt điểm A tại ${formatAudioTime(store.etsAudioState.loopA)}`);
  };

  const setLoopB = () => {
    if (!requireAudioLoaded()) return;
    const t = audioEl.currentTime;
    if (store.etsAudioState.loopA === null) {
      store.etsAudioState.loopA = Math.max(0, t - 5);
    }
    if (t <= store.etsAudioState.loopA + 0.3) {
      showToast('Điểm B cần nằm sau điểm A ít nhất 0.5 giây.', 'warning');
      return;
    }
    store.etsAudioState.loopB = t;
    store.etsAudioState.loopActive = true;
    audioEl.currentTime = store.etsAudioState.loopA;
    audioEl.play().catch(() => {});
    refreshLoopUI();
    showToast(`Đang lặp A–B: ${formatAudioTime(store.etsAudioState.loopA)} → ${formatAudioTime(store.etsAudioState.loopB)}`, 'success');
  };

  const toggleLoop = () => {
    if (!requireAudioLoaded()) return;
    if (store.etsAudioState.loopA === null || store.etsAudioState.loopB === null) {
      showToast('Hãy đặt cả điểm A và điểm B trước khi bật lặp.', 'warning');
      return;
    }
    store.etsAudioState.loopActive = !store.etsAudioState.loopActive;
    if (store.etsAudioState.loopActive) {
      if (audioEl.currentTime < store.etsAudioState.loopA || audioEl.currentTime >= store.etsAudioState.loopB) {
        audioEl.currentTime = store.etsAudioState.loopA;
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

  store.etsAudioActions = { setLoopA, setLoopB, toggleLoop, clearLoop, addCurrentBookmark, seekBy };

  if (inpAudio) {
    inpAudio.onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (store.etsAudioBlobUrl) URL.revokeObjectURL(store.etsAudioBlobUrl);
      store.etsAudioBlobUrl = URL.createObjectURL(f);
      store.etsAudioName = f.name;
      store.etsAudioCustomTestNum = tNum;
      audioSourceMode = 'custom';
      pendingSeekSec = null;
      resetEtsAudioLoop();
      audioEl.src = store.etsAudioBlobUrl;
      audioEl.playbackRate = Number(speedSel?.value || store.state.etsAudioSpeed || 1);
      audioEl.load();
      setAudioStatus(`🎧 ${f.name}`, 'is-ready');
      if (btnUseDefault) btnUseDefault.classList.remove('hidden');
      refreshLoopUI();
      showToast(`Đã nạp Audio từ máy: ${f.name}`, 'success');
    };
  }

  if (btnUseDefault) {
    btnUseDefault.onclick = () => {
      if (store.etsAudioBlobUrl) { URL.revokeObjectURL(store.etsAudioBlobUrl); store.etsAudioBlobUrl = null; }
      store.etsAudioName = '';
      store.etsAudioCustomTestNum = null;
      audioSourceMode = 'r2';
      pendingSeekSec = null;
      resetEtsAudioLoop();
      audioEl.src = getEtsAudioR2Url(tNum);
      audioEl.playbackRate = Number(speedSel?.value || store.state.etsAudioSpeed || 1);
      audioEl.load();
      setAudioStatus(`☁️ ETS 2022 Test ${padded} (Audio sẵn sàng)`);
      btnUseDefault.classList.add('hidden');
      refreshLoopUI();
      showToast(`Đã chuyển về Audio ETS 2022 Test ${padded} mặc định.`, 'success');
    };
  }

  audioEl.addEventListener('timeupdate', () => {
    highlightActiveAudioPart(audioEl.currentTime);
    const { loopA, loopB, loopActive } = store.etsAudioState;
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
      store.state.etsAudioSpeed = spd;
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

export function getNextUnansweredEtsQuestion(session) {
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
        <button type="button" class="ets-seg-btn${store.etsMobileLayout === 'split' ? ' active' : ''}" data-ets-layout="split" title="Chia đôi 2/3 PDF – 1/3 Phiếu OMR">◫ 2/3–1/3</button>
        <button type="button" class="ets-seg-btn${store.etsMobileLayout === 'pdf' ? ' active' : ''}" data-ets-layout="pdf" title="Xem toàn màn hình đề PDF">📄 PDF</button>
        <button type="button" class="ets-seg-btn${store.etsMobileLayout === 'sheet' ? ' active' : ''}" data-ets-layout="sheet" title="Xem toàn màn hình phiếu OMR">📝 OMR</button>
      </div>
      <button type="button" class="btn btn-secondary btn-sm ets-mobile-audio-btn${store.etsMobileAudioOpen ? ' is-open' : ''}" id="btnEtsMobileAudioToggle" title="Mở / Thu gọn thanh Audio Listening">
        🎧 ${store.etsMobileAudioOpen ? 'Ẩn' : 'Audio'}
      </button>
    </div>
  `;
}

function bindEtsMobileWorkspace(root, { isReview = false, session = null, onSwitchTab = null } = {}) {
  const ws = $('.ets-workspace', root);
  if (!ws) return;

  const setLayout = (mode) => {
    const prev = store.etsMobileLayout;
    store.etsMobileLayout = ['split', 'pdf', 'sheet'].includes(mode) ? mode : 'split';
    ws.dataset.mobileLayout = store.etsMobileLayout;
    $$('[data-ets-layout]', root).forEach((b) => {
      b.classList.toggle('active', b.dataset.etsLayout === store.etsMobileLayout);
    });
    if (prev === 'sheet' && store.etsMobileLayout !== 'sheet' && store.activePdfViewer && typeof store.activePdfViewer.refit === 'function') {
      setTimeout(() => store.activePdfViewer && store.activePdfViewer.refit(), 60);
    }
  };

  const jumpToNextUnanswered = () => {
    if (store.etsMobileLayout === 'pdf') setLayout('split');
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
      store.etsMobileToolsOpen = !store.etsMobileToolsOpen;
      ws.classList.toggle('is-mobile-tools-open', store.etsMobileToolsOpen);
      toolsToggle.classList.toggle('is-open', store.etsMobileToolsOpen);
    };
  }

  const audioToggle = $('#btnEtsMobileAudioToggle', root);
  const focusAudioBtn = $('#btnEtsFocusAudio', root);
  const audioEl = $('#etsAudioEl', root);
  const syncAudioBtn = () => {
    const playing = Boolean(audioEl && !audioEl.paused && audioEl.src);
    if (audioToggle) {
      audioToggle.classList.toggle('is-open', store.etsMobileAudioOpen);
      audioToggle.classList.toggle('is-playing', playing);
      if (store.etsMobileAudioOpen) {
        audioToggle.textContent = playing ? '🎧 Ẩn ▶' : '🎧 Ẩn';
      } else {
        audioToggle.textContent = playing ? '🎧 ▶' : '🎧 Audio';
      }
    }
    if (focusAudioBtn) {
      focusAudioBtn.classList.toggle('is-open', store.etsMobileAudioOpen);
      focusAudioBtn.classList.toggle('is-playing', playing);
    }
  };
  const toggleMobileAudio = () => {
    store.etsMobileAudioOpen = !store.etsMobileAudioOpen;
    ws.classList.toggle('is-mobile-audio-open', store.etsMobileAudioOpen);
    syncAudioBtn();
  };
  if (audioToggle) audioToggle.onclick = toggleMobileAudio;
  if (focusAudioBtn) focusAudioBtn.onclick = toggleMobileAudio;

  const focusPdfBtn = $('#btnEtsFocusPdfBar', root);
  if (focusPdfBtn) {
    focusPdfBtn.onclick = () => {
      store.etsFocusPdfBarOpen = !store.etsFocusPdfBarOpen;
      ws.classList.toggle('is-focus-pdfbar-open', store.etsFocusPdfBarOpen);
      focusPdfBtn.classList.toggle('is-open', store.etsFocusPdfBarOpen);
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
  const s = store.state.activeEts;
  const runner = $('#etsRunner');
  if (!s || !runner) return;
  if (store.activePdfViewer) { store.activePdfViewer.destroy(); store.activePdfViewer = null; }

  const parts = s.selectedParts && s.selectedParts.length ? s.selectedParts : [1, 2, 3, 4, 5, 6, 7];
  const qNums = getSessionQuestionNumbers(s);
  const qSet = new Set(qNums);
  const totalQ = qNums.length;
  const hasListening = qNums.some((q) => q <= 100);
  const hasReading = qNums.some((q) => q >= 101);
  if (s.tab === 'listening' && !hasListening) s.tab = 'reading';
  if (s.tab === 'reading' && !hasReading) s.tab = 'listening';

  const scopeLabel = s.isMistakeRetry ? `Làm lại ${totalQ} câu sai` : formatEtsScopeLabel(parts);
  const pdfSrcBase = store.etsPdfBlobUrl || getEtsPdfPath(s.testNum);
  const answeredCount = Object.keys(s.answers).filter((k) => qSet.has(Number(k))).length;
  const keyCount = Object.keys(getEtsKeyData(s.testNum).answers).length;
  const timerCls = s.remainingSec <= 300 ? 'danger' : s.remainingSec <= 600 ? 'warn' : '';
  const nextUnanswered = getNextUnansweredEtsQuestion(s);

  runner.innerHTML = `
    <div class="ets-workspace${store.etsMobileAudioOpen ? ' is-mobile-audio-open' : ''}${store.etsMobileToolsOpen ? ' is-mobile-tools-open' : ''}${store.etsFocusPdfBarOpen ? ' is-focus-pdfbar-open' : ''}" data-mobile-layout="${store.etsMobileLayout}">
      <div class="ets-focus-microbar">
        <div class="ets-fm-seg" role="group" aria-label="Bố cục toàn màn hình">
          <button type="button" class="ets-fm-btn${store.etsMobileLayout === 'split' ? ' active' : ''}" data-ets-layout="split" title="Chia 2/3 PDF – 1/3 OMR">◫</button>
          <button type="button" class="ets-fm-btn${store.etsMobileLayout === 'pdf' ? ' active' : ''}" data-ets-layout="pdf" title="Full PDF">📄</button>
          <button type="button" class="ets-fm-btn${store.etsMobileLayout === 'sheet' ? ' active' : ''}" data-ets-layout="sheet" title="Full OMR">📝</button>
        </div>
        <button type="button" class="ets-fm-timer ${timerCls}" id="btnEtsFocusTimer" title="Chạm để Bắt đầu / Tạm dừng đồng hồ">${s.timerRunning ? '⏸' : '▶'} ${formatTime(s.remainingSec)}</button>
        <span class="ets-fm-stat" id="etsFocusCount">${answeredCount}/${totalQ}</span>
        <div class="ets-fm-right">
          <button type="button" class="ets-fm-btn" id="btnEtsFocusAudio" title="Mở / Ẩn Audio">🎧</button>
          <button type="button" class="ets-fm-btn${store.etsFocusPdfBarOpen ? ' is-open' : ''}" id="btnEtsFocusPdfBar" title="Mở / Ẩn thanh Part, Bút vẽ, Zoom">🛠</button>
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
        <button type="button" class="btn btn-secondary btn-sm ets-mh-more${store.etsMobileToolsOpen ? ' is-open' : ''}" id="btnEtsMobileToolsToggle" title="Chọn Part, Lưu từ, Chữa bài GV, Mở rộng, Thoát">⚙</button>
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
            ${isTeacherOrAdmin() ? `<button class="btn ${store.etsTeacherReveal ? 'btn-primary' : 'btn-secondary'} btn-sm" id="btnEtsTeacherReveal" title="Chế độ Giáo viên: hiện/ẩn đáp án đúng trực tiếp trên phiếu OMR">${store.etsTeacherReveal ? '🙈 Ẩn đáp án GV' : '👁 Chữa bài (GV)'}</button>` : ''}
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
  store.activePdfViewer = mountEtsPdfViewer(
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
      store.etsSelectedParts = [...nextParts];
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
      store.etsTeacherReveal = !store.etsTeacherReveal;
      btnTeacherRev.textContent = store.etsTeacherReveal ? '🙈 Ẩn đáp án GV' : '👁 Chữa bài (GV)';
      btnTeacherRev.classList.toggle('btn-primary', store.etsTeacherReveal);
      btnTeacherRev.classList.toggle('btn-secondary', !store.etsTeacherReveal);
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
      if (store.activePdfViewer) { store.activePdfViewer.destroy(); store.activePdfViewer = null; }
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
      if (store.activePdfViewer) { store.activePdfViewer.destroy(); store.activePdfViewer = null; }
      store.state.activeEts = null;
      saveState();
      renderEtsView();
    }
  };
}

