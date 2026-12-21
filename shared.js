/**
 * קובץ הגדרות וקוד משותף בין ממשק הילדים (index2.html) לממשק ההורים (parent2.html)
 * גרסה 2: כולל אישור הורה, טווחי זמן למשימות, בחירת כמה ילדים למשימה אישית,
 * סנכרון מבוסס פעולות (S1), תור Offline משופר (B1, B3) והתמודדות עם קבצי שמע חסרים (S4).
 */

const DEFAULT_SHEET_URL = 'https://script.google.com/macros/s/AKfycbzXW2Dv9ksuKohsgUCCxZBjEtDF0SDVCvouLV9JbK5Xl1mMrpQev-TmqCb5ZkcKIsCs6w/exec';

// ניתן להגדיר את מספר הקבצים שהועלו בפועל לתיקיית sounds/ כדי למנוע שגיאות 404 (S4)
const SOUND_COUNT_BOY = 30;
const SOUND_COUNT_GIRL = 30;
const SOUND_FILES_BOY = Array.from({ length: SOUND_COUNT_BOY }, (_, i) => `sounds/boy_win${i + 1}.mp3`);
const SOUND_FILES_GIRL = Array.from({ length: SOUND_COUNT_GIRL }, (_, i) => `sounds/girl_win${i + 1}.mp3`);
const missingSoundFiles = new Set();

const STORAGE_KEY = 'kids_tasks_app_v2';
const PENDING_KEY = 'kids_tasks_pending_v2';

const HE_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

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

function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getWeekStartKey(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - d.getDay()); // Sunday in Israel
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
    minute: '2-digit'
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

