import {
  fetchSupabaseTravelerLocationMap,
  fetchSupabaseTravelerLocationLegal,
  publishSupabaseTravelerLocationLegal,
  translateSupabaseTravelerLocationLegal,
} from './firebase-client.js?v=20261207-02';

const LANGUAGES = [
  ['es', 'Español'], ['en', 'English'], ['fr', 'Français'], ['pt', 'Português'],
  ['de', 'Deutsch'], ['it', 'Italiano'], ['ko', '한국어'],
];
const ALLOWED_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'A', 'H2', 'H3', 'H4', 'BLOCKQUOTE']);
const STYLE_ID = 'traveler-location-admin-style';
let translations = {};
let selectedLocale = 'es';
let mapInstance = null;
let mapDataLayer = null;
let mapHasInitialFit = false;
let renderSequence = 0;
let mapRenderSequence = 0;
let locationSnapshots = [];
let selectedSnapshotIndex = 0;
let locationMapMode = 'heat';
let busy = false;
const MAX_LOCATION_SNAPSHOTS = 36;

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function currentPage() { return location.hash.slice(1).split('/')[0] === 'ubicaciones'; }
function addStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = [
    '.tl-admin{display:grid;gap:18px}.tl-admin .card{padding:20px}.tl-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}.tl-heading h1{margin:0}.tl-muted{color:#667085}.tl-map{height:380px;border-radius:12px;overflow:hidden;background:#e8eef2}.tl-stats{display:flex;gap:10px;flex-wrap:wrap}.tl-stat{padding:10px 14px;border:1px solid #e0e5ea;border-radius:10px}.tl-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0}.tl-tabs{display:flex;gap:6px;flex-wrap:wrap}.tl-tab{border:1px solid #d6dde4;background:#fff;border-radius:999px;padding:8px 12px;cursor:pointer}.tl-tab.active{background:#193e59;color:white;border-color:#193e59}.tl-version{font-size:12px;color:#667085}.tl-field{display:grid;gap:6px;margin:12px 0}.tl-field label{font-weight:600}.tl-field input,.tl-field textarea{width:100%;box-sizing:border-box;border:1px solid #ccd4dc;border-radius:8px;padding:10px;font:inherit}.tl-field textarea{min-height:180px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace}.tl-group{border:1px solid #e0e5ea;border-radius:12px;padding:14px;margin:12px 0}.tl-group summary{font-weight:700;cursor:pointer}.tl-preview{border:1px solid #e0e5ea;background:#fbfcfd;border-radius:8px;padding:12px;min-height:30px}.tl-preview p:first-child{margin-top:0}.tl-status{min-height:24px}.tl-status.error{color:#a42424}.tl-status.ok{color:#17643a}.tl-footnote{font-size:13px}.tl-map-note{margin-top:10px;font-size:13px}.tl-actions{display:flex;gap:8px;flex-wrap:wrap}.tl-editor-tools button{min-width:36px}.tl-danger{color:#8e2020}.tl-home-map-status{font-size:12px;color:#667085;align-self:center}.tl-admin .btn[disabled]{opacity:.55;cursor:wait}.tl-location-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0 12px}.tl-map-toggle{display:inline-flex;gap:4px;padding:4px;border:1px solid #d6dde4;border-radius:12px;background:#f8faf9}.tl-map-toggle .btn{min-height:38px}.tl-map-toggle .btn[aria-pressed=true]{background:#193e59;color:#fff}.tl-timeline{display:grid;grid-template-columns:minmax(180px,1fr) auto;align-items:center;gap:12px;padding:14px;border:1px solid #e0e5ea;border-radius:12px;background:#f8faf9}.tl-timeline-copy{display:grid;gap:3px}.tl-timeline-controls{display:flex;align-items:center;gap:10px;min-width:min(420px,100%)}.tl-timeline input[type=range]{width:100%;accent-color:#286b53}.tl-timeline output{white-space:nowrap;font-weight:600}.tl-heat-legend{display:flex;gap:14px;flex-wrap:wrap;margin-top:8px;font-size:13px;color:#667085}.tl-heat-legend span{display:inline-flex;align-items:center;gap:6px}.tl-heat-dot{width:11px;height:11px;border-radius:50%;display:inline-block}.tl-map-empty{position:absolute;z-index:500;left:50%;top:50%;transform:translate(-50%,-50%);padding:10px 14px;border-radius:10px;background:#fff;box-shadow:0 2px 12px #20304033;color:#475467;text-align:center}.tl-admin .leaflet-container{font:inherit}.tl-map-cluster{background:transparent;border:0}.tl-map-cluster span{display:flex;align-items:center;justify-content:center;min-width:34px;height:34px;padding:0 6px;border:2px solid #fff;border-radius:20px;background:#286b53;color:#fff;font-weight:700;box-shadow:0 2px 6px #0004}@media(max-width:700px){.tl-map{height:300px}.tl-admin .card{padding:14px}.dashboard-map-card>header{align-items:flex-start;flex-wrap:wrap}.tl-home-map-actions{justify-content:flex-start!important}.tl-timeline{grid-template-columns:1fr}.tl-timeline-controls{min-width:0}.tl-location-tools{align-items:stretch}.tl-map-toggle{width:max-content}}',
  ].join('');
  document.head.append(style);
}
function languageName(locale) { return (LANGUAGES.find(item => item[0] === locale) || [locale, locale])[1]; }
function safeMarkup(html) {
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
  parsed.body.querySelectorAll('script,style,iframe,object,svg,img,video,audio,form,input,button').forEach(node => node.remove());
  const nodes = [...parsed.body.querySelectorAll('*')].reverse();
  for (const node of nodes) {
    if (!node.isConnected) continue;
    if (!ALLOWED_TAGS.has(node.tagName)) {
      node.replaceWith(...node.childNodes);
      continue;
    }
    for (const attribute of [...node.attributes]) {
      if (node.tagName === 'A' && attribute.name === 'href') {
        let url;
        try { url = new URL(attribute.value, location.origin); } catch { node.removeAttribute(attribute.name); continue; }
        if (!['https:', 'mailto:'].includes(url.protocol)) node.removeAttribute(attribute.name);
      } else {
        node.removeAttribute(attribute.name);
      }
    }
  }
  return parsed.body.innerHTML;
}
function disposeMap() {
  if (mapInstance) { mapInstance.remove(); mapInstance = null; }
  mapDataLayer = null;
  mapHasInitialFit = false;
}
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (window.__travelerLocationLeafletPromise) return window.__travelerLocationLeafletPromise;
  window.__travelerLocationLeafletPromise = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-traveler-location-leaflet]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
      css.crossOrigin = '';
      css.dataset.travelerLocationLeaflet = '';
      document.head.append(css);
    }
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
    script.crossOrigin = '';
    script.async = true;
    script.onload = () => resolve(window.L);
    script.onerror = () => { window.__travelerLocationLeafletPromise = null; reject(new Error('MAP_LIBRARY_UNAVAILABLE')); };
    document.head.append(script);
  });
  return window.__travelerLocationLeafletPromise;
}
function countBucket(count) {
  if (count < 10) return '5+';
  if (count < 20) return '10+';
  if (count < 50) return '20+';
  return '50+';
}
function intensityColor(users) {
  if (users >= 50) return '#cf4e45';
  if (users >= 20) return '#e98532';
  return '#e6b83f';
}
function travelerCountLabel(count) {
  const value = Math.max(0, Math.floor(Number(count) || 0));
  if (value < 5) return value + ' ' + (value === 1 ? 'viajero' : 'viajeros');
  return countBucket(value) + ' viajeros';
}
function clusterTravelerCells(cells, zoom) {
  const grid = zoom < 5 ? 1 : zoom < 7 ? 0.5 : zoom < 9 ? 0.2 : 0.1;
  const groups = new Map();
  for (const cell of cells || []) {
    const latitude = Number(cell.latitude), longitude = Number(cell.longitude), users = Number(cell.users);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isInteger(users)
        || users < 1 || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) continue;
    const latitudeBucket = Math.floor((latitude + 90) / grid);
    const longitudeBucket = Math.floor((longitude + 180) / grid);
    const key = latitudeBucket + ':' + longitudeBucket;
    let group = groups.get(key);
    if (!group) {
      group = {latitudeTotal: 0, longitudeTotal: 0, users: 0, sourceCells: 0};
      groups.set(key, group);
    }
    group.latitudeTotal += latitude * users;
    group.longitudeTotal += longitude * users;
    group.users += users;
    group.sourceCells++;
  }
  return [...groups.values()].map(group => ({
    latitude: group.latitudeTotal / group.users,
    longitude: group.longitudeTotal / group.users,
    users: group.users,
    sourceCells: group.sourceCells,
  }));
}
function createTravelerLocationLayer(map, cells, mode = 'points') {
  const L = window.L;
  const layer = L.layerGroup();
  const redraw = () => {
    layer.clearLayers();
    for (const cluster of clusterTravelerCells(cells, map.getZoom())) {
      const tone = intensityColor(cluster.users);
      const detail = cluster.sourceCells > 1 ? ' · clúster de ' + cluster.sourceCells + ' zonas aproximadas' : ' · celda aproximada';
      const popup = escapeHtml(travelerCountLabel(cluster.users) + detail);
      if (mode === 'heat') {
        L.circleMarker([cluster.latitude, cluster.longitude], {
          radius: Math.min(42, 18 + Math.log2(Math.max(1, cluster.users)) * 7),
          color: tone, weight: 0, fillColor: tone, fillOpacity: 0.28,
        }).addTo(layer);
        L.circleMarker([cluster.latitude, cluster.longitude], {
          radius: 4, color: '#fff', weight: 1.5, fillColor: tone, fillOpacity: 0.95,
        }).addTo(layer).bindPopup(popup);
      } else if (cluster.sourceCells > 1 || cluster.users > 1) {
        const icon = L.divIcon({
          className: 'tl-map-cluster',
          html: '<span>' + escapeHtml(String(cluster.users)) + '</span>',
          iconSize: [42, 42],
          iconAnchor: [21, 21],
        });
        L.marker([cluster.latitude, cluster.longitude], {icon, keyboard: true}).addTo(layer).bindPopup(popup);
      } else {
        L.circleMarker([cluster.latitude, cluster.longitude], {
          radius: 9, color: '#fff', weight: 2, fillColor: tone, fillOpacity: 0.92,
        }).addTo(layer).bindPopup(popup);
      }
    }
  };
  layer.__travelerZoomHandler = redraw;
  map.on('zoomend', redraw);
  redraw();
  return layer;
}
function removeTravelerLocationLayer(map, layer) {
  if (!layer) return;
  if (map && layer.__travelerZoomHandler) map.off('zoomend', layer.__travelerZoomHandler);
  if (map) map.removeLayer(layer);
}
function currentSnapshot() { return locationSnapshots[selectedSnapshotIndex] || null; }
function snapshotTime(snapshot) {
  return snapshot ? new Date(snapshot.capturedAt).toLocaleString('es-ES', {day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}) : 'Sin capturas';
}
function updateTimeline() {
  const slider = document.getElementById('tlTimeline');
  const output = document.getElementById('tlTimelineTime');
  const counter = document.getElementById('tlSnapshotCount');
  const cellCount = document.getElementById('tlCellCount');
  const previous = document.getElementById('tlTimelinePrevious');
  const next = document.getElementById('tlTimelineNext');
  const snapshot = currentSnapshot();
  if (!slider || !output || !counter || !cellCount) return;
  slider.max = String(Math.max(0, locationSnapshots.length - 1));
  slider.value = String(selectedSnapshotIndex);
  slider.disabled = locationSnapshots.length < 2;
  output.textContent = snapshotTime(snapshot);
  counter.textContent = String(locationSnapshots.length);
  cellCount.textContent = String(snapshot?.cells.length || 0);
  if (previous) previous.disabled = locationSnapshots.length < 2 || selectedSnapshotIndex <= 0;
  if (next) next.disabled = locationSnapshots.length < 2 || selectedSnapshotIndex >= locationSnapshots.length - 1;
}
function rememberSnapshot(mapData) {
  locationSnapshots.push({
    capturedAt: Date.now(),
    minimumUsersPerCell: Number(mapData.minimumUsersPerCell) || 5,
    cells: mapData.cells.map(cell => ({latitude:cell.latitude, longitude:cell.longitude, users:cell.users})),
  });
  if (locationSnapshots.length > MAX_LOCATION_SNAPSHOTS) locationSnapshots.shift();
  selectedSnapshotIndex = locationSnapshots.length - 1;
  updateTimeline();
}
function updateLocationThreshold(minimumUsers = 5) {
  const notice = document.getElementById('tlLocationThreshold');
  if (!notice) return;
  const minimum = Number(minimumUsers) || 5;
  notice.textContent = minimum === 1
    ? 'Proyecto de pruebas: muestra celdas aproximadas desde 1 viajero. Producción mantiene el mínimo de 5.'
    : 'Solo se muestran celdas aproximadas con al menos ' + minimum + ' viajeros.';
}
async function renderMap(snapshot, pageSequence, fitInitially = false) {
  const container = document.getElementById('travelerLocationMap');
  if (!container || !currentPage()) return;
  try {
    const L = await loadLeaflet();
    const mapSequence = ++mapRenderSequence;
    if (pageSequence !== renderSequence || mapSequence !== mapRenderSequence || !container.isConnected || !currentPage()) return;
    if (!mapInstance) {
      container.querySelector('.dashboard-map-empty')?.remove();
      mapInstance = L.map(container, {scrollWheelZoom: false, preferCanvas: true}).setView([40.2, -4.1], 6);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 18, attribution: '&copy; OpenStreetMap'}).addTo(mapInstance);
    }
    if (mapDataLayer) removeTravelerLocationLayer(mapInstance, mapDataLayer);
    const cells = snapshot?.cells || [];
    const points = cells.map(cell => [cell.latitude, cell.longitude]);
    mapDataLayer = createTravelerLocationLayer(mapInstance, cells, locationMapMode);
    if (cells.length) mapDataLayer.addTo(mapInstance);
    const empty = container.querySelector('[data-tl-map-empty]');
    if (empty) empty.remove();
    if (!cells.length) {
      const message = document.createElement('div');
      message.className = 'tl-map-empty';
      message.dataset.tlMapEmpty = '';
      message.textContent = 'Sin ubicaciones recientes en esta captura.';
      container.append(message);
    }
    if (fitInitially && points.length && !mapHasInitialFit) {
      if (points.length > 1) mapInstance.fitBounds(points, {padding: [28, 28], maxZoom: 9});
      else mapInstance.setView(points[0], 8);
      mapHasInitialFit = true;
    }
    requestAnimationFrame(() => mapInstance && mapInstance.invalidateSize());
  } catch (error) {
    if (container.isConnected) {
      disposeMap();
      container.innerHTML = '<div class="dashboard-map-empty">Mapa no disponible: ' + escapeHtml(error.message) + '</div>';
    }
  }
}
async function showSelectedSnapshot(pageSequence = renderSequence) {
  updateTimeline();
  updateLocationThreshold(currentSnapshot()?.minimumUsersPerCell);
  await renderMap(currentSnapshot(), pageSequence);
}
async function captureLocationSnapshot(button, pageSequence = renderSequence) {
  if (button) { button.disabled = true; button.textContent = 'Consultando…'; }
  const status = document.getElementById('tlLocationStatus');
  if (status) { status.className = 'tl-status'; status.textContent = 'Consultando el agregado de los últimos 15 minutos…'; }
  try {
    const mapData = await fetchSupabaseTravelerLocationMap();
    if (pageSequence !== renderSequence || !currentPage()) return;
    rememberSnapshot(mapData);
    updateLocationThreshold(mapData.minimumUsersPerCell);
    await renderMap(currentSnapshot(), pageSequence, true);
    if (status) { status.className = 'tl-status ok'; status.textContent = 'Captura agregada registrada a las ' + new Date(currentSnapshot().capturedAt).toLocaleTimeString('es-ES', {hour:'2-digit', minute:'2-digit'}) + '.'; }
  } catch (error) {
    if (status) { status.className = 'tl-status error'; status.textContent = 'No se pudo consultar la ubicación: ' + (error.message || error); }
  } finally {
    if (button?.isConnected) { button.disabled = false; button.textContent = 'Capturar ahora'; }
  }
}
function emptyTranslation(locale) {
  return {locale, version: '', title: '', body: '', sha256: '', sections: []};
}
function normalizedTranslation(item) {
  return {
    locale: item.locale,
    version: item.version || '',
    title: item.title || '',
    body: item.body || '',
    sha256: item.sha256 || '',
    sections: (item.sections || []).map(section => ({key: section.key, title: section.title || '', html: section.html || ''})),
  };
}
function activeTranslation() {
  return translations[selectedLocale] || emptyTranslation(selectedLocale);
}
function sectionSlug() {
  const keys = new Set((translations.es?.sections || []).map(section => section.key));
  let index = 1;
  while (keys.has('group_' + index)) index++;
  return 'group_' + index;
}
function htmlToolbar(textarea, command) {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const selected = textarea.value.slice(start, end) || 'texto';
  const tags = {bold: ['<strong>', '</strong>'], italic: ['<em>', '</em>'], paragraph: ['<p>', '</p>'], list: ['<ul><li>', '</li></ul>'], link: ['<a href="https://">', '</a>']};
  const pair = tags[command];
  textarea.setRangeText(pair[0] + selected + pair[1], start, end, 'select');
  textarea.dispatchEvent(new Event('input', {bubbles: true}));
  textarea.focus();
}
function renderLegalEditor() {
  const root = document.getElementById('travelerLocationLegalEditor');
  if (!root) return;
  const item = activeTranslation();
  const langs = LANGUAGES.map(([locale, label]) => {
    const version = translations[locale]?.version || 'sin versión';
    return '<button type="button" class="tl-tab ' + (locale === selectedLocale ? 'active' : '') + '" data-tl-locale="' + locale + '">' + label + '<small class="tl-version"> · ' + escapeHtml(version) + '</small></button>';
  }).join('');
  const groups = item.sections.map((section, index) => {
    const safeKey = escapeHtml(section.key);
    const html = escapeHtml(section.html);
    const title = escapeHtml(section.title);
    return '<details class="tl-group" open><summary>' + title + ' <small class="tl-version">[' + safeKey + ']</small></summary>' +
      '<div class="tl-field"><label>Nombre del grupo</label><input data-tl-section-title="' + index + '" maxlength="120" value="' + title + '" ' + (selectedLocale === 'es' ? '' : 'readonly') + '></div>' +
      '<div class="tl-field"><label>HTML enriquecido</label><div class="tl-actions tl-editor-tools">' +
      '<button class="btn" type="button" data-tl-format="bold" data-tl-index="' + index + '"><b>B</b></button>' +
      '<button class="btn" type="button" data-tl-format="italic" data-tl-index="' + index + '"><i>I</i></button>' +
      '<button class="btn" type="button" data-tl-format="paragraph" data-tl-index="' + index + '">P</button>' +
      '<button class="btn" type="button" data-tl-format="list" data-tl-index="' + index + '">Lista</button>' +
      '<button class="btn" type="button" data-tl-format="link" data-tl-index="' + index + '">Enlace</button></div>' +
      '<textarea data-tl-section-html="' + index + '" spellcheck="true" ' + (selectedLocale === 'es' ? '' : 'readonly') + '>' + html + '</textarea></div>' +
      '<div class="tl-field"><label>Vista previa en app</label><div class="tl-preview" data-tl-preview="' + index + '">' + safeMarkup(section.html) + '</div></div>' +
      '<button class="btn tl-danger" type="button" data-tl-remove="' + safeKey + '">Eliminar grupo</button></details>';
  }).join('');
  const currentVersion = item.version ? 'Versión activa: ' + escapeHtml(item.version) : 'Sin versión activa';
  root.innerHTML = '<div class="tl-toolbar"><div class="tl-tabs">' + langs + '</div></div>' +
    '<p class="tl-muted">Edita el texto base en español y usa «Traducir desde español» para completar los otros seis idiomas. Puedes retocar cada traducción por separado.</p>' +
    '<div class="tl-field"><label for="tlDocumentTitle">Título del aviso · ' + escapeHtml(languageName(selectedLocale)) + '</label><input id="tlDocumentTitle" maxlength="160" value="' + escapeHtml(item.title) + '" ' + (selectedLocale === 'es' ? '' : 'readonly') + '></div>' +
    '<p class="tl-version">' + currentVersion + ' · SHA-256 ' + escapeHtml(item.sha256 || 'pendiente') + '</p>' +
    groups +
    '<div class="tl-actions"><button class="btn" id="tlAddGroup" type="button">+ Agrupación</button><button class="btn" id="tlTranslate" type="button">Traducir desde español (vista previa)</button><button class="btn primary" id="tlPublish" type="button">Traducir y publicar versiones</button></div>' +
    '<p class="tl-status" id="tlLegalStatus" role="status" aria-live="polite"></p>' +
    '<p class="tl-muted tl-footnote">Solo cambian de versión los idiomas cuyo contenido cambie. Esos viajeros deberán aceptar la nueva versión.</p>';
  root.querySelectorAll('[data-tl-locale]').forEach(button => button.onclick = () => { selectedLocale = button.dataset.tlLocale; renderLegalEditor(); });
  root.querySelector('#tlDocumentTitle').oninput = event => { item.title = event.target.value; };
  root.querySelectorAll('[data-tl-section-title]').forEach(input => input.oninput = () => { item.sections[Number(input.dataset.tlSectionTitle)].title = input.value; });
  root.querySelectorAll('[data-tl-section-html]').forEach(textarea => {
    textarea.oninput = () => {
      const index = Number(textarea.dataset.tlSectionHtml);
      item.sections[index].html = textarea.value;
      const preview = root.querySelector('[data-tl-preview="' + index + '"]');
      if (preview) preview.innerHTML = safeMarkup(textarea.value);
    };
  });
  if (selectedLocale !== 'es') root.querySelectorAll('[data-tl-format]').forEach(button => button.disabled = true);
  root.querySelectorAll('[data-tl-format]').forEach(button => button.onclick = () => {
    const index = Number(button.dataset.tlIndex);
    htmlToolbar(root.querySelector('[data-tl-section-html="' + index + '"]'), button.dataset.tlFormat);
  });
  root.querySelectorAll('[data-tl-remove]').forEach(button => button.onclick = () => {
    const key = button.dataset.tlRemove;
    for (const locale of LANGUAGES.map(row => row[0])) {
      translations[locale].sections = translations[locale].sections.filter(section => section.key !== key);
    }
    renderLegalEditor();
  });
  root.querySelector('#tlAddGroup').onclick = () => {
    const key = sectionSlug();
    for (const [locale] of LANGUAGES) translations[locale].sections.push({key, title: locale === 'es' ? 'Nueva agrupación' : '', html: locale === 'es' ? '<p>Contenido pendiente de editar.</p>' : ''});
    selectedLocale = 'es';
    renderLegalEditor();
  };
  root.querySelector('#tlTranslate').onclick = translateAll;
  root.querySelector('#tlPublish').onclick = publishAll;
}
function setStatus(message, type) {
  const node = document.getElementById('tlLegalStatus');
  if (!node) return;
  node.textContent = message;
  node.className = 'tl-status ' + (type || '');
}
async function applySpanishTranslations() {
  const spanish = translations.es;
  if (!spanish?.title.trim() || !spanish.sections.length || spanish.sections.some(section => !section.title.trim() || !section.html.trim())) {
    throw new Error('SPANISH_LOCATION_LEGAL_INCOMPLETE');
  }
  const fields = {documentTitle: spanish.title};
  for (const section of spanish.sections) {
    fields['group_' + section.key + '_title'] = section.title;
    fields['group_' + section.key + '_html'] = section.html;
  }
  const output = await translateSupabaseTravelerLocationLegal(fields);
  for (const [locale] of LANGUAGES) {
    const translated = output[locale];
    if (!translated) throw new Error('TRANSLATION_INCOMPLETE_' + locale);
    translations[locale].title = translated.documentTitle;
    for (const section of translations[locale].sections) {
      section.title = translated['group_' + section.key + '_title'] || '';
      section.html = translated['group_' + section.key + '_html'] || '';
    }
  }
}
async function translateAll(event) {
  if (busy) return;
  const button = event.currentTarget;
  busy = true;
  button.disabled = true;
  setStatus('Traduciendo HTML y títulos a seis idiomas…');
  try {
    await applySpanishTranslations();
    renderLegalEditor();
    setStatus('Traducciones listas. Revisa cada idioma antes de publicar.', 'ok');
  } catch (error) {
    setStatus('Error de traducción: ' + error.message, 'error');
  } finally {
    busy = false;
  }
}
async function publishAll(event) {
  if (busy) return;
  busy = true;
  event.currentTarget.disabled = true;
  setStatus('Traduciendo desde español y validando las siete versiones…');
  try {
    await applySpanishTranslations();
    const payload = LANGUAGES.map(([locale]) => {
      const item = translations[locale];
      return {locale, title: item.title, sections: item.sections.map(section => ({key: section.key, title: section.title, html: section.html}))};
    });
    const result = await publishSupabaseTravelerLocationLegal(payload);
    const changed = result.changedLocales.map(languageName).join(', ');
    const legal = await fetchSupabaseTravelerLocationLegal();
    translations = Object.fromEntries(legal.translations.map(item => [item.locale, normalizedTranslation(item)]));
    renderLegalEditor();
    setStatus(result.changedLocales.length ? 'Publicada ' + result.version + '. Cambiaron: ' + changed + '.' : 'Sin cambios; no se creó otra versión.', 'ok');
  } catch (error) {
    const message = error.message === 'SPANISH_LOCATION_LEGAL_INCOMPLETE' ? 'Completa título, grupos y HTML en español.' : error.message;
    setStatus('No se publicó: ' + message, 'error');
  } finally {
    busy = false;
  }
}
async function loadPage() {
  const sequence = ++renderSequence;
  disposeMap();
  addStyles();
  const view = document.getElementById('view');
  if (!view || !currentPage()) return;
  view.innerHTML = '<div class="tl-admin">' +
    '<section class="page-head tl-heading"><div><h1>Ubicación y consentimiento</h1><p>Explora concentraciones agregadas y revisa cómo cambian durante esta sesión.</p></div></section>' +
    '<section class="card"><div class="tl-heading"><div><h2>Actividad de ubicación</h2><p class="tl-muted">Cada captura resume los últimos 15 minutos.</p><p class="tl-muted" id="tlLocationThreshold">Verificando umbral del proyecto…</p></div>' +
    '<div class="tl-stats"><div class="tl-stat"><b id="tlCellCount">—</b><br><span class="tl-muted">zonas agregadas</span></div><div class="tl-stat"><b>15 min</b><br><span class="tl-muted">ventana móvil</span></div><div class="tl-stat"><b id="tlSnapshotCount">0</b><br><span class="tl-muted">capturas en sesión</span></div></div></div>' +
    '<div class="tl-location-tools"><div class="tl-map-toggle" role="group" aria-label="Tipo de mapa"><button class="btn" type="button" data-tl-map-mode="heat" aria-pressed="true">Mapa de calor</button><button class="btn" type="button" data-tl-map-mode="points" aria-pressed="false">Puntos</button></div><button class="btn primary" id="tlRefreshMap" type="button">Capturar ahora</button></div>' +
    '<div class="tl-timeline"><div class="tl-timeline-copy"><b>Timeline de capturas</b><span class="tl-muted">Hora de consulta del agregado; cada captura resume los 15 min previos. Sin trayectorias individuales.</span></div><div class="tl-timeline-controls"><button class="btn" id="tlTimelinePrevious" type="button" aria-label="Ver captura anterior" disabled>‹</button><input id="tlTimeline" type="range" min="0" max="0" value="0" step="1" aria-label="Seleccionar captura en el timeline" disabled><button class="btn" id="tlTimelineNext" type="button" aria-label="Ver captura siguiente" disabled>›</button><output id="tlTimelineTime" for="tlTimeline" aria-live="polite">Sin capturas</output></div></div>' +
    '<div class="tl-heat-legend" id="tlHeatLegend"><span><i class="tl-heat-dot" style="background:#e6b83f"></i>5–19 viajeros</span><span><i class="tl-heat-dot" style="background:#e98532"></i>20–49 viajeros</span><span><i class="tl-heat-dot" style="background:#cf4e45"></i>50 o más</span></div>' +
    '<div id="travelerLocationMap" class="tl-map" role="region" aria-label="Mapa de intensidad de ubicaciones agregadas"></div><p class="tl-map-note tl-muted">Vista en celdas aproximadas y clústeres por escala. Sin identidades ni coordenadas exactas. Los registros originales siguen en Supabase según su retención; las capturas del mapa solo viven en esta sesión.</p><p class="tl-status" id="tlLocationStatus" role="status" aria-live="polite"></p></section>' +
    '<section class="card"><div class="tl-heading"><div><h2>Aviso legal por idioma</h2><p class="tl-muted">El viajero acepta una versión concreta en el idioma mostrado.</p></div></div><div id="travelerLocationLegalEditor"><p>Cargando textos…</p></div></section></div>';
  const captureButton = document.getElementById('tlRefreshMap');
  captureButton.disabled = true;
  captureButton.onclick = () => void captureLocationSnapshot(captureButton, sequence);
  document.getElementById('tlTimeline').oninput = event => {
    selectedSnapshotIndex = Number(event.currentTarget.value) || 0;
    void showSelectedSnapshot(sequence);
  };
  document.getElementById('tlTimelinePrevious').onclick = () => {
    selectedSnapshotIndex = Math.max(0, selectedSnapshotIndex - 1);
    void showSelectedSnapshot(sequence);
  };
  document.getElementById('tlTimelineNext').onclick = () => {
    selectedSnapshotIndex = Math.min(locationSnapshots.length - 1, selectedSnapshotIndex + 1);
    void showSelectedSnapshot(sequence);
  };
  document.querySelectorAll('[data-tl-map-mode]').forEach(button => button.onclick = () => {
    locationMapMode = button.dataset.tlMapMode;
    document.querySelectorAll('[data-tl-map-mode]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    document.getElementById('tlHeatLegend').hidden = locationMapMode !== 'heat';
    document.getElementById('travelerLocationMap').setAttribute('aria-label', locationMapMode === 'heat' ? 'Mapa de calor de ubicaciones agregadas' : 'Mapa de puntos de ubicaciones agregadas');
    void showSelectedSnapshot(sequence);
  });
  document.getElementById('tlHeatLegend').hidden = locationMapMode !== 'heat';
  try {
    const [mapData, legal] = await Promise.all([fetchSupabaseTravelerLocationMap(), fetchSupabaseTravelerLocationLegal()]);
    if (sequence !== renderSequence || !currentPage()) return;
    rememberSnapshot(mapData);
    updateLocationThreshold(mapData.minimumUsersPerCell);
    translations = Object.fromEntries(legal.translations.map(item => [item.locale, normalizedTranslation(item)]));
    for (const [locale] of LANGUAGES) if (!translations[locale]) translations[locale] = emptyTranslation(locale);
    selectedLocale = selectedLocale in translations ? selectedLocale : 'es';
    renderLegalEditor();
    await renderMap(currentSnapshot(), sequence, true);
    if (captureButton.isConnected) captureButton.disabled = false;
  } catch (error) {
    if (sequence !== renderSequence || !currentPage()) return;
    const root = document.getElementById('travelerLocationLegalEditor');
    if (root) root.innerHTML = '<p class="tl-status error">No se pudo cargar: ' + escapeHtml(error.message) + '</p>';
    const map = document.getElementById('travelerLocationMap');
    if (map) map.innerHTML = '<div class="dashboard-map-empty">No se pudo cargar el mapa agregado.</div>';
    if (captureButton.isConnected) captureButton.disabled = false;
  }
}
function addNavEntry() {
  if (document.querySelector('[data-page="ubicaciones"]')) return;
  const nav = document.getElementById('nav');
  if (!nav) return;
  let group = nav.querySelector('[data-traveler-location-group]');
  if (!group) {
    group = document.createElement('section');
    group.className = 'nav-group';
    group.dataset.travelerLocationGroup = '';
    group.setAttribute('aria-labelledby', 'travelerLocationNavTitle');
    group.innerHTML = '<h2 class="nav-group-title" id="travelerLocationNavTitle">Privacidad y ubicación</h2>';
    nav.append(group);
  }
  const button = document.createElement('button');
  button.className = 'nav-item';
  button.dataset.page = 'ubicaciones';
  button.onclick = () => {
    if (currentPage()) void loadPage();
    else location.hash = 'ubicaciones';
  };
  button.innerHTML = '<span class="ico" aria-hidden="true">⌖</span><span class="nav-copy"><span class="nav-label">Ubicación y consentimiento</span><small class="nav-source">SP</small></span>';
  group.append(button);
}
let dashboardLocationLoadSequence = 0;
async function toggleDashboardLocationOverlay(button, status) {
  const map = window.__micaminoDashboardContentMap;
  if (!map || !window.L) {
    status.textContent = 'El mapa de contenido aún está cargando.';
    return;
  }
  const activeLayer = window.__micaminoDashboardTravelerLayer;
  if (activeLayer) {
    removeTravelerLocationLayer(map, activeLayer);
    window.__micaminoDashboardTravelerLayer = null;
    button.textContent = 'Mostrar ubicaciones';
    button.setAttribute('aria-pressed', 'false');
    status.textContent = '';
    return;
  }
  const sequence = ++dashboardLocationLoadSequence;
  button.disabled = true;
  button.textContent = 'Cargando ubicaciones…';
  status.textContent = '';
  try {
    const data = await fetchSupabaseTravelerLocationMap();
    if (sequence !== dashboardLocationLoadSequence || !button.isConnected
        || window.__micaminoDashboardContentMap !== map) return;
    const cells = Array.isArray(data?.cells) ? data.cells : [];
    const validCells = cells.filter(cell => {
      const latitude = Number(cell.latitude), longitude = Number(cell.longitude), users = Number(cell.users);
      return Number.isFinite(latitude) && Number.isFinite(longitude) && Number.isInteger(users)
        && users >= 1 && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
    });
    if (!validCells.length) {
      status.textContent = 'Sin ubicaciones recientes con consentimiento.';
      return;
    }
    const layer = createTravelerLocationLayer(map, validCells, 'points');
    layer.addTo(map);
    window.__micaminoDashboardTravelerLayer = layer;
    const bounds = map.getBounds();
    for (const cell of validCells) bounds?.extend([Number(cell.latitude), Number(cell.longitude)]);
    if (bounds?.isValid()) map.fitBounds(bounds, {padding: [28, 28], maxZoom: 9});
    button.textContent = 'Ocultar ubicaciones';
    button.setAttribute('aria-pressed', 'true');
    status.textContent = Number(data?.minimumUsersPerCell) === 1
      ? 'Prueba: ubicaciones aproximadas desde 1 viajero.'
      : 'Ubicaciones agregadas; producción exige 5+ viajeros.';
  } catch (error) {
    status.textContent = 'No se pudieron cargar las ubicaciones.';
    console.warn('Mapa agregado de viajeros', error);
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      if (window.__micaminoDashboardContentMap === map
          && window.__micaminoDashboardTravelerLayer) {
        button.textContent = 'Ocultar ubicaciones';
        button.setAttribute('aria-pressed', 'true');
      } else {
        button.textContent = 'Mostrar ubicaciones';
        button.setAttribute('aria-pressed', 'false');
      }
    }
  }
}
function addDashboardShortcut() {
  const card = [...document.querySelectorAll('.dashboard-map-card')].find(item =>
    item.querySelector('h2')?.textContent.trim() === 'Mapa de contenido');
  const header = card?.querySelector(':scope > header');
  if (!header || header.querySelector('[data-traveler-location-actions]')) return;
  const actions = document.createElement('div');
  actions.className = 'tl-home-map-actions';
  actions.dataset.travelerLocationActions = '';
  actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end';
  const contentMapLink = header.querySelector(':scope > a.btn');
  if (contentMapLink) actions.append(contentMapLink);
  const showLocations = document.createElement('button');
  showLocations.className = 'btn';
  showLocations.type = 'button';
  showLocations.dataset.travelerLocationToggle = '';
  showLocations.textContent = 'Mostrar ubicaciones';
  showLocations.setAttribute('aria-pressed', 'false');
  const status = document.createElement('span');
  status.className = 'tl-home-map-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  showLocations.onclick = () => toggleDashboardLocationOverlay(showLocations, status);
  actions.append(showLocations);
  const manageLink = document.createElement('a');
  manageLink.className = 'btn';
  manageLink.href = '#ubicaciones';
  manageLink.dataset.travelerLocationShortcut = '';
  manageLink.setAttribute('aria-label', 'Abrir ubicación y consentimiento');
  manageLink.textContent = 'Gestionar ubicación y consentimiento';
  actions.append(manageLink, status);
  header.append(actions);
}
function handleRoute() {
  addNavEntry();
  addDashboardShortcut();
  if (currentPage()) void loadPage();
  else {
    renderSequence++;
    disposeMap();
  }
}
window.addEventListener('hashchange', handleRoute);
const navObserver = new MutationObserver(addNavEntry);
const navRoot = document.getElementById('nav');
if (navRoot) navObserver.observe(navRoot, {childList: true, subtree: true});
const viewRoot = document.getElementById('view');
if (viewRoot) new MutationObserver(addDashboardShortcut).observe(viewRoot, {childList: true, subtree: true});
const authScreen = document.getElementById('authScreen');
if (authScreen) new MutationObserver(() => { if (authScreen.classList.contains('hidden') && currentPage()) void loadPage(); }).observe(authScreen, {attributes: true, attributeFilter: ['class']});
addNavEntry();
addDashboardShortcut();
if (currentPage()) void loadPage();
