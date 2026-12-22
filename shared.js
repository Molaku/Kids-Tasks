/**
 * קובץ הגדרות וקוד משותף בין ממשק הילדים (index.html) לממשק ההורים (parent.html)
 */

const DEFAULT_SHEET_URL = 'https://script.google.com/macros/s/AKfycbzXW2Dv9ksuKohsgUCCxZBjEtDF0SDVCvouLV9JbK5Xl1mMrpQev-TmqCb5ZkcKIsCs6w/exec';

const SOUND_COUNT_BOY = 30;
const SOUND_COUNT_GIRL = 30;
const SOUND_FILES_BOY = Array.from({ length: SOUND_COUNT_BOY }, (_, i) => `sounds/boy_win${i + 1}.mp3`);
const SOUND_FILES_GIRL = Array.from({ length: SOUND_COUNT_GIRL }, (_, i) => `sounds/girl_win${i + 1}.mp3`);
const missingSoundFiles = new Set();

const STORAGE_KEY = 'kids_tasks_app_v2';
const PENDING_KEY = 'kids_tasks_pending_v2';

const HE_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

const TIME_SLOT_OPTIONS = (() => {
  const slots = [];
  for (let m = 0; m < 24 * 60; m += 30) {
    const h = String(Math.floor(m / 60)).padStart(2, '0');
    const min = String(m % 60).padStart(2, '0');
    slots.push(`${h}:${min}`);
  }
  slots.push('23:59');
  return slots;
})();

const ENCOURAGING_PHRASES_BOY = [
  'כל הכבוד! עבודה מדהימה!',
  'וואו, אלוף אמיתי!',
  'המשך כך, אתה מצליח בגדול!',
  'איזה כיף לראות את ההתמדה שלך!',
  'פשוט מעולה! עוד צעד קטן להצלחה!',
  'גאים בך מאוד!',
  'איזה כוכב על!',
  'עשית את זה כמו גדול!',
  'מדהים! אתה משתפר מיום ליום!',
  'סופרסטאר של הבית!',
  'מושלם! אין עליך!',
  'תמשיך להפתיע אותנו לטובה!',
  'תודה ענקית על העזרה!'
];

const ENCOURAGING_PHRASES_GIRL = [
  'כל הכבוד! עבודה מדהימה!',
  'וואו, אלופה אמיתית!',
  'המשיכי כך, את מצליחה בגדול!',
  'איזה כיף לראות את ההתמדה שלך!',
  'פשוט מעולה! עוד צעד קטן להצלחה!',
  'גאים בך מאוד!',
  'איזו כוכבת על!',
  'עשית את זה כמו גדולה!',
  'מדהים! את משתפרת מיום ליום!',
  'סופרסטארית של הבית!',
  'מושלמת! אין עלייך!',
  'תמשיכי להפתיע אותנו לטובה!',
  'תודה ענקית על העזרה!'
];

let lastSoundFileIdx = -1;
let lastPhraseIdx = -1;
let fallbackAudioCtx = null;
let lastStorageError = null;

function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWeekStartKey(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - d.getDay());
  return getTodayKey(d);
}

function getPeriodKey(frequency, date = new Date()) {
  return frequency === 'weekly' ? `W-${getWeekStartKey(date)}` : `D-${getTodayKey(date)}`;
}

