/**
 * Google Apps Script backend for "כוכבי הבית" (Kids Tasks App)
 * גרסה משודרגת: כל קטגוריה נשמרת בלשונית נפרדת (שורה לכל רשומה),
 * כך שלא נתקלים במגבלת 50,000 תווים לתא ב-Google Sheets,
 * והנתונים קריאים ונוחים לצפייה להורים.
 *
 * איך להתקין / לעדכן:
 * 1. פתח גיליון Google Sheets (פרטי לחשבון ההורים בלבד - אל תשתף לעריכה עם הילדים!).
 * 2. בתפריט: Extensions -> Apps Script.
 * 3. מחק את הקוד הקיים והדבק את כל הקוד הזה, ושמור.
 * 4. לחץ Deploy -> Manage deployments -> Edit (או New deployment) -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. לחץ Deploy והעתק את כתובת ה-Web App URL.
 */

const TABS = {
  settings: { name: 'Settings', headers: ['key', 'value'] },
  kids: { name: 'Kids', headers: ['id', 'name', 'gender', 'avatar', 'color'] },
  tasks: { name: 'Tasks', headers: ['id', 'title', 'description', 'points', 'scope', 'kidId', 'sharedMode', 'frequency', 'recurrence'] },
  rewards: { name: 'Rewards', headers: ['id', 'title', 'description', 'cost', 'icon'] },
  redemptions: { name: 'Redemptions', headers: ['id', 'kidId', 'kidName', 'rewardId', 'rewardTitle', 'cost', 'redeemedAt'] },
  logs: { name: 'Logs', headers: ['id', 'kidId', 'kidName', 'taskId', 'taskTitle', 'points', 'periodKey', 'dateKey', 'weekKey', 'completedAt'] }
};

function getOrCreateTab_(ss, tabDef) {
  let sheet = ss.getSheetByName(tabDef.name);
  if (!sheet) {
    sheet = ss.insertSheet(tabDef.name);
    sheet.getRange(1, 1, 1, tabDef.headers.length).setValues([tabDef.headers]);
    sheet.getRange(1, 1, 1, tabDef.headers.length).setFontWeight('bold');
  }
  return sheet;
}

function readRowsAsObjects_(ss, tabDef) {
  const sheet = getOrCreateTab_(ss, tabDef);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, tabDef.headers.length).getValues();
  return values.map(row => {
    const obj = {};
    tabDef.headers.forEach((h, i) => {
      let val = row[i];
      if (val === '') val = null;
      if (h === 'points' || h === 'cost') val = Number(val) || 0;
      if (val instanceof Date) val = val.toISOString();
      obj[h] = val;
    });
    return obj;
  });
}

function writeObjectsToTab_(ss, tabDef, items) {
  const sheet = getOrCreateTab_(ss, tabDef);
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, tabDef.headers.length).clearContent();
  }
  if (!items || items.length === 0) return;
  const rows = items.map(item => tabDef.headers.map(h => (item[h] === undefined || item[h] === null) ? '' : item[h]));
  sheet.getRange(2, 1, rows.length, tabDef.headers.length).setValues(rows);
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const settingsRows = readRowsAsObjects_(ss, TABS.settings);
    const settings = { pin: '1234', sheetUrl: '', soundEnabled: true };
    settingsRows.forEach(r => {
      if (r.key === 'pin' && r.value !== null) settings.pin = String(r.value);
      if (r.key === 'soundEnabled' && r.value !== null) settings.soundEnabled = String(r.value) !== 'false';
      if (r.key === 'sheetUrl' && r.value !== null) settings.sheetUrl = String(r.value);
    });

    const data = {
      settings,
      kids: readRowsAsObjects_(ss, TABS.kids),
      tasks: readRowsAsObjects_(ss, TABS.tasks),
      rewards: readRowsAsObjects_(ss, TABS.rewards),
      redemptions: readRowsAsObjects_(ss, TABS.redemptions),
      logs: readRowsAsObjects_(ss, TABS.logs)
    };

    const isEmpty = data.kids.length === 0 && data.tasks.length === 0 && data.logs.length === 0;
    return ContentService
      .createTextOutput(isEmpty ? '{}' : JSON.stringify(data))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!rawBody) throw new Error('Empty payload');
    const data = JSON.parse(rawBody);
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    const settingsItems = [
      { key: 'pin', value: (data.settings && data.settings.pin) ? String(data.settings.pin) : '1234' },
      { key: 'soundEnabled', value: (data.settings && data.settings.soundEnabled === false) ? 'false' : 'true' },
      { key: 'updatedAt', value: new Date().toISOString() }
    ];

    writeObjectsToTab_(ss, TABS.settings, settingsItems);
    writeObjectsToTab_(ss, TABS.kids, data.kids || []);
    writeObjectsToTab_(ss, TABS.tasks, data.tasks || []);
    writeObjectsToTab_(ss, TABS.rewards, data.rewards || []);
    writeObjectsToTab_(ss, TABS.redemptions, data.redemptions || []);
    writeObjectsToTab_(ss, TABS.logs, data.logs || []);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, updatedAt: new Date().toISOString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
