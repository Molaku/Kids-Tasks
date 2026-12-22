/**
 * Google Apps Script backend for "כוכבי הבית" (Kids Tasks App) - v2.4
 */

const TABS = {
  settings: { name: 'Settings', headers: ['key', 'value'] },
  kids: { name: 'Kids', headers: ['id', 'name', 'gender', 'avatar', 'avatarImage', 'color', 'deleted'] },
  tasks: { name: 'Tasks', headers: ['id', 'title', 'description', 'points', 'scope', 'kidId', 'kidIds', 'sharedMode', 'frequency', 'recurrence', 'hasTimeRange', 'startDay', 'startTime', 'endDay', 'endTime', 'parentOrder'] },
  rewards: { name: 'Rewards', headers: ['id', 'title', 'description', 'cost', 'icon'] },
  redemptions: { name: 'Redemptions', headers: ['id', 'kidId', 'kidName', 'rewardId', 'rewardTitle', 'cost', 'redeemedAt'] },
  logs: { name: 'Logs', headers: ['id', 'kidId', 'kidName', 'taskId', 'taskTitle', 'points', 'periodKey', 'dateKey', 'weekKey', 'completedAt', 'status', 'approvedAt'] }
};

// מגבלת תווים ל-avatarImage כדי להגן על מגבלת תא ב-Sheets (~600KB בייטים משוערים)
const MAX_AVATAR_IMAGE_CHARS = 600 * 1024;

function ensureHeaderAlignment_(sheet, headers) {
  const currentCols = Math.max(sheet.getLastColumn(), headers.length);
  const currentHeaders = sheet.getRange(1, 1, 1, currentCols).getValues()[0].map(h => String(h || '').trim());
  const matches = headers.every((h, idx) => currentHeaders[idx] === h);
  if (!matches) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
}

function getOrCreateTab_(ss, tabDef) {
  let sheet = ss.getSheetByName(tabDef.name);
  if (!sheet) {
    sheet = ss.insertSheet(tabDef.name);
    sheet.getRange(1, 1, 1, tabDef.headers.length).setValues([tabDef.headers]);
    sheet.getRange(1, 1, 1, tabDef.headers.length).setFontWeight('bold');
  } else {
    ensureHeaderAlignment_(sheet, tabDef.headers);
  }
  return sheet;
}

function formatSheetTimeToHHMM_(val, timeZone) {
  const tz = timeZone || Session.getScriptTimeZone() || 'Asia/Jerusalem';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, tz, 'HH:mm');
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    const hm = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (hm) {
      return hm[1].padStart(2, '0') + ':' + hm[2];
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) {
        return Utilities.formatDate(d, tz, 'HH:mm');
      }
    }
    return trimmed;
  }
  return val;
}

function normalizeKidItem_(item, existing) {
  const base = Object.assign({}, existing || {}, item || {});
  let avatarImage = typeof base.avatarImage === 'string' ? base.avatarImage.trim() : '';
  let color = typeof base.color === 'string' ? base.color.trim() : '';

  if (/^#[0-9a-fA-F]{3,8}$/.test(avatarImage)) {
    if (!color) color = avatarImage;
    avatarImage = '';
  }

  if (avatarImage.length > MAX_AVATAR_IMAGE_CHARS) {
    throw new Error('avatarImage exceeds maximum allowed size');
  }

  base.avatarImage = avatarImage || null;
  base.color = color || null;
  base.deleted = String(base.deleted) === 'true' || base.deleted === true;
  return base;
}

function readRowsAsObjects_(ss, tabDef) {
  const sheet = getOrCreateTab_(ss, tabDef);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const timeZone = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'Asia/Jerusalem';
  const lastCol = Math.max(sheet.getLastColumn(), tabDef.headers.length);
  const sheetHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h || '').trim());
  const values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  return values.map((row, rowIdx) => {
    const obj = {};
    tabDef.headers.forEach(h => {
      const colIdx = sheetHeaders.indexOf(h);
      let val = colIdx !== -1 ? row[colIdx] : null;
      if (val === '' || val === undefined) val = null;
      if (h === 'points' || h === 'cost') val = Number(val) || 0;
      if (h === 'parentOrder') val = (val === null || val === '') ? rowIdx : Number(val);
      if (h === 'hasTimeRange' || h === 'deleted') val = String(val) === 'true' || val === true;
      if (h === 'startDay' || h === 'endDay') val = (val === null || val === '') ? null : Number(val);
      if (h === 'startTime' || h === 'endTime') {
        val = val === null ? null : formatSheetTimeToHHMM_(val, timeZone);
      }
      if (h === 'kidIds') {
        if (typeof val === 'string' && val.trim() !== '') {
          try {
            val = JSON.parse(val);
          } catch (e) {
            val = val.split(',').map(s => s.trim()).filter(Boolean);
          }
        } else if (!Array.isArray(val)) {
          val = null;
        }
      }
      if (val instanceof Date) val = val.toISOString();
      obj[h] = val;
    });
    if (tabDef.name === 'Logs' && !obj.status) obj.status = 'approved';
    if (tabDef.name === 'Kids') {
      const normalized = normalizeKidItem_(obj, null);
      Object.assign(obj, normalized);
    }
    return obj;
  });
}