function formatDateTime(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleString('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

function uid(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function renderKidAvatarHtml(kid, className = '', style = '') {
  const hasImage = kid && typeof kid.avatarImage === 'string' && kid.avatarImage.trim() !== '';
  const styleAttr = style ? ` style="${style}"` : '';
  if (hasImage) {
    return `<div class="${className}"${styleAttr}><img src="${escapeHtml(kid.avatarImage)}" alt="${escapeHtml(kid.name || '')}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;" /></div>`;
  }
  return `<div class="${className}"${styleAttr}>${escapeHtml((kid && kid.avatar) || '⭐')}</div>`;
}

function normalizeTimeHHMM(timeStr, fallback = '') {
  if (!timeStr) return fallback;
  if (timeStr instanceof Date && !Number.isNaN(timeStr.getTime())) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jerusalem',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(timeStr);
    const h = parts.find(p => p.type === 'hour')?.value;
    const m = parts.find(p => p.type === 'minute')?.value;
    return (h && m) ? `${h}:${m}` : fallback;
  }
  if (typeof timeStr !== 'string') return fallback;
  const trimmed = timeStr.trim();

  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match) {
    const h = Math.min(23, Math.max(0, Number(match[1])));
    const m = Math.min(59, Math.max(0, Number(match[2])));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Jerusalem',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(d);
      const h = parts.find(p => p.type === 'hour')?.value;
      const m = parts.find(p => p.type === 'minute')?.value;
      return (h && m) ? `${h}:${m}` : fallback;
    }
  }

  return fallback;
}

function parseTimeToMinutes(timeStr) {
  const norm = normalizeTimeHHMM(timeStr, '');
  if (!norm) return null;
  const [h, m] = norm.split(':').map(Number);
  return h * 60 + m;
}

