// Cosmetic styling for managed tabs. Idempotent — safe to re-run on every boot.
// Best-effort; errors are swallowed by the caller so boot never blocks on cosmetics.

const {
  getManagedTabs,
  bulkInputTabName,
  campaignsInputTabName,
  tasksMirrorTabName,
  campaignsMirrorTabName,
} = require('./tabs');

const C = {
  headerBg:     { red: 0.18, green: 0.24, blue: 0.40 },  // deep indigo
  headerText:   { red: 1.00, green: 1.00, blue: 1.00 },
  bandLight:    { red: 1.00, green: 1.00, blue: 1.00 },
  bandDark:     { red: 0.96, green: 0.97, blue: 0.99 },
  botCol:       { red: 0.93, green: 0.93, blue: 0.95 },  // soft grey-purple
  green:        { red: 0.78, green: 0.92, blue: 0.78 },
  orange:       { red: 1.00, green: 0.89, blue: 0.69 },
  red:          { red: 0.96, green: 0.76, blue: 0.76 },
  blue:         { red: 0.78, green: 0.86, blue: 0.97 },
  grey:         { red: 0.85, green: 0.85, blue: 0.85 },
  teal:         { red: 0.74, green: 0.92, blue: 0.88 },
};

function freezeReq(sheetId) {
  return {
    updateSheetProperties: {
      properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
      fields: 'gridProperties.frozenRowCount',
    },
  };
}

function colWidthReq(sheetId, startCol, endCol, pixelSize) {
  return {
    updateDimensionProperties: {
      range: { sheetId, dimension: 'COLUMNS', startIndex: startCol, endIndex: endCol },
      properties: { pixelSize },
      fields: 'pixelSize',
    },
  };
}

function dataAreaWrapReq(sheetId, colCount) {
  return {
    repeatCell: {
      range: { sheetId, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: colCount },
      cell: {
        userEnteredFormat: {
          wrapStrategy: 'WRAP',
          verticalAlignment: 'TOP',
          textFormat: { fontSize: 10 },
        },
      },
      fields: 'userEnteredFormat(wrapStrategy,verticalAlignment,textFormat.fontSize)',
    },
  };
}

function headerStyleReq(sheetId, colCount) {
  return {
    repeatCell: {
      range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: colCount },
      cell: {
        userEnteredFormat: {
          backgroundColor: C.headerBg,
          textFormat: { foregroundColor: C.headerText, bold: true, fontSize: 11 },
          horizontalAlignment: 'CENTER',
          verticalAlignment: 'MIDDLE',
          padding: { top: 6, bottom: 6, left: 8, right: 8 },
          wrapStrategy: 'WRAP',
        },
      },
      fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,padding,wrapStrategy)',
    },
  };
}

function tintColsReq(sheetId, startCol, endCol, color) {
  return {
    repeatCell: {
      range: { sheetId, startRowIndex: 1, startColumnIndex: startCol, endColumnIndex: endCol },
      cell: { userEnteredFormat: { backgroundColor: color } },
      fields: 'userEnteredFormat.backgroundColor',
    },
  };
}

function dropdownReq(sheetId, colIndex, values, strict = false) {
  return {
    setDataValidation: {
      range: { sheetId, startRowIndex: 1, startColumnIndex: colIndex, endColumnIndex: colIndex + 1 },
      rule: {
        condition: { type: 'ONE_OF_LIST', values: values.map((v) => ({ userEnteredValue: v })) },
        showCustomUi: true,
        strict,
      },
    },
  };
}

function bandingReq(sheetId, colCount) {
  return {
    addBanding: {
      bandedRange: {
        range: { sheetId, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: colCount },
        rowProperties: {
          firstBandColor: C.bandLight,
          secondBandColor: C.bandDark,
        },
      },
    },
  };
}

function condEqReq(sheetId, colIndex, value, bg) {
  return {
    addConditionalFormatRule: {
      rule: {
        ranges: [{ sheetId, startRowIndex: 1, startColumnIndex: colIndex, endColumnIndex: colIndex + 1 }],
        booleanRule: {
          condition: { type: 'TEXT_EQ', values: [{ userEnteredValue: value }] },
          format: { backgroundColor: bg, textFormat: { bold: true } },
        },
      },
      index: 0,
    },
  };
}

function condContainsReq(sheetId, colIndex, value, bg) {
  return {
    addConditionalFormatRule: {
      rule: {
        ranges: [{ sheetId, startRowIndex: 1, startColumnIndex: colIndex, endColumnIndex: colIndex + 1 }],
        booleanRule: {
          condition: { type: 'TEXT_CONTAINS', values: [{ userEnteredValue: value }] },
          format: { backgroundColor: bg, textFormat: { bold: true } },
        },
      },
      index: 0,
    },
  };
}

function rowHeightReq(sheetId, startRow, endRow, pixelSize) {
  return {
    updateDimensionProperties: {
      range: { sheetId, dimension: 'ROWS', startIndex: startRow, endIndex: endRow },
      properties: { pixelSize },
      fields: 'pixelSize',
    },
  };
}

