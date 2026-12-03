// Form dat lich: validate, truong an cho ads (lang, page_url, utm_*, gclid / gbraid / wbraid), gui di (neu da co endpoint), su kien Lead.
// Moi chu hien thi lay tu <script id="i18n-data"> (cung nguon voi HTML tinh, xem src/i18n).
import { FORM_ENDPOINT, FORM_BRAND } from "./config/form.js";
import { track } from "./tracking.js";

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const STORE_KEY = "ns_utm";

/* ---------- UTM: doc tu URL, luu sessionStorage de khong mat khi cuon / reload / doi ngon ngu ---------- */
function readStore() { try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || "{}"); } catch { return {}; } }
export function captureUtm() {
  const params = new URLSearchParams(location.search);
  const fromUrl = {};
  UTM_KEYS.forEach((k) => { if (params.get(k)) fromUrl[k] = params.get(k); });
  if (Object.keys(fromUrl).length) {            // co UTM moi tren URL = chien dich moi, thay toan bo bo cu
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(fromUrl)); } catch { /* private mode */ }
    return fromUrl;
  }
  return readStore();
}

/* ---------- Click ID quang cao (gclid / gbraid / wbraid): key rieng, tach khoi utm de doi utm khong mat ---------- */
const CLICK_KEYS = ["gclid", "gbraid", "wbraid"];
const CLICK_STORE_KEY = "ns_clickids";
export function captureClickIds() {
  const params = new URLSearchParams(location.search);
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem(CLICK_STORE_KEY) || "{}"); } catch { /* private mode */ }
  const fromUrl = {};
  CLICK_KEYS.forEach((k) => { if (params.get(k)) fromUrl[k] = params.get(k); });
  if (!Object.keys(fromUrl).length) return saved;
  // Co click ID moi tren URL = lan click quang cao moi, thay bo cu (3 ma khong di chung nhau)
  try { sessionStorage.setItem(CLICK_STORE_KEY, JSON.stringify(fromUrl)); } catch { /* private mode */ }
  return fromUrl;
}

const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));