function getTaskTimeStatus(task, now = new Date()) {
  if (!task || !task.hasTimeRange) {
    return { hasRange: false, state: 'anytime', label: '', urgencyMinutes: Infinity, isEndingSoon: false, isExpired: false };
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const startHHMM = normalizeTimeHHMM(task.startTime, '00:00');
  const endHHMM = normalizeTimeHHMM(task.endTime, '23:59');

  if (task.frequency === 'weekly') {
    const startDay = task.startDay !== null && task.startDay !== undefined ? Number(task.startDay) : 0;
    const endDay = task.endDay !== null && task.endDay !== undefined ? Number(task.endDay) : 6;
    const startM = parseTimeToMinutes(startHHMM) ?? 0;
    const endM = parseTimeToMinutes(endHHMM) ?? 1439;
    const sMin = startDay * 1440 + startM;
    const eMin = endDay * 1440 + endM;
    const curMin = now.getDay() * 1440 + nowMinutes;
    const label = `${HE_DAYS[startDay] || ''} ${startHHMM} – ${HE_DAYS[endDay] || ''} ${endHHMM}`;

    if (curMin < sMin) {
      return { hasRange: true, state: 'upcoming', label, urgencyMinutes: eMin - curMin, isEndingSoon: false, isExpired: false };
    }
    if (curMin > eMin) {
      return { hasRange: true, state: 'expired', label, urgencyMinutes: Infinity, isEndingSoon: false, isExpired: true };
    }
    const remaining = eMin - curMin;
    return { hasRange: true, state: 'active', label, urgencyMinutes: remaining, isEndingSoon: remaining <= 180, isExpired: false };
  }

  const sMin = parseTimeToMinutes(startHHMM);
  const eMin = parseTimeToMinutes(endHHMM);
  const label = `${startHHMM} – ${endHHMM}`;
  if (sMin !== null && nowMinutes < sMin) {
    return { hasRange: true, state: 'upcoming', label, urgencyMinutes: (eMin !== null ? eMin : 1439) - nowMinutes, isEndingSoon: false, isExpired: false };
  }
  if (eMin !== null && nowMinutes > eMin) {
    return { hasRange: true, state: 'expired', label, urgencyMinutes: Infinity, isEndingSoon: false, isExpired: true };
  }
  const remaining = (eMin !== null ? eMin : 1439) - nowMinutes;
  return { hasRange: true, state: 'active', label, urgencyMinutes: remaining, isEndingSoon: remaining <= 60, isExpired: false };
}

function getTaskAssignedKidIds(task) {
  if (!task || task.scope !== 'personal') return [];
  if (Array.isArray(task.kidIds) && task.kidIds.length > 0) return task.kidIds;
  if (task.kidId) return [task.kidId];
  return [];
}

function getDefaultState() {
  return {
    settings: {
      pin: '1234',
      sheetUrl: DEFAULT_SHEET_URL,
      soundEnabled: true
    },
    kids: [
      { id: 'kid_1', name: 'נועה', gender: 'girl', avatar: '🦋', avatarImage: '', color: '#ec4899', deleted: false },
      { id: 'kid_2', name: 'אורי', gender: 'boy', avatar: '🦁', avatarImage: '', color: '#3b82f6', deleted: false }
    ],
    tasks: [
      { id: 'task_1', title: 'צחצוח שיניים בוקר וערב', description: 'ללא הגבלת שעה — לצחצח 2 דקות', points: 10, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring', hasTimeRange: false, startDay: null, startTime: '', endDay: null, endTime: '', parentOrder: 0 },
      { id: 'task_2', title: 'הכנת תיק לבית ספר', description: 'טווח יומי פתוח לאורך היום', points: 15, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring', hasTimeRange: true, startDay: null, startTime: '06:00', endDay: null, endTime: '23:59', parentOrder: 1 },
      { id: 'task_3', title: 'סידור החדר', description: 'טווח אחר הצהריים', points: 15, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring', hasTimeRange: true, startDay: null, startTime: '16:00', endDay: null, endTime: '20:00', parentOrder: 2 },
      { id: 'task_4', title: 'פינוי המדיח', description: 'משותפת — כל הקודם זוכה', points: 25, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'first_come', frequency: 'daily', recurrence: 'recurring', hasTimeRange: false, startDay: null, startTime: '', endDay: null, endTime: '', parentOrder: 3 },
      { id: 'task_5', title: 'משימת בונוס חד-פעמית', description: 'ללא טווח — חד-פעמית', points: 20, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'per_child', frequency: 'daily', recurrence: 'one_time', hasTimeRange: false, startDay: null, startTime: '', endDay: null, endTime: '', parentOrder: 4 },
      { id: 'task_6', title: 'עזרה בהכנת סלט שבת', description: 'טווח שבועי פעיל (ראשון–שבת)', points: 30, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'per_child', frequency: 'weekly', recurrence: 'recurring', hasTimeRange: true, startDay: 0, startTime: '06:00', endDay: 6, endTime: '23:59', parentOrder: 5 }
    ],
    rewards: [
      { id: 'rew_1', title: '30 דקות מסך', description: 'זמן מסך נוסף בתיאום עם ההורים', cost: 40, icon: '🎮' },
      { id: 'rew_2', title: 'גלידה / קינוח', description: 'קינוח מפנק לבחירתך', cost: 60, icon: '🍨' },
      { id: 'rew_3', title: 'בחירת הסרט המשפחתי', description: 'מה רואים הערב', cost: 80, icon: '🎬' }
    ],
    redemptions: [],
    logs: []
  };
}

function normalizeState(parsed) {
  if (!parsed.settings) parsed.settings = { pin: '1234', sheetUrl: DEFAULT_SHEET_URL, soundEnabled: true };
  if (!parsed.settings.sheetUrl && DEFAULT_SHEET_URL) parsed.settings.sheetUrl = DEFAULT_SHEET_URL;
  parsed.settings.soundEnabled = true;

  if (!Array.isArray(parsed.kids)) parsed.kids = [];
  parsed.kids = parsed.kids.map(k => ({
    ...k,
    gender: k.gender === 'girl' ? 'girl' : 'boy',
    avatarImage: typeof k.avatarImage === 'string' ? k.avatarImage : '',
    deleted: Boolean(k.deleted)
  }));

  if (!Array.isArray(parsed.tasks)) parsed.tasks = [];
  parsed.tasks = parsed.tasks.map((t, idx) => {
    const scope = t.scope === 'personal' ? 'personal' : 'shared';
    const kidIds = Array.isArray(t.kidIds)
      ? t.kidIds.filter(Boolean)
      : (t.kidId ? [t.kidId] : []);
    const hasTimeRange = Boolean(t.hasTimeRange);
    const parentOrder = (t.parentOrder === null || t.parentOrder === undefined || t.parentOrder === '' || Number.isNaN(Number(t.parentOrder)))
      ? idx
      : Number(t.parentOrder);
    return {
      ...t,
      scope,
      frequency: t.frequency === 'weekly' ? 'weekly' : 'daily',
      recurrence: t.recurrence === 'one_time' ? 'one_time' : 'recurring',
      kidId: kidIds[0] || t.kidId || null,
      kidIds,
      hasTimeRange,
      startDay: (t.startDay === null || t.startDay === undefined || t.startDay === '') ? null : Number(t.startDay),
      endDay: (t.endDay === null || t.endDay === undefined || t.endDay === '') ? null : Number(t.endDay),
      startTime: hasTimeRange ? normalizeTimeHHMM(t.startTime, '00:00') : '',
      endTime: hasTimeRange ? normalizeTimeHHMM(t.endTime, '23:59') : '',
      parentOrder
    };
  });

  if (!Array.isArray(parsed.rewards)) parsed.rewards = [];
  if (!Array.isArray(parsed.redemptions)) parsed.redemptions = [];
  if (!Array.isArray(parsed.logs)) parsed.logs = [];
  parsed.logs = parsed.logs.map(l => ({ ...l, status: l.status || 'approved' }));
  return parsed;
}

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.settings && Array.isArray(parsed.kids) && Array.isArray(parsed.tasks)) {
        const normalized = normalizeState(parsed);
        if (normalized.tasks.length === 0) normalized.tasks = getDefaultState().tasks;
        lastStorageError = null;
        return normalized;
      }
    }
  } catch (e) {
    lastStorageError = { code: 'STATE_READ_ERROR', message: String(e) };
    console.warn('Failed to read localStorage:', e);
  }
  return getDefaultState();
}

