let DATA = null;
const S = { rest: null, cart: {}, loc: null };

const rest = () => DATA.rests.find((r) => r.id === S.rest);
function quote(r, sub) {
  const c = DATA.cfg, raw = Math.max(c.min, Math.round(c.base + r.d * c.perKm));
  const fee = c.free && sub >= c.free ? 0 : raw, eta = r.prep + Math.round(r.d * c.minPerKm);
  return { fee, eta, etaMax: eta + 10, total: sub + fee };
}
const lines = () => { const r = rest(); return r ? Object.entries(S.cart).filter(([, q]) => q > 0).map(([i, q]) => ({ i: +i, q, m: r.items[i] })).filter((x) => x.m) : []; };
const subtotal = () => lines().reduce((s, x) => s + x.m[1] * x.q, 0);

/* ---------- العرض ---------- */
function home() {
  S.rest = null; S.cart = {};
  $('#view').innerHTML = `
    <div class="hero"><h1>اطلب من أحسن مطاعم قوص</h1><p>اختار المطعم، اطلب، وتابع الكابتن على الخريطة.</p></div>
    <div class="grid">${DATA.rests.map((r) => {
      const q = quote(r, 0);
      return `<button class="card rcard" data-rest="${r.id}">
        <span class="em">${esc(r.e)}</span>
        <span><h3>${esc(r.n)}</h3>
        <span class="tag">⏱ ${q.eta}–${q.etaMax} دقيقة</span><span class="tag">🛵 ${money(q.fee)}</span></span></button>`;
    }).join('')}</div>`;
  renderBar();
}

function menu(id) {
  if (S.rest !== id) { S.rest = id; S.cart = {}; }
  const r = rest(), q = quote(r, subtotal());
  $('#view').innerHTML = `
    <div class="hero row"><button class="btn sm" id="back">← المطاعم</button><h1>${esc(r.e)} ${esc(r.n)}</h1></div>
    <p class="muted">التوصيل ${money(quote(r, 0).fee)} • ${q.eta}–${q.etaMax} دقيقة${DATA.cfg.free ? ` • توصيل مجاني فوق ${money(DATA.cfg.free)}` : ''}</p>
    <div class="card" style="margin-top:12px;margin-bottom:90px">${r.items.map((m, i) => `
      <div class="item">
        <span class="em">${EMOJI[m[2]] || '🍽️'}</span>
        <div class="nm"><b>${esc(m[0])}</b><span class="price">${money(m[1])}</span></div>
        <div class="qty"><button data-dec="${i}" aria-label="تقليل">−</button><span id="q${i}">${(S.cart[i] || 0).toLocaleString('ar-EG')}</span><button data-inc="${i}" aria-label="زيادة">+</button></div>
      </div>`).join('') || '<p class="muted">المنيو فاضي حالياً.</p>'}</div>`;
  renderBar();
}

function renderBar() {
  const n = lines().reduce((s, x) => s + x.q, 0), bar = $('#cartbar');
  bar.classList.toggle('hidden', !n);
  if (n) $('#btnCart').textContent = `🛒 عرض السلة (${n.toLocaleString('ar-EG')}) • ${money(subtotal())}`;
}

function change(i, d) {
  const v = Math.max(0, Math.min(50, (S.cart[i] || 0) + d));
  if (v) S.cart[i] = v; else delete S.cart[i];
  const el = $('#q' + i); if (el) el.textContent = v.toLocaleString('ar-EG');
  renderBar();
}

/* ---------- الطلب ---------- */
const open = (id) => { $(id).classList.add('open'); document.body.classList.add('lock'); };
const closeAll = () => { $$('.modal').forEach((m) => m.classList.remove('open')); document.body.classList.remove('lock'); };

