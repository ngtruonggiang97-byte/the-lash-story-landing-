// Google Apps Script: nhan form dat lich tu landing page, ghi vao Google Sheet.
// Cach dung: mo Sheet > Extensions > Apps Script > dan file nay > Deploy > New deployment > Web app
// (Execute as: Me, Who has access: Anyone). Copy URL /exec vao src/config/form.js (FORM_ENDPOINT).

// Mot script phuc vu ca 2 landing. Form gui kem truong "brand": "lash" -> tab The Lash Story (theo gid),
// khong co brand (landing Nail cu) -> tab "The nail story". Sua code thi Deploy > Manage deployments > New version (giu URL).
const NAIL_SHEET_NAME = "The nail story";
const LASH_SHEET_GID = 357999824;

function pickSheet(brand) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (brand === "lash") {
    const s = ss.getSheets().filter((x) => x.getSheetId() === LASH_SHEET_GID)[0];
    if (!s) throw new Error("Khong tim thay tab Lash (gid " + LASH_SHEET_GID + ")");
    return s;
  }
  return ss.getSheetByName(NAIL_SHEET_NAME);
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const sheet = pickSheet(d.brand);
    const row = sheet.getLastRow() + 1;
    const text = (v) => (v == null ? "" : String(v));
    const vals = [
      Utilities.formatDate(new Date(d.createdAt || Date.now()), "Asia/Ho_Chi_Minh", "dd/MM/yyyy HH:mm:ss"),
      text(d.name), text(d.phone_code), text(d.phone), text(d.email), text(d.date), text(d.time), text(d.note),
      text(d.lang), text(d.page_url),
      text(d.utm_source), text(d.utm_medium), text(d.utm_campaign), text(d.utm_content), text(d.utm_term),
      "Mới",
    ];
    // Cot Q, R, S: ma click Google Ads, ghi cho ca Nail va Lash (sau cot "Trang thai")
    vals.push(text(d.gclid), text(d.gbraid), text(d.wbraid));
    const range = sheet.getRange(row, 1, 1, vals.length);
    range.setNumberFormat("@");            // giu so 0 dau cua SDT, khong bi doi ngay/gio
    range.setValues([vals]);
    if (d.brand === "lash") notifyTelegram(d);   // chi bao ve Telegram cho Lash; loi gui tin khong anh huong viec ghi Sheet
    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  }
}

// Gui thong bao Telegram. Token va chat id luu o Project Settings > Script properties (TG_TOKEN, TG_CHAT_ID), KHONG ghi vao code.
function notifyTelegram(d) {
  try {
    const props = PropertiesService.getScriptProperties();
    const token = props.getProperty("TG_TOKEN");
    const chatId = props.getProperty("TG_CHAT_ID");
    if (!token || !chatId) return;
    const esc = (v) => String(v == null || v === "" ? "-" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const src = [d.utm_source, d.utm_medium, d.utm_campaign].filter(Boolean).join(" / ") || (d.gclid ? "Google Ads" : "Truc tiep");
    const msg =
      "🔔 <b>Khách đặt lịch mới - Lash</b>\n" +
      "👤 " + esc(d.name) + "\n" +
      "📞 " + esc(d.phone) + "\n" +
      "✉️ " + esc(d.email) + "\n" +
      "📅 " + esc(d.date) + " - " + esc(d.time) + "\n" +
      "📝 " + esc(d.note) + "\n" +
      "🔗 " + esc(src);
    UrlFetchApp.fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ chat_id: chatId, text: msg, parse_mode: "HTML" }),
      muteHttpExceptions: true,
    });
  } catch (err) {
    console.error("Telegram loi: " + err);
  }
}

// Chay thu thu cong trong editor (chon ham nay > Run) de kiem tra Telegram ma khong can gui form that.
function testTelegram() {
  notifyTelegram({ brand: "lash", name: "Test", phone: "0900000000", date: "01/01/2027", time: "10:00", note: "Tin nhan thu", utm_source: "test" });
}

function doGet() {
  return ContentService.createTextOutput("Nail + Lash Story form endpoint OK");
}
