/* TOEIC Master — cloud-ai.js (extracted verbatim from app.js) */
import { store } from './store.js';
import { $, $$, confirmDialog, esc, navigateTo, playAudio, populateTopicFilters, saveState, showToast, syncAccentUI, syncVocabList } from './utils.js';
import { renderDailyPlan } from './dashboard.js';
import { etsPartOf, getEtsKeyData, getNextUnansweredEtsQuestion, getSessionQuestionNumbers, isTeacherOrAdmin } from './ets.js';
import { rebuildFlashcardDeck } from './flashcards.js';
import { renderAll } from './main.js';
import { ETS_PART_RANGES, LETTERS, SUPABASE_KEY, SUPABASE_URL, defaultState, getEtsPartStartPage } from './config.js';

// --- Supabase Cloud Sync (nihongo-hajime -> public.toeic_progress) ---
export function isCloudApproved() {
  return Boolean(store.cloudUser && store.cloudProfile && store.cloudProfile.approval_status === 'approved' && store.cloudProfile.is_active !== false);
}

async function fetchCloudProfile() {
  if (!store.sbClient || !store.cloudUser) { store.cloudProfile = null; return null; }
  try {
    const { data, error } = await store.sbClient
      .from('profiles')
      .select('approval_status, is_active, role, display_name')
      .eq('id', store.cloudUser.id)
      .maybeSingle();
    if (error) throw error;
    store.cloudProfile = data || { approval_status: 'pending', is_active: true, role: 'student', display_name: '' };
    return store.cloudProfile;
  } catch {
    store.cloudProfile = null;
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
function syncCloudAuthInputState() {
  const modal = $('#cloudSyncModal');
  const isModalOpen = Boolean(modal && !modal.classList.contains('hidden'));
  const enableInputs = isModalOpen && !store.cloudUser;
  if (modal) modal.inert = !isModalOpen;
  [$('#inpCloudEmail'), $('#inpCloudPassword')].forEach((inp) => {
    if (!inp) return;
    if (!enableInputs && document.activeElement === inp) inp.blur();
    inp.disabled = !enableInputs;
    inp.tabIndex = enableInputs ? 0 : -1;
  });
}

export function renderCloudModalState() {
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

  const isAdmin = Boolean(store.cloudUser && store.cloudProfile && store.cloudProfile.role === 'admin' && isCloudApproved());
  if (adminTabs) adminTabs.classList.toggle('hidden', !isAdmin);
  if (!isAdmin) {
    store.cloudModalTab = 'sync';
    if (syncPane) syncPane.classList.remove('hidden');
    if (adminPane) adminPane.classList.add('hidden');
    if (modalBox) modalBox.style.maxWidth = '480px';
  } else {
    $$('[data-cloud-tab]').forEach((b) => {
      const active = b.dataset.cloudTab === store.cloudModalTab;
      b.classList.toggle('btn-primary', active);
      b.classList.toggle('btn-secondary', !active);
    });
    if (syncPane) syncPane.classList.toggle('hidden', store.cloudModalTab !== 'sync');
    if (adminPane) adminPane.classList.toggle('hidden', store.cloudModalTab !== 'admin');
    if (modalBox) modalBox.style.maxWidth = store.cloudModalTab === 'admin' ? '580px' : '480px';
  }

  if (store.cloudUser) {
    authBox.classList.add('hidden');
    accBox.classList.remove('hidden');
    if (emailEl) emailEl.textContent = store.cloudUser.email || store.cloudUser.id;

    const approved = isCloudApproved();
    const status = store.cloudProfile ? store.cloudProfile.approval_status : 'pending';
    const active = store.cloudProfile ? store.cloudProfile.is_active !== false : true;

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
      const localFmt = store.state.updatedAt ? new Date(store.state.updatedAt).toLocaleString('vi-VN') : 'Chưa có';
      const cloudFmt = store.cloudLastRemoteTs ? new Date(store.cloudLastRemoteTs).toLocaleString('vi-VN') : '—';
      lastEl.innerHTML = store.cloudLastSyncedAt
        ? `Đồng bộ gần nhất: <strong>${new Date(store.cloudLastSyncedAt).toLocaleString('vi-VN')}</strong><br><span style="font-size:0.78rem;">Máy này: ${localFmt} · Cloud: ${cloudFmt} · Chế độ: Smart Merge</span>`
        : 'Đã được duyệt — sẵn sàng đồng bộ tự động (Smart Merge).';
    }
  } else {
    authBox.classList.remove('hidden');
    accBox.classList.add('hidden');
    setCloudUIStatus('idle', '☁ Sync');
  }
}

async function invokeAdminUsers(body) {
  if (!store.sbClient) throw new Error('Chưa kết nối Supabase.');
  const { data, error } = await store.sbClient.functions.invoke('admin-users', { body });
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

  const pendingCount = store.adminUsersCache.filter((u) => u.approvalStatus === 'pending').length;
  if (badgeEl) {
    badgeEl.textContent = String(pendingCount);
    badgeEl.classList.toggle('hidden', pendingCount === 0);
  }

  $$('[data-admin-filter]').forEach((b) => {
    const active = b.dataset.adminFilter === store.adminFilter;
    b.classList.toggle('btn-primary', active);
    b.classList.toggle('btn-secondary', !active);
  });

  const q = ($('#inpAdminSearch')?.value || '').trim().toLowerCase();
  const filtered = store.adminUsersCache.filter((u) => {
    if (store.adminFilter === 'pending' && u.approvalStatus !== 'pending') return false;
    if (store.adminFilter === 'approved' && u.approvalStatus !== 'approved') return false;
    if (q) {
      const hay = `${u.displayName || ''} ${u.email || ''} ${u.username || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    listEl.innerHTML = `<div class="small muted" style="text-align:center;padding:18px;">${store.adminFilter === 'pending' ? '✓ Hiện không có tài khoản nào đang chờ duyệt.' : 'Không tìm thấy tài khoản phù hợp.'}</div>`;
    return;
  }

  listEl.innerHTML = filtered.map((u) => {
    const isSelf = store.cloudUser && u.id === store.cloudUser.id;
    const busy = store.adminBusyId === u.id;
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
      const target = store.adminUsersCache.find((x) => x.id === uid);
      store.adminBusyId = uid;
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
        store.adminBusyId = null;
        renderAdminUsersList();
      }
    };
  });

  $$('[data-admin-reject]', listEl).forEach((btn) => {
    btn.onclick = async () => {
      const uid = btn.dataset.adminReject;
      const target = store.adminUsersCache.find((x) => x.id === uid);
      store.adminBusyId = uid;
      renderAdminUsersList();
      try {
        await invokeAdminUsers({ action: 'reject_user', userId: uid });
        if (target) target.approvalStatus = 'rejected';
        showAdminFeedback(`Đã từ chối yêu cầu của ${target?.displayName || target?.email || 'tài khoản'}.`);
      } catch (err) {
        showAdminFeedback(err.message || 'Không từ chối được.', 'error');
      } finally {
        store.adminBusyId = null;
        renderAdminUsersList();
      }
    };
  });

  $$('[data-admin-toggle]', listEl).forEach((btn) => {
    btn.onclick = async () => {
      const uid = btn.dataset.adminToggle;
      const nextActive = btn.dataset.adminNext === '1';
      const target = store.adminUsersCache.find((x) => x.id === uid);
      store.adminBusyId = uid;
      renderAdminUsersList();
      try {
        await invokeAdminUsers({ action: 'toggle_active', userId: uid, isActive: nextActive });
        if (target) target.isActive = nextActive;
        showAdminFeedback(nextActive ? `✓ Đã mở khóa ${target?.displayName || ''}.` : `🔒 Đã tạm khóa ${target?.displayName || ''}.`);
      } catch (err) {
        showAdminFeedback(err.message || 'Thao tác thất bại.', 'error');
      } finally {
        store.adminBusyId = null;
        renderAdminUsersList();
      }
    };
  });
}

async function loadAdminUsers(silent = false) {
  if (!store.cloudUser || !store.cloudProfile || store.cloudProfile.role !== 'admin') return;
  const listEl = $('#cloudAdminUserList');
  if (listEl && !silent) {
    listEl.innerHTML = '<div class="small muted" style="text-align:center;padding:18px;">Đang tải danh sách tài khoản...</div>';
  }
  try {
    const res = await invokeAdminUsers({ action: 'list_users' });
    store.adminUsersCache = Array.isArray(res.users) ? res.users : [];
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
  } = store.state;
  const scored = (history || []).filter((h) => h.totalScore !== null).map((h) => h.totalScore);
  const bestScore = scored.length ? Math.max(...scored) : 0;
  const masteredCount = Object.values(vocabProgress || {}).filter((p) => p && p.status === 'mastered').length;
  const syncedActiveEts = activeEts ? { ...activeEts, timerRunning: false } : null;
  return {
    user_id: store.cloudUser.id,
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
  const vCount = Object.keys(store.state.vocabProgress || {}).length;
  const hCount = (store.state.history || []).length;
  const gCount = (store.state.grammarMastered || []).length;
  const bmCount = Object.values(store.state.etsAudioBookmarks || {}).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
  return vCount > 0 || hCount > 0 || gCount > 0 || (store.state.customVocab || []).length > 0 || bmCount > 0 || Boolean(store.state.activeEts);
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
  store.state = {
    ...defaultState(),
    ...store.state,
    ...cloudStateData,
    updatedAt: Number(cloudTs) || Number(cloudStateData.updatedAt) || Date.now()
  };
  saveState({ skipCloud: true, preserveTimestamp: true });
  document.documentElement.setAttribute('data-theme', store.state.theme === 'dark' ? 'dark' : 'light');
  $('#themeIcon').textContent = store.state.theme === 'dark' ? '☀️' : '🌙';
  syncVocabList();
  syncAccentUI();
  populateTopicFilters();
  rebuildFlashcardDeck(false);
  renderAll();
}

async function pushStateToCloud(silent = false) {
  if (!store.sbClient || !store.cloudUser || !isCloudApproved()) return false;
  if (!navigator.onLine) {
    setCloudUIStatus('idle', '☁ Offline');
    return false;
  }
  store.cloudSyncing = true;
  setCloudUIStatus('syncing', '☁ Đang lưu...');
  try {
    const payload = buildCloudPayload();
    const { error } = await store.sbClient
      .from('toeic_progress')
      .upsert(payload, { onConflict: 'user_id' });
    if (error) throw error;
    store.cloudLastSyncedAt = Date.now();
    store.cloudLastRemoteTs = payload.client_updated_at || Date.now();
    setCloudUIStatus('synced', '☁ Đã đồng bộ');
    renderCloudModalState();
    if (!silent) showToast('☁ Đã đẩy tiến độ lên Cloud!', 'success');
    return true;
  } catch (err) {
    setCloudUIStatus('error', '☁ Lỗi sync');
    if (!silent) showToast(`Lỗi đẩy Cloud: ${err.message || 'Thử lại sau'}`, 'danger');
    return false;
  } finally {
    store.cloudSyncing = false;
  }
}

async function pullStateFromCloud(silent = false) {
  if (!store.sbClient || !store.cloudUser || !isCloudApproved()) return false;
  if (!navigator.onLine) {
    setCloudUIStatus('idle', '☁ Offline');
    return false;
  }
  store.cloudSyncing = true;
  setCloudUIStatus('syncing', '☁ Đang tải...');
  try {
    const { data, error } = await store.sbClient
      .from('toeic_progress')
      .select('state_data, client_updated_at, updated_at')
      .eq('user_id', store.cloudUser.id)
      .maybeSingle();
    if (error) throw error;
    if (!data || !data.state_data) {
      if (!silent) showToast('Trên Cloud chưa có dữ liệu TOEIC nào.', 'warning');
      setCloudUIStatus('synced', '☁ Đã đồng bộ');
      return false;
    }
    applyCloudState(data.state_data, data.client_updated_at);
    store.cloudLastSyncedAt = Date.now();
    store.cloudLastRemoteTs = Number(data.client_updated_at || 0);
    setCloudUIStatus('synced', '☁ Đã đồng bộ');
    renderCloudModalState();
    if (!silent) showToast('☁ Đã tải tiến độ từ Cloud về máy!', 'success');
    return true;
  } catch (err) {
    setCloudUIStatus('error', '☁ Lỗi sync');
    if (!silent) showToast(`Lỗi tải Cloud: ${err.message || 'Thử lại sau'}`, 'danger');
    return false;
  } finally {
    store.cloudSyncing = false;
  }
}

async function smartCloudSync(silent = true) {
  if (!store.sbClient || !store.cloudUser || store.cloudSyncing) return;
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
  store.cloudSyncing = true;
  setCloudUIStatus('syncing', '☁ Đang đồng bộ...');
  try {
    const { data, error } = await store.sbClient
      .from('toeic_progress')
      .select('state_data, client_updated_at, updated_at')
      .eq('user_id', store.cloudUser.id)
      .maybeSingle();
    if (error) throw error;

    const localTs = Number(store.state.updatedAt) || 0;
    const cloudTs = data ? Number(data.client_updated_at || 0) : 0;
    store.cloudLastRemoteTs = cloudTs;

    if (!data || !data.state_data) {
      store.cloudSyncing = false;
      await pushStateToCloud(silent);
      return;
    }

    if (!hasMeaningfulLocalProgress()) {
      applyCloudState(data.state_data, cloudTs);
      store.cloudLastSyncedAt = Date.now();
      setCloudUIStatus('synced', '☁ Đã đồng bộ');
      renderCloudModalState();
      showToast('☁ Đã tải tiến độ từ Cloud về thiết bị này!', 'success');
      return;
    }

    if (localTs === cloudTs) {
      store.cloudLastSyncedAt = Date.now();
      setCloudUIStatus('synced', '☁ Đã đồng bộ');
      renderCloudModalState();
      if (!silent) showToast('☁ Tiến độ trên máy và Cloud đã đồng bộ mới nhất!', 'success');
      return;
    }

    // Smart Merge: combine progress from both devices without overwriting each other
    const { merged, summary, mergedTs } = mergeCloudAndLocalState(store.state, data.state_data, localTs, cloudTs);
    const nextTs = summary.localHadExtra ? mergedTs : cloudTs;
    applyCloudState(merged, nextTs);

    const parts = [];
    if (summary.addedHistory > 0) parts.push(`+${summary.addedHistory} lịch sử thi`);
    if (summary.updatedVocab > 0) parts.push(`+${summary.updatedVocab} từ vựng`);
    if (summary.addedBookmarks > 0) parts.push(`+${summary.addedBookmarks} mốc audio`);

    if (summary.localHadExtra) {
      store.cloudSyncing = false;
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

    store.cloudLastSyncedAt = Date.now();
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
    store.cloudSyncing = false;
  }
}

export function scheduleCloudPush() {
  if (!store.sbClient || !store.cloudUser || !isCloudApproved()) return;
  if (store.cloudPushTimer) clearTimeout(store.cloudPushTimer);
  store.cloudPushTimer = setTimeout(() => {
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
      if (!store.sbClient) { showAuthErr('Không tải được Supabase SDK (kiểm tra kết nối mạng).'); return; }
      const email = ($('#inpCloudEmail').value || '').trim();
      const password = $('#inpCloudPassword').value || '';
      if (!email || !password) { showAuthErr('Vui lòng nhập đầy đủ Email và Mật khẩu.'); return; }
      btnSignIn.disabled = true;
      try {
        const { data, error } = await store.sbClient.auth.signInWithPassword({ email, password });
        if (error) throw error;
        store.cloudUser = data.user;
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
      if (!store.sbClient) { showAuthErr('Không tải được Supabase SDK.'); return; }
      const email = ($('#inpCloudEmail').value || '').trim();
      const password = $('#inpCloudPassword').value || '';
      if (!email || password.length < 6) { showAuthErr('Nhập Email hợp lệ và Mật khẩu tối thiểu 6 ký tự.'); return; }
      btnSignUp.disabled = true;
      try {
        const { data, error } = await store.sbClient.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + window.location.pathname }
        });
        if (error) throw error;
        if (data.session && data.user) {
          store.cloudUser = data.user;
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
    if (store.sbClient) await store.sbClient.auth.signOut();
    store.cloudUser = null;
    store.cloudProfile = null;
    store.cloudLastSyncedAt = null;
    store.cloudModalTab = 'sync';
    store.adminUsersCache = [];
    renderCloudModalState();
    showToast('Đã đăng xuất Cloud Sync (tiến độ cục bộ vẫn được giữ).', 'warning');
  };

  // Cloud Modal Admin tab switcher & filters
  $$('[data-cloud-tab]').forEach((btn) => {
    btn.onclick = () => {
      store.cloudModalTab = btn.dataset.cloudTab;
      renderCloudModalState();
      if (store.cloudModalTab === 'admin') loadAdminUsers(false);
    };
  });
  $$('[data-admin-filter]').forEach((btn) => {
    btn.onclick = () => {
      store.adminFilter = btn.dataset.adminFilter;
      renderAdminUsersList();
    };
  });
  const btnAdminRefresh = $('#btnAdminRefresh');
  if (btnAdminRefresh) btnAdminRefresh.onclick = () => loadAdminUsers(false);
  const inpAdminSearch = $('#inpAdminSearch');
  if (inpAdminSearch) inpAdminSearch.oninput = () => renderAdminUsersList();

  window.addEventListener('online', () => { if (store.cloudUser) smartCloudSync(true); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && store.cloudUser) smartCloudSync(true);
  });
  bindAiExplainEvents();
}

// --- AI Assistant Modal (ETS 2022 Explain via Supabase Edge Function + 1-click Flashcard Save) ---
function syncAiKeySummary() {
  const t = Number($('#selAiTestNum')?.value) || 1;
  const q = Math.min(200, Math.max(1, Number($('#inpAiQuestionNum')?.value) || 1));
  const kd = getEtsKeyData(t);
  const k = (kd.answers && kd.answers[q]) || '';
  const part = etsPartOf(q);
  const el = $('#aiKeySummary');
  if (el) {
    el.innerHTML = `<span>Part ${part}</span> · Key: <strong class="text-success">${k || '—'}</strong>${store.aiCurrentUserAns ? ` · Chọn: <strong class="${store.aiCurrentUserAns === k ? 'text-success' : 'text-danger'}">${esc(store.aiCurrentUserAns)}</strong>` : ''}`;
  }
  const refreshBtn = $('#btnAiForceRefresh');
  if (refreshBtn) refreshBtn.classList.toggle('hidden', !isTeacherOrAdmin());
}

function setAiCapturedImage(cap) {
  store.aiCaptureState = cap || null;
  const wrap = $('#aiImgPreviewWrap');
  const img = $('#aiImgPreview');
  const lbl = $('#aiImgLabel');
  if (!wrap || !img) return;
  if (store.aiCaptureState && store.aiCaptureState.dataUrl) {
    img.src = store.aiCaptureState.dataUrl;
    if (lbl) lbl.textContent = store.aiCaptureState.label || '📸 Đã đính kèm ảnh đề';
    wrap.classList.remove('hidden');
  } else {
    img.removeAttribute('src');
    wrap.classList.add('hidden');
  }
}

function capturePdfForAi(silent = false) {
  if (!store.activePdfViewer || typeof store.activePdfViewer.captureCurrentPageImage !== 'function') {
    if (!silent) showToast('Không thấy trang PDF.js đang mở — hãy dán text hoặc Ctrl+V ảnh chụp màn hình.', 'warning');
    return false;
  }
  const cap = store.activePdfViewer.captureCurrentPageImage();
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
  const pg = store.activePdfViewer && typeof store.activePdfViewer.getPage === 'function' ? store.activePdfViewer.getPage() : 1;
  let activeP = 1;
  for (let p = 1; p <= 7; p++) {
    if (pg >= getEtsPartStartPage(testNum, p)) activeP = p;
  }
  return ETS_PART_RANGES[activeP - 1]?.start || 101;
}

export function openAiExplainModal({ testNum = 1, questionNum = null, userAnswer = '' } = {}) {
  if (!isCloudApproved()) {
    showToast('🔒 Vui lòng đăng nhập tài khoản đã được Admin duyệt để dùng Trợ lý AI.', 'warning');
    const m = $('#cloudSyncModal');
    if (m) { m.classList.remove('hidden'); m.inert = false; renderCloudModalState(); }
    return;
  }
  const t = Math.min(10, Math.max(1, Number(testNum) || (store.state.activeEts ? store.state.activeEts.testNum : 1)));
  let q = questionNum ? Number(questionNum) : null;
  if (!q && store.state.activeEts && Number(store.state.activeEts.testNum) === t) {
    q = getNextUnansweredEtsQuestion(store.state.activeEts) || guessQuestionNumForCurrentPage(t);
  }
  if (!q) q = guessQuestionNumForCurrentPage(t);

  store.aiCurrentUserAns = userAnswer || (store.state.activeEts && Number(store.state.activeEts.testNum) === t && store.state.activeEts.answers[q]) || '';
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
  const exists = store.vocabList.some((v) => v.word.toLowerCase() === word.toLowerCase());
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
  if (!Array.isArray(store.state.customVocab)) store.state.customVocab = [];
  store.state.customVocab.unshift(entry);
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
  store.aiLastVocabItems = vocabItems;

  const wrongHtml = LETTERS
    .filter((l) => l !== ans && wr[l] && String(wr[l]).trim())
    .map((l) => {
      const isUserPick = store.aiCurrentUserAns && store.aiCurrentUserAns === l;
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
          const already = store.vocabList.some((x) => x.word.toLowerCase() === String(v.word || '').trim().toLowerCase());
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
      const it = store.aiLastVocabItems[Number(b.dataset.aiSpeak)];
      if (it) playAudio('', `${it.word}. ${it.example || ''}`);
    };
  });
  $$('[data-ai-save-vocab]', resEl).forEach((b) => {
    b.onclick = () => {
      const it = store.aiLastVocabItems[Number(b.dataset.aiSaveVocab)];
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
      store.aiLastVocabItems.forEach((it) => { if (saveVocabFromAi(it, testNum)) added += 1; });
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
  if (!store.sbClient || !isCloudApproved()) {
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
    const { data, error } = await store.sbClient.functions.invoke('toeic-ai-explain', {
      body: {
        testNum,
        questionNum,
        answerKey,
        userAnswer: store.aiCurrentUserAns,
        questionText,
        imageBase64: store.aiCaptureState ? store.aiCaptureState.base64 : '',
        imageMimeType: store.aiCaptureState ? store.aiCaptureState.mimeType : 'image/jpeg',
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
  if (selT) selT.onchange = () => { store.aiCurrentUserAns = ''; syncAiKeySummary(); };
  if (inpQ) inpQ.oninput = () => { store.aiCurrentUserAns = ''; syncAiKeySummary(); };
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

export async function initCloudSync() {
  bindCloudEvents();
  if (typeof window.supabase === 'undefined' || !window.supabase.createClient) {
    setCloudUIStatus('idle', '☁ Offline');
    return;
  }
  try {
    store.sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    const { data } = await store.sbClient.auth.getSession();
    if (data && data.session && data.session.user) {
      store.cloudUser = data.session.user;
      await fetchCloudProfile();
      renderCloudModalState();
      if (isCloudApproved()) {
        await smartCloudSync(true);
        if (store.pendingCloudView === 'ets2022') {
          store.pendingCloudView = null;
          navigateTo('ets2022');
        }
        if (store.cloudProfile && store.cloudProfile.role === 'admin') {
          loadAdminUsers(true);
        }
      }
    } else {
      renderCloudModalState();
    }
    store.sbClient.auth.onAuthStateChange(async (_event, session) => {
      store.cloudUser = session ? session.user : null;
      if (store.cloudUser) await fetchCloudProfile(); else store.cloudProfile = null;
      renderCloudModalState();
      if (isCloudApproved() && store.pendingCloudView === 'ets2022') {
        store.pendingCloudView = null;
        navigateTo('ets2022');
      }
    });
  } catch {
    setCloudUIStatus('idle', '☁ Sync');
  }
}