async function applyStyling(sheetsApi, spreadsheetId) {
  if (!sheetsApi || !spreadsheetId) return;
  const meta = await sheetsApi.spreadsheets.get({ spreadsheetId });
  const info = {};
  for (const s of meta.data.sheets || []) {
    info[s.properties.title] = {
      id: s.properties.sheetId,
      hasBanding: !!(s.bandedRanges && s.bandedRanges.length),
      condCount: (s.conditionalFormats || []).length,
    };
  }

  const tabs = getManagedTabs();
  const bulkTab = bulkInputTabName();
  const campsInTab = campaignsInputTabName();
  const tasksMirror = tasksMirrorTabName();
  const campsMirror = campaignsMirrorTabName();
  const requests = [];

  for (const tab of tabs) {
    const t = info[tab.name];
    if (!t) continue;
    const sheetId = t.id;
    const colCount = tab.headers.length;

    // Common: freeze, header height, default col width, data wrap, header style
    requests.push(freezeReq(sheetId));
    requests.push(rowHeightReq(sheetId, 0, 1, 34));         // header taller
    requests.push(colWidthReq(sheetId, 0, colCount, 150));  // default col width
    requests.push(dataAreaWrapReq(sheetId, colCount));
    requests.push(headerStyleReq(sheetId, colCount));

    // Per-tab specifics
    if (tab.name === bulkTab) {
      // Wider for instructions (E=4) and contents (J=9)
      requests.push(colWidthReq(sheetId, 4, 5, 250));
      requests.push(colWidthReq(sheetId, 9, 10, 320));
      // Dropdowns
      requests.push(dropdownReq(sheetId, 0, ['post', 'comment', 'reply'], true)); // type
      requests.push(dropdownReq(sheetId, 1, ['Y'], false));                       // mega
      // Bot-written tint K, L, M (idx 10-12)
      requests.push(tintColsReq(sheetId, 10, 13, C.botCol));
      // Conditional status colors on K (idx 10) — only if no rules yet
      if (t.condCount === 0) {
        requests.push(condEqReq(sheetId, 10, 'imported', C.green));
        requests.push(condEqReq(sheetId, 10, 'scheduled', C.orange));
        requests.push(condContainsReq(sheetId, 10, 'error', C.red));
      }
      // Banding once
      if (!t.hasBanding) requests.push(bandingReq(sheetId, colCount));
    } else if (tab.name === campsInTab) {
      // Wider for postInstructions (C=2), commentInstructions (F=5), commentContents (I=8)
      requests.push(colWidthReq(sheetId, 2, 3, 220));
      requests.push(colWidthReq(sheetId, 5, 6, 220));
      requests.push(colWidthReq(sheetId, 8, 9, 340));
      // Bot-written tint K-N (idx 10-13)
      requests.push(tintColsReq(sheetId, 10, 14, C.botCol));
      if (t.condCount === 0) {
        requests.push(condEqReq(sheetId, 10, 'imported', C.green));
        requests.push(condEqReq(sheetId, 10, 'scheduled', C.orange));
        requests.push(condContainsReq(sheetId, 10, 'error', C.red));
      }
      if (!t.hasBanding) requests.push(bandingReq(sheetId, colCount));
    } else if (tab.name === tasksMirror) {
      // Bot-only — light tint entire data area
      requests.push(tintColsReq(sheetId, 0, colCount, C.botCol));
      // Status col F = idx 5
      if (t.condCount === 0) {
        requests.push(condEqReq(sheetId, 5, 'open', C.green));
        requests.push(condEqReq(sheetId, 5, 'scheduled', C.orange));
        requests.push(condEqReq(sheetId, 5, 'closed', C.grey));
        requests.push(condEqReq(sheetId, 5, 'expired', C.red));
        requests.push(condEqReq(sheetId, 5, 'completed', C.teal));
        requests.push(condEqReq(sheetId, 5, 'deleted', C.grey));
      }
      // Wider for redditUrl (E=4) and link (M=12)
      requests.push(colWidthReq(sheetId, 4, 5, 280));
      requests.push(colWidthReq(sheetId, 12, 13, 280));
    } else if (tab.name === campsMirror) {
      requests.push(tintColsReq(sheetId, 0, colCount, C.botCol));
      // Status col C = idx 2
      if (t.condCount === 0) {
        requests.push(condEqReq(sheetId, 2, 'active', C.green));
        requests.push(condEqReq(sheetId, 2, 'completed', C.teal));
        requests.push(condEqReq(sheetId, 2, 'cancelled', C.red));
      }
      // Wider for postUrl (H=7), commentTaskCodes (I=8), broadcastLinks (M=12)
      requests.push(colWidthReq(sheetId, 7, 9, 260));
      requests.push(colWidthReq(sheetId, 12, 13, 280));
    }
  }

  if (!requests.length) return;
  await sheetsApi.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests },
  });
}

module.exports = { applyStyling };
