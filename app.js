'use strict';

/* =========================================================
   صراف‌پرو — نسخه نمایشی مدیریت حواله و تبادله اسعار
   کاملاً آفلاین؛ اطلاعات در localStorage مرورگر ذخیره می‌شود.
   ========================================================= */

const APP_VERSION = '1.0.0';
const STORAGE_KEY = 'sarrafpro_demo_v1';
const DAY = 86400000;

const CUR = {
  USD: { name: 'دالر امریکایی', short: 'دالر', color: '#177a55', decimals: 2 },
  AFN: { name: 'افغانی', short: 'افغانی', color: '#c23b32', decimals: 2 },
  IRR: { name: 'تومان ایرانی', short: 'تومان', color: '#2f6fbd', decimals: 0 },
  PKR: { name: 'کلدار پاکستانی', short: 'کلدار', color: '#1d8a4e', decimals: 2 },
  EUR: { name: 'یورو', short: 'یورو', color: '#6b4bb8', decimals: 2 },
};
const CUR_ORDER = ['USD', 'AFN', 'IRR', 'PKR', 'EUR'];
const MONTHS = ['حمل', 'ثور', 'جوزا', 'سرطان', 'اسد', 'سنبله', 'میزان', 'عقرب', 'قوس', 'جدی', 'دلو', 'حوت'];
const WEEKDAYS = ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش']; // Sunday..Saturday
const INTERVALS = { off: 0, daily: 1, '3d': 3, '7d': 7, '15d': 15, '30d': 30 };

/* ========================= helpers ========================= */
const $ = (id) => document.getElementById(id);

function fa(s) { return String(s).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]); }
function toEn(s) {
  return String(s == null ? '' : s)
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
}
function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function parseNum(v) {
  const s = toEn(String(v == null ? '' : v)).replace(/[٬,\s]/g, '').replace(/٫/g, '.');
  if (s === '') return NaN;
  const n = Number(s);
  return isFinite(n) ? n : NaN;
}
function fmtNum(n, dec = 2) {
  if (n == null || !isFinite(n)) return '—';
  const neg = n < 0;
  let s = Math.abs(n).toFixed(dec);
  if (s.indexOf('.') >= 0) s = s.replace(/\.?0+$/, '');
  const parts = s.split('.');
  const g = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return (neg ? '−' : '') + fa(parts[1] ? g + '.' + parts[1] : g);
}
function curDecimals(code) {
  const d = state && state.settings && state.settings.decimals ? state.settings.decimals[code] : null;
  return d == null ? (CUR[code] ? CUR[code].decimals : 2) : d;
}
function fmtMoney(n, code) { return fmtNum(n, curDecimals(code)); }
function fmtRate(n) { return fmtNum(n, 4); }

const jf = new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
function afghanDate(iso, latin = false) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00Z');
  if (isNaN(d.getTime())) return '—';
  const p = {};
  for (const x of jf.formatToParts(d)) p[x.type] = x.value;
  const out = `${p.day} ${MONTHS[(+p.month) - 1]} ${p.year}`;
  return latin ? out : fa(out);
}
function isoLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function todayIso() { return isoLocal(new Date()); }
function isoShift(iso, days) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return isoLocal(d);
}
function daysAgoIso(n) { return isoShift(todayIso(), -n); }
function fmtTime(ts) {
  const d = new Date(ts);
  return `${afghanDate(isoLocal(d))}، ${fa(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'))}`;
}
function timeAgo(ts) {
  const diff = Date.now() - ts;
  if (diff < 60000) return 'لحظاتی پیش';
  if (diff < 3600000) return `${fa(Math.floor(diff / 60000))} دقیقه پیش`;
  if (diff < DAY) return `${fa(Math.floor(diff / 3600000))} ساعت پیش`;
  return `${fa(Math.floor(diff / DAY))} روز پیش`;
}
function fileStamp(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
}

/* ========================= icons ========================= */
const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  coins: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M14.8 9.3c-.6-.6-1.6-1-2.8-1-1.7 0-3 .9-3 2.1 0 2.6 6 1.4 6 3.8 0 1.2-1.3 2.1-3 2.1-1.2 0-2.3-.4-2.9-1.1"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.4 3.1 7.9 7.5 9.5 4.4-1.6 7.5-5.1 7.5-9.5V6L12 3Z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.7" r="1.2"/>',
  printer: '<path d="M7 8V3.5h10V8M7 17H4.5A1.5 1.5 0 0 1 3 15.5v-5A1.5 1.5 0 0 1 4.5 9h15a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H17"/><rect x="7" y="14" width="10" height="6.5" rx="1"/>',
  download: '<path d="M12 3.5v12M7.5 11 12 15.5 16.5 11M4 20h16"/>',
  upload: '<path d="M12 16.5v-12M7.5 9 12 4.5 16.5 9M4 20h16"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 12.5a2 2 0 0 0 2 1.8h5.4a2 2 0 0 0 2-1.8L17.5 7M10 11v5.5M14 11v5.5"/>',
  edit: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="m13.5 7.5 3 3"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9.5 8h5M9.5 12h5"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="3" y="7.5" width="18" height="12.5" rx="2.5"/><path d="M16.5 13.7h2.5"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5"/><path d="M16.5 5.5a3 3 0 0 1 0 5.6M18 14.8c2 .8 3.2 2.6 3.2 5.2"/>',
  refresh: '<path d="M20 11.5A8 8 0 0 0 6.3 6.5L4 9M4 5v4h4M4 12.5a8 8 0 0 0 13.7 5l2.3-2.5M20 19v-4h-4"/>',
  file: '<path d="M7 3h7l5 5v13H7V3Z"/><path d="M14 3v5h5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.4"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  save: '<path d="M5 3h11l4 4v14H5V3Z"/><path d="M8 3v6h7V3M8 21v-7h8v7"/>',
};
function icon(name, size = 18, cls = '') {
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}
function curBadge(code, extra = '') {
  const c = CUR[code];
  return `<span class="cur-badge ${extra}" style="--c:${c.color}">${code}</span>`;
}

/* ========================= state ========================= */
let state = null;
let route = 'dashboard';
let editTransferId = null;
let newCurrency = 'USD';
let previewSnapshot = null;
let listFilters = { q: '', cur: '', from: '', to: '', sort: 'newest' };
let reportState = { period: 'month', from: '', to: '', q: '' };
let autoBusy = false;

function defaultSettings() {
  return {
    theme: 'light',
    decimals: { USD: 2, AFN: 2, IRR: 0, PKR: 2, EUR: 2 },
    autoBackup: '7d',
    retention: '10',
    notificationsOn: true,
    backupPassword: null,
    pin: null,
    backupLastAt: null,
    backupLastOk: true,
  };
}

function seedRows() {
  return [
    { days: 0, amount: 2500, cur: 'USD', sender: 'احمد ولی ارشام', receiver: 'محمد یوسف نوری', father: 'عبدالرحیم', note: 'حواله فوری به کابل' },
    { days: 0, amount: 350000, cur: 'AFN', sender: 'حبیب الرحمن', receiver: 'سمیع الله', father: 'نورمحمد', note: '' },
    { days: 1, amount: 150000000, cur: 'IRR', sender: 'فرید احمد', receiver: 'رضا محمدی', father: 'غلام علی', note: 'تسویه حساب تجاری' },
    { days: 2, amount: 1200, cur: 'USD', sender: 'زلمی خان', receiver: 'عبدالباسط', father: 'شیرخان', note: '' },
    { days: 3, amount: 500000, cur: 'PKR', sender: 'نجیب الله', receiver: 'گل احمد', father: 'محمد اکبر', note: 'حواله به پیشاور' },
    { days: 4, amount: 900, cur: 'EUR', sender: 'سید کریم', receiver: 'میرویس', father: 'سید انور', note: 'پرداخت هزینه درمان' },
    { days: 6, amount: 80000, cur: 'AFN', sender: 'شفیق احمد', receiver: 'عزیز الرحمن', father: 'محمد نعیم', note: '' },
    { days: 8, amount: 500, cur: 'USD', sender: 'حاجی میرزا', receiver: 'عبدالقیوم', father: 'خان محمد', note: 'کمک هزینه تحصیلی' },
    { days: 11, amount: 60000000, cur: 'IRR', sender: 'رحیمه بیگم', receiver: 'زهرا احمدی', father: 'علی جان', note: '' },
    { days: 14, amount: 3000, cur: 'USD', sender: 'عبدالوکیل', receiver: 'محمد آصف', father: 'نصرالله', note: 'خریداری جنس' },
    { days: 18, amount: 250000, cur: 'PKR', sender: 'نورالله', receiver: 'اسدالله', father: 'محمد حسن', note: '' },
    { days: 22, amount: 450, cur: 'EUR', sender: 'فیض محمد', receiver: 'عمران', father: 'داود', note: 'حواله شخصی' },
    { days: 27, amount: 180000, cur: 'AFN', sender: 'عبدالمتین', receiver: 'شمس الحق', father: 'محمد عمر', note: '' },
    { days: 31, amount: 1500, cur: 'USD', sender: 'گل آغا', receiver: 'محمد الیاس', father: 'عبدالغفور', note: 'تسویه ماهانه' },
  ];
}

function seedState() {
  const now = Date.now();
  const rates = {
    USD: { buy: 1, sell: 1, updated: now },
    AFN: { buy: 69.5, sell: 70.5, updated: now },
    IRR: { buy: 99000, sell: 101000, updated: now },
    PKR: { buy: 277, sell: 281, updated: now },
    EUR: { buy: 0.91, sell: 0.93, updated: now },
  };
  const snapshot = midRates(rates);
  const transfers = seedRows().map((r, i) => {
    const date = daysAgoIso(r.days);
    const created = new Date(date + 'T09:00:00').getTime() + i * 7 * 60000;
    return {
      id: uid(), number: 'HW-' + (1001 + i), date,
      sender: r.sender, receiver: r.receiver, father: r.father,
      amount: r.amount, currency: r.cur, note: r.note,
      rates: { ...snapshot }, createdAt: created, updatedAt: created,
    };
  });
  const settings = { ...defaultSettings(), backupLastAt: now - DAY };
  const st = {
    rates,
    rateHistory: [
      { time: now - 5 * DAY, code: 'AFN', oldBuy: 69, oldSell: 70, newBuy: 69.5, newSell: 70.5 },
      { time: now - 5 * DAY, code: 'IRR', oldBuy: 98500, oldSell: 100500, newBuy: 99000, newSell: 101000 },
      { time: now - 4 * DAY, code: 'PKR', oldBuy: 276, oldSell: 280, newBuy: 277, newSell: 281 },
      { time: now - 4 * DAY, code: 'EUR', oldBuy: 0.9, oldSell: 0.92, newBuy: 0.91, newSell: 0.93 },
    ],
    transfers, counter: 1000 + transfers.length, settings, backups: [],
  };
  const payload = JSON.stringify(wrapData(snapshotData(st), now - DAY));
  st.backups = [{ id: uid(), createdAt: now - DAY, size: payload.length, encrypted: false, count: transfers.length, payload }];
  return st;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.transfers) && s.rates && s.settings) {
        state = s;
        state.settings = { ...defaultSettings(), ...state.settings, decimals: { ...defaultSettings().decimals, ...(state.settings.decimals || {}) } };
        state.backups = Array.isArray(state.backups) ? state.backups : [];
        state.rateHistory = Array.isArray(state.rateHistory) ? state.rateHistory : [];
        state.counter = Math.max(state.counter || 1000, maxNumber(state.transfers));
        return;
      }
    }
  } catch (e) { /* ignore */ }
  state = seedState();
  saveState();
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage full / blocked */ }
}
function maxNumber(list) {
  let m = 1000;
  for (const t of list) {
    const n = parseInt(String(t.number || '').replace(/\D/g, ''), 10);
    if (isFinite(n) && n > m) m = n;
  }
  return m;
}

