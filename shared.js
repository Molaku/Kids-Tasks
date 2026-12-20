/**
 * קובץ הגדרות וקוד משותף בין ממשק הילדים (index.html) לממשק ההורים (parent.html)
 */

// 1. הדבק כאן את כתובת ה-Web App של Google Apps Script (מתוך Code.gs)
const DEFAULT_SHEET_URL = 'https://script.google.com/macros/s/AKfycbzXW2Dv9ksuKohsgUCCxZBjEtDF0SDVCvouLV9JbK5Xl1mMrpQev-TmqCb5ZkcKIsCs6w/exec';

// 2. רשימות קבצי הצליל / ההקלטות בתיקיית sounds/ לפי מין (בן / בת)
const SOUND_FILES_BOY = [
  'sounds/boy_win1.mp3',
  'sounds/boy_win2.mp3',
  'sounds/boy_win3.mp3',
  'sounds/boy_win4.mp3',
  'sounds/boy_win5.mp3',
  'sounds/boy_win6.mp3',
  'sounds/boy_win7.mp3',
  'sounds/boy_win8.mp3',
  'sounds/boy_win9.mp3',
  'sounds/boy_win10.mp3',
  'sounds/boy_win11.mp3',
  'sounds/boy_win12.mp3',
  'sounds/boy_win13.mp3',
  'sounds/boy_win14.mp3',
  'sounds/boy_win15.mp3',
  'sounds/boy_win16.mp3',
  'sounds/boy_win17.mp3',
  'sounds/boy_win18.mp3',
  'sounds/boy_win19.mp3',
  'sounds/boy_win20.mp3',
  'sounds/boy_win21.mp3',
  'sounds/boy_win22.mp3',
  'sounds/boy_win23.mp3',
  'sounds/boy_win24.mp3',
  'sounds/boy_win25.mp3',
  'sounds/boy_win26.mp3',
  'sounds/boy_win27.mp3',
  'sounds/boy_win28.mp3',
  'sounds/boy_win29.mp3',
  'sounds/boy_win30.mp3'
];

const SOUND_FILES_GIRL = [
  'sounds/girl_win1.mp3',
  'sounds/girl_win2.mp3',
  'sounds/girl_win3.mp3',
  'sounds/girl_win4.mp3',
  'sounds/girl_win5.mp3',
  'sounds/girl_win6.mp3',
  'sounds/girl_win7.mp3',
  'sounds/girl_win8.mp3',
  'sounds/girl_win9.mp3',
  'sounds/girl_win10.mp3',
  'sounds/girl_win11.mp3',
  'sounds/girl_win12.mp3',
  'sounds/girl_win13.mp3',
  'sounds/girl_win14.mp3',
  'sounds/girl_win15.mp3',
  'sounds/girl_win16.mp3',
  'sounds/girl_win17.mp3',
  'sounds/girl_win18.mp3',
  'sounds/girl_win19.mp3',
  'sounds/girl_win20.mp3',
  'sounds/girl_win21.mp3',
  'sounds/girl_win22.mp3',
  'sounds/girl_win23.mp3',
  'sounds/girl_win24.mp3',
  'sounds/girl_win25.mp3',
  'sounds/girl_win26.mp3',
  'sounds/girl_win27.mp3',
  'sounds/girl_win28.mp3',
  'sounds/girl_win29.mp3',
  'sounds/girl_win30.mp3'
];

const STORAGE_KEY = 'kids_tasks_app_v1';
const PENDING_KEY = 'kids_tasks_pending_v1';

// 3. משפטי עידוד נפרדים לבנים ולבנות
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

