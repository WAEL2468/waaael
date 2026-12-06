let PIN = sessionStorage.getItem('drvpin') || '', orders = [], drivers = [], watchId = null, lastSent = 0, deliverId = null, timer = null, busy = false;
const ME_KEY = 'qous2:driverName';
const me = () => $('#me').value;

async function enter(pin) {
  const data = await api('/api/data');
  await api('/api/orders', { pin });          // يتحقق من الـ PIN
  PIN = pin; sessionStorage.setItem('drvpin', pin);
  drivers = data.drivers;
  $('#me').innerHTML = drivers.map((d) => `<option>${esc(d)}</option>`).join('');
  const saved = localStorage.getItem(ME_KEY); if (saved && drivers.includes(saved)) $('#me').value = saved;
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden'); $('#logout').classList.remove('hidden');
  refresh(); clearInterval(timer); timer = setInterval(refresh, 7000);
}

async function refresh() {
  if (busy) return;
  try { orders = await api('/api/orders', { pin: PIN }); render(); syncGps(); }
  catch (e) { if (e.status === 401) logout(); }
}

function card(o, kind) {
  const loc = o.custLoc;
  const nav = loc ? mapsLink(loc) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.cust.addr)}`;
  return `<div class="order">
    <div class="top-r"><b>طلب ${o.id.toLocaleString('ar-EG')} • ${esc(o.rest)}</b><span class="st ${o.status}">${STATUS[o.status]}</span></div>
    <div class="lines">${o.items.map((i) => `${i.q}× ${esc(i.n)}`).join('، ')}</div>
    <div><b>${esc(o.cust.name)}</b> — <a class="sky" href="tel:${esc(o.cust.phone)}" dir="ltr">${esc(o.cust.phone)}</a></div>
    <div>${esc(o.cust.addr)}${o.cust.notes ? `<br><span class="muted">ملاحظات: ${esc(o.cust.notes)}</span>` : ''}</div>
    <div class="row"><span class="price">المطلوب من العميل: ${money(o.total)}</span><span class="muted">• أجرتك ${money(o.courier)}</span></div>
    ${kind === 'done' ? `<span class="muted">${fmtTime(o.doneAt || o.time)}</span>` : `<div class="row">
      <a class="btn sm" target="_blank" rel="noopener" href="${nav}">🧭 اتجاهات${loc ? ' (GPS العميل)' : ''}</a>
      ${kind === 'avail' ? `<button class="btn pri sm" data-take="${o.id}">استلم الطلب</button>` : `<button class="btn go sm" style="width:auto" data-deliver="${o.id}">📷 تم التسليم + صورة</button>`}
    </div>`}
  </div>`;
}

function render() {
  const mine = orders.filter((o) => o.status === 'taken' && o.driver === me());
  const avail = orders.filter((o) => o.status === 'new');
  const done = orders.filter((o) => o.status === 'done' && o.driver === me());
  $('#mine').innerHTML = mine.map((o) => card(o, 'mine')).join('') || '<p class="muted">مفيش طلبات معاك دلوقتي.</p>';
  $('#avail').innerHTML = avail.map((o) => card(o, 'avail')).join('') || '<p class="muted">مفيش طلبات متاحة.</p>';
  $('#done').innerHTML = done.map((o) => card(o, 'done')).join('') || '<p class="muted">—</p>';
}

/* ---------- إرسال موقع السائق للعميل ---------- */
function myActive() { return orders.filter((o) => o.status === 'taken' && o.driver === me()); }
function syncGps() {
  const active = myActive().length > 0;
  if (active && watchId === null && navigator.geolocation) {
    watchId = navigator.geolocation.watchPosition(onPos,
      () => { $('#gpsState').innerHTML = '<span class="red">⚠ فعّل الموقع (GPS) عشان العميل يتابعك</span>'; },
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 });
  } else if (!active && watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
  if (!active) $('#gpsState').textContent = '';
}
async function onPos(p) {
  $('#gpsState').innerHTML = '<span class="green">📡 موقعك بيتبعت للعميل</span>';
  if (Date.now() - lastSent < 5000) return;
  lastSent = Date.now();
  const body = { lat: p.coords.latitude, lng: p.coords.longitude };
  for (const o of myActive()) api(`/api/orders/${o.id}/loc`, { method: 'POST', body, pin: PIN }).catch(() => {});
}

/* ---------- الاستلام والتسليم ---------- */
async function take(id) {
  try { await api(`/api/orders/${id}/take`, { method: 'POST', body: { driver: me() }, pin: PIN }); toast('تم استلام الطلب ✅'); }
  catch (e) { toast(e.message, true); }
  refresh();
}

function compress(file) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('الصورة مش مقروءة')); };
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = 900; const sc = Math.min(1, w / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let q = 0.7, out = c.toDataURL('image/jpeg', q);
      while (out.length > 550000 && q > 0.2) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      out.length > 590000 ? no(new Error('الصورة كبيرة، صوّر تاني')) : ok(out);
    };
    img.src = url;
  });
}

async function deliver(file) {
  if (!file || !deliverId) return;
  busy = true; toast('جاري رفع الصورة...');
  try {
    const photo = await compress(file);
    await api(`/api/orders/${deliverId}/deliver`, { method: 'POST', body: { photo }, pin: PIN });
    toast('تم تسليم الطلب ✅');
  } catch (e) { toast(e.message, true); }
  busy = false; deliverId = null; $('#cam').value = ''; refresh();
}

function logout() {
  sessionStorage.removeItem('drvpin'); PIN = ''; clearInterval(timer);
  if (watchId !== null) navigator.geolocation.clearWatch(watchId); watchId = null;
  $('#app').classList.add('hidden'); $('#logout').classList.add('hidden'); $('#login').classList.remove('hidden');
}

$('#login').addEventListener('submit', async (e) => {
  e.preventDefault(); $('#lerr').textContent = '';
  try { await enter($('#pin').value.trim()); } catch (ex) { $('#lerr').textContent = ex.message; }
});
$('#logout').addEventListener('click', logout);
$('#me').addEventListener('change', () => { localStorage.setItem(ME_KEY, me()); render(); syncGps(); });
$('#cam').addEventListener('change', (e) => deliver(e.target.files[0]));
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-take],[data-deliver]');
  if (!t) return;
  if (t.dataset.take) take(t.dataset.take);
  else { deliverId = t.dataset.deliver; $('#cam').click(); }
});
if (PIN) enter(PIN).catch(logout);