/* ========================= rates & conversion ========================= */
function midRates(rates) {
  const r = rates || state.rates;
  const o = {};
  for (const c of CUR_ORDER) o[c] = (Number(r[c].buy) + Number(r[c].sell)) / 2;
  return o;
}
function eq(t, target) {
  if (target === t.currency) return t.amount;
  return (t.amount / t.rates[t.currency]) * t.rates[target];
}
function findTransfer(id) { return state.transfers.find((t) => t.id === id) || null; }
function byNewest(a, b) { return b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0); }
function computeTotals(list) {
  const out = {};
  for (const c of CUR_ORDER) out[c] = { sum: 0, count: 0 };
  for (const t of list) {
    if (!out[t.currency]) out[t.currency] = { sum: 0, count: 0 };
    out[t.currency].sum += Number(t.amount) || 0;
    out[t.currency].count += 1;
  }
  return out;
}
function nextNumber() {
  const set = new Set(state.transfers.map((t) => t.number));
  let n = (state.counter || 1000) + 1;
  let num = 'HW-' + n;
  while (set.has(num)) { n++; num = 'HW-' + n; }
  return num;
}

/* ========================= backup helpers ========================= */
function snapshotData(st) {
  return {
    rates: JSON.parse(JSON.stringify(st.rates)),
    rateHistory: JSON.parse(JSON.stringify(st.rateHistory || [])),
    transfers: JSON.parse(JSON.stringify(st.transfers)),
    counter: st.counter,
    settings: JSON.parse(JSON.stringify(st.settings)),
  };
}
function wrapData(data, createdAt) {
  return { app: 'SarrafPro', format: 'sarrafpro-backup', version: 1, createdAt, data };
}
function backupFilename(ts, encrypted) {
  return `sarrafpro-backup-${fileStamp(ts)}${encrypted ? '-enc' : ''}.json`;
}
function downloadText(text, filename, mime) {
  const blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
function b64FromBytes(bytes) {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(s);
}
function bytesFromB64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function encryptData(dataObj, password) {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, baseKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(dataObj)));
  return {
    app: 'SarrafPro', format: 'sarrafpro-backup', version: 1, createdAt: Date.now(), encrypted: true,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: 150000, salt: b64FromBytes(salt) },
    cipher: { name: 'AES-GCM', iv: b64FromBytes(iv) },
    ciphertext: b64FromBytes(new Uint8Array(ct)),
  };
}
async function decryptData(obj, password) {
  const enc = new TextEncoder();
  const salt = bytesFromB64(obj.kdf.salt);
  const iv = bytesFromB64(obj.cipher.iv);
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: obj.kdf.iterations || 150000, hash: obj.kdf.hash || 'SHA-256' }, baseKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, bytesFromB64(obj.ciphertext));
  return JSON.parse(new TextDecoder().decode(pt));
}
function retentionLimit() {
  const r = state.settings.retention;
  if (r === 'all') return 50;
  const n = parseInt(r, 10);
  return isFinite(n) && n > 0 ? n : 10;
}
function pruneBackups() {
  const limit = retentionLimit();
  if (state.backups.length > limit) state.backups = state.backups.slice(0, limit);
}
function backupStatus() {
  const s = state.settings; const last = s.backupLastAt; const days = INTERVALS[s.autoBackup] || 0;
  if (!last) {
    return { has: false, overdue: true, label: 'ثبت نشده', cls: 'warn', ago: 'بدون بکاپ', lastText: 'هنوز بکاپی تهیه نشده است', nextText: days ? 'پس از اولین بکاپ' : 'غیرفعال' };
  }
  const since = Date.now() - last;
  const overdue = days ? since >= days * DAY : since >= 7 * DAY;
  const nextTs = days ? last + days * DAY : null;
  return {
    has: true, overdue,
    label: overdue ? (days ? 'عقب‌مانده' : 'قدیمی') : 'به‌روز',
    cls: overdue ? 'warn' : 'ok',
    ago: timeAgo(last),
    lastText: fmtTime(last),
    nextText: days ? (nextTs <= Date.now() ? 'موعد فرا رسیده است' : fmtTime(nextTs)) : 'غیرفعال',
  };
}

async function createBackup({ download = true } = {}) {
  const s = state.settings; const now = Date.now();
  let payload, encrypted = false;
  try {
    if (s.backupPassword) {
      if (!(window.crypto && crypto.subtle)) throw new Error('crypto-unavailable');
      payload = JSON.stringify(await encryptData(wrapData(snapshotData(state), now), s.backupPassword));
      encrypted = true;
    } else {
      payload = JSON.stringify(wrapData(snapshotData(state), now));
    }
    state.backups.unshift({ id: uid(), createdAt: now, size: payload.length, encrypted, count: state.transfers.length, payload });
    pruneBackups();
    s.backupLastAt = now; s.backupLastOk = true;
    saveState();
    if (download) {
      downloadText(payload, backupFilename(now, encrypted));
      state.backups[0].downloaded = true;
      saveState();
    }
    return { ok: true, payload, encrypted, filename: backupFilename(now, encrypted) };
  } catch (err) {
    s.backupLastOk = false; saveState();
    throw err;
  }
}

async function doCreateBackup(download) {
  try {
    const res = await createBackup({ download });
    if (download) toast(`بکاپ با موفقیت تهیه و دانلود شد: ${fa(res.filename)}`);
    applyRoute();
  } catch (err) {
    toast('تهیه بکاپ ناموفق بود. دوباره تلاش کنید.', 'err');
    applyRoute();
  }
}

async function checkAutoBackup() {
  if (!state || autoBusy) return;
  const s = state.settings; const days = INTERVALS[s.autoBackup] || 0;
  if (!days) return;
  const last = s.backupLastAt || 0;
  if (Date.now() - last < days * DAY) return;
  autoBusy = true;
  try {
    await createBackup({ download: false });
    if (route === 'dashboard' || route === 'backup') applyRoute();
    updateSidebarStatus();
    // Download the fresh auto backup silently is not possible without gesture; keep it in list.
    if (s.notificationsOn && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('صراف‌پرو — بکاپ خودکار', { body: 'بکاپ خودکار با موفقیت انجام شد.' }); } catch (e) { /* ignore */ }
    }
    toast('بکاپ خودکار با موفقیت انجام شد.', 'ok');
  } catch (err) {
    if (s.notificationsOn && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('صراف‌پرو — بکاپ ناموفق', { body: 'بکاپ خودکار انجام نشد. لطفاً وضعیت حافظه مرورگر را بررسی کنید.' }); } catch (e) { /* ignore */ }
    }
    toast('بکاپ خودکار ناموفق بود.', 'err');
  } finally { autoBusy = false; }
}

function validateBackupData(data) {
  if (!data || typeof data !== 'object') return false;
  if (!Array.isArray(data.transfers)) return false;
  if (!data.rates || typeof data.rates !== 'object') return false;
  for (const c of CUR_ORDER) {
    const r = data.rates[c];
    if (!r || !isFinite(Number(r.buy)) || !isFinite(Number(r.sell))) return false;
  }
  for (const t of data.transfers) {
    if (!t || typeof t.number !== 'string' || !t.rates || !isFinite(Number(t.amount))) return false;
  }
  return true;
}

async function restoreFromText(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { toast('فایل بکاپ معتبر نیست.', 'err'); return; }
  if (!obj || obj.format !== 'sarrafpro-backup') { toast('این فایل، فایل بکاپ صراف‌پرو نیست.', 'err'); return; }
  let wrapped;
  if (obj.encrypted) {
    if (!(window.crypto && crypto.subtle)) { toast('مرورگر شما از رمزگشایی پشتیبانی نمی‌کند.', 'err'); return; }
    const pw = await askInput({
      title: 'رمز بکاپ', text: 'این فایل بکاپ رمزگذاری شده است. برای بازیابی، رمز عبور بکاپ را وارد کنید.',
      type: 'password', placeholder: 'رمز عبور بکاپ', confirmLabel: 'باز کردن', validate: (v) => v.trim().length > 0, errorMsg: 'رمز عبور را وارد کنید.',
    });
    if (pw === null) return;
    try { wrapped = await decryptData(obj, pw.trim()); }
    catch (e) { toast('رمز عبور نادرست است یا فایل آسیب دیده است.', 'err'); return; }
  } else {
    wrapped = obj;
  }
  const data = wrapped && wrapped.data ? wrapped.data : null;
  if (!validateBackupData(data)) { toast('محتوای فایل بکاپ ناقص یا خراب است.', 'err'); return; }
  const created = wrapped.createdAt || obj.createdAt;
  const ok = await askConfirm({
    title: 'بازیابی اطلاعات',
    text: `این بکاپ مربوط به ${fmtTime(created || Date.now())} است و شامل <b>${fa(data.transfers.length)}</b> حواله می‌باشد. اطلاعات فعلی با این بکاپ جایگزین می‌شود. قبل از جایگزینی، از اطلاعات فعلی یک فایل بکاپ ایمنی دانلود می‌شود.`,
    confirmLabel: 'بازیابی اطلاعات', danger: false,
  });
  if (!ok) return;
  // safety backup first
  try {
    const safety = JSON.stringify(wrapData(snapshotData(state), Date.now()));
    downloadText(safety, `sarrafpro-safety-${fileStamp(Date.now())}.json`);
  } catch (e) { toast('تهیه بکاپ ایمنی ناموفق بود؛ بازیابی متوقف شد.', 'err'); return; }
  const prevLastAt = state.settings.backupLastAt;
  const prevBackups = state.backups;
  const merged = { ...defaultSettings(), ...(data.settings || {}), decimals: { ...defaultSettings().decimals, ...((data.settings || {}).decimals || {}) } };
  merged.backupLastAt = prevLastAt;
  state.rates = data.rates;
  state.rateHistory = Array.isArray(data.rateHistory) ? data.rateHistory : [];
  state.transfers = data.transfers;
  state.settings = merged;
  state.backups = prevBackups;
  state.counter = Math.max(Number(data.counter) || 1000, maxNumber(state.transfers));
  saveState();
  closeModal();
  applyTheme();
  refreshAfterChange();
  if (route !== 'dashboard') { location.hash = '#/dashboard'; } else { applyRoute(); }
  toast('اطلاعات با موفقیت بازیابی شد.');
}

/* ========================= toasts & modals ========================= */
function toast(msg, type = 'ok') {
  const root = $('toast-root'); if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  const ico = type === 'ok' ? 'check' : type === 'warn' ? 'alert' : 'close';
  el.innerHTML = `<span class="t-ico">${icon(ico, 17)}</span><span>${msg}</span>`;
  root.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 240); }, 3400);
}
function openModal(html, cls = '') {
  $('modal-root').innerHTML = `<div class="modal-overlay" data-overlay="1"><div class="modal ${cls}">${html}</div></div>`;
}
function closeModal() { $('modal-root').innerHTML = ''; }
function modalHead(title, sub = '') {
  return `<div class="modal-head"><h3>${title}${sub ? ` <span class="muted small" style="font-weight:400">${sub}</span>` : ''}</h3><button type="button" class="modal-close" data-action="close-modal" aria-label="بستن">${icon('close', 17)}</button></div>`;
}
function askConfirm({ title, text, confirmLabel = 'تأیید', danger = false }) {
  return new Promise((resolve) => {
    openModal(`${modalHead(title)}<div class="modal-body"><div style="font-size:13px;line-height:1.9" class="muted">${text}</div></div><div class="modal-foot"><button type="button" class="btn btn-ghost" id="cf-no">انصراف</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="cf-yes">${confirmLabel}</button></div>`, 'small');
    const done = (v) => { closeModal(); resolve(v); };
    $('cf-no').onclick = () => done(false);
    $('cf-yes').onclick = () => done(true);
  });
}
function askInput({ title, text = '', placeholder = '', type = 'text', confirmLabel = 'تأیید', inputmode = '', validate = null, errorMsg = '' }) {
  return new Promise((resolve) => {
    openModal(`${modalHead(title)}<div class="modal-body">${text ? `<p class="muted" style="font-size:12.5px;line-height:1.9;margin-bottom:12px">${text}</p>` : ''}<input class="input" id="ai-in" type="${type}" placeholder="${esc(placeholder)}" ${inputmode ? `inputmode="${inputmode}"` : ''} autocomplete="off"><div id="ai-err" style="display:none;color:var(--danger);font-size:11.5px;margin-top:7px;font-weight:500">${esc(errorMsg)}</div></div><div class="modal-foot"><button type="button" class="btn btn-ghost" id="ai-no">انصراف</button><button type="button" class="btn btn-primary" id="ai-yes">${confirmLabel}</button></div>`, 'small');
    const input = $('ai-in');
    const submit = () => {
      const v = input.value;
      if (validate && !validate(v)) {
        $('ai-err').style.display = 'block'; input.classList.add('err'); input.focus(); return;
      }
      closeModal(); resolve(v);
    };
    $('ai-no').onclick = () => { closeModal(); resolve(null); };
    $('ai-yes').onclick = submit;
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    setTimeout(() => input.focus(), 60);
  });
}