function saveLocalState(s) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    lastStorageError = null;
    return true;
  } catch (e) {
    lastStorageError = { code: 'STATE_WRITE_ERROR', message: String(e) };
    console.warn('Failed to save localStorage:', e);
    return false;
  }
}

function loadPendingQueue() {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (raw) {
      const q = JSON.parse(raw);
      if (Array.isArray(q)) {
        lastStorageError = null;
        return q;
      }
    }
  } catch (e) {
    lastStorageError = { code: 'QUEUE_READ_ERROR', message: String(e) };
    console.warn('Failed to read pending queue:', e);
  }
  return [];
}

function savePendingQueue(q) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(q));
    lastStorageError = null;
    return true;
  } catch (e) {
    lastStorageError = { code: 'QUEUE_WRITE_ERROR', message: String(e) };
    console.warn('Failed to save pending queue:', e);
    return false;
  }
}

function getLastStorageError() { return lastStorageError; }
function getPendingCount() { return loadPendingQueue().length; }

function enqueuePendingAction(actionPayload) {
  const q = loadPendingQueue();
  const itemId = actionPayload && actionPayload.item && actionPayload.item.id;
  if (actionPayload.action === 'upsertTask' && itemId) {
    const filtered = q.filter(x => !(x.action === 'upsertTask' && x.item && x.item.id === itemId));
    filtered.push(actionPayload);
    savePendingQueue(filtered);
    return;
  }
  if (actionPayload.action === 'upsertKid' && itemId) {
    const filtered = q.filter(x => !(x.action === 'upsertKid' && x.item && x.item.id === itemId));
    filtered.push(actionPayload);
    savePendingQueue(filtered);
    return;
  }
  if (actionPayload.action === 'reorderTasks') {
    const filtered = q.filter(x => x.action !== 'reorderTasks');
    filtered.push(actionPayload);
    savePendingQueue(filtered);
    return;
  }
  if (actionPayload.action === 'updateLogStatus' && actionPayload.id) {
    const filtered = q.filter(x => !(x.action === 'updateLogStatus' && x.id === actionPayload.id));
    filtered.push(actionPayload);
    savePendingQueue(filtered);
    return;
  }
  const key = itemId ? `${actionPayload.action}:${itemId}` : null;
  if (key && q.some(x => x.item && `${x.action}:${x.item.id}` === key)) return;
  q.push(actionPayload);
  savePendingQueue(q);
}