export function initForm() {
  const I = JSON.parse(document.getElementById("i18n-data").textContent);
  const form = document.querySelector("[data-form]");
  const dateInput = form.elements.date;
  const submitBtn = form.querySelector(".form__submit");
  const errBox = form.querySelector("[data-form-error]");

  const pad = (n) => String(n).padStart(2, "0");
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  dateInput.min = todayStr;

  const fillHidden = () => {
    const utm = captureUtm();
    form.elements.lang.value = I.lang;
    form.elements.page_url.value = location.origin + location.pathname + location.search;
    UTM_KEYS.forEach((k) => { form.elements[k].value = utm[k] || ""; });
    const ids = captureClickIds();
    CLICK_KEYS.forEach((k) => { form.elements[k].value = ids[k] || ""; });
  };
  fillHidden();

  const codeEl = form.elements.phone_code;
  const combinePhone = (raw) => {
    const clean = raw.replace(/[\s.\-()]/g, "");
    const code = codeEl ? codeEl.value : "";
    if (!code || clean.startsWith("+")) return { code: "", full: clean, display: raw.trim() };
    const local = clean.replace(/^0+/, "");
    const full = code + local;
    const display = `${code} ${raw.trim().replace(/^0+/, "")}`.trim();
    return { code, full, display };
  };

  // Thoai mai cho khach: chi can 7-15 chu so, co the co dau +, khoang trang, dau cham, gach, ngoac.
  // Khi ghep ma vung (ban EN): phan so sau ma vung toi thieu 6 chu so va tong 8-15 chu so.
  const phoneOk = (v) => {
    const clean = v.replace(/[\s.\-()]/g, "");
    const code = codeEl ? codeEl.value : "";
    if (code && !clean.startsWith("+")) {
      const local = clean.replace(/^0+/, "");
      return /^\d{6,14}$/.test(local) && /^\+\d{8,15}$/.test(code + local);
    }
    return /^\+?\d{7,15}$/.test(clean);
  };
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

  const rules = {
    name: (v) => (v.trim().length >= 2 ? "" : I.err.name),
    phone: (v) => (phoneOk(v) ? "" : I.err.phone),
    email: (v) => (emailOk(v) ? "" : I.err.email),
    date: (v) => (!v ? I.err.date : v < todayStr ? I.err.dateGone : ""),
    time: (v) => {
      if (!v) return I.err.time;
      const now = new Date();
      const [h, m] = v.split(":").map(Number);
      return form.elements.date.value === todayStr && h * 60 + m <= now.getHours() * 60 + now.getMinutes() ? I.err.timeGone : "";
    },
  };
  const errIds = { name: "e-name", phone: "e-phone", email: "e-email", date: "e-date", time: "e-time" };

  function check(name) {
    const v = name === "time" ? (form.querySelector('input[name="time"]:checked')?.value || "") : form.elements[name].value;
    const msg = rules[name](v);
    const err = document.getElementById(errIds[name]);
    err.textContent = msg;
    err.closest(".field").classList.toggle("is-invalid", !!msg);
    if (name !== "time") form.elements[name].setAttribute("aria-invalid", String(!!msg));
    return !msg;
  }
  ["name", "phone", "email", "date"].forEach((n) => {
    form.elements[n].addEventListener("blur", () => form.elements[n].value && check(n));
    // Dang bao loi thi kiem tra lai ngay khi khach go / chon. Loi mat luc dang go (khong phai luc blur) de trang
    // khong dich len giua luc khach nhan - tha vao o ke tiep (vd khung gio), lam mat cu cham.
    form.elements[n].addEventListener("input", () => { if (form.elements[n].closest(".field").classList.contains("is-invalid")) check(n); });
  });
  if (codeEl) codeEl.addEventListener("change", () => { if (codeEl.closest(".field").classList.contains("is-invalid")) check("phone"); });
  form.addEventListener("change", (e) => { if (e.target.name === "time") check("time"); });

  const fmtDate = (ymd) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return I.dateStyle === "dmy"
      ? `${pad(d)}/${pad(m)}/${y}`
      : new Date(y, m - 1, d).toLocaleDateString(I.dateLocale, { day: "numeric", month: "long", year: "numeric" });
  };

  async function send(payload) {
    if (!FORM_ENDPOINT) return true;            // chua noi Google Sheets: chi validate + cam on
    // KHONG dung redirect:"manual" voi no-cors: Chromium chan ngay ("Failed to fetch").
    // Apps Script ghi Sheet o request dau; redirect sau chi tra ket qua -> khong cho response, qua 3s coi nhu da gui.
    // Mat mang / offline thi fetch van reject nhanh -> roi vao catch o noi goi.
    const req = fetch(FORM_ENDPOINT, {
      method: "POST",
      mode: "no-cors",
      keepalive: true,
      headers: { "Content-Type": "text/plain;charset=utf-8" },   // request "don gian", Apps Script khong can preflight
      body: JSON.stringify(payload),
    }).then(() => true);
    const grace = new Promise((resolve) => setTimeout(() => resolve(true), 3000));
    return Promise.race([req, grace]);
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errBox.hidden = true;
    const bad = Object.keys(rules).filter((n) => !check(n));
    if (bad.length) {
      (bad[0] === "time" ? form.querySelector('input[name="time"]') : form.elements[bad[0]]).focus();
      return;
    }
    fillHidden();
    const f = new FormData(form);
    const slot = form.querySelector('input[name="time"]:checked');
    const ph = combinePhone(f.get("phone") || "");
    const payload = {
      brand: FORM_BRAND,
      name: f.get("name").trim(),
      phone_code: ph.code,
      phone: ph.full,
      email: f.get("email").trim(),
      date: f.get("date"),
      time: f.get("time"),
      note: (f.get("note") || "").trim(),
      lang: f.get("lang"),
      page_url: f.get("page_url"),
      ...Object.fromEntries(UTM_KEYS.map((k) => [k, f.get(k) || ""])),
      ...Object.fromEntries(CLICK_KEYS.map((k) => [k, f.get(k) || ""])),
      createdAt: new Date().toISOString(),
    };

    submitBtn.disabled = true;
    submitBtn.textContent = I.sending;
    let ok = false;
    try { ok = await send(payload); } catch { ok = false; }
    submitBtn.disabled = false;
    submitBtn.textContent = I.submit;
    if (!ok) { errBox.textContent = I.sendError; errBox.hidden = false; return; }   // loi: khong ban Lead

    const done = document.querySelector("[data-done]");
    const vars = { name: payload.name, date: fmtDate(payload.date), time: slot?.dataset.label || payload.time, phone: ph.display };
    done.querySelector("[data-done-title]").textContent = fill(I.done.title, vars);
    done.querySelector("[data-done-body]").textContent = fill(I.done.body, vars);
    form.classList.add("is-sent");
    done.hidden = false;
    done.focus();

    // Lead chi ban khi form that su gui di (co FORM_ENDPOINT) hoac khi chay dev, de khong bao Lead gia len ads.
    if (FORM_ENDPOINT || import.meta.env.DEV) track("Lead");
  });
}
