# כוכבי הבית (Kids-Tasks)

מערכת ניהול משימות, נקודות וחנות פרסים משפחתית בעברית (RTL), הבנויה כאפליקציית ווב סטטית (HTML/CSS/JS) עם סנכרון דו-כיווני מול **Google Sheets** באמצעות **Google Apps Script**.

> **זכויות יוצרים:** כל הזכויות שמורות ליוצר המערכת בלבד. אין להעתיק, להפיץ, לשנות או לפרסם את הקוד או התיעוד ללא אישור מפורש מראש. (הערה לקוד פתוח עתידי: לפני פתיחה לקהילה או צירוף תורמים יש לנקות מזהים/כתובות אישיות ולהגדיר רישיון מתאים.)

---

## ארכיטקטורה ורכיבים פנימיים

- **`index.html` — ממשק הילדים:**
  - בחירת פרופיל ילד והצגת יתרת נקודות מחושבת.
  - הצגת משימות לפי שיוך (`shared` / `personal`), תדירות (`daily` / `weekly`), מחזוריות (`recurring` / `one_time`) וחלונות זמן.
  - סימון ביצוע משימות, מימוש פרסים בחנות, משוב קולי/חזותי מותאם מגדר (`boy` / `girl`) וחיווי מצב לא מקוון.
- **`parent.html` — ממשק ההורים:**
  - מסך כניסה מוגן קוד PIN בצד הלקוח.
  - לשוניות ניהול: אישורים ממתינים, ילדים (אימוג'י או תמונה סטטית מכווצת), משימות (כולל `parentOrder` לסידור תצוגה), חנות פרסים (כולל הצגת תיאור קצר וביטול מימושים), היסטוריה ולוג, והגדרות/גיבוי.
- **`shared.js` — שכבה משותפת:**
  - הגדרות ברירת מחדל (`DEFAULT_SHEET_URL`, מפתחות `localStorage`, ימי שבוע ואפשרויות שעות).
  - נרמול זמנים (`normalizeTimeHHMM`) לאזור הזמן `Asia/Jerusalem`.
  - חישוב מפתחות תקופה (`getPeriodKey`): `D-YYYY-MM-DD` למשימות יומיות ו-`W-YYYY-MM-DD` (תחילת שבוע ב-`getDay()`) למשימות שבועיות.
  - רינדור אווטאר (`renderKidAvatarHtml`) עם עדיפות ל-`avatarImage` וחזרה לאייקון (`avatar`).
  - ניהול תור פעולות מקומי וצלילי עידוד עם נפילה לגיבוי Web Audio.
- **`sounds/` — משאבי שמע:**
  - קבצי MP3 לעידוד לפי מגדר (`boy_win1.mp3`–`boy_win30.mp3`, `girl_win1.mp3`–`girl_win30.mp3`) וגיבוי אוטומטי אם קובץ חסר.
- **סקריפט שרת (`Code.gs` / v2.4) — Google Apps Script:**
  - ניהול 6 לשוניות ב-Google Sheets ואכיפת יישור כותרות אוטומטי (`ensureHeaderAlignment_`).
  - נעילת כתיבות במקביל באמצעות `LockService.getScriptLock()`.

---

## מבנה הנתונים ב-Google Sheets

| לשונית | עמודות | הערות פנימיות |
| :--- | :--- | :--- |
| `Settings` | `key`, `value` | שמירת `pin`, `soundEnabled`, `sheetUrl` ו-`updatedAt`. |
| `Kids` | `id`, `name`, `gender`, `avatar`, `avatarImage`, `color`, `deleted` | מחיקה רכה (`deleted`); `avatarImage` נשמר כ-Base64 (מוגבל בשרת ל-`MAX_AVATAR_IMAGE_CHARS`). |
| `Tasks` | `id`, `title`, `description`, `points`, `scope`, `kidId`, `kidIds`, `sharedMode`, `frequency`, `recurrence`, `hasTimeRange`, `startDay`, `startTime`, `endDay`, `endTime`, `parentOrder` | `kidIds` נשמר כ-JSON string; `sharedMode` תומך ב-`per_child` ו-`first_come`. |
| `Rewards` | `id`, `title`, `description`, `cost`, `icon` | קטלוג הפרסים לחנות. |
| `Redemptions` | `id`, `kidId`, `kidName`, `rewardId`, `rewardTitle`, `cost`, `redeemedAt` | תיעוד מימושים לביטול/קיזוז יתרה. |
| `Logs` | `id`, `kidId`, `kidName`, `taskId`, `taskTitle`, `points`, `periodKey`, `dateKey`, `weekKey`, `completedAt`, `status`, `approvedAt` | סטטוסים: `pending`, `approved`, `rejected`. |

---

## התנהגות הסנכרון והקונפליקטים

1. **כתיבה אופטימית ותור מקומי (`enqueuePendingAction`):**
   - כל פעולה של הורה או ילד מעדכנת קודם את המצב המקומי ושומרת את הפעולה בתור (`PENDING_KEY`).
   - אם אין חיבור או שהשליחה נכשלת, הפעולה נשארת בתור ומסומנת במונה הפעולות הממתינות.
2. **ריקון תור ומשיכה (`flushPendingQueue` / `pullCloud`):**
   - בעליית חיבור (`online`), רענון יזום או פתיחת ממשק ההורים המערכת מנסה לרוקן את התור לפני משיכת מצב עדכני מהגיליון.
   - במיזוג (`mergePendingIntoState`) פעולות שטרם אושרו בשרת מוחלות מעל הנתונים המרוחקים כדי לא לאבד עדכונים אחרונים.
3. **סנכרון מלא (`pushCloud` / `doPost` ללא `action`):**
   - משמש לגיבוי/שחזור או דחיפה יזומה של כל הלשוניות (`Settings`, `Kids`, `Tasks`, `Rewards`, `Redemptions`, `Logs`).
4. **מניעת כפילויות ב-`first_come`:**
   - ב-`addLog` השרת בודק תחת נעילה אם קיימת רשומה פעילה (`status !== 'rejected'`) לאותו `taskId` ו-`periodKey`. במקרה של תפיסה קודמת מוחזרת שגיאת קונפליקט (`conflict: true`).
5. **חישוב יתרת נקודות:**
   - היתרה מחושבת בצד הלקוח מההפרש בין רשומות `Logs` בסטטוס `approved` לבין `Redemptions` (עם חסם תחתון של `0`).
6. **נרמול `Kids` ו-`Tasks` בשרת:**
   - `upsertRowById_` ממזג שדות קיימים עם ערכים שהתקבלו כדי למנוע דריסת עמודות שלא נשלחו.
   - `normalizeKidItem_` מונע זליגת קוד צבע (`#...`) ל-`avatarImage` ואוכף מגבלת גודל לפני כתיבה.

---

## נקודות תפעול וסיכונים ידועים

- **אבטחת PIN:** האימות מתבצע בצד הלקוח; הגישה לנתונים בפועל נשלטת לפי הרשאות ה-Web App והגיליון.
- **נפח תמונות ב-Sheets:** שמירת תמונות Base64 בתאים מגדילה את גודל הגיליון; יש להקפיד על כיווץ בצד הלקוח ועל מגבלת `MAX_AVATAR_IMAGE_CHARS`.
- **שחזור/איפוס מלא:** פעולות דחיפה מלאה מחליפות תוכן לשוניות קיימות — מומלץ לייצא גיבוי JSON לפני שינויים מבניים.