function removePendingAction(predicate) { savePendingQueue(loadPendingQueue().filter(item => !predicate(item))); }

function mergePendingIntoState(remoteState) {
  const q = loadPendingQueue();
  if (q.length === 0) return { merged: remoteState, hadPending: false };
  let hadPending = false;

  q.forEach(act => {
    if (!act || !act.action) return;
    hadPending = true;

    if (act.action === 'addLog' && act.item && !remoteState.logs.some(l => l.id === act.item.id)) {
      remoteState.logs.unshift(act.item);
    } else if (act.action === 'updateLogStatus' && act.id) {
      const log = remoteState.logs.find(l => l.id === act.id);
      if (log) {
        log.status = act.status;
        log.approvedAt = act.status === 'approved' ? new Date().toISOString() : null;
      }
    } else if (act.action === 'deleteLog' && act.id) {
      remoteState.logs = remoteState.logs.filter(l => l.id !== act.id);
    } else if (act.action === 'addRedemption' && act.item && !remoteState.redemptions.some(r => r.id === act.item.id)) {
      remoteState.redemptions.unshift(act.item);
    } else if (act.action === 'deleteRedemption' && act.id) {
      remoteState.redemptions = remoteState.redemptions.filter(r => r.id !== act.id);
    } else if (act.action === 'upsertKid' && act.item) {
      const idx = remoteState.kids.findIndex(k => k.id === act.item.id);
      if (idx !== -1) remoteState.kids[idx] = { ...remoteState.kids[idx], ...act.item };
      else remoteState.kids.push(act.item);
    } else if (act.action === 'deleteKid' && act.id) {
      const kid = remoteState.kids.find(k => k.id === act.id);
      if (kid) kid.deleted = true;
    } else if (act.action === 'upsertTask' && act.item) {
      const idx = remoteState.tasks.findIndex(t => t.id === act.item.id);
      if (idx !== -1) remoteState.tasks[idx] = { ...remoteState.tasks[idx], ...act.item };
      else remoteState.tasks.push(act.item);
    } else if (act.action === 'reorderTasks' && Array.isArray(act.orders)) {
      const map = {};
      act.orders.forEach(o => { if (o && o.id) map[String(o.id)] = Number(o.parentOrder); });
      remoteState.tasks.forEach(t => {
        if (Object.prototype.hasOwnProperty.call(map, String(t.id))) {
          t.parentOrder = map[String(t.id)];
        }
      });
    } else if (act.action === 'deleteTask' && act.id) {
      remoteState.tasks = remoteState.tasks.filter(t => t.id !== act.id);
    } else if (act.action === 'upsertReward' && act.item) {
      const idx = remoteState.rewards.findIndex(r => r.id === act.item.id);
      if (idx !== -1) remoteState.rewards[idx] = { ...remoteState.rewards[idx], ...act.item };
      else remoteState.rewards.push(act.item);
    } else if (act.action === 'deleteReward' && act.id) {
      remoteState.rewards = remoteState.rewards.filter(r => r.id !== act.id);
    } else if (act.action === 'updateSettings' && act.settings) {
      remoteState.settings = { ...remoteState.settings, ...act.settings };
    }
  });

  return { merged: remoteState, hadPending };
}

function getEffectiveSheetUrl(s) { return (s && s.settings && s.settings.sheetUrl) ? s.settings.sheetUrl : DEFAULT_SHEET_URL; }

async function syncSendAction(s, payload) {
  const url = getEffectiveSheetUrl(s);
  if (!url) return { ok: false, skipped: true };
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    const text = await res.text();
    return text ? JSON.parse(text) : { ok: false };
  } catch (err) { return { ok: false, error: String(err) }; }
}