function serializeCell_(h, val) {
  if (val === undefined || val === null) return '';
  if (h === 'kidIds' && Array.isArray(val)) return JSON.stringify(val);
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return val;
}

function writeObjectsToTab_(ss, tabDef, items) {
  const sheet = getOrCreateTab_(ss, tabDef);
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, tabDef.headers.length).clearContent();
  }
  if (!items || items.length === 0) return;
  const rows = items.map(item => {
    const prepared = tabDef.name === 'Kids' ? normalizeKidItem_(item, null) : item;
    return tabDef.headers.map(h => serializeCell_(h, prepared[h]));
  });
  sheet.getRange(2, 1, rows.length, tabDef.headers.length).setValues(rows);
}

function upsertRowById_(ss, tabDef, item, idField = 'id') {
  const sheet = getOrCreateTab_(ss, tabDef);
  const lastRow = sheet.getLastRow();
  const existingRows = readRowsAsObjects_(ss, tabDef);
  const existingIdx = existingRows.findIndex(r => String(r[idField]) === String(item[idField]));
  const existingItem = existingIdx !== -1 ? existingRows[existingIdx] : null;

  const merged = existingItem ? Object.assign({}, existingItem) : {};
  tabDef.headers.forEach(h => {
    if (Object.prototype.hasOwnProperty.call(item, h) && item[h] !== undefined) {
      merged[h] = item[h];
    }
  });

  const finalItem = tabDef.name === 'Kids' ? normalizeKidItem_(merged, existingItem) : merged;
  const rowData = tabDef.headers.map(h => serializeCell_(h, finalItem[h]));

  if (lastRow > 1 && existingIdx !== -1) {
    sheet.getRange(existingIdx + 2, 1, 1, tabDef.headers.length).setValues([rowData]);
    return;
  }
  sheet.appendRow(rowData);
}

function deleteRowById_(ss, tabDef, idValue, idField = 'id') {
  const sheet = getOrCreateTab_(ss, tabDef);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return false;
  const idColIndex = tabDef.headers.indexOf(idField) + 1;
  const ids = sheet.getRange(2, idColIndex, lastRow - 1, 1).getValues().map(r => String(r[0]));
  const idx = ids.indexOf(String(idValue));
  if (idx !== -1) {
    sheet.deleteRow(idx + 2);
    return true;
  }
  return false;
}

