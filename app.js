(function () {
  'use strict';

  const META = window.EF_PORTAL_META || {
    portalTitle: '小小脑力探险岛',
    portalSubtitle: '儿童执行功能（EF）测评门户',
    storageKeys: {
      current: 'ef_portal_current_v1',
      history: 'ef_portal_history_v1',
      urlOverrides: 'ef_portal_url_overrides_v1',
    },
  };

  const TASKS = Array.isArray(window.EF_TASKS_CONFIG) ? window.EF_TASKS_CONFIG : [];
  const STORAGE_KEYS = META.storageKeys;

  const STATUS_TEXT = {
    not_started: '未开始',
    in_progress: '进行中',
    completed: '已完成',
  };

  const CSV_HEADERS = [
    'subject_id',
    'child_name',
    'experimenter',
    'test_date',
    'completed_count',
    ...TASKS.flatMap((t) => [
      `${t.id}_status`,
      `${t.id}_start_time`,
      `${t.id}_finish_time`,
      `${t.id}_duration_sec`,
    ]),
    'notes',
  ];

  /* ========================================================================
   * 纯工具函数
   * ====================================================================== */
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getLocalDateString(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = pad2(dateObj.getMonth() + 1);
    const d = pad2(dateObj.getDate());
    return `${y}-${m}-${d}`;
  }

  function getLocalDateTimeString(dateObj = new Date()) {
    return `${getLocalDateString(dateObj)} ${pad2(dateObj.getHours())}:${pad2(dateObj.getMinutes())}:${pad2(dateObj.getSeconds())}`;
  }

  function formatDurationMMSS(totalSec) {
    const sec = Math.max(0, Math.floor(totalSec || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${pad2(m)}:${pad2(s)}`;
  }

  function formatDurationCN(totalSec) {
    const sec = Math.max(0, Math.round(totalSec || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m <= 0) return `${s}秒`;
    if (s === 0) return `${m}分`;
    return `${m}分${s}秒`;
  }

  function createSessionId() {
    return `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function createEmptyTaskState() {
    return {
      status: 'not_started',
      start_time: '',
      finish_time: '',
      start_ts: null,
      finish_ts: null,
      duration_sec: null,
    };
  }

  function createEmptySession(experimenter = '') {
    const tasks = {};
    TASKS.forEach((t) => {
      tasks[t.id] = createEmptyTaskState();
    });
    return {
      sessionId: createSessionId(),
      subject_id: '',
      child_name: '',
      experimenter,
      test_date: getLocalDateString(),
      notes: '',
      exportedCurrent: false,
      celebrationShown: false,
      tasks,
    };
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeStorageGet(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (_err) {
      return fallback;
    }
  }

  function safeStorageSet(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function sanitizeUrl(url) {
    return String(url || '').trim();
  }

  function normalizePsyexpUrl(url) {
    const clean = sanitizeUrl(url);
    return clean.replace(/^https?:\/\/psyexp\.online(\/|$)/i, 'https://www.psyexp.online$1');
  }

  function isValidHttpUrl(url) {
    return /^https?:\/\/\S+$/i.test(sanitizeUrl(url));
  }

  function csvEscape(value) {
    const str = value == null ? '' : String(value);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function buildSessionCsvRow(session) {
    const completedCount = getCompletedCount(session);
    const cols = [
      session.subject_id || '',
      session.child_name || '',
      session.experimenter || '',
      session.test_date || '',
      completedCount,
    ];
    TASKS.forEach((t) => {
      const st = (session.tasks && session.tasks[t.id]) || createEmptyTaskState();
      cols.push(
        STATUS_TEXT[st.status] || STATUS_TEXT.not_started,
        st.start_time || '',
        st.finish_time || '',
        st.duration_sec == null ? '' : st.duration_sec
      );
    });
    cols.push(session.notes || '');
    return cols.map(csvEscape).join(',');
  }

  function buildCsvContent(sessions) {
    const headerLine = CSV_HEADERS.map(csvEscape).join(',');
    const rows = sessions.map(buildSessionCsvRow);
    return '\uFEFF' + [headerLine, ...rows].join('\r\n') + '\r\n';
  }

  function sanitizeFilenamePart(str) {
    return String(str || 'unknown')
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, '_')
      .slice(0, 48) || 'unknown';
  }

  function triggerCsvDownload(csvContent, filename) {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function getCompletedCount(session) {
    return TASKS.reduce((sum, t) => {
      const st = session.tasks && session.tasks[t.id];
      return sum + (st && st.status === 'completed' ? 1 : 0);
    }, 0);
  }

  function sessionHasData(session) {
    if (!session) return false;
    if ((session.subject_id || '').trim()) return true;
    if ((session.child_name || '').trim()) return true;
    if ((session.notes || '').trim()) return true;
    return TASKS.some((t) => {
      const st = session.tasks && session.tasks[t.id];
      return st && st.status !== 'not_started';
    });
  }

  function normalizeSession(raw) {
    const base = createEmptySession();
    if (!raw || typeof raw !== 'object') return base;
    base.sessionId = typeof raw.sessionId === 'string' && raw.sessionId ? raw.sessionId : createSessionId();
    base.subject_id = typeof raw.subject_id === 'string' ? raw.subject_id : '';
    base.child_name = typeof raw.child_name === 'string' ? raw.child_name : '';
    base.experimenter = typeof raw.experimenter === 'string' ? raw.experimenter : '';
    base.test_date = typeof raw.test_date === 'string' && raw.test_date ? raw.test_date : getLocalDateString();
    base.notes = typeof raw.notes === 'string' ? raw.notes : '';
    base.exportedCurrent = Boolean(raw.exportedCurrent);
    base.celebrationShown = Boolean(raw.celebrationShown);
    if (raw.archived_at) base.archived_at = raw.archived_at;

    TASKS.forEach((t) => {
      const st = raw.tasks && raw.tasks[t.id];
      if (st && typeof st === 'object') {
        const validStatus = ['not_started', 'in_progress', 'completed'].includes(st.status)
          ? st.status
          : 'not_started';
        base.tasks[t.id] = {
          status: validStatus,
          start_time: typeof st.start_time === 'string' ? st.start_time : '',
          finish_time: typeof st.finish_time === 'string' ? st.finish_time : '',
          start_ts: typeof st.start_ts === 'number' ? st.start_ts : null,
          finish_ts: typeof st.finish_ts === 'number' ? st.finish_ts : null,
          duration_sec: typeof st.duration_sec === 'number' ? st.duration_sec : null,
        };
      }
    });
    return base;
  }

  /* ========================================================================
   * 童趣扁平内联 SVG 插画（零外部资源依赖）
   * ====================================================================== */
  function getTaskSvg(taskId) {
    switch (taskId) {
      case 'flanker':
        return `
          <svg viewBox="0 0 96 96" width="76" height="76" aria-hidden="true">
            <rect x="6" y="10" width="84" height="76" rx="20" fill="#E6F5FF"/>
            <circle cx="20" cy="24" r="4" fill="#A9DBFF"/>
            <circle cx="76" cy="22" r="3" fill="#A9DBFF"/>
            <circle cx="68" cy="72" r="5" fill="#BFE4FF"/>
            <!-- 左小鱼 -->
            <path d="M12 36 L20 31 L20 41 Z" fill="#63B3ED"/>
            <ellipse cx="26" cy="36" rx="9" ry="6" fill="#63B3ED"/>
            <!-- 右小鱼 -->
            <path d="M62 36 L70 31 L70 41 Z" fill="#63B3ED"/>
            <ellipse cx="76" cy="36" rx="9" ry="6" fill="#63B3ED"/>
            <!-- 中间大主角小鱼（朝右） -->
            <path d="M31 58 L19 49 L19 67 Z" fill="#FF9F1C"/>
            <ellipse cx="48" cy="58" rx="19" ry="12" fill="#FFB703" stroke="#E08A00" stroke-width="2.2"/>
            <circle cx="57" cy="55" r="2.8" fill="#3A2F25"/>
            <circle cx="58" cy="54" r="1" fill="#FFFFFF"/>
            <path d="M60 61 Q63 63 66 60" fill="none" stroke="#B86200" stroke-width="2" stroke-linecap="round"/>
            <path d="M44 47 Q48 41 53 47" fill="#FF9F1C"/>
          </svg>`;
      case 'corsi':
        return `
          <svg viewBox="0 0 96 96" width="76" height="76" aria-hidden="true">
            <rect x="6" y="10" width="84" height="76" rx="20" fill="#F3ECFF"/>
            <!-- 积木网格 -->
            <rect x="16" y="22" width="20" height="20" rx="6" fill="#CDB4FF"/>
            <rect x="42" y="18" width="20" height="20" rx="6" fill="#FFE066" stroke="#F0A500" stroke-width="2.2"/>
            <path d="M52 23 l2.1 4.2 4.6 .7 -3.3 3.2 .8 4.6 -4.2 -2.2 -4.2 2.2 .8 -4.6 -3.3 -3.2 4.6 -.7z" fill="#FFFDF0"/>
            <rect x="64" y="34" width="18" height="18" rx="6" fill="#B197FC"/>
            <rect x="20" y="48" width="20" height="20" rx="6" fill="#9775FA"/>
            <rect x="45" y="46" width="22" height="22" rx="7" fill="#7F5CE0" stroke="#5D3DB8" stroke-width="2.2"/>
            <circle cx="56" cy="57" r="4.5" fill="#FFFDF0"/>
            <path d="M29 52 Q40 34 45 31" fill="none" stroke="#FF9E2C" stroke-width="2.4" stroke-dasharray="4 3" stroke-linecap="round"/>
            <circle cx="72" cy="64" r="7" fill="#D5C4FB"/>
          </svg>`;
      case 'wcst':
        return `
          <svg viewBox="0 0 96 96" width="76" height="76" aria-hidden="true">
            <rect x="6" y="10" width="84" height="76" rx="20" fill="#FFF1E8"/>
            <!-- 后卡（蓝三角） -->
            <g transform="rotate(-12 34 48)">
              <rect x="16" y="24" width="36" height="46" rx="8" fill="#FFFFFF" stroke="#B8DFFB" stroke-width="2.4"/>
              <polygon points="34,35 44,53 24,53" fill="#4AA8F0"/>
            </g>
            <!-- 后卡（绿星） -->
            <g transform="rotate(10 62 48)">
              <rect x="44" y="24" width="36" height="46" rx="8" fill="#FFFFFF" stroke="#B2E7D3" stroke-width="2.4"/>
              <path d="M62 35 l3.2 6.5 7.2 1 -5.2 5 1.2 7.2 -6.4 -3.4 -6.4 3.4 1.2 -7.2 -5.2 -5 7.2 -1z" fill="#38B593"/>
            </g>
            <!-- 前卡（橙圆） -->
            <rect x="30" y="28" width="36" height="46" rx="9" fill="#FFFFFF" stroke="#F07B42" stroke-width="2.6"/>
            <circle cx="48" cy="45" r="9" fill="#FF8552"/>
            <circle cx="40" cy="62" r="3" fill="#FFB703"/>
            <circle cx="48" cy="62" r="3" fill="#FFB703"/>
            <circle cx="56" cy="62" r="3" fill="#FFB703"/>
          </svg>`;
      case 'gonogo':
        return `
          <svg viewBox="0 0 96 96" width="76" height="76" aria-hidden="true">
            <rect x="6" y="10" width="84" height="76" rx="20" fill="#E8FAF3"/>
            <!-- 绿色 Go 大圆 -->
            <circle cx="38" cy="44" r="20" fill="#26A682" stroke="#197E61" stroke-width="2.6"/>
            <path d="M30 44 l5.5 6 11 -12" fill="none" stroke="#FFFFFF" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
            <!-- 珊瑚色 No-Go 小徽章 -->
            <circle cx="68" cy="34" r="13" fill="#FF7B6B" stroke="#DF5545" stroke-width="2.2"/>
            <path d="M63 29 l10 10 M73 29 l-10 10" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/>
            <!-- 闪电小装饰 -->
            <polygon points="62,56 54,68 62,68 59,78 72,64 64,64" fill="#FFB703" stroke="#E08A00" stroke-width="1.6" stroke-linejoin="round"/>
            <circle cx="24" cy="70" r="3.5" fill="#82D8BB"/>
          </svg>`;
      default:
        return `<span style="font-size:2.4rem;">⭐</span>`;
    }
  }

  /* ========================================================================
   * 应用状态
   * ====================================================================== */
  let state = normalizeSession(safeStorageGet(STORAGE_KEYS.current, null));
  let historyList = (() => {
    const raw = safeStorageGet(STORAGE_KEYS.history, []);
    return Array.isArray(raw) ? raw.map(normalizeSession) : [];
  })();
  let urlOverrides = (() => {
    const raw = safeStorageGet(STORAGE_KEYS.urlOverrides, {});
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  })();

  let timerHandle = null;
  let confettiAnimId = null;
  let activeReenterTaskId = null;
  let pendingConfirmAction = null;

  /* ========================================================================
   * DOM 引用
   * ====================================================================== */
  const el = {
    portalTitle: document.getElementById('portalTitle'),
    portalSubtitle: document.getElementById('portalSubtitle'),
    historyCount: document.getElementById('historyCount'),
    openHistoryBtn: document.getElementById('openHistoryBtn'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),
    overrideDot: document.getElementById('overrideDot'),

    subjectIdInput: document.getElementById('subjectIdInput'),
    childNameInput: document.getElementById('childNameInput'),
    experimenterInput: document.getElementById('experimenterInput'),
    testDateInput: document.getElementById('testDateInput'),
    copyIdBtn: document.getElementById('copyIdBtn'),
    copyIdBtnText: document.getElementById('copyIdBtnText'),
    switchChildBtn: document.getElementById('switchChildBtn'),

    completedCount: document.getElementById('completedCount'),
    totalCount: document.getElementById('totalCount'),
    progressHint: document.getElementById('progressHint'),
    progressBarTrack: document.getElementById('progressBarTrack'),
    progressFill: document.getElementById('progressFill'),
    starSlots: document.getElementById('starSlots'),
    openCertificateBtn: document.getElementById('openCertificateBtn'),

    tasksGrid: document.getElementById('tasksGrid'),

    notesInput: document.getElementById('notesInput'),
    exportCurrentBtn: document.getElementById('exportCurrentBtn'),
    exportAllBtn: document.getElementById('exportAllBtn'),

    toastContainer: document.getElementById('toastContainer'),
    confettiCanvas: document.getElementById('confettiCanvas'),

    // 通用确认弹窗
    confirmModal: document.getElementById('confirmModal'),
    confirmModalIcon: document.getElementById('confirmModalIcon'),
    confirmModalTitle: document.getElementById('confirmModalTitle'),
    confirmModalDesc: document.getElementById('confirmModalDesc'),
    confirmModalExtra: document.getElementById('confirmModalExtra'),
    confirmModalActions: document.getElementById('confirmModalActions'),

    // 重新进入弹窗
    reenterModal: document.getElementById('reenterModal'),
    reenterModalTitle: document.getElementById('reenterModalTitle'),
    reenterModalDesc: document.getElementById('reenterModalDesc'),
    reenterOpenOnlyBtn: document.getElementById('reenterOpenOnlyBtn'),
    reenterResetBtn: document.getElementById('reenterResetBtn'),

    // 切换下一位弹窗
    switchChildModal: document.getElementById('switchChildModal'),
    switchChildSummary: document.getElementById('switchChildSummary'),
    switchExportFirstBtn: document.getElementById('switchExportFirstBtn'),
    switchConfirmBtn: document.getElementById('switchConfirmBtn'),

    // 通关奖状弹窗
    celebrationModal: document.getElementById('celebrationModal'),
    certChildLabel: document.getElementById('certChildLabel'),
    certStarsGrid: document.getElementById('certStarsGrid'),
    certDate: document.getElementById('certDate'),
    certTotalDuration: document.getElementById('certTotalDuration'),
    certExperimenterWrap: document.getElementById('certExperimenterWrap'),
    certExperimenter: document.getElementById('certExperimenter'),
    certExportBtn: document.getElementById('certExportBtn'),
    certPrintBtn: document.getElementById('certPrintBtn'),

    // 设置弹窗
    settingsModal: document.getElementById('settingsModal'),
    settingsForm: document.getElementById('settingsForm'),
    settingsFields: document.getElementById('settingsFields'),
    settingsError: document.getElementById('settingsError'),
    resetUrlsBtn: document.getElementById('resetUrlsBtn'),

    // 历史弹窗
    historyModal: document.getElementById('historyModal'),
    historyListContainer: document.getElementById('historyListContainer'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    historyExportAllBtn: document.getElementById('historyExportAllBtn'),
  };

  /* ========================================================================
   * 链接与存储管理
   * ====================================================================== */
  function getEffectiveUrl(task) {
    const custom = normalizePsyexpUrl(urlOverrides[task.id]);
    if (custom && isValidHttpUrl(custom)) return custom;
    return normalizePsyexpUrl(task.url);
  }

  function hasActiveOverrides() {
    return TASKS.some((t) => {
      const custom = normalizePsyexpUrl(urlOverrides[t.id]);
      return Boolean(custom && custom !== normalizePsyexpUrl(t.url));
    });
  }

  function persistState() {
    safeStorageSet(STORAGE_KEYS.current, state);
  }

  function persistHistory() {
    safeStorageSet(STORAGE_KEYS.history, historyList);
  }

  function persistOverrides() {
    safeStorageSet(STORAGE_KEYS.urlOverrides, urlOverrides);
  }

  /* ========================================================================
   * UI 提示与弹窗辅助
   * ====================================================================== */
  function showToast(message, type = 'info', duration = 2600) {
    // 限制同时仅显示最新一条轻提示，避免连续打卡时堆叠遮挡弹窗或底部按钮
    el.toastContainer.innerHTML = '';
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'warning' ? 'toast-warning' : ''}`;
    toast.textContent = message;
    el.toastContainer.appendChild(toast);
    setTimeout(() => {
      if (!toast.isConnected) return;
      toast.classList.add('toast-out');
      setTimeout(() => toast.remove(), 220);
    }, duration);
  }

  function openModal(modalEl) {
    if (!modalEl) return;
    modalEl.hidden = false;
  }

  function closeModal(modalEl) {
    if (!modalEl) return;
    modalEl.hidden = true;
    if (modalEl === el.confirmModal) {
      pendingConfirmAction = null;
    }
  }

  function openConfirmDialog({ icon = '⭐', title, desc, confirmText = '确认', cancelText = '取消', danger = false, onConfirm }) {
    el.confirmModalIcon.textContent = icon;
    el.confirmModalTitle.textContent = title;
    el.confirmModalDesc.textContent = desc;
    el.confirmModalExtra.innerHTML = '';
    el.confirmModalActions.innerHTML = '';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-modal-ghost';
    cancelBtn.textContent = cancelText;
    cancelBtn.addEventListener('click', () => closeModal(el.confirmModal));

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = danger ? 'btn-modal-danger' : 'btn-modal-primary';
    confirmBtn.textContent = confirmText;
    confirmBtn.addEventListener('click', () => {
      const fn = pendingConfirmAction;
      closeModal(el.confirmModal);
      if (typeof fn === 'function') fn();
    });

    pendingConfirmAction = onConfirm;
    el.confirmModalActions.append(cancelBtn, confirmBtn);
    openModal(el.confirmModal);
    confirmBtn.focus();
  }

  /* ========================================================================
   * 彩带 / 烟花动画（尊重 prefers-reduced-motion）
   * ====================================================================== */
  function stopConfetti() {
    if (confettiAnimId != null) {
      cancelAnimationFrame(confettiAnimId);
      confettiAnimId = null;
    }
    const ctx = el.confettiCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, el.confettiCanvas.width, el.confettiCanvas.height);
    }
  }

  function launchConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    stopConfetti();
    const canvas = el.confettiCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    const colors = ['#FFD166', '#FF7B6B', '#4AA8F0', '#38B593', '#A78BFA', '#FF9F1C'];
    const particles = Array.from({ length: 120 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.4,
      w: 7 + Math.random() * 8,
      h: 5 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 4.5,
      vy: 2.5 + Math.random() * 4.2,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
    }));

    const startTime = performance.now();
    const duration = 4500;

    function frame(now) {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04;
        p.rot += p.vr;
        if (elapsed > duration - 1200) {
          p.alpha = Math.max(0, (duration - elapsed) / 1200);
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });

      if (elapsed < duration) {
        confettiAnimId = requestAnimationFrame(frame);
      } else {
        stopConfetti();
      }
    }
    confettiAnimId = requestAnimationFrame(frame);
  }

  /* ========================================================================
   * 渲染逻辑
   * ====================================================================== */
  function renderHeader() {
    el.portalTitle.textContent = META.portalTitle || '小小脑力探险岛';
    el.portalSubtitle.textContent = META.portalSubtitle || '儿童执行功能（EF）测评门户';
    el.historyCount.textContent = String(historyList.length);
    el.overrideDot.hidden = !hasActiveOverrides();
  }

  function syncFormInputs() {
    if (el.subjectIdInput.value !== state.subject_id) {
      el.subjectIdInput.value = state.subject_id;
    }
    if (el.childNameInput.value !== state.child_name) {
      el.childNameInput.value = state.child_name;
    }
    if (el.experimenterInput.value !== state.experimenter) {
      el.experimenterInput.value = state.experimenter;
    }
    if (el.testDateInput.value !== state.test_date) {
      el.testDateInput.value = state.test_date;
    }
    if (el.notesInput.value !== state.notes) {
      el.notesInput.value = state.notes;
    }
  }

  function renderProgress() {
    const done = getCompletedCount(state);
    const total = TASKS.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    el.completedCount.textContent = String(done);
    el.totalCount.textContent = String(total);
    el.progressFill.style.width = `${pct}%`;
    el.progressBarTrack.setAttribute('aria-valuemax', String(total));
    el.progressBarTrack.setAttribute('aria-valuenow', String(done));

    if (done === 0) {
      el.progressHint.textContent = '点开下面任意一张卡片，开始今天的脑力探险吧！';
    } else if (done < total) {
      el.progressHint.textContent = `已经点亮 ${done} 颗小星星啦，还差 ${total - done} 个小游戏就能通关！`;
    } else {
      el.progressHint.textContent = '太棒了！全部 4 个小游戏都完成啦，快去领取电子奖状吧！';
    }

    el.openCertificateBtn.hidden = done !== total;

    el.starSlots.innerHTML = TASKS.map((t) => {
      const st = state.tasks[t.id] || createEmptyTaskState();
      const cls =
        st.status === 'completed'
          ? 'is-completed'
          : st.status === 'in_progress'
            ? 'is-in-progress'
            : '';
      const icon = st.status === 'completed' ? '⭐' : st.status === 'in_progress' ? '🌟' : '☆';
      return `
        <div class="star-slot ${cls}">
          <span class="slot-star" aria-hidden="true">${icon}</span>
          <span class="slot-label">${escapeHtml(t.childTitle)}</span>
        </div>
      `;
    }).join('');
  }

  function renderTaskCards() {
    el.tasksGrid.innerHTML = TASKS.map((task) => {
      const st = state.tasks[task.id] || createEmptyTaskState();
      const statusClass =
        st.status === 'completed'
          ? 'status-completed'
          : st.status === 'in_progress'
            ? 'status-in-progress'
            : 'status-not-started';

      let badgeHtml = `<span class="status-badge badge-not-started">待解锁</span>`;
      let statusStripHtml = '';
      let actionsHtml = '';

      const effectiveUrl = getEffectiveUrl(task);
      if (st.status === 'not_started') {
        actionsHtml = `
          <a class="btn-start-task" href="${escapeHtml(effectiveUrl)}" target="_blank" rel="noopener noreferrer" data-action="start" data-task-id="${escapeHtml(task.id)}">
            <span>开始挑战</span>
            <span aria-hidden="true">▶</span>
          </a>
        `;
      } else if (st.status === 'in_progress') {
        badgeHtml = `<span class="status-badge badge-in-progress">正在挑战中…</span>`;
        const elapsedSec = st.start_ts ? Math.max(0, Math.floor((Date.now() - st.start_ts) / 1000)) : 0;
        const startClock = st.start_time ? st.start_time.slice(11, 16) : '--:--';
        statusStripHtml = `
          <div class="task-status-strip">
            <span>已于 ${escapeHtml(startClock)} 打开游戏</span>
            <span class="timer-pill" data-timer-for="${escapeHtml(task.id)}">已用 ${formatDurationMMSS(elapsedSec)}</span>
          </div>
        `;
        actionsHtml = `
          <button type="button" class="btn-checkin-task" data-action="checkin" data-task-id="${escapeHtml(task.id)}">
            <span>完成打卡 ⭐</span>
          </button>
          <a class="btn-reopen-task" href="${escapeHtml(effectiveUrl)}" target="_blank" rel="noopener noreferrer" data-action="reopen" data-task-id="${escapeHtml(task.id)}" title="在新标签页再次打开游戏">
            <span>再次打开游戏 ↗</span>
          </a>
        `;
      } else {
        badgeHtml = `<span class="status-badge badge-completed">已完成 ⭐</span>`;
        const durText = formatDurationCN(st.duration_sec);
        const startClock = st.start_time ? st.start_time.slice(11, 16) : '--:--';
        const finishClock = st.finish_time ? st.finish_time.slice(11, 16) : '--:--';
        statusStripHtml = `
          <div class="task-status-strip">
            <span>${escapeHtml(startClock)} → ${escapeHtml(finishClock)}</span>
            <span class="timer-pill">耗时 ${escapeHtml(durText)}</span>
          </div>
        `;
        actionsHtml = `
          <div class="completed-footer-row">
            <span class="completed-cheer">🏅 金星勋章已点亮！</span>
            <button type="button" class="btn-reenter-small" data-action="reenter" data-task-id="${escapeHtml(task.id)}">
              重新进入 ↺
            </button>
          </div>
        `;
      }

      return `
        <article class="task-card ${statusClass}" data-theme="${escapeHtml(task.theme)}" data-task-id="${escapeHtml(task.id)}">
          <div class="card-top-row">
            <span class="task-order-pill">第 ${task.order} 关</span>
            ${badgeHtml}
          </div>

          <div class="card-main">
            <div class="task-illustration">${getTaskSvg(task.id)}</div>
            <div class="task-text">
              <h3 class="task-title">${escapeHtml(task.childTitle)}</h3>
              <p class="task-meta-en">${escapeHtml(task.shortEn)} · ${escapeHtml(task.domain)}</p>
              <p class="task-hint">${escapeHtml(task.stepsHint)}</p>
            </div>
          </div>

          ${statusStripHtml}

          <div class="card-actions">
            ${actionsHtml}
          </div>
        </article>
      `;
    }).join('');
  }

  function updateLiveTimers() {
    const nodes = document.querySelectorAll('[data-timer-for]');
    nodes.forEach((node) => {
      const taskId = node.getAttribute('data-timer-for');
      const st = state.tasks[taskId];
      if (st && st.status === 'in_progress' && st.start_ts) {
        const elapsed = Math.max(0, Math.floor((Date.now() - st.start_ts) / 1000));
        node.textContent = `已用 ${formatDurationMMSS(elapsed)}`;
      }
    });
  }

  function startTimerLoop() {
    if (timerHandle != null) clearInterval(timerHandle);
    timerHandle = setInterval(updateLiveTimers, 1000);
  }

  function renderAll() {
    renderHeader();
    syncFormInputs();
    renderProgress();
    renderTaskCards();
  }

  /* ========================================================================
   * 核心交互动作
   * ====================================================================== */
  function requireSubjectId() {
    const id = state.subject_id.trim();
    if (!id) {
      el.subjectIdInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.subjectIdInput.focus();
      el.subjectIdInput.classList.remove('input-attention');
      // 触发重排重新播放动画
      void el.subjectIdInput.offsetWidth;
      el.subjectIdInput.classList.add('input-attention');
      showToast('请先填写儿童编号再开始挑战哦！', 'warning', 3000);
      return false;
    }
    return true;
  }

  function openTaskExternalUrl(task) {
    const url = getEffectiveUrl(task);
    if (!isValidHttpUrl(url)) {
      showToast('该任务链接格式不正确，请在右上角「主试设置」中检查。', 'warning', 3400);
      return false;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }

  function handleStartTask(taskId, event) {
    const task = TASKS.find((t) => t.id === taskId);
    if (!task) {
      if (event) event.preventDefault();
      return;
    }
    if (!requireSubjectId()) {
      if (event) event.preventDefault();
      return;
    }

    const url = getEffectiveUrl(task);
    if (!isValidHttpUrl(url)) {
      if (event) event.preventDefault();
      showToast('该任务链接格式不正确，请在右上角「主试设置」中检查。', 'warning', 3400);
      return;
    }

    const now = Date.now();
    state.tasks[task.id] = {
      status: 'in_progress',
      start_time: getLocalDateTimeString(new Date(now)),
      finish_time: '',
      start_ts: now,
      finish_ts: null,
      duration_sec: null,
    };
    state.exportedCurrent = false;
    persistState();
    // 延迟重渲染，确保原生 <a> 标签完成新标签页跳转后再替换 DOM
    setTimeout(() => {
      renderAll();
      showToast(`已打开「${task.childTitle}」，完成后记得回来点「完成打卡 ⭐」哦！`, 'info', 3000);
    }, 0);
  }

  function handleReopenTask(taskId, event) {
    const task = TASKS.find((t) => t.id === taskId);
    if (!task) {
      if (event) event.preventDefault();
      return;
    }
    const url = getEffectiveUrl(task);
    if (!isValidHttpUrl(url)) {
      if (event) event.preventDefault();
      showToast('该任务链接格式不正确，请在右上角「主试设置」中检查。', 'warning', 3400);
      return;
    }
    showToast(`已在新标签页再次打开「${task.childTitle}」`, 'info', 2200);
  }

  function handleCheckinPrompt(taskId) {
    const task = TASKS.find((t) => t.id === taskId);
    if (!task) return;
    openConfirmDialog({
      icon: '⭐',
      title: `确认已完成「${task.childTitle}」吗？`,
      desc: '请主试确认小朋友已经完成了练习和正式挑战，打卡后将自动记录完成时间并计算耗时。',
      confirmText: '确认打卡 ⭐',
      cancelText: '还没完成',
      onConfirm: () => completeTask(task),
    });
  }

  function completeTask(task) {
    const prev = state.tasks[task.id] || createEmptyTaskState();
    const now = Date.now();
    const startTs = prev.start_ts || now;
    const durationSec = Math.max(0, Math.round((now - startTs) / 1000));

    state.tasks[task.id] = {
      status: 'completed',
      start_time: prev.start_time || getLocalDateTimeString(new Date(startTs)),
      finish_time: getLocalDateTimeString(new Date(now)),
      start_ts: startTs,
      finish_ts: now,
      duration_sec: durationSec,
    };
    state.exportedCurrent = false;
    persistState();
    renderAll();

    const doneCount = getCompletedCount(state);
    if (doneCount === TASKS.length && !state.celebrationShown) {
      state.celebrationShown = true;
      persistState();
      openCertificateModal(true);
    } else {
      showToast(`太棒啦！「${task.childTitle}」打卡成功（用时 ${formatDurationCN(durationSec)}）`, 'success', 2800);
    }
  }

  function handleReenterPrompt(taskId) {
    const task = TASKS.find((t) => t.id === taskId);
    if (!task) return;
    activeReenterTaskId = taskId;
    const effectiveUrl = getEffectiveUrl(task);
    el.reenterOpenOnlyBtn.setAttribute('href', effectiveUrl);
    el.reenterResetBtn.setAttribute('href', effectiveUrl);
    el.reenterModalTitle.textContent = `重新进入「${task.childTitle}」`;
    el.reenterModalDesc.textContent = '请选择只是重新打开游戏页面查看，还是清空本次打卡时间并重新计时重测：';
    openModal(el.reenterModal);
  }

  function openCertificateModal(withConfetti = false) {
    const displayName = (state.child_name || '').trim() || (state.subject_id || '').trim() || '小勇士';
    el.certChildLabel.textContent = displayName;
    el.certDate.textContent = state.test_date || getLocalDateString();

    const totalSec = TASKS.reduce((sum, t) => {
      const st = state.tasks[t.id];
      return sum + (st && typeof st.duration_sec === 'number' ? st.duration_sec : 0);
    }, 0);
    el.certTotalDuration.textContent = formatDurationCN(totalSec);

    if ((state.experimenter || '').trim()) {
      el.certExperimenterWrap.hidden = false;
      el.certExperimenter.textContent = state.experimenter.trim();
    } else {
      el.certExperimenterWrap.hidden = true;
    }

    el.certStarsGrid.innerHTML = TASKS.map((t) => {
      const st = state.tasks[t.id] || createEmptyTaskState();
      const dur = st.duration_sec != null ? ` · ${formatDurationCN(st.duration_sec)}` : '';
      return `<div class="cert-star-chip">⭐ ${escapeHtml(t.childTitle)}${escapeHtml(dur)}</div>`;
    }).join('');

    el.toastContainer.innerHTML = '';
    openModal(el.celebrationModal);
    if (withConfetti) {
      launchConfetti();
    }
  }

  /* 复制儿童编号（兼容 file:// / 旧浏览器 fallback） */
  async function handleCopySubjectId() {
    const id = state.subject_id.trim();
    if (!id) {
      el.subjectIdInput.focus();
      showToast('请先输入儿童编号后再复制哦！', 'warning', 2400);
      return;
    }

    let copied = false;
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(id);
        copied = true;
      } catch (_err) {
        copied = false;
      }
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = id;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (_err) {
        copied = false;
      }
    }

    if (copied) {
      el.copyIdBtn.classList.add('is-copied');
      el.copyIdBtnText.textContent = '已复制 ✓';
      showToast(`编号 ${id} 已复制，可直接粘贴到游戏页面`, 'success', 2400);
      setTimeout(() => {
        el.copyIdBtn.classList.remove('is-copied');
        el.copyIdBtnText.textContent = '一键复制编号';
      }, 2000);
    } else {
      showToast('浏览器未能自动复制，请手动长按或 Ctrl+C 复制', 'warning', 2800);
    }
  }

  /* CSV 导出 */
  function exportCurrentCsv() {
    if (!sessionHasData(state)) {
      showToast('当前还没有可导出的测评数据哦', 'warning', 2400);
      return false;
    }
    const csv = buildCsvContent([state]);
    const idPart = sanitizeFilenamePart(state.subject_id || state.child_name || 'current');
    const datePart = sanitizeFilenamePart(state.test_date || getLocalDateString());
    triggerCsvDownload(csv, `EF_${idPart}_${datePart}.csv`);
    state.exportedCurrent = true;
    persistState();
    renderSwitchChildSummary();
    showToast('已导出当前被试 CSV（UTF-8 BOM，Excel 可直接打开）', 'success', 2600);
    return true;
  }

  function exportAllCsv() {
    const records = historyList.slice();
    const alreadyArchived = records.some((r) => r.sessionId === state.sessionId);
    if (sessionHasData(state) && !alreadyArchived) {
      records.push(state);
    }
    if (records.length === 0) {
      showToast('暂无可导出的历史记录', 'warning', 2400);
      return;
    }
    const csv = buildCsvContent(records);
    const datePart = sanitizeFilenamePart(getLocalDateString());
    triggerCsvDownload(csv, `EF_全部历史记录_${datePart}_${records.length}条.csv`);
    showToast(`已导出全部记录 CSV，共 ${records.length} 条`, 'success', 2600);
  }

  /* 切换下一位小朋友与归档 */
  function renderSwitchChildSummary() {
    const done = getCompletedCount(state);
    const idLabel = state.subject_id.trim() || '（未填写编号）';
    const nameLabel = state.child_name.trim() ? ` / ${state.child_name.trim()}` : '';
    const exportStatus = state.exportedCurrent
      ? '<span class="ok-pill">✓ 当前记录已导出 CSV</span>'
      : '<span class="warn-pill">! 当前记录尚未导出 CSV</span>';

    el.switchChildSummary.innerHTML = `
      <div><strong>当前被试：</strong>${escapeHtml(idLabel + nameLabel)}</div>
      <div><strong>完成进度：</strong>${done} / ${TASKS.length} 个任务</div>
      <div>${exportStatus}</div>
    `;
  }

  function openSwitchChildModal() {
    renderSwitchChildSummary();
    openModal(el.switchChildModal);
  }

  function confirmSwitchChild() {
    const prevExperimenter = state.experimenter;
    if (sessionHasData(state)) {
      const snapshot = normalizeSession(JSON.parse(JSON.stringify(state)));
      snapshot.archived_at = getLocalDateTimeString();
      // 防止重复归档同一次会话
      const existingIdx = historyList.findIndex((h) => h.sessionId === snapshot.sessionId);
      if (existingIdx >= 0) {
        historyList[existingIdx] = snapshot;
      } else {
        historyList.unshift(snapshot);
      }
      persistHistory();
    }

    state = createEmptySession(prevExperimenter);
    persistState();
    closeModal(el.switchChildModal);
    stopConfetti();
    renderAll();
    el.subjectIdInput.focus();
    showToast('已归档上一位记录，可以开始接待下一位小朋友啦！', 'success', 2800);
  }

  /* 主试设置弹窗 */
  function openSettingsModal() {
    el.settingsError.hidden = true;
    el.settingsError.textContent = '';
    el.settingsFields.innerHTML = TASKS.map((t) => {
      const effective = getEffectiveUrl(t);
      const isOverridden = sanitizeUrl(urlOverrides[t.id]) && sanitizeUrl(urlOverrides[t.id]) !== sanitizeUrl(t.url);
      return `
        <div class="setting-item">
          <label for="setting_url_${escapeHtml(t.id)}">
            <span>${t.order}. ${escapeHtml(t.childTitle)}（${escapeHtml(t.shortEn)}）</span>
            ${isOverridden ? '<span class="override-tag">已临时修改</span>' : ''}
          </label>
          <input type="url" id="setting_url_${escapeHtml(t.id)}" data-task-id="${escapeHtml(t.id)}" value="${escapeHtml(effective)}" placeholder="https://psyexp.online/..." required>
          <span class="setting-default-hint">默认：${escapeHtml(t.url)}</span>
        </div>
      `;
    }).join('');
    openModal(el.settingsModal);
  }

  function saveSettingsForm(event) {
    event.preventDefault();
    const inputs = el.settingsFields.querySelectorAll('input[data-task-id]');
    const nextOverrides = {};
    for (const input of inputs) {
      const taskId = input.getAttribute('data-task-id');
      const val = normalizePsyexpUrl(input.value);
      const task = TASKS.find((t) => t.id === taskId);
      if (!isValidHttpUrl(val)) {
        el.settingsError.textContent = `「${task ? task.childTitle : taskId}」的链接格式不正确，必须以 http:// 或 https:// 开头。`;
        el.settingsError.hidden = false;
        input.focus();
        return;
      }
      if (task && val !== normalizePsyexpUrl(task.url)) {
        nextOverrides[taskId] = val;
      }
    }
    urlOverrides = nextOverrides;
    persistOverrides();
    renderHeader();
    renderTaskCards();
    closeModal(el.settingsModal);
    showToast('已保存链接设置（仅在当前浏览器生效）', 'success', 2400);
  }

  function resetUrlsToDefault() {
    urlOverrides = {};
    persistOverrides();
    renderHeader();
    renderTaskCards();
    openSettingsModal();
    showToast('已恢复 tasks-config.js 中的默认链接', 'info', 2400);
  }

  /* 历史记录弹窗 */
  function renderHistoryList() {
    if (historyList.length === 0) {
      el.historyListContainer.innerHTML = `<div class="history-empty">暂时还没有归档的历史记录。点击「切换下一位小朋友」后，上一位记录会自动保存在这里。</div>`;
      el.clearHistoryBtn.disabled = true;
      el.clearHistoryBtn.style.opacity = '0.5';
      return;
    }
    el.clearHistoryBtn.disabled = false;
    el.clearHistoryBtn.style.opacity = '1';

    const rowsHtml = historyList.map((rec, idx) => {
      const done = getCompletedCount(rec);
      return `
        <tr>
          <td><strong>${escapeHtml(rec.subject_id || '（无编号）')}</strong></td>
          <td>${escapeHtml(rec.child_name || '-')}</td>
          <td>${escapeHtml(rec.test_date || '-')}</td>
          <td>${done} / ${TASKS.length}</td>
          <td class="history-notes-cell" title="${escapeHtml(rec.notes || '')}">${escapeHtml(rec.notes || '-')}</td>
          <td>
            <div class="history-row-actions">
              <button type="button" class="row-mini-btn row-mini-export" data-history-export="${idx}">导出</button>
              <button type="button" class="row-mini-btn row-mini-delete" data-history-delete="${idx}">删除</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    el.historyListContainer.innerHTML = `
      <table class="history-table">
        <thead>
          <tr>
            <th>儿童编号</th>
            <th>姓名/昵称</th>
            <th>测评日期</th>
            <th>进度</th>
            <th>备注</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  }

  function openHistoryModal() {
    renderHistoryList();
    openModal(el.historyModal);
  }

  /* ========================================================================
   * 事件绑定
   * ====================================================================== */
  function bindEvents() {
    // 顶部输入同步
    el.subjectIdInput.addEventListener('input', (e) => {
      state.subject_id = e.target.value;
      state.exportedCurrent = false;
      el.subjectIdInput.classList.remove('input-attention');
      persistState();
    });
    el.childNameInput.addEventListener('input', (e) => {
      state.child_name = e.target.value;
      state.exportedCurrent = false;
      persistState();
    });
    el.experimenterInput.addEventListener('input', (e) => {
      state.experimenter = e.target.value;
      state.exportedCurrent = false;
      persistState();
    });
    el.testDateInput.addEventListener('change', (e) => {
      state.test_date = e.target.value || getLocalDateString();
      state.exportedCurrent = false;
      persistState();
    });
    el.notesInput.addEventListener('input', (e) => {
      state.notes = e.target.value;
      state.exportedCurrent = false;
      persistState();
    });

    // 复制编号与切换下一位
    el.copyIdBtn.addEventListener('click', handleCopySubjectId);
    el.switchChildBtn.addEventListener('click', openSwitchChildModal);
    el.switchExportFirstBtn.addEventListener('click', exportCurrentCsv);
    el.switchConfirmBtn.addEventListener('click', confirmSwitchChild);

    // 进度区奖状入口
    el.openCertificateBtn.addEventListener('click', () => openCertificateModal(true));

    // 任务卡片事件委托
    el.tasksGrid.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action][data-task-id]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      const taskId = target.getAttribute('data-task-id');
      if (action === 'start') handleStartTask(taskId, e);
      else if (action === 'reopen') handleReopenTask(taskId, e);
      else if (action === 'checkin') handleCheckinPrompt(taskId);
      else if (action === 'reenter') handleReenterPrompt(taskId);
    });

    // 重新进入弹窗
    el.reenterOpenOnlyBtn.addEventListener('click', () => {
      const task = TASKS.find((t) => t.id === activeReenterTaskId);
      if (!task || !isValidHttpUrl(getEffectiveUrl(task))) return;
      setTimeout(() => closeModal(el.reenterModal), 0);
    });
    el.reenterResetBtn.addEventListener('click', () => {
      const task = TASKS.find((t) => t.id === activeReenterTaskId);
      if (!task || !isValidHttpUrl(getEffectiveUrl(task))) return;
      const now = Date.now();
      state.tasks[task.id] = {
        status: 'in_progress',
        start_time: getLocalDateTimeString(new Date(now)),
        finish_time: '',
        start_ts: now,
        finish_ts: null,
        duration_sec: null,
      };
      state.exportedCurrent = false;
      state.celebrationShown = false;
      persistState();
      setTimeout(() => {
        closeModal(el.reenterModal);
        renderAll();
        showToast(`已重置「${task.childTitle}」并重新开始计时`, 'info', 2600);
      }, 0);
    });

    // 导出按钮
    el.exportCurrentBtn.addEventListener('click', exportCurrentCsv);
    el.exportAllBtn.addEventListener('click', exportAllCsv);
    el.certExportBtn.addEventListener('click', exportCurrentCsv);
    el.certPrintBtn.addEventListener('click', () => window.print());

    // 主试设置
    el.openSettingsBtn.addEventListener('click', openSettingsModal);
    el.settingsForm.addEventListener('submit', saveSettingsForm);
    el.resetUrlsBtn.addEventListener('click', resetUrlsToDefault);

    // 历史记录
    el.openHistoryBtn.addEventListener('click', openHistoryModal);
    el.historyExportAllBtn.addEventListener('click', exportAllCsv);
    el.historyListContainer.addEventListener('click', (e) => {
      const expBtn = e.target.closest('button[data-history-export]');
      if (expBtn) {
        const idx = Number(expBtn.getAttribute('data-history-export'));
        const rec = historyList[idx];
        if (rec) {
          const csv = buildCsvContent([rec]);
          const idPart = sanitizeFilenamePart(rec.subject_id || rec.child_name || 'history');
          const datePart = sanitizeFilenamePart(rec.test_date || getLocalDateString());
          triggerCsvDownload(csv, `EF_${idPart}_${datePart}.csv`);
          showToast('已导出该条历史记录 CSV', 'success', 2200);
        }
        return;
      }
      const delBtn = e.target.closest('button[data-history-delete]');
      if (delBtn) {
        const idx = Number(delBtn.getAttribute('data-history-delete'));
        const rec = historyList[idx];
        if (!rec) return;
        openConfirmDialog({
          icon: '🗑️',
          title: '删除该条历史记录？',
          desc: `确定删除「${rec.subject_id || '无编号'}」（${rec.test_date || '-'}）的记录吗？删除后无法恢复。`,
          confirmText: '确认删除',
          cancelText: '取消',
          danger: true,
          onConfirm: () => {
            historyList.splice(idx, 1);
            persistHistory();
            renderHeader();
            renderHistoryList();
            showToast('已删除该条历史记录', 'info', 2200);
          },
        });
      }
    });

    el.clearHistoryBtn.addEventListener('click', () => {
      if (historyList.length === 0) return;
      openConfirmDialog({
        icon: '⚠️',
        title: '确认清空全部历史记录？',
        desc: `当前共有 ${historyList.length} 条归档记录，清空前建议先导出全部历史记录 CSV。`,
        confirmText: '确认全部清空',
        cancelText: '再想想',
        danger: true,
        onConfirm: () => {
          historyList = [];
          persistHistory();
          renderHeader();
          renderHistoryList();
          showToast('已清空全部历史记录', 'info', 2200);
        },
      });
    });

    // 关闭弹窗按钮与遮罩点击
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-close-modal');
        const target = document.getElementById(targetId);
        closeModal(target);
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          closeModal(backdrop);
        }
      });
    });

    // ESC 关闭最顶层弹窗
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not([hidden])'));
      if (openModals.length > 0) {
        closeModal(openModals[openModals.length - 1]);
      }
    });
  }

  /* ========================================================================
   * 启动
   * ====================================================================== */
  function init() {
    if (!state.test_date) {
      state.test_date = getLocalDateString();
    }
    bindEvents();
    renderAll();
    startTimerLoop();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
