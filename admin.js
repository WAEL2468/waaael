let PIN = sessionStorage.getItem('admpin') || '', DATA = null, orders = [], timer = null, dirty = false;

const CFG_FIELDS = [
  ['base', 'أجرة التوصيل الأساسية (ج.م)'], ['perKm', 'سعر الكيلو (ج.م)'], ['min', 'أقل أجرة توصيل (ج.م)'],
  ['free', 'توصيل مجاني لو الطلب فوق (0 = مفيش)'], ['share', 'نسبة السائق من الأجرة (%)'], ['minPerKm', 'دقائق لكل كيلو']
];

async function enter(pin) {
  await api('/api/admin/check', { pin });
  PIN = pin; sessionStorage.setItem('admpin', pin);
  DATA = await api('/api/data');
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  $('#save').classList.remove('hidden'); $('#logout').classList.remove('hidden');
  renderRests(); renderDrivers(); renderCfg();
  await loadOrders(); clearInterval(timer); timer = setInterval(loadOrders, 10000);
}

/* ---------- الطلبات ---------- */
async function loadOrders() {
  try { orders = await api('/api/orders', { pin: PIN }); renderOrders(); } catch (e) { if (e.status === 401) logout(); }
}
function renderOrders() {
  const today = new Date().setHours(0, 0, 0, 0);
  const td = orders.filter((o) => o.time >= today), done = td.filter((o) => o.status === 'done');
  const list = [...orders].reverse().slice(0, 60);
  $('#p-orders').innerHTML = `
    <div class="stats">
      <div class="stat"><small>طلبات النهاردة</small><b>${td.length.toLocaleString('ar-EG')}</b></div>
      <div class="stat"><small>جديدة</small><b class="amber">${orders.filter((o) => o.status === 'new').length.toLocaleString('ar-EG')}</b></div>
      <div class="stat"><small>مع السائقين</small><b class="sky">${orders.filter((o) => o.status === 'taken').length.toLocaleString('ar-EG')}</b></div>
      <div class="stat"><small>مبيعات النهاردة (اتسلمت)</small><b class="green">${money(done.reduce((s, o) => s + o.total, 0))}</b></div>
    </div>
    ${list.map((o) => `<div class="order">
      <div class="top-r"><b>طلب ${o.id.toLocaleString('ar-EG')} • ${esc(o.rest)}</b><span class="st ${o.status}">${STATUS[o.status]}${o.driver ? ' — ' + esc(o.driver) : ''}</span></div>
      <div class="lines">${o.items.map((i) => `${i.q}× ${esc(i.n)}`).join('، ')}</div>
      <div>${esc(o.cust.name)} — <a class="sky" dir="ltr" href="tel:${esc(o.cust.phone)}">${esc(o.cust.phone)}</a> — ${esc(o.cust.addr)}${o.cust.notes ? ` <span class="muted">(${esc(o.cust.notes)})</span>` : ''}</div>
      <div class="row"><span class="price">${money(o.total)}</span><span class="muted">منتجات ${money(o.sub)} + توصيل ${money(o.fee)} • ${fmtTime(o.time)}</span></div>
      <div class="row">
        ${o.custLoc ? `<a class="btn sm" target="_blank" rel="noopener" href="${mapsLink(o.custLoc)}">📍 موقع العميل</a>` : ''}
        <a class="btn sm" target="_blank" rel="noopener" href="/track.html?c=${esc(o.code)}">🔗 صفحة التتبع</a>
        ${o.hasPhoto ? `<button class="btn sm" data-photo="${o.id}">📷 صورة التسليم</button>` : ''}
      </div></div>`).join('') || '<p class="muted" style="padding:20px 0">مفيش طلبات لسه.</p>'}`;
}

/* ---------- المطاعم والمنيو ---------- */
const itemRow = (m = ['', 0, 'x']) => `<div class="menu-item">
  <input data-k="iname" value="${esc(m[0])}" placeholder="اسم الصنف" aria-label="اسم الصنف" maxlength="80">
  <input data-k="iprice" type="number" min="0" value="${esc(m[1])}" aria-label="السعر">
  <select data-k="itype" aria-label="النوع">${TYPES.map((t) => `<option value="${t}" ${t === m[2] ? 'selected' : ''}>${EMOJI[t]} ${t}</option>`).join('')}</select>
  <button type="button" class="btn danger sm" data-delitem aria-label="حذف الصنف">✕</button></div>`;

const restCard = (r) => `<details class="card" data-id="${esc(r.id ?? '')}" style="margin-top:10px" ${r.n ? '' : 'open'}>
  <summary style="cursor:pointer;font-weight:800">${esc(r.e || '🍽️')} ${esc(r.n || 'مطعم جديد')}</summary>
  <div style="display:grid;gap:10px;margin-top:12px">
    <div class="row">
      <label class="f" style="flex:2;min-width:160px">اسم المطعم<input data-k="n" value="${esc(r.n || '')}" maxlength="60"></label>
      <label class="f mini">إيموجي<input data-k="e" value="${esc(r.e || '🍽️')}" maxlength="8"></label>
      <label class="f mini">المسافة (كم)<input data-k="d" type="number" step="0.1" min="0" value="${esc(r.d ?? 1)}"></label>
      <label class="f mini">التجهيز (دقيقة)<input data-k="prep" type="number" min="0" value="${esc(r.prep ?? 15)}"></label>
    </div>
    <div class="row">
      <label class="f mid">خط العرض (lat)<input data-k="lat" dir="ltr" value="${esc(r.lat ?? '')}" placeholder="25.9142"></label>
      <label class="f mid">خط الطول (lng)<input data-k="lng" dir="ltr" value="${esc(r.lng ?? '')}" placeholder="32.7634"></label>
      <span class="muted" style="flex:1">الإحداثيات اختيارية (بتظهر المطعم على خريطة العميل). خدها من خرائط جوجل: اضغط مطوّلاً على مكان المطعم.</span>
    </div>
    <div class="items">${(r.items || []).map(itemRow).join('')}</div>
    <div class="row"><button type="button" class="btn sm" data-additem>+ إضافة صنف</button><span class="spacer"></span><button type="button" class="btn danger sm" data-delrest>حذف المطعم</button></div>
  </div></details>`;

