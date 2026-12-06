const code = new URLSearchParams(location.search).get('c');
let map, mk = {}, line, timer, fitted = false, last = null;

function pin(emoji) { return L.divIcon({ className: '', html: `<div class="pin">${emoji}</div>`, iconSize: [38, 38], iconAnchor: [19, 19] }); }

function draw(o) {
  const pts = [];
  const place = (key, loc, emoji, label) => {
    if (!loc) return;
    pts.push([loc.lat, loc.lng]);
    if (!mk[key]) mk[key] = L.marker([loc.lat, loc.lng], { icon: pin(emoji) }).addTo(map).bindPopup(label);
    else mk[key].setLatLng([loc.lat, loc.lng]);
  };
  place('rest', o.restLoc, '🏪', 'المطعم');
  place('cust', o.custLoc, '🏠', 'موقعك');
  if (o.status === 'taken') place('drv', o.loc, '🛵', 'الكابتن ' + (o.driver || ''));
  if (o.status === 'done' && mk.drv) { map.removeLayer(mk.drv); delete mk.drv; }
  const route = [o.status === 'taken' && o.loc, o.custLoc].filter(Boolean).map((l) => [l.lat, l.lng]);
  if (line) { map.removeLayer(line); line = null; }
  if (route.length === 2) line = L.polyline(route, { color: '#f59e0b', weight: 4, dashArray: '8 8' }).addTo(map);
  if (pts.length && (!fitted || o.status === 'taken')) {
    map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 16 }); fitted = true;
  }
}

function render(o) {
  const hasMap = o.restLoc || o.custLoc || o.loc;
  const stage = o.status === 'new' ? 0 : o.status === 'taken' ? 1 : 2;
  const left = Math.max(0, o.eta - mins(Date.now() - o.time)), leftMax = Math.max(left, o.etaMax - mins(Date.now() - o.time));
  const msg = [
    'تم استلام طلبك — في انتظار كابتن يستلمه',
    `الكابتن ${esc(o.driver || '')} استلم طلبك وفي الطريق إليك`,
    'تم تسليم الطلب. بالهناء والشفاء! 🎉'][stage];

  if (!$('#st')) {
    $('#box').innerHTML = `
      <h1 id="ttl"></h1><p class="muted" id="sub"></p>
      <ol class="steps" id="st">${['📥|تم الاستلام', '🛵|في الطريق', '🏠|تم التسليم'].map((s) => `<li class="step"><span>${s.split('|')[0]}</span>${s.split('|')[1]}</li>`).join('')}</ol>
      <div class="card" style="margin-bottom:12px"><b id="msg"></b><p class="muted" id="eta"></p></div>
      <div id="mapHost"></div>
      <div id="photoHost"></div>`;
  }
  $('#ttl').textContent = `${o.rest} — طلب رقم ${o.id.toLocaleString('ar-EG')}`;
  $('#sub').textContent = `الإجمالي ${money(o.total)} (شامل التوصيل ${money(o.fee)}) • كاش عند الاستلام`;
  $$('#st .step').forEach((el, i) => { el.className = 'step ' + (i === 0 || i < stage || stage === 2 ? 'done' : i === stage ? 'on' : ''); });
  $('#msg').textContent = msg;
  $('#eta').textContent = stage === 2 ? '' : left > 0 ? `الوقت المتوقع للوصول: ${left}–${leftMax} دقيقة` : 'الطلب على وشك الوصول';
  if (hasMap) {
    if (!map) {
      $('#mapHost').innerHTML = '<div id="map" role="application" aria-label="خريطة التتبع"></div>';
      map = L.map('map').setView([25.9142, 32.7634], 14);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { attribution: '&copy; OpenStreetMap &copy; CARTO', maxZoom: 19 }).addTo(map);
    }
    draw(o);
    if (o.status === 'taken' && !o.loc) $('#eta').textContent += ' • موقع الكابتن هيظهر أول ما يفعّل الـ GPS';
    if (o.status === 'taken' && o.loc && Date.now() - o.loc.t > 90000) $('#eta').textContent += ' • آخر تحديث لموقع الكابتن من فترة';
  }
  if (stage === 2 && o.photo && !$('#photoHost img')) {
    $('#photoHost').innerHTML = '<h2 style="margin:16px 0 8px">صورة التسليم</h2><img class="photo" alt="صورة تسليم الطلب">';
    $('#photoHost img').src = o.photo;
  }
}

async function poll() {
  try {
    const o = await api('/api/track/' + encodeURIComponent(code));
    last = o; render(o);
    if (o.status === 'done') return;
  } catch (e) {
    if (e.status === 404) { $('#box').innerHTML = '<p class="err" style="padding:30px 0">الطلب مش موجود. اتأكد من الرابط.</p>'; return; }
    if (!last) $('#box').innerHTML = `<p class="err">${esc(e.message)}</p>`;
  }
  timer = setTimeout(poll, 5000);
}

if (!code) $('#box').innerHTML = '<p class="err" style="padding:30px 0">رابط التتبع ناقص.</p>';
else { poll(); document.addEventListener('visibilitychange', () => { if (!document.hidden && last && last.status !== 'done') { clearTimeout(timer); poll(); } }); }