async function flushPendingQueue(s) {
  const q = loadPendingQueue();
  if (q.length === 0) return { flushed: 0, remaining: 0, conflicts: [] };
  let flushed = 0;
  const remaining = [];
  const conflicts = [];

  for (const act of q) {
    const res = await syncSendAction(s, act);
    if (res && res.ok) {
      flushed++;
    } else if (res && res.conflict) {
      const logId = act && act.item && act.item.id ? act.item.id : null;
      if (s && Array.isArray(s.logs) && logId) {
        s.logs = s.logs.filter(l => l.id !== logId);
        saveLocalState(s);
      }
      conflicts.push({
        action: act.action,
        logId,
        taskId: act.item && act.item.taskId ? act.item.taskId : null,
        taskTitle: act.item && act.item.taskTitle ? act.item.taskTitle : '',
        kidName: act.item && act.item.kidName ? act.item.kidName : '',
        existingBy: res.existingBy || ''
      });
    } else {
      remaining.push(act);
    }
  }

  savePendingQueue(remaining);
  return { flushed, remaining: remaining.length, conflicts };
}

async function syncPushState(s, options = {}) {
  const url = getEffectiveSheetUrl(s);
  if (!url) return { ok: false, skipped: true };
  try {
    const payload = {
      ...s,
      allowFullOverwrite: Boolean(options && options.allowFullOverwrite)
    };
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    const text = await res.text();
    return text ? JSON.parse(text) : { ok: false };
  } catch (err) { return { ok: false, error: String(err) }; }
}

async function syncPullState(s) {
  const url = getEffectiveSheetUrl(s);
  if (!url) return null;
  const res = await fetch(url, { method: 'GET' });
  const text = await res.text();
  if (!text || text.trim() === '{}') return null;
  const remote = normalizeState(JSON.parse(text));
  remote.settings.sheetUrl = url;
  return remote;
}

function getRandomEncouragingPhrase(gender = 'boy') {
  const list = gender === 'girl' ? ENCOURAGING_PHRASES_GIRL : ENCOURAGING_PHRASES_BOY;
  let idx = Math.floor(Math.random() * list.length);
  if (idx === lastPhraseIdx && list.length > 1) idx = (idx + 1) % list.length;
  lastPhraseIdx = idx;
  return list[idx];
}

function playFallbackChime() {
  try {
    if (!fallbackAudioCtx) fallbackAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (fallbackAudioCtx.state === 'suspended') fallbackAudioCtx.resume();
    const now = fallbackAudioCtx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = fallbackAudioCtx.createOscillator();
      const gain = fallbackAudioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.2, now + i * 0.08 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.3);
      osc.connect(gain); gain.connect(fallbackAudioCtx.destination);
      osc.start(now + i * 0.08); osc.stop(now + i * 0.08 + 0.32);
    });
  } catch (e) {}
}

function playRandomCelebrationSound(soundEnabled = true, gender = 'boy') {
  const rawList = gender === 'girl' ? SOUND_FILES_GIRL : SOUND_FILES_BOY;
  const list = rawList.filter(f => !missingSoundFiles.has(f));
  if (!list || list.length === 0) { playFallbackChime(); return; }
  let idx = Math.floor(Math.random() * list.length);
  if (idx === lastSoundFileIdx && list.length > 1) idx = (idx + 1) % list.length;
  lastSoundFileIdx = idx;
  const chosen = list[idx];
  const audio = new Audio(chosen);
  audio.volume = 0.9;
  audio.addEventListener('error', () => { missingSoundFiles.add(chosen); playFallbackChime(); });
  audio.play().catch(() => playFallbackChime());
}

function launchConfetti() {
  const colors = ['#f59e0b', '#ec4899', '#3b82f6', '#22c55e', '#8b5cf6', '#ef4444'];
  for (let i = 0; i < 28; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + 'vw';
    piece.style.background = colors[i % colors.length];
    piece.style.animationDuration = (1.1 + Math.random() * 0.9) + 's';
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 2200);
  }
}