// ---------- TIME RANGE HELPERS ----------
function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string' || !timeStr.includes(':')) return null;
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function getTaskTimeStatus(task, now = new Date()) {
  if (!task || !task.hasTimeRange) {
    return { hasRange: false, state: 'anytime', label: '', urgencyMinutes: Infinity, isEndingSoon: false, isExpired: false };
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  if (task.frequency === 'weekly') {
    const startDay = task.startDay !== null && task.startDay !== undefined ? Number(task.startDay) : 0;
    const endDay = task.endDay !== null && task.endDay !== undefined ? Number(task.endDay) : 6;
    const startM = parseTimeToMinutes(task.startTime);
    const endM = parseTimeToMinutes(task.endTime);
    const sMin = startM !== null ? startDay * 1440 + startM : startDay * 1440;
    const eMin = endM !== null ? endDay * 1440 + endM : endDay * 1440 + 1439;
    const curMin = now.getDay() * 1440 + nowMinutes;
    const label = `${HE_DAYS[startDay] || ''} ${task.startTime || '00:00'} – ${HE_DAYS[endDay] || ''} ${task.endTime || '23:59'}`;

    if (curMin < sMin) {
      return { hasRange: true, state: 'upcoming', label, urgencyMinutes: eMin - curMin, isEndingSoon: false, isExpired: false };
    }
    if (curMin > eMin) {
      return { hasRange: true, state: 'expired', label, urgencyMinutes: Infinity, isEndingSoon: false, isExpired: true };
    }
    const remaining = eMin - curMin;
    return { hasRange: true, state: 'active', label, urgencyMinutes: remaining, isEndingSoon: remaining <= 180, isExpired: false };
  }

  // Daily
  const sMin = parseTimeToMinutes(task.startTime);
  const eMin = parseTimeToMinutes(task.endTime);
  const label = `${task.startTime || '00:00'} – ${task.endTime || '23:59'}`;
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
      { id: 'kid_1', name: 'נועה', gender: 'girl', avatar: '🦄', color: '#ec4899', deleted: false },
      { id: 'kid_2', name: 'אורי', gender: 'boy', avatar: '🦁', color: '#3b82f6', deleted: false }
    ],
    tasks: [
      { id: 'task_1', title: 'צחצוח שיניים בוקר וערב', description: 'לצחצח טוב לפחות 2 דקות', points: 10, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring', hasTimeRange: false, startDay: null, startTime: '', endDay: null, endTime: '' },
      { id: 'task_2', title: 'סידור החדר', description: 'להרים משחקים ולסדר את המיטה', points: 15, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring', hasTimeRange: true, startDay: null, startTime: '16:00', endDay: null, endTime: '20:00' },
      { id: 'task_3', title: 'פינוי המדיח', description: 'הראשון שמפנה מקבל את כל הנקודות!', points: 25, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'first_come', frequency: 'daily', recurrence: 'recurring', hasTimeRange: false, startDay: null, startTime: '', endDay: null, endTime: '' },
      { id: 'task_4', title: 'עזרה בהכנת סלט שבת', description: 'לעזור לחתוך ירקות ולערוך שולחן', points: 30, scope: 'shared', kidId: null, kidIds: [], sharedMode: 'per_child', frequency: 'weekly', recurrence: 'recurring', hasTimeRange: true, startDay: 5, startTime: '12:00', endDay: 5, endTime: '17:00' }
    ],
    rewards: [
      { id: 'rew_1', title: '30 דקות מסך', description: 'זמן מסך נוסף בתיאום עם ההורים', cost: 40, icon: '🎮' },
      { id: 'rew_2', title: 'גלידה / קינוח', description: 'קינוח מפנק לבחירתך', cost: 60, icon: '🍦' },
      { id: 'rew_3', title: 'בחירת הסרט המשפחתי', description: 'מה רואים הערב', cost: 80, icon: '🎬' }
    ],
    redemptions: [],
    logs: []
  };
}

function normalizeState(parsed) {
  if (!parsed.settings) parsed.settings = { pin: '1234', sheetUrl: DEFAULT_SHEET_URL, soundEnabled: true };
  if (!parsed.settings.sheetUrl && DEFAULT_SHEET_URL) parsed.settings.sheetUrl = DEFAULT_SHEET_URL;
  if (typeof parsed.settings.soundEnabled !== 'boolean') parsed.settings.soundEnabled = true;

  if (!Array.isArray(parsed.kids)) parsed.kids = [];
  parsed.kids = parsed.kids.map(k => ({
    ...k,
    gender: k.gender === 'girl' ? 'girl' : 'boy',
    deleted: Boolean(k.deleted)
  }));

  if (!Array.isArray(parsed.tasks)) parsed.tasks = [];
  parsed.tasks = parsed.tasks.map(t => {
    const kidIds = Array.isArray(t.kidIds)
      ? t.kidIds.filter(Boolean)
      : (t.kidId ? [t.kidId] : []);
    return {
      ...t,
      kidId: kidIds[0] || t.kidId || null,
      kidIds,
      hasTimeRange: Boolean(t.hasTimeRange),
      startDay: (t.startDay === null || t.startDay === undefined || t.startDay === '') ? null : Number(t.startDay),
      endDay: (t.endDay === null || t.endDay === undefined || t.endDay === '') ? null : Number(t.endDay),
      startTime: t.startTime || '',
      endTime: t.endTime || ''
    };
  });

  if (!Array.isArray(parsed.rewards)) parsed.rewards = [];
  if (!Array.isArray(parsed.redemptions)) parsed.redemptions = [];
  if (!Array.isArray(parsed.logs)) parsed.logs = [];
  parsed.logs = parsed.logs.map(l => ({
    ...l,
    status: l.status || 'approved'
  }));
  return parsed;
}

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.settings && Array.isArray(parsed.kids) && Array.isArray(parsed.tasks)) {
        return normalizeState(parsed);
      }
    }
  } catch (e) {
    console.warn('Failed to read localStorage:', e);
  }
  return getDefaultState();
}

function saveLocalState(s) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}

// ---------- OFFLINE PENDING QUEUE (ACTION-BASED) ----------
function loadPendingQueue() {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (raw) {
      const q = JSON.parse(raw);
      if (Array.isArray(q)) return q;
    }
  } catch (e) {
    console.warn('Failed to read pending queue:', e);
  }
  return [];
}