function openCheckout() {
  const r = rest(), sub = subtotal(), q = quote(r, sub), c = Store.get('cust', {});
  $('#coLines').innerHTML = lines().map((x) => `<div class="sum"><span>${x.q.toLocaleString('ar-EG')}× ${esc(x.m[0])}</span><b>${money(x.m[1] * x.q)}</b></div>`).join('');
  $('#coSub').textContent = money(sub);
  $('#coFee').textContent = q.fee ? money(q.fee) : 'مجاني 🎉';
  $('#coTotal').textContent = money(q.total);
  $('#coEta').textContent = `الوقت المتوقع: ${q.eta}–${q.etaMax} دقيقة`;
  $('#name').value = c.name || ''; $('#phone').value = c.phone || ''; $('#addr').value = c.addr || '';
  $('#err').textContent = '';
  open('#checkout');
}

async function detect() {
  const b = $('#btnGps'), t = $('#gpsTxt');
  b.disabled = true; b.textContent = 'جاري التحديد...';
  try {
    S.loc = await getPosition();
    t.innerHTML = `<span class="green">✔ تم التقاط موقعك (دقة ~${S.loc.acc} متر)</span>`;
    b.textContent = 'تحديث';
  } catch (e) {
    S.loc = null;
    t.textContent = e && e.code === 1 ? 'إذن الموقع مرفوض — فعّله من إعدادات المتصفح أو اكتب العنوان بالتفصيل.' : 'تعذّر قراءة الـ GPS — اكتب العنوان بالتفصيل.';
    b.textContent = 'حاول تاني';
  }
  b.disabled = false;
}

async function submit(e) {
  e.preventDefault();
  const phone = $('#phone').value.replace(/[\s-]/g, '');
  const err = $('#err'); err.textContent = '';
  if (!/^(\+?20|0)?1[0125]\d{8}$/.test(phone)) { err.textContent = 'اكتب رقم موبايل مصري صحيح'; return; }
  const btn = $('#btnSend'); btn.disabled = true; btn.textContent = 'جاري الإرسال...';
  const cust = { name: $('#name').value, phone, addr: $('#addr').value, notes: $('#notes').value, ...(S.loc ? { lat: S.loc.lat, lng: S.loc.lng } : {}) };
  try {
    const o = await api('/api/orders', { method: 'POST', body: { rest: S.rest, items: lines().map((x) => ({ i: x.i, q: x.q })), cust } });
    Store.set('cust', { name: cust.name, phone, addr: cust.addr });
    const all = Store.get('orders', []); all.unshift({ code: o.code, rest: o.rest, total: o.total, time: o.time }); Store.set('orders', all.slice(0, 20));
    location.href = '/track.html?c=' + encodeURIComponent(o.code);
  } catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = 'تأكيد الطلب'; }
}

function showOrders() {
  const all = Store.get('orders', []);
  $('#ordersList').innerHTML = all.length ? all.map((o) => `
    <a class="card row" href="/track.html?c=${encodeURIComponent(o.code)}" style="justify-content:space-between">
      <span><b>${esc(o.rest)}</b><br><span class="muted">${fmtTime(o.time)}</span></span><span class="price">${money(o.total)}</span></a>`).join('')
    : '<p class="muted">مفيش طلبات لسه.</p>';
  open('#ordersM');
}

/* ---------- ربط الأحداث ---------- */
document.addEventListener('click', (e) => {
  const t = e.target, g = (s) => t.closest(s);
  let el;
  if ((el = g('[data-rest]'))) { menu(+el.dataset.rest); scrollTo(0, 0); }
  else if (g('#back')) home();
  else if ((el = g('[data-inc]'))) change(+el.dataset.inc, 1);
  else if ((el = g('[data-dec]'))) change(+el.dataset.dec, -1);
  else if (g('#btnCart')) openCheckout();
  else if (g('#btnGps')) detect();
  else if (g('#btnOrders')) showOrders();
  else if (g('[data-close]') || t.classList.contains('modal')) closeAll();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
$('#form').addEventListener('submit', submit);

(async () => {
  try { DATA = await api('/api/data'); home(); }
  catch (e) { $('#view').innerHTML = `<p class="err" style="padding:40px 0">${esc(e.message)} — حدّث الصفحة.</p>`; }
})();
