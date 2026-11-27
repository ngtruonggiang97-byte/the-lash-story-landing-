// Kiem tra hanh vi: reveal khi cuon, menu Lash Extension, form. Can dev server dang chay.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://localhost:5173";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const sentPayloads = [];
await page.route("https://script.google.com/**", async (route) => {
  try { sentPayloads.push(JSON.parse(route.request().postData() || "{}")); } catch { /* ignore */ }
  await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(BASE + "/", { waitUntil: "networkidle" });
const ok = (cond, msg) => console.log((cond ? "PASS " : "FAIL ") + msg);

// 1. truoc khi cuon: menu chua hien
ok(!(await page.$eval("#bang-gia .menu__paper", (e) => e.classList.contains("is-in"))), "menu chua reveal truoc khi cuon");
for (let y = 0; y < 20000; y += 500) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(60); }
await page.waitForTimeout(1500);
const hidden = await page.$$eval("[data-reveal-group]", (gs) => gs.filter((g) => !g.classList.contains("is-in")).length);
ok(hidden === 0, `tat ca section da reveal (con ${hidden})`);

// 2. menu Lash Extension (mobile: bam hang thi anh mo ngay duoi hang; desktop: hover / phim mui ten)
await page.evaluate(() => document.querySelector("#bang-gia").scrollIntoView());
await page.waitForTimeout(300);
const sel = () => page.$$eval('[role="tab"]', (t) => t.map((x) => x.getAttribute("aria-selected")).indexOf("true"));
const openCount = () => page.$$eval(".lx__panel", (p) => p.filter((x) => getComputedStyle(x).visibility === "visible").length);
ok((await sel()) === 0 && (await openCount()) === 1, "mac dinh chon kieu dau tien, chi 1 anh mo");
await page.click("#lx-tab-kitten-lash");
await page.waitForTimeout(1600);
ok((await sel()) === 3 && (await openCount()) === 1, "bam Kitten Lash: chon hang 4, van chi 1 anh mo");
const belowRow = await page.$eval("#lx-tab-kitten-lash", (t) => { const p = document.getElementById(t.getAttribute("aria-controls")); return p.getBoundingClientRect().top >= t.getBoundingClientRect().bottom - 1; });
ok(belowRow, "mobile: anh mo ngay duoi hang duoc bam");
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(300);
ok((await sel()) === 4, "phim mui ten xuong chuyen sang hang ke tiep");
ok(errors.length === 0, "khong co loi JS: " + errors.join("; "));

// 3. form
await page.evaluate(() => document.querySelector("#dat-lich").scrollIntoView());
await page.click(".form__submit");
const errs = await page.$$eval(".field__err", (es) => es.filter((e) => e.textContent).length);
ok(errs === 5, `submit trong: ${errs} loi hien (ten, sdt, email, ngay, gio)`);
ok(!(await page.$("#f-phone-code")), "ban VI khong co dropdown ma vung");
ok(!(await page.$("#f-service")) && !(await page.$("#f-design")), "da bo truong Dich vu va Mau");
await page.fill("#f-name", "Lan");
await page.fill("#f-phone", "0866");
await page.fill("#f-email", "khong-phai-email");
await page.click(".form__submit");
ok(Boolean(await page.textContent("#e-phone")), "SĐT qua ngan bi bao loi");
ok(Boolean(await page.textContent("#e-email")), "Email sai dinh dang bi bao loi");
await page.fill("#f-phone", "086 656 6819");
await page.fill("#f-email", "lan@example.com");
const t = new Date(Date.now() + 86400000);
const ymd = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
// gan gia tri truc tiep: page.fill mo date picker native cua Chromium va nuot click tiep theo
await page.$eval("#f-date", (e, v) => { e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, ymd);
await page.fill("#f-note", "Kiểu mi: Kitten Lash");
await page.click(".slot >> nth=2");
await page.click(".form__submit");
await page.waitForSelector("[data-done]:not([hidden])");
const done = await page.textContent("[data-done]");
ok(/Cảm ơn Lan/.test(done || ""), "submit hop le hien thong bao: " + (done || "").trim().replace(/\s+/g, " "));
ok(sentPayloads.length === 1 && sentPayloads[0].brand === "lash" && sentPayloads[0].email === "lan@example.com" && sentPayloads[0].phone === "0866566819" && sentPayloads[0].phone_code === "", "payload mock VI day du brand/phone/email");

// 4. so dien thoai thong nhat
const body = await page.textContent("body");
ok(!/0866 566 819/.test(body) && (body.match(/086 656 6819/g) || []).length >= 2, "so hien thi thong nhat 086 656 6819");

// 5. xuat chu dung font Libre (Baskerville / Caslon) de kiem tra dau tieng Viet bang fontTools
const serifText = await page.evaluate(() => {
  const out = {};
  document.querySelectorAll("body *").forEach((el) => {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    if (!own) return;
    const fam = getComputedStyle(el).fontFamily.split(",")[0].replace(/"/g, "").trim();
    if (/^Libre/.test(fam)) out[fam] = (out[fam] || "") + own;
  });
  return out;
});
(await import("node:fs")).writeFileSync("shots/serif-text.json", JSON.stringify(serifText, null, 1));

ok(errors.length === 0, "khong loi JS " + errors.join(" | "));
await browser.close();