function renderRests() {
  $('#p-rests').innerHTML = `<p class="muted" style="margin:6px 0">الأصناف والأسعار الحالية أمثلة — عدّلها بقائمة كل مطعم الحقيقية ثم اضغط <b>حفظ التعديلات</b>.</p>
    <div id="restList">${DATA.rests.map(restCard).join('')}</div>
    <button type="button" class="btn pri" style="margin-top:12px" id="addRest">+ إضافة مطعم</button>`;
}
function renderDrivers() {
  $('#p-drivers').innerHTML = `<div class="card" style="margin-top:10px"><label class="f">أسماء السائقين (اسم في كل سطر)
    <textarea id="drvText" rows="6">${esc(DATA.drivers.join('\n'))}</textarea></label>
    <p class="muted" style="margin-top:6px">السائق بيختار اسمه من القايمة دي في صفحة السائق (/driver.html).</p></div>`;
}
function renderCfg() {
  $('#p-cfg').innerHTML = `<div class="card" style="margin-top:10px;display:grid;gap:10px">${CFG_FIELDS.map(([k, l]) =>
    `<label class="f">${l}<input data-cfg="${k}" type="number" min="0" value="${esc(DATA.cfg[k])}"></label>`).join('')}
    <p class="muted">أجرة التوصيل = الأساسية + (المسافة × سعر الكيلو)، وبحد أدنى. الوقت = التجهيز + (المسافة × دقائق الكيلو).</p></div>`;
}

function collect() {
  const val = (root, k) => $(`[data-k="${k}"]`, root).value;
  const rests = $$('#restList details').map((d) => ({
    id: d.dataset.id ? +d.dataset.id : undefined,
    n: val(d, 'n').trim(), e: val(d, 'e').trim(), d: +val(d, 'd') || 0, prep: +val(d, 'prep') || 0,
    lat: val(d, 'lat').trim(), lng: val(d, 'lng').trim(),
    items: $$('.menu-item', d).map((row) => [$('[data-k=iname]', row).value.trim(), +$('[data-k=iprice]', row).value || 0, $('[data-k=itype]', row).value]).filter((x) => x[0])
  }));
  const cfg = {}; $$('[data-cfg]').forEach((i) => { cfg[i.dataset.cfg] = +i.value || 0; });
  const drivers = $('#drvText').value.split('\n').map((s) => s.trim()).filter(Boolean);
  return { rests, cfg, drivers };
}

async function save() {
  const b = $('#save'); b.disabled = true;
  try {
    const body = collect();
    if (!body.rests.length) throw new Error('لازم يبقى فيه مطعم واحد على الأقل');
    if (!body.drivers.length) throw new Error('ضيف سائق واحد على الأقل');
    await api('/api/admin', { method: 'PUT', body, pin: PIN });
    DATA = await api('/api/data'); renderRests(); renderDrivers(); renderCfg(); dirty = false;
    toast('تم الحفظ ✅');
  } catch (e) { toast(e.message, true); }
  b.disabled = false;
}

function logout() {
  sessionStorage.removeItem('admpin'); PIN = ''; clearInterval(timer);
  $('#app').classList.add('hidden'); $('#save').classList.add('hidden'); $('#logout').classList.add('hidden'); $('#login').classList.remove('hidden');
}

/* ---------- الأحداث ---------- */
document.addEventListener('click', async (e) => {
  const t = e.target, g = (s) => t.closest(s);
  let el;
  if ((el = g('[data-tab]'))) {
    $$('.tab').forEach((x) => x.classList.toggle('on', x === el));
    ['orders', 'rests', 'drivers', 'cfg'].forEach((n) => $('#p-' + n).classList.toggle('hidden', n !== el.dataset.tab));
  }
  else if (g('#addRest')) { $('#restList').insertAdjacentHTML('beforeend', restCard({ items: [['', 0, 'x']] })); dirty = true; }
  else if ((el = g('[data-additem]'))) { $('.items', el.closest('details')).insertAdjacentHTML('beforeend', itemRow()); dirty = true; }
  else if ((el = g('[data-delitem]'))) { el.closest('.menu-item').remove(); dirty = true; }
  else if ((el = g('[data-delrest]'))) { if (confirm('تحذف المطعم ده بكل أصنافه؟ (لسه محتاج تضغط حفظ)')) { el.closest('details').remove(); dirty = true; } }
  else if ((el = g('[data-photo]'))) {
    try { const r = await api(`/api/orders/${el.dataset.photo}/photo`, { pin: PIN }); $('#photoImg').src = r.photo; $('#photoM').classList.add('open'); }
    catch (ex) { toast(ex.message, true); }
  }
  else if (g('#closePhoto') || t.id === 'photoM') $('#photoM').classList.remove('open');
});
$('#save').addEventListener('click', save);
$('#logout').addEventListener('click', logout);
document.addEventListener('input', (e) => { if (e.target.closest('#p-rests,#p-drivers,#p-cfg')) dirty = true; });
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
$('#login').addEventListener('submit', async (e) => {
  e.preventDefault(); $('#lerr').textContent = '';
  try { await enter($('#pin').value.trim()); } catch (ex) { $('#lerr').textContent = ex.message; }
});
if (PIN) enter(PIN).catch(logout);