/* ========================= shell & routing ========================= */
const ROUTES = {
  dashboard: { title: 'داشبورد', sub: 'نمای کلی فعالیت صرافی', render: renderDashboard },
  new: { title: 'ثبت حواله', sub: 'ثبت، ویرایش و محاسبه خودکار معادل ارزها', render: renderNewTransfer },
  transfers: { title: 'فهرست حواله‌ها', sub: 'جستجو، فیلتر و مدیریت حواله‌های ثبت‌شده', render: renderTransfers },
  rates: { title: 'مدیریت نرخ اسعار', sub: 'تنظیم نرخ خرید و فروش ارزها در برابر دالر', render: renderRates },
  reports: { title: 'گزارش‌ها', sub: 'گزارش دوره‌ای، چاپ و خروجی PDF و Excel', render: renderReports },
  backup: { title: 'بکاپ‌گیری و بازیابی', sub: 'محافظت از اطلاعات و بازیابی نسخه پشتیبان', render: renderBackup },
  settings: { title: 'تنظیمات', sub: 'ظاهر، امنیت، ارقام اعشار و اطلاعات برنامه', render: renderSettings },
};
const NAV = [
  ['dashboard', 'داشبورد', 'grid'],
  ['new', 'ثبت حواله جدید', 'plus'],
  ['transfers', 'فهرست حواله‌ها', 'list'],
  ['rates', 'مدیریت نرخ اسعار', 'coins'],
  ['reports', 'گزارش‌ها', 'chart'],
  ['backup', 'بکاپ‌گیری', 'shield'],
  ['settings', 'تنظیمات', 'sliders'],
];

function buildShell() {
  const navHtml = NAV.map(([key, label, ic]) => `<a href="#/${key}" data-nav="${key}">${icon(ic, 18)}<span>${label}</span>${key === 'transfers' ? `<span class="badge" id="nav-count">${fa(state.transfers.length)}</span>` : ''}</a>`).join('');
  $('app').innerHTML = `
    <div class="app-shell">
      <aside class="sidebar" id="sidebar">
        <div class="brand">
          <div class="brand-mark">ص</div>
          <div><div class="brand-name">صراف‌پرو</div><div class="brand-sub">مدیریت حواله و تبادله اسعار</div></div>
        </div>
        <div class="demo-badge"><i></i>نسخه نمایشی</div>
        <div class="nav-label">منوی اصلی</div>
        <nav class="nav">${navHtml}</nav>
        <div class="sidebar-foot">
          <div class="side-status" id="side-status"></div>
          <div class="side-version">نسخه ${fa(APP_VERSION)} · آفلاین</div>
        </div>
      </aside>
      <div class="scrim" id="scrim" data-action="close-sidebar"></div>
      <div class="main">
        <header class="topbar">
          <button type="button" class="icon-btn menu-btn" data-action="toggle-sidebar" aria-label="منو">${icon('menu', 19)}</button>
          <div class="topbar-title"><h1 id="page-title"></h1><p id="page-sub"></p></div>
          <div class="topbar-actions">
            <span class="date-chip">${icon('calendar', 15)} ${afghanDate(todayIso())}</span>
            <button type="button" class="icon-btn" id="theme-btn" data-action="toggle-theme" title="تغییر حالت روشن/تاریک"></button>
            <button type="button" class="icon-btn" data-action="lock" title="قفل برنامه">${icon('lock', 18)}</button>
          </div>
        </header>
        <main class="content" id="page"></main>
      </div>
    </div>`;
}

function closeSidebar() {
  const s = $('sidebar'); const sc = $('scrim');
  if (s) s.classList.remove('open');
  if (sc) sc.classList.remove('show');
}
function effectiveTheme() {
  const t = state.settings.theme;
  if (t === 'auto') return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  return t === 'dark' ? 'dark' : 'light';
}
function applyTheme() {
  const th = effectiveTheme();
  document.documentElement.setAttribute('data-theme', th);
  const btn = $('theme-btn');
  if (btn) btn.innerHTML = icon(th === 'dark' ? 'sun' : 'moon', 18);
}
function updateSidebarStatus() {
  const el = $('side-status'); if (!el) return;
  const b = backupStatus();
  el.innerHTML = `<div class="row"><span class="dot ${b.overdue || !b.has ? 'warn' : ''}"></span>وضعیت بکاپ: ${b.label}</div><div class="sub">${b.has ? 'آخرین بکاپ: ' + b.ago : 'هنوز بکاپی تهیه نشده'}</div>`;
}
function updateNavCount() {
  const el = $('nav-count'); if (el) el.textContent = fa(state.transfers.length);
}
function refreshAfterChange() {
  updateNavCount(); updateSidebarStatus();
  if (route === 'transfers') updateTransfersTable();
  else if (route === 'new') applyRoute();
  else applyRoute();
}

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const r = h.split('/')[0] || 'dashboard';
  return ROUTES[r] ? r : 'dashboard';
}
function applyRoute() {
  route = parseHash();
  if (route !== 'new') editTransferId = null;
  if (route !== 'reports') { /* keep report state */ }
  const r = ROUTES[route];
  $('page-title').textContent = r.title;
  $('page-sub').textContent = r.sub;
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === route));
  $('page').innerHTML = r.render();
  closeSidebar();
  window.scrollTo(0, 0);
  updateSidebarStatus();
  updateNavCount();
  applyTheme();
  if (route === 'new') initNew();
  else if (route === 'transfers') updateTransfersTable();
  else if (route === 'reports') updateReportBody();
}

/* ========================= shared render pieces ========================= */
function totalsTilesHtml(totals) {
  return CUR_ORDER.map((c) => `
    <div class="total-tile">
      <div class="top">${curBadge(c)}<span class="cnt">${fa(totals[c].count)} حواله</span></div>
      <div class="val">${fmtMoney(totals[c].sum, c)}</div>
      <div class="unit">${CUR[c].short}</div>
    </div>`).join('');
}
function tableEmpty(iconName, title, sub) {
  return `<div class="empty"><div class="empty-ico">${icon(iconName, 24)}</div><h4>${title}</h4><p>${sub}</p></div>`;
}

/* ========================= dashboard ========================= */
function renderDashboard() {
  const list = state.transfers;
  const today = todayIso();
  const todayCount = list.filter((t) => t.date === today).length;
  const totals = computeTotals(list);
  const recent = [...list].sort(byNewest).slice(0, 5);
  const bs = backupStatus();

  const topCur = CUR_ORDER.map((c) => ({ c, count: totals[c].count, sum: totals[c].sum })).sort((a, b) => b.count - a.count)[0];
  const hasAny = list.length > 0;

  // last 7 days chart
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const iso = daysAgoIso(i);
    const cnt = list.filter((t) => t.date === iso).length;
    days.push({ iso, cnt, label: WEEKDAYS[new Date(iso + 'T00:00:00').getDay()], isToday: iso === today });
  }
  const maxCnt = Math.max(1, ...days.map((d) => d.cnt));
  const bars = days.map((d) => `
    <div class="bar-col">
      <div class="bar-track"><div class="bar ${d.cnt ? 'has' : ''} ${d.isToday ? 'today' : ''}" style="height:${Math.min(100, Math.max(6, Math.round((d.cnt / maxCnt) * 100)))}%">${d.cnt ? `<span>${fa(d.cnt)}</span>` : ''}</div></div>
      <div class="bar-lab">${d.isToday ? 'امروز' : d.label}</div>
    </div>`).join('');

  const ratesHtml = CUR_ORDER.map((c) => {
    const r = state.rates[c];
    const mid = (Number(r.buy) + Number(r.sell)) / 2;
    return `
      <div class="rate-row">
        ${curBadge(c)}
        <div class="info">
          <div class="name">${CUR[c].name}</div>
          <div class="code">${c === 'USD' ? 'ارز مبنا' : `خرید ${fmtRate(r.buy)} · فروش ${fmtRate(r.sell)}`}</div>
        </div>
        <div class="vals">
          <div class="mid">${c === 'USD' ? '۱ دالر' : `${fmtRate(mid)} ${CUR[c].short}`}</div>
          <div class="bs">${c === 'USD' ? 'ثابت' : 'برای ۱ دالر'}</div>
        </div>
      </div>`;
  }).join('');

  const recentHtml = recent.length ? `
    <div class="table-wrap">
      <table class="tbl" style="min-width:460px">
        <thead><tr><th>شماره</th><th>فرستنده ← گیرنده</th><th>مبلغ اصلی</th><th>تاریخ</th><th></th></tr></thead>
        <tbody>${recent.map((t) => `
          <tr>
            <td><span class="ltr num">${esc(t.number)}</span></td>
            <td><div style="font-weight:700">${esc(t.sender)}</div><div class="sub">به ${esc(t.receiver)}</div></td>
            <td><div class="num">${fmtMoney(t.amount, t.currency)} <span class="sub">${CUR[t.currency].short}</span></div></td>
            <td class="nowrap">${afghanDate(t.date)}</td>
            <td class="actions-cell"><div class="actions"><button type="button" class="btn-icon" data-action="view-transfer" data-id="${t.id}" title="مشاهده جزئیات">${icon('eye', 17)}</button></div></td>
          </tr>`).join('')}</tbody>
      </table>
    </div>` : tableEmpty('receipt', 'هنوز حواله‌ای ثبت نشده', 'برای شروع، اولین حواله را ثبت کنید.');

  return `
    <div class="page-head"><div><h2>داشبورد حواله‌داری منصور</h2></div></div>
    <div class="demo-banner">${icon('info', 17)}<span>این یک نسخه نمایشی است؛ تمام اطلاعات فقط در همین مرورگر ذخیره می‌شود و برنامه بدون اینترنت هم کار می‌کند.</span></div>
    <div class="kpis">
      <div class="card kpi">
        <div class="kpi-ico green">${icon('list', 21)}</div>
        <div><div class="kpi-label">کل حواله‌ها</div><div class="kpi-value">${fa(list.length)}</div><div class="kpi-sub">حواله ثبت‌شده</div></div>
      </div>
      <div class="card kpi">
        <div class="kpi-ico gold">${icon('calendar', 21)}</div>
        <div><div class="kpi-label">حواله‌های امروز</div><div class="kpi-value">${fa(todayCount)}</div><div class="kpi-sub">${afghanDate(today)}</div></div>
      </div>
      <div class="card kpi">
        <div class="kpi-ico blue">${icon('wallet', 21)}</div>
        <div><div class="kpi-label">پرمعامله‌ترین ارز</div><div class="kpi-value ${hasAny ? 'text' : ''}">${hasAny ? CUR[topCur.c].short : '—'}</div><div class="kpi-sub">${hasAny ? `${fa(topCur.count)} حواله · ${fmtMoney(topCur.sum, topCur.c)} ${CUR[topCur.c].short}` : 'هنوز حواله‌ای ثبت نشده'}</div></div>
      </div>
      <div class="card kpi clickable" data-action="goto" data-href="#/backup" title="مشاهده بکاپ‌گیری">
        <div class="kpi-ico ${bs.overdue ? 'gold' : 'gray'}">${icon('shield', 21)}</div>
        <div><div class="kpi-label">وضعیت بکاپ</div><div class="kpi-value text">${bs.label}</div><div class="kpi-sub">${bs.has ? `آخرین بکاپ: ${bs.ago}` : 'هنوز بکاپی تهیه نشده'}</div></div>
      </div>
    </div>

    <div class="dash-grid">
      <div class="dash-col">
        <section class="card">
          <div class="card-head"><div class="card-title">${icon('coins', 18)} مجموع حواله‌ها به تفکیک ارز</div></div>
          <div class="totals-grid">${totalsTilesHtml(totals)}</div>
        </section>
        <section class="card">
          <div class="card-head"><div class="card-title">${icon('receipt', 18)} آخرین حواله‌های ثبت‌شده</div><a class="link" href="#/transfers">مشاهده همه ${icon('arrowLeft', 14)}</a></div>
          ${recentHtml}
          <div style="height:8px"></div>
        </section>
      </div>
      <div class="dash-col">
        <section class="card">
          <div class="card-head"><div class="card-title">${icon('coins', 18)} نرخ فعلی اسعار</div><a class="link" href="#/rates">مدیریت نرخ‌ها ${icon('arrowLeft', 14)}</a></div>
          <div class="card-sub">نرخ‌ها در برابر ۱ دالر امریکایی</div>
          <div class="rates-list">${ratesHtml}</div>
        </section>
        <section class="card">
          <div class="card-head"><div class="card-title">${icon('chart', 18)} فعالیت ۷ روز اخیر</div></div>
          <div class="chart-wrap"><div class="chart">${bars}</div></div>
        </section>
      </div>
    </div>`;
}