function mergeSettings_(ss, incomingSettings) {
  const existingRows = readRowsAsObjects_(ss, TABS.settings);
  const map = {};
  existingRows.forEach(r => {
    if (r.key) map[r.key] = r.value !== null ? String(r.value) : '';
  });
  if (incomingSettings && typeof incomingSettings === 'object') {
    Object.keys(incomingSettings).forEach(k => {
      if (incomingSettings[k] !== undefined && incomingSettings[k] !== null) {
        map[k] = String(incomingSettings[k]);
      }
    });
  }
  map.updatedAt = new Date().toISOString();
  const rows = Object.keys(map).map(k => ({ key: k, value: map[k] }));
  writeObjectsToTab_(ss, TABS.settings, rows);
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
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

    const isEmpty =
      data.kids.length === 0 &&
      data.tasks.length === 0 &&
      data.rewards.length === 0 &&
      data.redemptions.length === 0 &&
      data.logs.length === 0 &&
      settingsRows.length === 0;

    return ContentService
      .createTextOutput(isEmpty ? '{}' : JSON.stringify(data))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return jsonOut_({ ok: false, error: err.toString() });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!rawBody) throw new Error('Empty payload');
    const payload = JSON.parse(rawBody);
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (payload.action) {
      const action = payload.action;

      if (action === 'addLog') {
        const logItem = payload.item;
        if (!logItem || !logItem.id) throw new Error('Missing log item');
        if (!logItem.status) logItem.status = 'pending';

        if (payload.isFirstCome) {
          const existingLogs = readRowsAsObjects_(ss, TABS.logs);
          const duplicate = existingLogs.find(l =>
            l.taskId === logItem.taskId &&
            l.periodKey === logItem.periodKey &&
            l.status !== 'rejected' &&
            l.id !== logItem.id
          );
          if (duplicate) {
            return jsonOut_({ ok: false, conflict: true, error: 'Already claimed by another child', existingBy: duplicate.kidName });
          }
        }
        upsertRowById_(ss, TABS.logs, logItem, 'id');
        return jsonOut_({ ok: true, action, id: logItem.id });
      }

      if (action === 'updateLogStatus') {
        const existingLogs = readRowsAsObjects_(ss, TABS.logs);
        const found = existingLogs.find(l => l.id === payload.id);
        if (!found) return jsonOut_({ ok: false, error: 'Log not found' });
        found.status = payload.status;
        found.approvedAt = payload.status === 'approved' ? new Date().toISOString() : null;
        upsertRowById_(ss, TABS.logs, found, 'id');
        return jsonOut_({ ok: true, action, id: payload.id, status: found.status });
      }

      if (action === 'deleteLog') {
        deleteRowById_(ss, TABS.logs, payload.id, 'id');
        return jsonOut_({ ok: true, action, id: payload.id });
      }

      if (action === 'addRedemption') {
        const redItem = payload.item;
        if (!redItem || !redItem.id) throw new Error('Missing redemption item');
        upsertRowById_(ss, TABS.redemptions, redItem, 'id');
        return jsonOut_({ ok: true, action, id: redItem.id });
      }

      if (action === 'deleteRedemption') {
        deleteRowById_(ss, TABS.redemptions, payload.id, 'id');
        return jsonOut_({ ok: true, action, id: payload.id });
      }

      if (action === 'upsertKid') {
        if (!payload.item || !payload.item.id) throw new Error('Missing kid item');
        upsertRowById_(ss, TABS.kids, payload.item, 'id');
        return jsonOut_({ ok: true, action, id: payload.item.id });
      }

      if (action === 'deleteKid') {
        const kids = readRowsAsObjects_(ss, TABS.kids);
        const kid = kids.find(k => k.id === payload.id);
        if (kid) {
          kid.deleted = true;
          upsertRowById_(ss, TABS.kids, kid, 'id');
        }
        return jsonOut_({ ok: true, action, id: payload.id });
      }

      if (action === 'upsertTask') {
        if (!payload.item || !payload.item.id) throw new Error('Missing task item');
        upsertRowById_(ss, TABS.tasks, payload.item, 'id');
        return jsonOut_({ ok: true, action, id: payload.item.id });
      }

      if (action === 'reorderTasks') {
        const orders = Array.isArray(payload.orders) ? payload.orders : [];
        const tasks = readRowsAsObjects_(ss, TABS.tasks);
        const map = {};
        orders.forEach(o => { if (o && o.id) map[String(o.id)] = Number(o.parentOrder); });
        tasks.forEach(t => {
          if (Object.prototype.hasOwnProperty.call(map, String(t.id))) {
            t.parentOrder = map[String(t.id)];
            upsertRowById_(ss, TABS.tasks, t, 'id');
          }
        });
        return jsonOut_({ ok: true, action });
      }

      if (action === 'deleteTask') {
        deleteRowById_(ss, TABS.tasks, payload.id, 'id');
        return jsonOut_({ ok: true, action, id: payload.id });
      }

      if (action === 'upsertReward') {
        if (!payload.item || !payload.item.id) throw new Error('Missing reward item');
        upsertRowById_(ss, TABS.rewards, payload.item, 'id');
        return jsonOut_({ ok: true, action, id: payload.item.id });
      }

      if (action === 'deleteReward') {
        deleteRowById_(ss, TABS.rewards, payload.id, 'id');
        return jsonOut_({ ok: true, action, id: payload.id });
      }

      if (action === 'updateSettings') {
        mergeSettings_(ss, payload.settings);
        return jsonOut_({ ok: true, action });
      }
    }

    const data = payload;
    mergeSettings_(ss, data.settings || {});
    if (Array.isArray(data.kids)) writeObjectsToTab_(ss, TABS.kids, data.kids);
    if (Array.isArray(data.tasks)) writeObjectsToTab_(ss, TABS.tasks, data.tasks);
    if (Array.isArray(data.rewards)) writeObjectsToTab_(ss, TABS.rewards, data.rewards);
    if (Array.isArray(data.redemptions)) writeObjectsToTab_(ss, TABS.redemptions, data.redemptions);
    if (Array.isArray(data.logs)) writeObjectsToTab_(ss, TABS.logs, data.logs);

    return jsonOut_({ ok: true, updatedAt: new Date().toISOString() });
  } catch (err) {
    return jsonOut_({ ok: false, error: err.toString() });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}