function savePendingQueue(q) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(q));
}

function getPendingCount() {
  return loadPendingQueue().length;
}

function enqueuePendingAction(actionPayload) {
  const q = loadPendingQueue();
  const key = actionPayload.item && actionPayload.item.id ? `${actionPayload.action}:${actionPayload.item.id}` : null;
  if (key && q.some(x => x.item && `${x.action}:${x.item.id}` === key)) return;
  q.push(actionPayload);
  savePendingQueue(q);
}

function removePendingAction(predicate) {
  const q = loadPendingQueue().filter(item => !predicate(item));
  savePendingQueue(q);
}

function clearPendingQueue() {
  localStorage.removeItem(PENDING_KEY);
}

function mergePendingIntoState(remoteState) {
  const q = loadPendingQueue();
  if (q.length === 0) return { merged: remoteState, hadPending: false };

  let hadPending = false;
  q.forEach(act => {
    if (act.action === 'addLog' && act.item) {
      const logItem = act.item;
      const alreadyExists = remoteState.logs.some(l => l.id === logItem.id);
      if (alreadyExists) return;
      if (act.isFirstCome) {
        const conflict = remoteState.logs.some(l =>
          l.taskId === logItem.taskId &&
          l.periodKey === logItem.periodKey &&
          l.status !== 'rejected'
        );
        if (conflict) return;
      }
      remoteState.logs.unshift(logItem);
      hadPending = true;
    } else if (act.action === 'addRedemption' && act.item) {
      if (!remoteState.redemptions.some(r => r.id === act.item.id)) {
        remoteState.redemptions.unshift(act.item);
        hadPending = true;
      }
    }
  });

  return { merged: remoteState, hadPending };
}

function getEffectiveSheetUrl(s) {
  return (s && s.settings && s.settings.sheetUrl) ? s.settings.sheetUrl : DEFAULT_SHEET_URL;
}

async function syncSendAction(s, payload) {
  const url = getEffectiveSheetUrl(s);
  if (!url) return { ok: false, skipped: true };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const text = await res.text();
    return text ? JSON.parse(text) : { ok: false };
  } catch (err) {
    console.warn('Action sync failed:', err);
    return { ok: false, error: String(err) };
  }
}

async function flushPendingQueue(s) {
  const q = loadPendingQueue();
  if (q.length === 0) return { flushed: 0, remaining: 0 };
  let flushed = 0;
  const remaining = [];
  for (const act of q) {
    const res = await syncSendAction(s, act);
    if (res && (res.ok || res.conflict)) {
      flushed++;
    } else {
      remaining.push(act);
    }
  }
  savePendingQueue(remaining);
  return { flushed, remaining: remaining.length };
}

async function syncPushState(s) {
  const url = getEffectiveSheetUrl(s);
  if (!url) return { ok: false, skipped: true };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(s)
    });
    const text = await res.text();
    return text ? JSON.parse(text) : { ok: false };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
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
    if (!fallbackAudioCtx) {
      fallbackAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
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
      osc.connect(gain);
      gain.connect(fallbackAudioCtx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.32);
    });
  } catch (e) {
    console.warn('Fallback chime failed:', e);
  }
}

function playRandomCelebrationSound(soundEnabled, gender = 'boy') {
  if (!soundEnabled) return;
  const rawList = gender === 'girl' ? SOUND_FILES_GIRL : SOUND_FILES_BOY;
  const list = rawList.filter(f => !missingSoundFiles.has(f));
  if (!list || list.length === 0) {
    playFallbackChime();
    return;
  }
  let idx = Math.floor(Math.random() * list.length);
  if (idx === lastSoundFileIdx && list.length > 1) idx = (idx + 1) % list.length;
  lastSoundFileIdx = idx;

  const chosen = list[idx];
  const audio = new Audio(chosen);
  audio.volume = 0.9;
  audio.addEventListener('error', () => {
    missingSoundFiles.add(chosen);
    playFallbackChime();
  });
  audio.play().catch(() => {
    playFallbackChime();
  });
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