/* ========================= new / edit transfer ========================= */
function renderNewTransfer() {
  const t = editTransferId ? findTransfer(editTransferId) : null;
  const cur = t ? t.currency : newCurrency;
  newCurrency = cur;
  const date = t ? t.date : todayIso();
  const number = t ? t.number : nextNumber();
  const pills = CUR_ORDER.map((c) => `
    <button type="button" class="cur-pill ${c === cur ? 'active' : ''}" data-action="pick-currency" data-cur="${c}">
      <span class="ab">${c}</span><span>${CUR[c].short}</span>
    </button>`).join('');

  return `
    <div class="new-grid">
      <section class="card">
        <div class="card-head">
          <div class="card-title">${icon(t ? 'edit' : 'plus', 18)} ${t ? 'ویرایش حواله' : 'ثبت حواله جدید'} ${t ? `<span class="pill gold">${esc(t.number)}</span>` : ''}</div>
        </div>
        <div class="card-pad">
          <div class="form-grid">
            <div class="field" id="fw-date">
              <label>تاریخ حواله</label>
              <input class="input" type="date" id="f-date" value="${date}">
              <div class="error"></div>
            </div>
            <div class="field" id="fw-number">
              <label>شماره حواله <span class="opt">(خودکار و یکتا)</span></label>
              <input class="input ltr" type="text" id="f-number" value="${esc(number)}" readonly>
            </div>
            <div class="field" id="fw-sender">
              <label>نام فرستنده</label>
              <input class="input" type="text" id="f-sender" placeholder="مثلاً احمد ولی ارشام" value="${t ? esc(t.sender) : ''}" autocomplete="off">
              <div class="error"></div>
            </div>
            <div class="field" id="fw-receiver">
              <label>نام گیرنده</label>
              <input class="input" type="text" id="f-receiver" placeholder="مثلاً محمد یوسف نوری" value="${t ? esc(t.receiver) : ''}" autocomplete="off">
              <div class="error"></div>
            </div>
            <div class="field" id="fw-father">
              <label>ولد <span class="opt">(نام پدر گیرنده)</span></label>
              <input class="input" type="text" id="f-father" placeholder="مثلاً عبدالرحیم" value="${t ? esc(t.father || '') : ''}" autocomplete="off">
            </div>
            <div class="field" id="fw-amount">
              <label>مبلغ حواله</label>
              <input class="input" type="text" id="f-amount" inputmode="decimal" placeholder="مبلغ را وارد کنید" value="${t ? String(t.amount) : ''}" autocomplete="off">
              <div class="error"></div>
            </div>
            <div class="field full">
              <label>نوع ارز اصلی حواله</label>
              <div class="currency-pills" id="cur-pills">${pills}</div>
            </div>
            <div class="field full">
              <label>توضیحات و یادداشت <span class="opt">(اختیاری)</span></label>
              <textarea class="input" id="f-note" placeholder="هر توضیح اضافی درباره این حواله...">${t ? esc(t.note || '') : ''}</textarea>
            </div>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-primary btn-lg" data-action="save-transfer">${icon('save', 17)} ${t ? 'ذخیره تغییرات' : 'ذخیره حواله'}</button>
            ${t
              ? `<button type="button" class="btn btn-ghost" data-action="cancel-edit">انصراف</button>`
              : `<button type="button" class="btn btn-ghost" data-action="reset-form">${icon('refresh', 16)} پاک کردن فرم</button>`}
            <span class="muted small" style="margin-inline-start:auto">${t ? 'نرخ‌های ثبت‌شده حواله تغییر نمی‌کنند.' : 'شماره حواله به‌صورت خودکار تولید می‌شود.'}</span>
          </div>
        </div>
      </section>

      <aside class="card preview-card">
        <div class="card-head"><div class="card-title">${icon('refresh', 18)} معادل ارزها</div><span class="pill ${t ? 'gold' : 'ok'}"><i></i>${t ? 'نرخ زمان ثبت' : 'نرخ زنده'}</span></div>
        <div id="preview-body"></div>
      </aside>
    </div>`;
}

function initNew() {
  const t = editTransferId ? findTransfer(editTransferId) : null;
  previewSnapshot = t ? t.rates : midRates();
  updatePreview();
}

function updatePreview() {
  const el = $('preview-body'); if (!el) return;
  const cur = newCurrency;
  const snap = previewSnapshot || midRates();
  const amt = parseNum(($('f-amount') || {}).value || '');
  const has = isFinite(amt) && amt > 0;

  const rows = CUR_ORDER.map((code) => {
    let v = 0;
    if (has) v = code === cur ? amt : (amt / snap[cur]) * snap[code];
    return `
      <div class="preview-row ${code === cur ? 'is-main' : ''}">
        ${curBadge(code)}
        <div class="info">
          <div class="name">${CUR[code].name}</div>
          <div class="sub">${code === 'USD' ? 'ارز مبنا' : `۱ دالر = ${fmtRate(snap[code])} ${CUR[code].short}`}</div>
        </div>
        <div class="eq">${has ? fmtMoney(v, code) : '—'}${has ? ` <span class="unit">${CUR[code].short}</span>` : ''}</div>
      </div>`;
  }).join('');

  el.innerHTML = `
    <div class="preview-amount">
      <div class="lbl">مبلغ حواله به ${CUR[cur].short}</div>
      <div class="val">${has ? fmtMoney(amt, cur) : '۰'} <span class="unit">${CUR[cur].short}</span></div>
    </div>
    <div class="preview-list">${rows}</div>
    <div class="preview-note">معادل‌ها بر اساس <b>نرخ میانی</b> (میانگین خرید و فروش) محاسبه می‌شوند. نرخ‌های استفاده‌شده همراه حواله ذخیره می‌شود و با تغییر نرخ بازار، محاسبات قبلی تغییر نمی‌کند.</div>`;
}

function resetNewForm() {
  const g = (id) => $(id);
  if (!g('f-sender')) return;
  ['f-sender', 'f-receiver', 'f-father', 'f-amount', 'f-note'].forEach((id) => { g(id).value = ''; });
  g('f-date').value = todayIso();
  g('f-number').value = nextNumber();
  document.querySelectorAll('.field.invalid').forEach((fw) => fw.classList.remove('invalid'));
  document.querySelectorAll('.input.err').forEach((i) => i.classList.remove('err'));
  previewSnapshot = midRates();
  updatePreview();
  g('f-sender').focus();
}

function saveTransfer() {
  const t = editTransferId ? findTransfer(editTransferId) : null;
  const g = (id) => $(id);
  if (!g('f-sender')) return;
  const date = g('f-date').value;
  const sender = g('f-sender').value.trim();
  const receiver = g('f-receiver').value.trim();
  const father = g('f-father').value.trim();
  const amt = parseNum(g('f-amount').value);
  const note = g('f-note').value.trim();
  let ok = true;
  const setErr = (fid, msg) => {
    const fw = $('fw-' + fid); const inp = g('f-' + fid);
    if (!fw || !inp) return;
    fw.classList.toggle('invalid', !!msg);
    inp.classList.toggle('err', !!msg);
    if (msg) { const e = fw.querySelector('.error'); if (e) e.textContent = msg; ok = false; }
  };
  setErr('date', date ? '' : 'تاریخ حواله را انتخاب کنید.');
  setErr('sender', sender ? '' : 'نام فرستنده را وارد کنید.');
  setErr('receiver', receiver ? '' : 'نام گیرنده را وارد کنید.');
  setErr('amount', (isFinite(amt) && amt > 0) ? '' : 'مبلغ حواله باید بزرگ‌تر از صفر باشد.');
  if (!ok) { toast('لطفاً خطاهای فرم را اصلاح کنید.', 'warn'); return; }

  if (t) {
    Object.assign(t, { date, sender, receiver, father, amount: amt, currency: newCurrency, note, updatedAt: Date.now() });
    saveState();
    editTransferId = null;
    toast(`حواله ${esc(t.number)} به‌روز شد.`);
    location.hash = '#/transfers';
    return;
  }
  const number = g('f-number').value.trim() || nextNumber();
  if (state.transfers.some((x) => x.number === number)) {
    g('f-number').value = nextNumber();
    toast('شماره حواله تکراری است؛ شماره جدید تولید شد. دوباره ذخیره کنید.', 'warn');
    return;
  }
  const rec = {
    id: uid(), number, date, sender, receiver, father,
    amount: amt, currency: newCurrency, note,
    rates: midRates(), createdAt: Date.now(), updatedAt: Date.now(),
  };
  state.transfers.push(rec);
  state.counter = Math.max(state.counter || 1000, maxNumber([rec]));
  saveState();
  toast(`حواله <span class="ltr">${esc(number)}</span> با موفقیت ثبت شد.`);
  updateNavCount(); updateSidebarStatus();
  g('f-sender').value = ''; g('f-receiver').value = ''; g('f-father').value = ''; g('f-amount').value = ''; g('f-note').value = '';
  g('f-date').value = todayIso();
  g('f-number').value = nextNumber();
  previewSnapshot = midRates();
  updatePreview();
  g('f-sender').focus();
}

