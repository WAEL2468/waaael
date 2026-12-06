const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `${Number(n || 0).toLocaleString('ar-EG')} ج.م`;
const EMOJI = { burger: '🍔', pizza: '🍕', crepe: '🥞', shawarma: '🌯', chicken: '🍗', fries: '🍟', drink: '🥤', salad: '🥗', pasta: '🍝', dessert: '🍰', egg: '🍳', pie: '🥧', kofta: '🍢', x: '🍽️' };
const TYPES = Object.keys(EMOJI);

async function api(path, { method = 'GET', body, pin } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (pin) headers['x-pin'] = pin;
  let res;
  try { res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch { throw new Error('مفيش اتصال بالإنترنت'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'حصل خطأ، حاول تاني'); e.status = res.status; throw e; }
  return data;
}

let _tt;
function toast(msg, bad) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show');
  clearTimeout(_tt); _tt = setTimeout(() => t.classList.remove('show'), 3200);
}

const Store = {
  get(k, f) { try { const v = localStorage.getItem('qous2:' + k); return v ? JSON.parse(v) : f; } catch { return f; } },
  set(k, v) { try { localStorage.setItem('qous2:' + k, JSON.stringify(v)); } catch {} }
};

function getPosition() {
  return new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error('unsupported'));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }),
      no, { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 });
  });
}
const mapsLink = (l) => `https://www.google.com/maps?q=${l.lat},${l.lng}`;
const mins = (ms) => Math.max(0, Math.round(ms / 60000));
const fmtTime = (t) => new Date(t).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
const STATUS = { new: 'جديد', taken: 'مع السائق', done: 'تم التسليم' };

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('/sw.js').catch(() => {});