function getDefaultState() {
  return {
    settings: {
      pin: '1234',
      sheetUrl: DEFAULT_SHEET_URL,
      soundEnabled: true
    },
    kids: [
      { id: 'kid_1', name: 'נועה', gender: 'girl', avatar: '🦄', color: '#ec4899' },
      { id: 'kid_2', name: 'אורי', gender: 'boy', avatar: '🦁', color: '#3b82f6' }
    ],
    tasks: [
      { id: 'task_1', title: 'צחצוח שיניים בוקר וערב', description: 'לצחצח טוב לפחות 2 דקות', points: 10, scope: 'shared', kidId: null, sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring' },
      { id: 'task_2', title: 'סידור החדר', description: 'להרים משחקים ולסדר את המיטה', points: 15, scope: 'shared', kidId: null, sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring' },
      { id: 'task_3', title: 'פינוי המדיח', description: 'הראשון שמפנה מקבל את כל הנקודות!', points: 25, scope: 'shared', kidId: null, sharedMode: 'first_come', frequency: 'daily', recurrence: 'recurring' },
      { id: 'task_4', title: 'עזרה בהכנת סלט שבת', description: 'לעזור לחתוך ירקות ולערוך שולחן', points: 30, scope: 'shared', kidId: null, sharedMode: 'per_child', frequency: 'weekly', recurrence: 'recurring' },
      { id: 'task_5', title: 'להציע את המיטה בבוקר', description: 'ליישר שמיכה וכרית אחרי שקמים', points: 10, scope: 'shared', kidId: null, sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring' },
      { id: 'task_6', title: 'לסדר נעליים בכניסה', description: 'לשים את הנעליים במדף או בארון', points: 5, scope: 'shared', kidId: null, sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring' },
      { id: 'task_7', title: 'להכין שיעורי בית', description: 'לסיים את כל המשימות לבית הספר', points: 20, scope: 'shared', kidId: null, sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring' },
      { id: 'task_8', title: 'לקרוא ספר 15 דקות', description: 'קריאה שקטה לפני השינה', points: 15, scope: 'shared', kidId: null, sharedMode: 'per_child', frequency: 'daily', recurrence: 'recurring' },
      { id: 'task_9', title: 'להוציא את הפח', description: 'הראשון שמוציא את שקית הזבל זוכה', points: 20, scope: 'shared', kidId: null, sharedMode: 'first_come', frequency: 'daily', recurrence: 'recurring' },
      { id: 'task_10', title: 'לערוך שולחן לארוחת ערב', description: 'צלחות, כוסות, סכו״ם ומפיות', points: 15, scope: 'shared', kidId: null, sharedMode: 'first_come', frequency: 'daily', recurrence: 'recurring' }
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
  parsed.kids = parsed.kids.map(k => ({ ...k, gender: k.gender === 'girl' ? 'girl' : 'boy' }));
  if (!Array.isArray(parsed.tasks)) parsed.tasks = [];
  if (!Array.isArray(parsed.rewards)) parsed.rewards = [];
  if (!Array.isArray(parsed.redemptions)) parsed.redemptions = [];
  if (!Array.isArray(parsed.logs)) parsed.logs = [];
  return parsed;
}

// localStorage משמש כ-Cache מהיר וגיבוי במצב Offline עד שהנתונים נמשכים מ-Google Sheets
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

// ---------- OFFLINE PENDING QUEUE (LOGS & REDEMPTIONS) ----------
function loadPendingQueue() {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        logs: Array.isArray(p.logs) ? p.logs : [],
        redemptions: Array.isArray(p.redemptions) ? p.redemptions : []
      };
    }
  } catch (e) {
    console.warn('Failed to read pending queue:', e);
  }
  return { logs: [], redemptions: [] };
}

function savePendingQueue(q) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(q));
}

function queuePendingLog(logItem) {
  const q = loadPendingQueue();
  if (!q.logs.some(l => l.id === logItem.id)) {
    q.logs.unshift(logItem);
    savePendingQueue(q);
  }
}

function queuePendingRedemption(redItem) {
  const q = loadPendingQueue();
  if (!q.redemptions.some(r => r.id === redItem.id)) {
    q.redemptions.unshift(redItem);
    savePendingQueue(q);
  }
}

function clearPendingQueue() {
  localStorage.removeItem(PENDING_KEY);
}

function mergePendingIntoState(remoteState) {
  const q = loadPendingQueue();
  let hadPending = false;

  const logIds = new Set((remoteState.logs || []).map(l => l.id));
  q.logs.forEach(item => {
    if (!logIds.has(item.id)) {
      remoteState.logs.unshift(item);
      logIds.add(item.id);
      hadPending = true;
    }
  });

  const redIds = new Set((remoteState.redemptions || []).map(r => r.id));
  q.redemptions.forEach(item => {
    if (!redIds.has(item.id)) {
      remoteState.redemptions.unshift(item);
      redIds.add(item.id);
      hadPending = true;
    }
  });

  return { merged: remoteState, hadPending };
}

function getEffectiveSheetUrl(s) {
  return (s && s.settings && s.settings.sheetUrl) ? s.settings.sheetUrl : DEFAULT_SHEET_URL;
}

async function syncPushState(s) {
  const url = getEffectiveSheetUrl(s);
  if (!url) return { ok: false, skipped: true };
  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(s)
  });
  return { ok: true };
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
  const list = gender === 'girl' ? SOUND_FILES_GIRL : SOUND_FILES_BOY;
  if (!list || list.length === 0) {
    playFallbackChime();
    return;
  }
  let idx = Math.floor(Math.random() * list.length);
  if (idx === lastSoundFileIdx && list.length > 1) {
    idx = (idx + 1) % list.length;
  }
  lastSoundFileIdx = idx;

  const audio = new Audio(list[idx]);
  audio.volume = 0.9;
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