/* ========================= transfers list ========================= */
function renderTransfers() {
  const f = listFilters;
  const curOpts = `<option value="">همه ارزها</option>` + CUR_ORDER.map((c) => `<option value="${c}" ${f.cur === c ? 'selected' : ''}>${CUR[c].name} (${c})</option>`).join('');
  const sortOpts = [['newest', 'جدیدترین'], ['oldest', 'قدیمی‌ترین'], ['amount_desc', 'بیشترین مبلغ'], ['amount_asc', 'کمترین مبلغ']]
    .map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${l}</option>`).join('');
  return `
    <section class="card">
      <div class="toolbar">
        <div class="tb-field grow">
          <label>جستجو</label>
          <div class="input-wrap"><span class="in-ico">${icon('search', 16)}</span><input class="input" type="text" id="tr-q" placeholder="نام فرستنده، نام گیرنده یا شماره حواله..." value="${esc(f.q)}" autocomplete="off"></div>
        </div>
        <div class="tb-field"><label>ارز اصلی</label><select class="input" id="tr-cur">${curOpts}</select></div>
        <div class="tb-field"><label>از تاریخ</label><input class="input" type="date" id="tr-from" value="${f.from}"></div>
        <div class="tb-field"><label>تا تاریخ</label><input class="input" type="date" id="tr-to" value="${f.to}"></div>
        <div class="tb-field"><label>مرتب‌سازی</label><select class="input" id="tr-sort">${sortOpts}</select></div>
        <button type="button" class="btn btn-ghost btn-sm" data-action="clear-filters">${icon('refresh', 15)} پاک کردن فیلترها</button>
      </div>
      <div id="tr-table"></div>
      <div class="table-foot"><span id="tr-count"></span><span>برای مشاهده جزئیات، روی دکمه چشم کلیک کنید.</span></div>
    </section>`;
}

function filteredTransfers() {
  const f = listFilters;
  const q = f.q.trim().toLowerCase();
  let items = state.transfers.filter((t) => {
    if (f.cur && t.currency !== f.cur) return false;
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    if (q) {
      const hay = [t.number, t.sender, t.receiver, t.father].map((v) => String(v || '').toLowerCase());
      if (!hay.some((v) => v.includes(q))) return false;
    }
    return true;
  });
  if (f.sort === 'oldest') items.sort((a, b) => -byNewest(a, b));
  else if (f.sort === 'amount_desc') items.sort((a, b) => eq(b, 'USD') - eq(a, 'USD'));
  else if (f.sort === 'amount_asc') items.sort((a, b) => eq(a, 'USD') - eq(b, 'USD'));
  else items.sort(byNewest);
  return items;
}

function updateTransfersTable() {
  const host = $('tr-table'); if (!host) return;
  const items = filteredTransfers();
  const cnt = $('tr-count');
  if (cnt) cnt.textContent = `نمایش ${fa(items.length)} از ${fa(state.transfers.length)} حواله`;
  if (!items.length) {
    const anyFilter = listFilters.q || listFilters.cur || listFilters.from || listFilters.to;
    host.innerHTML = tableEmpty('search', 'حواله‌ای یافت نشد', anyFilter ? 'فیلترها را تغییر دهید یا پاک کنید.' : 'برای شروع، اولین حواله را ثبت کنید.');
    return;
  }
  host.innerHTML = `
    <div class="table-wrap">
      <table class="tbl" style="min-width:860px">
        <thead><tr><th>شماره حواله</th><th>تاریخ</th><th>فرستنده</th><th>گیرنده</th><th>مبلغ اصلی</th><th>معادل (دالر / افغانی)</th><th></th></tr></thead>
        <tbody>${items.map((t) => `
          <tr>
            <td><span class="ltr num">${esc(t.number)}</span></td>
            <td class="nowrap">${afghanDate(t.date)}</td>
            <td><div style="font-weight:700">${esc(t.sender)}</div></td>
            <td><div style="font-weight:700">${esc(t.receiver)}</div><div class="sub">${t.father ? 'ولد: ' + esc(t.father) : ''}</div></td>
            <td><div class="num">${fmtMoney(t.amount, t.currency)}</div><div class="sub">${CUR[t.currency].name}</div></td>
            <td><div class="num">${fmtMoney(eq(t, 'USD'), 'USD')} <span class="sub">دالر</span></div><div class="sub">${fmtMoney(eq(t, 'AFN'), 'AFN')} افغانی</div></td>
            <td class="actions-cell"><div class="actions">
              <button type="button" class="btn-icon" data-action="view-transfer" data-id="${t.id}" title="مشاهده جزئیات">${icon('eye', 17)}</button>
              <button type="button" class="btn-icon" data-action="print-transfer" data-id="${t.id}" title="چاپ رسید">${icon('printer', 17)}</button>
              <button type="button" class="btn-icon gold" data-action="edit-transfer" data-id="${t.id}" title="ویرایش">${icon('edit', 17)}</button>
              <button type="button" class="btn-icon danger" data-action="delete-transfer" data-id="${t.id}" title="حذف">${icon('trash', 17)}</button>
            </div></td>
          </tr>`).join('')}</tbody>
      </table>
    </div>`;
}

function openTransferModal(id) {
  const t = findTransfer(id); if (!t) return;
  const eqRows = CUR_ORDER.map((c) => {
    const v = c === t.currency ? t.amount : eq(t, c);
    return `<tr class="${c === t.currency ? 'orig' : ''}"><td>${curBadge(c)} <span style="margin-inline-start:5px">${CUR[c].name}</span>${c === t.currency ? ' <span class="sub">(مبلغ اصلی)</span>' : ''}</td><td class="amt">${fmtMoney(v, c)} ${CUR[c].short}</td></tr>`;
  }).join('');
  const rateRows = CUR_ORDER.filter((c) => c !== 'USD').map((c) => `<tr><td>${CUR[c].name} <span class="ltr small muted">(${c})</span></td><td class="amt">${fmtRate(t.rates[c])} ${CUR[c].short}</td></tr>`).join('');
  openModal(`
    ${modalHead('جزئیات حواله', `<span class="ltr">${esc(t.number)}</span>`)}
    <div class="modal-body">
      <div class="detail-grid">
        <div class="detail-box"><div class="l">فرستنده</div><div class="v">${esc(t.sender)}</div></div>
        <div class="detail-box"><div class="l">گیرنده</div><div class="v">${esc(t.receiver)}<br><small>ولد: ${esc(t.father || '—')}</small></div></div>
        <div class="detail-box"><div class="l">تاریخ حواله</div><div class="v">${afghanDate(t.date)}<br><small class="ltr">${t.date}</small></div></div>
        <div class="detail-box"><div class="l">مبلغ اصلی</div><div class="v">${fmtMoney(t.amount, t.currency)} ${CUR[t.currency].short}<br><small>${CUR[t.currency].name} (${t.currency})</small></div></div>
        <div class="detail-box" style="grid-column:1/-1"><div class="l">توضیحات</div><div class="v" style="font-weight:400">${esc(t.note || '—')}</div></div>
      </div>
      <div class="section-lbl">${icon('coins', 15)} معادل ارزها (بر اساس نرخ زمان ثبت)</div>
      <table class="eq-table"><tbody>${eqRows}</tbody></table>
      <div class="section-lbl">${icon('chart', 15)} نرخ‌های استفاده‌شده (به ازای ۱ دالر)</div>
      <table class="eq-table"><tbody>${rateRows}</tbody></table>
    </div>
    <div class="modal-foot" style="justify-content:space-between">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-ghost btn-sm" data-action="edit-transfer" data-id="${t.id}">${icon('edit', 15)} ویرایش</button>
        <button type="button" class="btn btn-danger btn-sm" data-action="delete-transfer" data-id="${t.id}">${icon('trash', 15)} حذف</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-primary btn-sm" data-action="print-transfer" data-id="${t.id}">${icon('printer', 15)} چاپ رسید</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="close-modal">بستن</button>
      </div>
    </div>`, 'wide');
}

async function deleteTransfer(id) {
  const t = findTransfer(id); if (!t) return;
  const ok = await askConfirm({
    title: 'حذف حواله',
    text: `آیا از حذف حواله <b class="ltr">${esc(t.number)}</b> مربوط به <b>${esc(t.sender)}</b> مطمئن هستید؟ این عمل قابل بازگشت نیست.`,
    confirmLabel: 'حذف حواله', danger: true,
  });
  if (!ok) return;
  state.transfers = state.transfers.filter((x) => x.id !== id);
  saveState();
  closeModal();
  toast('حواله حذف شد.');
  if (route === 'new') { editTransferId = null; location.hash = '#/transfers'; return; }
  refreshAfterChange();
}

/* ========================= rates page ========================= */
function renderRates() {
  const cards = CUR_ORDER.filter((c) => c !== 'USD').map((c) => {
    const r = state.rates[c];
    const mid = (Number(r.buy) + Number(r.sell)) / 2;
    return `
      <div class="card rate-card">
        <div class="rate-card-head">
          ${curBadge(c, 'lg')}
          <div><div class="name">${CUR[c].name}</div><div class="meta">کد ارز: ${c} · آخرین تغییر: ${fmtTime(r.updated || Date.now())}</div></div>
        </div>
        <div class="rate-inputs">
          <div class="field"><label>نرخ خرید (در برابر ۱ دالر)</label><input class="input" type="text" inputmode="decimal" id="buy-${c}" value="${r.buy}" autocomplete="off"></div>
          <div class="field"><label>نرخ فروش (در برابر ۱ دالر)</label><input class="input" type="text" inputmode="decimal" id="sell-${c}" value="${r.sell}" autocomplete="off"></div>
        </div>
        <div class="rate-card-foot">
          <div class="rate-mid">نرخ میانی: <b>${fmtRate(mid)}</b> ${CUR[c].short} برای ۱ دالر</div>
          <button type="button" class="btn btn-soft btn-sm" data-action="save-rate" data-code="${c}">${icon('save', 15)} ذخیره نرخ</button>
        </div>
      </div>`;
  }).join('');

  const hist = [...(state.rateHistory || [])].sort((a, b) => b.time - a.time).slice(0, 15);
  const histHtml = hist.length ? `
    <div class="table-wrap">
      <table class="tbl" style="min-width:620px">
        <thead><tr><th>زمان</th><th>ارز</th><th>نرخ خرید (قبلی ← جدید)</th><th>نرخ فروش (قبلی ← جدید)</th></tr></thead>
        <tbody>${hist.map((h) => `
          <tr>
            <td class="nowrap">${fmtTime(h.time)}</td>
            <td>${curBadge(h.code)} <span style="margin-inline-start:5px">${CUR[h.code] ? CUR[h.code].short : h.code}</span></td>
            <td><span class="change-arrow"><span class="old">${fmtRate(h.oldBuy)}</span><span class="arr">←</span><span class="new">${fmtRate(h.newBuy)}</span></span></td>
            <td><span class="change-arrow"><span class="old">${fmtRate(h.oldSell)}</span><span class="arr">←</span><span class="new">${fmtRate(h.newSell)}</span></span></td>
          </tr>`).join('')}</tbody>
      </table>
    </div>` : tableEmpty('refresh', 'تاریخچه‌ای موجود نیست', 'با اولین تغییر نرخ، تاریخچه اینجا نمایش داده می‌شود.');

  return `
    <div class="rate-note">${icon('info', 18)}<div>نرخ‌ها <b>در برابر ۱ دالر امریکایی</b> تعریف می‌شوند و دالر به عنوان ارز مبنا ثابت و برابر ۱ است. تغییر نرخ‌ها فقط روی حواله‌های جدید اثر دارد؛ حواله‌های قبلی با نرخ زمان ثبت خود محاسبه می‌شوند.</div></div>
    <div class="rates-grid">${cards}</div>
    <section class="card" style="margin-top:16px">
      <div class="card-head"><div class="card-title">${icon('refresh', 18)} تاریخچه تغییرات نرخ‌ها</div></div>
      <div class="card-sub">۱۵ تغییر آخر</div>
      <div style="height:6px"></div>
      ${histHtml}
      <div style="height:8px"></div>
    </section>`;
}

function saveRate(code) {
  const buyInp = $('buy-' + code); const sellInp = $('sell-' + code);
  if (!buyInp || !sellInp) return;
  const buy = parseNum(buyInp.value); const sell = parseNum(sellInp.value);
  if (!(isFinite(buy) && buy > 0) || !(isFinite(sell) && sell > 0)) { toast('نرخ خرید و فروش باید عدد بزرگ‌تر از صفر باشد.', 'warn'); return; }
  if (sell < buy) { toast('نرخ فروش نمی‌تواند کمتر از نرخ خرید باشد.', 'warn'); return; }
  const r = state.rates[code];
  if (Number(r.buy) === buy && Number(r.sell) === sell) { toast('نرخی تغییر نکرده است.', 'warn'); return; }
  const now = Date.now();
  state.rateHistory.unshift({ time: now, code, oldBuy: Number(r.buy), oldSell: Number(r.sell), newBuy: buy, newSell: sell });
  if (state.rateHistory.length > 200) state.rateHistory.length = 200;
  r.buy = buy; r.sell = sell; r.updated = now;
  saveState();
  toast(`نرخ ${CUR[code].name} به‌روز شد.`);
  applyRoute();
}

/* ========================= reports ========================= */
function computeReport() {
  const today = todayIso(); const p = reportState.period;
  let from, to, label;
  if (p === 'today') { from = to = today; label = 'روزانه (امروز)'; }
  else if (p === 'week') { from = isoShift(today, -6); to = today; label = 'هفتگی (۷ روز اخیر)'; }
  else if (p === 'month') { from = isoShift(today, -29); to = today; label = 'ماهانه (۳۰ روز اخیر)'; }
  else if (p === 'year') { from = isoShift(today, -364); to = today; label = 'سالانه (۳۶۵ روز اخیر)'; }
  else {
    from = reportState.from || isoShift(today, -29);
    to = reportState.to || today;
    if (from > to) { const tmp = from; from = to; to = tmp; }
    label = 'بازه دلخواه';
  }
  const q = reportState.q.trim().toLowerCase();
  const items = state.transfers.filter((t) => {
    if (t.date < from || t.date > to) return false;
    if (q) {
      const hay = [t.number, t.sender, t.receiver, t.father].map((v) => String(v || '').toLowerCase());
      if (!hay.some((v) => v.includes(q))) return false;
    }
    return true;
  }).sort(byNewest);
  return { from, to, label, items };
}

function renderReports() {
  const periods = [['today', 'روزانه'], ['week', 'هفتگی'], ['month', 'ماهانه'], ['year', 'سالانه'], ['custom', 'بازه دلخواه']];
  const tabs = periods.map(([k, l]) => `<button type="button" class="seg-tab ${reportState.period === k ? 'active' : ''}" data-action="period" data-period="${k}">${l}</button>`).join('');
  const custom = reportState.period === 'custom' ? `
    <div class="tb-field"><label>از تاریخ</label><input class="input" type="date" id="rp-from" value="${reportState.from || isoShift(todayIso(), -29)}"></div>
    <div class="tb-field"><label>تا تاریخ</label><input class="input" type="date" id="rp-to" value="${reportState.to || todayIso()}"></div>` : '';
  return `
    <section class="card">
      <div class="card-head">
        <div class="card-title">${icon('chart', 18)} گزارش حواله‌ها</div>
        <div class="report-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="print-report">${icon('printer', 15)} چاپ گزارش</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="pdf-report">${icon('file', 15)} خروجی PDF</button>
          <button type="button" class="btn btn-soft btn-sm" data-action="excel-report">${icon('download', 15)} خروجی Excel</button>
        </div>
      </div>
      <div class="report-controls">
        <div class="tb-field"><label>دوره گزارش</label><div class="seg-tabs">${tabs}</div></div>
        ${custom}
        <div class="tb-field" style="flex:1;min-width:190px"><label>جستجو در گزارش</label><div class="input-wrap"><span class="in-ico">${icon('search', 16)}</span><input class="input" type="text" id="rp-q" placeholder="نام فرستنده، گیرنده یا شماره حواله..." value="${esc(reportState.q)}" autocomplete="off"></div></div>
      </div>
      <div class="report-range" id="rp-range"></div>
      <div id="rp-body"></div>
    </section>`;
}

function updateReportBody() {
  const rangeEl = $('rp-range'); const bodyEl = $('rp-body');
  if (!rangeEl || !bodyEl) return;
  const rp = computeReport();
  const totals = computeTotals(rp.items);
  rangeEl.innerHTML = `<span>${icon('calendar', 15)} ${rp.label} — از <b>${afghanDate(rp.from)}</b> تا <b>${afghanDate(rp.to)}</b> · تعداد نتایج: <b>${fa(rp.items.length)}</b></span>`;
  const rows = rp.items.length ? `
    <div class="table-wrap">
      <table class="tbl" style="min-width:720px">
        <thead><tr><th>شماره حواله</th><th>تاریخ</th><th>فرستنده</th><th>گیرنده</th><th>مبلغ اصلی</th><th>معادل دالر</th></tr></thead>
        <tbody>${rp.items.map((t) => `
          <tr>
            <td><span class="ltr num">${esc(t.number)}</span></td>
            <td class="nowrap">${afghanDate(t.date)}</td>
            <td>${esc(t.sender)}</td>
            <td>${esc(t.receiver)}</td>
            <td><span class="num">${fmtMoney(t.amount, t.currency)}</span> <span class="sub">${CUR[t.currency].short}</span></td>
            <td><span class="num">${fmtMoney(eq(t, 'USD'), 'USD')}</span> <span class="sub">دالر</span></td>
          </tr>`).join('')}</tbody>
      </table>
    </div>` : tableEmpty('chart', 'در این بازه حواله‌ای یافت نشد', 'دوره یا متن جستجو را تغییر دهید.');
  bodyEl.innerHTML = `
    <div class="report-summary">
      <div class="report-total">
        <div><div class="lbl">تعداد کل حواله‌ها در این گزارش</div><div class="big">${fa(rp.items.length)} حواله</div></div>
        <div class="lbl" style="max-width:420px">مبالغ ارزهای مختلف با هم جمع نمی‌شوند؛ مجموع هر ارز به صورت جداگانه نمایش داده می‌شود.</div>
      </div>
      <div class="totals-grid" style="padding:0;margin-bottom:12px">${totalsTilesHtml(totals)}</div>
    </div>
    ${rows}
    <div style="height:10px"></div>`;
}

function reportPrintHtml(rp) {
  const totals = computeTotals(rp.items);
  const tiles = CUR_ORDER.map((c) => `<div class="tile"><div class="n">${CUR[c].name} (${c}) · ${fa(totals[c].count)} حواله</div><div class="v">${fmtMoney(totals[c].sum, c)} ${CUR[c].short}</div></div>`).join('');
  const rows = rp.items.length ? rp.items.map((t) => `<tr>
      <td><span style="direction:ltr;display:inline-block">${esc(t.number)}</span></td>
      <td>${afghanDate(t.date)}</td>
      <td>${esc(t.sender)}</td>
      <td>${esc(t.receiver)}</td>
      <td class="amt">${fmtMoney(t.amount, t.currency)} ${CUR[t.currency].short}</td>
      <td class="amt">${fmtMoney(eq(t, 'USD'), 'USD')} دالر</td>
    </tr>`).join('') : `<tr><td colspan="6" style="text-align:center;color:#666">حواله‌ای در این بازه یافت نشد.</td></tr>`;
  return `
    <div class="pr-head">
      <div class="pr-brand"><div class="pr-mark">ص</div><div><div class="pr-brand-name">صراف‌پرو</div><div class="pr-brand-sub">خدمات حواله و تبادله اسعار</div></div></div>
      <div class="pr-title"><h1>گزارش حواله‌ها</h1><div class="meta">${rp.label}</div></div>
    </div>
    <div class="pr-meta-row">
      <span>بازه گزارش: <b>${afghanDate(rp.from)}</b> تا <b>${afghanDate(rp.to)}</b></span>
      <span>تعداد کل حواله‌ها: <b>${fa(rp.items.length)}</b></span>
      <span>تاریخ چاپ: <b>${fmtTime(Date.now())}</b></span>
    </div>
    <div class="pr-sec-title">مجموع حواله‌ها به تفکیک ارز</div>
    <div class="pr-sum">${tiles}</div>
    <div class="pr-sec-title">فهرست حواله‌ها</div>
    <table class="pr-tbl">
      <thead><tr><th>شماره حواله</th><th>تاریخ</th><th>فرستنده</th><th>گیرنده</th><th>مبلغ اصلی</th><th>معادل دالر</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="pr-foot"><span>صراف‌پرو — سیستم مدیریت حواله و تبادله اسعار</span><span>مبالغ ارزهای مختلف جداگانه گزارش شده‌اند.</span></div>`;
}

function printReportDoc(isPdf) {
  const rp = computeReport();
  doPrint(reportPrintHtml(rp));
  if (isPdf) toast('در پنجره چاپ، گزینه «ذخیره به PDF» را انتخاب کنید.', 'ok');
}

function excelReport() {
  const rp = computeReport();
  const csvCell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const lines = [];
  lines.push(['گزارش حواله‌ها — صراف‌پرو'].map(csvCell).join(','));
  lines.push(['بازه گزارش', afghanDate(rp.from, true), 'تا', afghanDate(rp.to, true)].map(csvCell).join(','));
  lines.push(['تعداد کل حواله‌ها', rp.items.length].map(csvCell).join(','));
  lines.push('');
  lines.push(['شماره حواله', 'تاریخ میلادی', 'تاریخ هجری شمسی', 'فرستنده', 'گیرنده', 'ولد', 'مبلغ', 'ارز', 'معادل دالر', 'توضیحات'].map(csvCell).join(','));
  for (const t of rp.items) {
    lines.push([
      t.number, t.date, afghanDate(t.date, true), t.sender, t.receiver, t.father || '',
      t.amount, t.currency, Number(eq(t, 'USD').toFixed(2)), t.note || '',
    ].map(csvCell).join(','));
  }
  lines.push('');
  lines.push(['مجموع به تفکیک ارز', 'تعداد', 'مجموع'].map(csvCell).join(','));
  const totals = computeTotals(rp.items);
  for (const c of CUR_ORDER) lines.push([`${CUR[c].name} (${c})`, totals[c].count, totals[c].sum].map(csvCell).join(','));
  const csv = '\uFEFF' + lines.join('\r\n');
  downloadText(csv, `sarrafpro-report-${todayIso()}.csv`, 'text/csv;charset=utf-8');
  toast('فایل Excel گزارش دانلود شد.');
}

/* ========================= backup page ========================= */
function renderBackup() {
  const s = state.settings; const bs = backupStatus();
  const intervalOpts = [['off', 'غیرفعال'], ['daily', 'هر روز'], ['3d', 'هر ۳ روز'], ['7d', 'هر ۷ روز'], ['15d', 'هر ۱۵ روز'], ['30d', 'هر ۳۰ روز']]
    .map(([v, l]) => `<option value="${v}" ${s.autoBackup === v ? 'selected' : ''}>${l}</option>`).join('');
  const retOpts = [['5', '۵ نسخه آخر'], ['10', '۱۰ نسخه آخر'], ['20', '۲۰ نسخه آخر'], ['all', 'همه نسخه‌ها']]
    .map(([v, l]) => `<option value="${v}" ${s.retention === v ? 'selected' : ''}>${l}</option>`).join('');

  const items = state.backups.length ? state.backups.map((b) => `
    <div class="backup-item">
      <div class="fi ${b.encrypted ? 'enc' : ''}">${icon(b.encrypted ? 'lock' : 'file', 18)}</div>
      <div class="info">
        <div class="t">بکاپ ${fmtTime(b.createdAt)} ${b.encrypted ? '<span class="pill gold" style="margin-inline-start:5px">رمزگذاری‌شده</span>' : ''}${b.downloaded ? '<span class="pill ok" style="margin-inline-start:5px">دانلودشده</span>' : '<span class="pill neutral" style="margin-inline-start:5px">داخل برنامه</span>'}</div>
        <div class="d">${fa(b.count)} حواله · ${fa((b.size / 1024).toFixed(1))} کیلوبایت · فرمت JSON</div>
      </div>
      <div class="acts">
        <button type="button" class="btn-icon" data-action="download-backup" data-id="${b.id}" title="دانلود فایل">${icon('download', 17)}</button>
        <button type="button" class="btn-icon gold" data-action="restore-backup" data-id="${b.id}" title="بازیابی این بکاپ">${icon('upload', 17)}</button>
        <button type="button" class="btn-icon danger" data-action="delete-backup" data-id="${b.id}" title="حذف از فهرست">${icon('trash', 17)}</button>
      </div>
    </div>`).join('') : tableEmpty('shield', 'هنوز بکاپی در فهرست نیست', 'برای تهیه اولین بکاپ، روی دکمه «تهیه بکاپ» کلیک کنید.');

  return `
    <div class="backup-grid">
      <div class="dash-col">
        <section class="card backup-hero">
          <div class="backup-hero-top">
            <div class="shield ${bs.overdue ? 'warn' : ''}">${icon('shield', 26)}</div>
            <div>
              <div class="ttl">وضعیت بکاپ: ${bs.label}</div>
              <div class="sub">${bs.has ? `آخرین بکاپ موفق: ${bs.lastText} (${bs.ago})` : 'هنوز بکاپی تهیه نشده است'}</div>
            </div>
            <span class="pill ${bs.cls}"><i></i>${bs.label}</span>
          </div>
          <div class="backup-stats">
            <div class="backup-stat"><div class="lbl">آخرین بکاپ موفق</div><div class="val">${bs.has ? bs.ago : '—'}</div></div>
            <div class="backup-stat"><div class="lbl">زمان بکاپ بعدی</div><div class="val">${bs.nextText}</div></div>
            <div class="backup-stat"><div class="lbl">تعداد نسخه‌های نگهداری‌شده</div><div class="val">${fa(state.backups.length)} نسخه</div></div>
          </div>
          <div class="backup-actions">
            <button type="button" class="btn btn-primary" data-action="create-backup">${icon('download', 17)} تهیه بکاپ</button>
            <button type="button" class="btn btn-ghost" data-action="restore-click">${icon('upload', 17)} بازیابی از فایل</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><div class="card-title">${icon('file', 18)} بکاپ‌های اخیر</div><span class="pill neutral">${fa(state.backups.length)} نسخه</span></div>
          <div class="card-sub">نسخه‌ها به ترتیب جدیدترین نمایش داده می‌شوند؛ می‌توانید دانلود، بازیابی یا حذف کنید.</div>
          <div style="height:6px"></div>
          ${items}
          <div style="height:6px"></div>
        </section>
      </div>

      <div class="dash-col">
        <section class="card">
          <div class="card-head"><div class="card-title">${icon('refresh', 18)} بکاپ خودکار و یادآوری</div></div>
          <div style="height:8px"></div>
          <div class="set-row">
            <div class="info"><div class="t">بکاپ خودکار زمان‌بندی‌شده</div><div class="d">در زمان تعیین‌شده، بکاپ به‌صورت خودکار در برنامه ذخیره می‌شود. اگر برنامه باز نباشد، در اولین اجرای بعدی انجام می‌شود.</div></div>
            <select class="input" data-change="auto-backup">${intervalOpts}</select>
          </div>
          <div class="set-row">
            <div class="info"><div class="t">تعداد نسخه‌های قابل نگهداری</div><div class="d">نسخه‌های قدیمی‌تر از حد تعیین‌شده فقط پس از موفقیت بکاپ جدید حذف می‌شوند.</div></div>
            <select class="input" data-change="retention">${retOpts}</select>
          </div>
          <div class="set-row">
            <div class="info"><div class="t">یادآوری و اعلان بکاپ</div><div class="d">نمایش یادآوری در برنامه و اعلان مرورگر هنگام عقب‌ماندن یا انجام بکاپ خودکار.</div></div>
            <label class="switch"><input type="checkbox" data-change="notifications" ${s.notificationsOn ? 'checked' : ''}><span class="slider"></span></label>
          </div>
          <div class="set-row">
            <div class="info"><div class="t">رمزگذاری فایل بکاپ</div><div class="d">${s.backupPassword ? 'فعال است؛ بکاپ‌های جدید با رمز عبور شما رمزگذاری می‌شوند (AES-256).' : 'غیرفعال؛ بکاپ‌ها به صورت JSON ساده ذخیره می‌شوند. برای رمزگذاری، رمز تعیین کنید.'}</div></div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <span class="pill ${s.backupPassword ? 'gold' : 'neutral'}"><i></i>${s.backupPassword ? 'فعال' : 'غیرفعال'}</span>
              <button type="button" class="btn btn-ghost btn-sm" data-action="set-backup-password">${s.backupPassword ? 'تغییر رمز' : 'تنظیم رمز'}</button>
              ${s.backupPassword ? `<button type="button" class="btn btn-danger btn-sm" data-action="clear-backup-password">حذف رمز</button>` : ''}
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><div class="card-title">${icon('info', 18)} بکاپ شامل چه چیزهایی است؟</div></div>
          <div class="info-list">
            <div class="it">${icon('check', 16)}<span><b>تمام حواله‌ها</b> همراه با نرخ‌های استفاده‌شده در زمان ثبت</span></div>
            <div class="it">${icon('check', 16)}<span><b>نرخ‌های اسعار</b> و تاریخچه تغییرات آن‌ها</span></div>
            <div class="it">${icon('check', 16)}<span><b>تنظیمات برنامه</b> شامل ارقام اعشار و تنظیمات بکاپ</span></div>
            <div class="it">${icon('check', 16)}<span>هنگام بازیابی، ابتدا <b>سلامت فایل</b> بررسی و از اطلاعات فعلی یک <b>بکاپ ایمنی</b> دانلود می‌شود.</span></div>
          </div>
        </section>
      </div>
    </div>`;
}

/* ========================= settings page ========================= */
function renderSettings() {
  const s = state.settings;
  const themeOpts = [['light', 'روشن', 'sun'], ['dark', 'تاریک', 'moon'], ['auto', 'خودکار', 'monitor']]
    .map(([v, l, ic]) => `<button type="button" class="theme-opt ${s.theme === v ? 'active' : ''}" data-action="set-theme" data-theme="${v}">${icon(ic, 21)}<span>${l}</span></button>`).join('');
  const decRows = CUR_ORDER.map((c) => `
    <div class="dec-row">
      <div class="info"><div class="t">${CUR[c].name} <span class="ltr muted small">(${c})</span></div><div class="d">${c === 'IRR' ? 'نمایش تومان معمولاً بدون رقم اعشار است.' : 'تعداد ارقام قابل نمایش بعد از ممیز.'}</div></div>
      <select class="input" data-change="decimals" data-code="${c}">${[0, 1, 2, 3, 4].map((n) => `<option value="${n}" ${Number(s.decimals[c]) === n ? 'selected' : ''}>${fa(n)} رقم</option>`).join('')}</select>
    </div>`).join('');

  return `
    <div class="settings-grid">
      <div class="settings-col">
        <section class="card">
          <div class="card-head"><div class="card-title">${icon('sun', 18)} ظاهر برنامه</div></div>
          <div class="card-sub">حالت نمایش را انتخاب کنید؛ انتخاب شما پس از بستن برنامه حفظ می‌شود.</div>
          <div class="theme-opts">${themeOpts}</div>
        </section>

        <section class="card">
          <div class="card-head"><div class="card-title">${icon('lock', 18)} امنیت و حفاظت اطلاعات</div></div>
          <div style="height:8px"></div>
          <div class="set-row">
            <div class="info"><div class="t">قفل برنامه با رمز (PIN)</div><div class="d">${s.pin ? 'قفل فعال است؛ هنگام باز کردن برنامه رمز ۴ رقمی پرسیده می‌شود.' : 'غیرفعال؛ برای محافظت از اطلاعات، رمز ۴ رقمی تعیین کنید.'}</div></div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <span class="pill ${s.pin ? 'ok' : 'neutral'}"><i></i>${s.pin ? 'فعال' : 'غیرفعال'}</span>
              <button type="button" class="btn btn-ghost btn-sm" data-action="set-pin">${s.pin ? 'تغییر رمز' : 'تنظیم رمز'}</button>
              ${s.pin ? `<button type="button" class="btn btn-danger btn-sm" data-action="clear-pin">حذف قفل</button>` : ''}
            </div>
          </div>
          <div class="set-row">
            <div class="info"><div class="t">رمزگذاری بکاپ</div><div class="d">${s.backupPassword ? 'بکاپ‌های جدید رمزگذاری می‌شوند (AES-256).' : 'غیرفعال است.'}</div></div>
            <a class="btn btn-ghost btn-sm" href="#/backup">${icon('shield', 15)} مدیریت بکاپ و رمز</a>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><div class="card-title">${icon('info', 18)} درباره برنامه</div></div>
          <div class="about-box">
            <div class="ver">${icon('receipt', 17)} صراف‌پرو <span class="pill gold">نسخه ${fa(APP_VERSION)} · نمایشی</span></div>
            <p>صراف‌پرو یک نرم‌افزار حرفه‌ای برای مدیریت حواله‌ها و تبادله اسعار است که برای استفاده روزمره در صرافی‌ها و دفترهای حواله‌داری طراحی شده است. این نسخه نمایشی برای معرفی ظاهر و امکانات برنامه در دسترس قرار گرفته است.</p>
            <div class="feats">
              <span>${icon('check', 14)} ثبت و مدیریت حواله‌ها</span>
              <span>${icon('check', 14)} محاسبه خودکار معادل ارزها</span>
              <span>${icon('check', 14)} رسید حرفه‌ای قابل چاپ</span>
              <span>${icon('check', 14)} گزارش‌گیری و خروجی PDF و Excel</span>
              <span>${icon('check', 14)} بکاپ‌گیری و بازیابی اطلاعات</span>
              <span>${icon('check', 14)} حالت روشن، تاریک و خودکار</span>
            </div>
          </div>
        </section>
      </div>

      <div class="settings-col">
        <section class="card">
          <div class="card-head"><div class="card-title">${icon('sliders', 18)} ارقام اعشار ارزها</div></div>
          <div class="card-sub">حداکثر تعداد ارقام بعد از ممیز برای نمایش مبالغ هر ارز.</div>
          <div style="height:8px"></div>
          ${decRows}
          <div style="height:8px"></div>
        </section>

        <section class="card">
          <div class="card-head"><div class="card-title">${icon('refresh', 18)} مدیریت اطلاعات</div></div>
          <div style="height:8px"></div>
          <div class="set-row">
            <div class="info"><div class="t">بازنشانی اطلاعات نمایشی</div><div class="d">تمام اطلاعات فعلی پاک و اطلاعات نمونه دوباره بارگذاری می‌شود.</div></div>
            <button type="button" class="btn btn-ghost btn-sm" data-action="reset-demo">${icon('refresh', 15)} بازنشانی</button>
          </div>
          <div class="set-row">
            <div class="info"><div class="t">پاک کردن همه حواله‌ها</div><div class="d">فقط فهرست حواله‌ها خالی می‌شود؛ نرخ‌ها و بکاپ‌ها باقی می‌مانند. پیشنهاد می‌شود ابتدا بکاپ تهیه کنید.</div></div>
            <button type="button" class="btn btn-danger btn-sm" data-action="clear-transfers">${icon('trash', 15)} پاک کردن حواله‌ها</button>
          </div>
          <div class="set-row">
            <div class="info"><div class="t">محل ذخیره اطلاعات</div><div class="d">در این نسخه نمایشی، اطلاعات به‌صورت محلی و آفلاین در حافظه همین مرورگر ذخیره می‌شود.</div></div>
            <span class="pill ok"><i></i>آفلاین · محلی</span>
          </div>
        </section>
      </div>
    </div>`;
}

/* ========================= printing ========================= */
function doPrint(html) {
  const pr = $('print-root');
  pr.innerHTML = `<div class="pr-doc">${html}</div>`;
  window.print();
}
function printTransfer(t) {
  const eqRows = CUR_ORDER.map((c) => {
    const isOrig = c === t.currency;
    const v = isOrig ? t.amount : eq(t, c);
    return `<tr class="${isOrig ? 'orig' : ''}"><td>${CUR[c].name} <span style="color:#777;font-size:10px;direction:ltr">(${c})</span></td><td class="amt">${fmtMoney(v, c)} ${CUR[c].short}${isOrig ? ' <span style="font-weight:400;font-size:10px">(مبلغ اصلی)</span>' : ''}</td></tr>`;
  }).join('');
  const rateRows = CUR_ORDER.filter((c) => c !== 'USD').map((c) => `<tr><td>${CUR[c].name} (${c})</td><td class="amt">${fmtRate(t.rates[c])} ${CUR[c].short} برای ۱ دالر</td></tr>`).join('');
  const html = `
    <div class="pr-head">
      <div class="pr-brand"><div class="pr-mark">ص</div><div><div class="pr-brand-name">صراف‌پرو</div><div class="pr-brand-sub">خدمات حواله و تبادله اسعار</div></div></div>
      <div class="pr-title">
        <h1>رسید حواله</h1>
        <div class="meta">شماره حواله: <b style="direction:ltr;display:inline-block">${esc(t.number)}</b></div>
        <div class="meta">تاریخ حواله: <b>${afghanDate(t.date)}</b> <span style="color:#777;direction:ltr">(${t.date})</span></div>
      </div>
    </div>
    <div class="pr-boxes">
      <div class="pr-box"><div class="lbl">مشخصات فرستنده</div><div class="nm">${esc(t.sender)}</div></div>
      <div class="pr-box"><div class="lbl">مشخصات گیرنده</div><div class="nm">${esc(t.receiver)}</div><div class="ln">ولد: ${esc(t.father || '—')}</div></div>
    </div>
    <div class="pr-amt">
      <div><div class="lbl">مبلغ اصلی حواله</div><div class="val">${fmtMoney(t.amount, t.currency)} ${CUR[t.currency].short}</div></div>
      <div style="font-size:11px;color:#444">ارز اصلی: <b>${CUR[t.currency].name} (${t.currency})</b></div>
    </div>
    <div class="pr-sec-title">معادل مبلغ به ارزهای دیگر</div>
    <table class="pr-tbl"><thead><tr><th style="width:42%">ارز</th><th>معادل</th></tr></thead><tbody>${eqRows}</tbody></table>
    <div class="pr-sec-title">نرخ‌های استفاده‌شده در زمان ثبت (به ازای ۱ دالر)</div>
    <table class="pr-tbl"><thead><tr><th style="width:42%">ارز</th><th>نرخ میانی</th></tr></thead><tbody>${rateRows}</tbody></table>
    <div class="pr-note"><b>توضیحات:</b>${esc(t.note || '—')}</div>
    <div class="pr-signs">
      <div class="pr-sign">امضای فرستنده</div>
      <div class="pr-sign">امضای گیرنده</div>
      <div class="pr-sign">مهر و امضای صرافی</div>
    </div>
    <div class="pr-foot"><span>صراف‌پرو — سیستم مدیریت حواله و تبادله اسعار</span><span>تاریخ چاپ: ${fmtTime(Date.now())}</span></div>`;
  doPrint(html);
}

/* ========================= lock screen ========================= */
function showLock() {
  let root = $('lock-root');
  if (!root) { root = document.createElement('div'); root.id = 'lock-root'; document.body.appendChild(root); }
  root.innerHTML = `
    <div class="lock-screen"><div class="lock-card">
      <div class="brand-mark">ص</div>
      <h2>صراف‌پرو</h2>
      <p>برنامه قفل است. برای ادامه، رمز ۴ رقمی را وارد کنید.</p>
      <input class="input" id="lock-in" type="password" inputmode="numeric" maxlength="4" placeholder="رمز ۴ رقمی" autocomplete="off">
      <div class="lock-err" id="lock-err"></div>
      <button type="button" class="btn btn-gold" id="lock-btn">${icon('lock', 16)} باز کردن برنامه</button>
      <div class="lock-hint">نسخه نمایشی صراف‌پرو</div>
    </div></div>`;
  const input = root.querySelector('#lock-in'); const err = root.querySelector('#lock-err');
  const tryUnlock = () => {
    const v = toEn(input.value.trim());
    if (v === String(state.settings.pin)) { root.remove(); }
    else { err.textContent = 'رمز نادرست است. دوباره تلاش کنید.'; input.value = ''; input.focus(); }
  };
  root.querySelector('#lock-btn').onclick = tryUnlock;
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tryUnlock(); } });
  setTimeout(() => input.focus(), 80);
}
function handleLockClick() {
  if (!state.settings.pin) {
    if (route !== 'settings') { location.hash = '#/settings'; }
    toast('ابتدا برای برنامه رمز ۴ رقمی تعیین کنید.', 'warn');
    promptSetPin();
    return;
  }
  showLock();
}
async function promptSetPin() {
  const v = await askInput({
    title: state.settings.pin ? 'تغییر رمز قفل' : 'فعال‌سازی قفل برنامه',
    text: 'یک رمز عددی ۴ رقمی برای قفل برنامه تعیین کنید. هر بار که برنامه باز شود، این رمز پرسیده می‌شود.',
    type: 'password', inputmode: 'numeric', placeholder: 'رمز ۴ رقمی', confirmLabel: 'ذخیره رمز',
    validate: (x) => /^\d{4}$/.test(toEn(x.trim())), errorMsg: 'رمز باید دقیقاً ۴ رقم باشد.',
  });
  if (v === null) return;
  state.settings.pin = toEn(v.trim());
  saveState();
  if (route === 'settings') applyRoute();
  toast('رمز قفل برنامه فعال شد.');
}

/* ========================= notifications toggle ========================= */
async function handleNotificationsToggle(checked) {
  if (checked) {
    if (!('Notification' in window)) {
      state.settings.notificationsOn = false; saveState();
      toast('مرورگر شما از اعلان پشتیبانی نمی‌کند؛ یادآوری داخل برنامه نمایش داده می‌شود.', 'warn');
      applyRoute(); return;
    }
    let perm = Notification.permission;
    if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch (e) { perm = 'denied'; } }
    state.settings.notificationsOn = perm === 'granted';
    saveState();
    if (perm === 'granted') toast('یادآوری و اعلان بکاپ فعال شد.');
    else toast('اجازه اعلان داده نشد؛ یادآوری داخل برنامه نمایش داده می‌شود.', 'warn');
    applyRoute();
  } else {
    state.settings.notificationsOn = false; saveState();
    toast('یادآوری بکاپ غیرفعال شد.');
    applyRoute();
  }
}

/* ========================= event handlers ========================= */
document.addEventListener('click', async (e) => {
  const overlay = e.target.closest('[data-overlay]');
  if (overlay && e.target === overlay) { closeModal(); return; }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  try {
    switch (a) {
      case 'toggle-sidebar': { $('sidebar').classList.toggle('open'); $('scrim').classList.toggle('show'); break; }
      case 'close-sidebar': closeSidebar(); break;
      case 'close-modal': closeModal(); break;
      case 'goto': if (el.dataset.href) location.hash = el.dataset.href; break;
      case 'toggle-theme': {
        const cur = effectiveTheme();
        state.settings.theme = cur === 'dark' ? 'light' : 'dark';
        saveState(); applyTheme();
        if (route === 'settings') applyRoute();
        break;
      }
      case 'lock': handleLockClick(); break;
      case 'view-transfer': openTransferModal(el.dataset.id); break;
      case 'print-transfer': { const t = findTransfer(el.dataset.id); if (t) { closeModal(); printTransfer(t); } break; }
      case 'edit-transfer': {
        const id = el.dataset.id; closeModal(); editTransferId = id;
        if (route === 'new') applyRoute(); else location.hash = '#/new';
        break;
      }
      case 'delete-transfer': await deleteTransfer(el.dataset.id); break;
      case 'save-transfer': saveTransfer(); break;
      case 'reset-form': resetNewForm(); toast('فرم پاک شد.'); break;
      case 'cancel-edit': editTransferId = null; location.hash = '#/transfers'; break;
      case 'pick-currency': {
        newCurrency = el.dataset.cur;
        document.querySelectorAll('.cur-pill').forEach((p) => p.classList.toggle('active', p.dataset.cur === newCurrency));
        updatePreview();
        break;
      }
      case 'clear-filters': listFilters = { q: '', cur: '', from: '', to: '', sort: 'newest' }; applyRoute(); break;
      case 'save-rate': saveRate(el.dataset.code); break;
      case 'period': reportState.period = el.dataset.period; applyRoute(); break;
      case 'print-report': printReportDoc(false); break;
      case 'pdf-report': printReportDoc(true); break;
      case 'excel-report': excelReport(); break;
      case 'create-backup': await doCreateBackup(true); break;
      case 'restore-click': $('restore-file').click(); break;
      case 'download-backup': {
        const b = state.backups.find((x) => x.id === el.dataset.id);
        if (b) { downloadText(b.payload, backupFilename(b.createdAt, b.encrypted)); toast('فایل بکاپ دانلود شد.'); }
        break;
      }
      case 'restore-backup': {
        const b = state.backups.find((x) => x.id === el.dataset.id);
        if (b) await restoreFromText(b.payload);
        break;
      }
      case 'delete-backup': {
        const b = state.backups.find((x) => x.id === el.dataset.id); if (!b) break;
        const ok = await askConfirm({ title: 'حذف بکاپ', text: `بکاپ <b>${fmtTime(b.createdAt)}</b> از فهرست حذف شود؟ فایل دانلودشده روی دستگاه شما حذف نمی‌شود.`, confirmLabel: 'حذف', danger: true });
        if (ok) { state.backups = state.backups.filter((x) => x.id !== b.id); saveState(); applyRoute(); toast('بکاپ از فهرست حذف شد.'); }
        break;
      }
      case 'set-backup-password': {
        const v = await askInput({
          title: state.settings.backupPassword ? 'تغییر رمز بکاپ' : 'تنظیم رمز بکاپ',
          text: 'فایل‌های بکاپ جدید با این رمز به صورت رمزگذاری‌شده (AES-256) ذخیره می‌شوند. رمز را در جای امن نگه دارید؛ بدون رمز، بازیابی ممکن نیست.',
          type: 'password', placeholder: 'رمز عبور (حداقل ۴ کاراکتر)', confirmLabel: 'ذخیره رمز',
          validate: (x) => x.trim().length >= 4, errorMsg: 'رمز عبور باید حداقل ۴ کاراکتر باشد.',
        });
        if (v === null) break;
        state.settings.backupPassword = v.trim(); saveState(); applyRoute(); toast('رمز بکاپ ذخیره شد.');
        break;
      }
      case 'clear-backup-password': {
        const ok = await askConfirm({ title: 'حذف رمز بکاپ', text: 'پس از حذف رمز، بکاپ‌های جدید بدون رمزگذاری ذخیره می‌شوند. بکاپ‌های رمزگذاری‌شده قبلی همچنان برای بازیابی به رمز نیاز دارند.', confirmLabel: 'حذف رمز', danger: true });
        if (ok) { state.settings.backupPassword = null; saveState(); applyRoute(); toast('رمز بکاپ حذف شد.'); }
        break;
      }
      case 'set-theme': state.settings.theme = el.dataset.theme; saveState(); applyTheme(); if (route === 'settings') applyRoute(); break;
      case 'set-pin': await promptSetPin(); break;
      case 'clear-pin': {
        const ok = await askConfirm({ title: 'غیرفعال‌سازی قفل برنامه', text: 'پس از غیرفعال‌سازی، برنامه بدون پرسیدن رمز باز می‌شود.', confirmLabel: 'حذف قفل', danger: true });
        if (ok) { state.settings.pin = null; saveState(); applyRoute(); toast('قفل برنامه غیرفعال شد.'); }
        break;
      }
      case 'reset-demo': {
        const ok = await askConfirm({ title: 'بازنشانی اطلاعات نمایشی', text: 'تمام اطلاعات فعلی (حواله‌ها، نرخ‌ها، بکاپ‌ها و تنظیمات) پاک و اطلاعات نمونه دوباره بارگذاری می‌شود.', confirmLabel: 'بازنشانی', danger: true });
        if (ok) {
          state = seedState();
          saveState();
          applyTheme(); refreshAfterChange();
          toast('اطلاعات نمایشی بازنشانی شد.');
        }
        break;
      }
      case 'clear-transfers': {
        const ok = await askConfirm({ title: 'پاک کردن همه حواله‌ها', text: 'تمام حواله‌های ثبت‌شده حذف می‌شوند. نرخ‌ها و بکاپ‌ها حذف نمی‌شوند. پیشنهاد می‌شود ابتدا بکاپ تهیه کنید.', confirmLabel: 'پاک کردن حواله‌ها', danger: true });
        if (ok) { state.transfers = []; saveState(); refreshAfterChange(); toast('همه حواله‌ها پاک شدند.'); }
        break;
      }
      default: break;
    }
  } catch (err) {
    console.error(err);
    toast('خطایی رخ داد. لطفاً دوباره تلاش کنید.', 'err');
  }
});

document.addEventListener('input', (e) => {
  const t = e.target; const id = t.id;
  if (id === 'tr-q') { listFilters.q = t.value; updateTransfersTable(); }
  else if (id === 'rp-q') { reportState.q = t.value; updateReportBody(); }
  else if (id === 'f-amount') { updatePreview(); }
  if (t.closest && t.closest('.field')) {
    const fw = t.closest('.field');
    if (fw.id && fw.id.indexOf('fw-') === 0) {
      fw.classList.remove('invalid');
      if (t.classList.contains('err')) t.classList.remove('err');
    }
  }
});

document.addEventListener('change', (e) => {
  const t = e.target; const id = t.id;
  if (id === 'tr-cur') { listFilters.cur = t.value; updateTransfersTable(); return; }
  if (id === 'tr-from') { listFilters.from = t.value; updateTransfersTable(); return; }
  if (id === 'tr-to') { listFilters.to = t.value; updateTransfersTable(); return; }
  if (id === 'tr-sort') { listFilters.sort = t.value; updateTransfersTable(); return; }
  if (id === 'rp-from') { reportState.from = t.value; updateReportBody(); return; }
  if (id === 'rp-to') { reportState.to = t.value; updateReportBody(); return; }
  const ch = t.dataset.change;
  if (ch === 'decimals') {
    state.settings.decimals[t.dataset.code] = Number(t.value);
    saveState(); toast('تعداد ارقام اعشار ذخیره شد.');
    return;
  }
  if (ch === 'auto-backup') {
    state.settings.autoBackup = t.value; saveState();
    applyRoute();
    checkAutoBackup();
    return;
  }
  if (ch === 'retention') {
    state.settings.retention = t.value; saveState();
    pruneBackups(); saveState();
    applyRoute();
    toast('تعداد نسخه‌های نگهداری ذخیره شد.');
    return;
  }
  if (ch === 'notifications') { handleNotificationsToggle(t.checked); return; }
});

$('restore-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    await restoreFromText(text);
  } catch (err) {
    toast('خواندن فایل بکاپ ناموفق بود.', 'err');
  }
});

window.addEventListener('afterprint', () => {
  const pr = $('print-root');
  if (pr) pr.innerHTML = '';
});

/* ========================= init ========================= */
function init() {
  loadState();
  applyTheme();
  buildShell();
  if (state.settings.pin) showLock();
  window.addEventListener('hashchange', applyRoute);
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', () => { if (state.settings.theme === 'auto') applyTheme(); });
  }
  applyRoute();
  setTimeout(() => checkAutoBackup(), 1200);
  setInterval(() => checkAutoBackup(), 60000);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
