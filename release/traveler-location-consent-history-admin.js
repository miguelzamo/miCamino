import {fetchSupabaseTravelerLocationConsentHistory} from './firebase-client.js?v=20261206-18';

const STYLE_ID = 'traveler-location-consent-history-style';
const ALLOWED_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI', 'A', 'H2', 'H3', 'H4', 'BLOCKQUOTE']);
const cache = new Map();
const inFlight = new Map();

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function safeMarkup(html) {
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
  parsed.body.querySelectorAll('script,style,iframe,object,svg,img,video,audio,form,input,button').forEach(node => node.remove());
  for (const node of [...parsed.body.querySelectorAll('*')].reverse()) {
    if (!node.isConnected) continue;
    if (!ALLOWED_TAGS.has(node.tagName)) {
      node.replaceWith(...node.childNodes);
      continue;
    }
    for (const attribute of [...node.attributes]) {
      if (node.tagName === 'A' && attribute.name === 'href') {
        try {
          const url = new URL(attribute.value, location.origin);
          if (!['https:', 'mailto:'].includes(url.protocol)) node.removeAttribute(attribute.name);
        } catch { node.removeAttribute(attribute.name); }
      } else {
        node.removeAttribute(attribute.name);
      }
    }
  }
  return parsed.body.innerHTML;
}
function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = '.tl-consent-history{margin-top:22px;border-top:1px solid #e0e5ea;padding-top:16px}.tl-consent-history>h3{margin:0 0 8px}.tl-consent-event{border:1px solid #e0e5ea;border-radius:10px;padding:10px 12px;margin:9px 0}.tl-consent-event>summary,.tl-consent-document>summary{cursor:pointer;font-weight:650}.tl-consent-meta{color:#667085;font-size:12px;margin:6px 0}.tl-consent-document{background:#f8fafb;border-radius:8px;padding:10px;margin-top:10px}.tl-consent-section{border-top:1px solid #e0e5ea;padding:8px 0}.tl-consent-section summary{cursor:pointer;font-weight:600}.tl-consent-content{padding:4px 8px}.tl-consent-content p:first-child{margin-top:4px}.tl-consent-loading{color:#667085}';
  document.head.append(style);
}
function documentKey(item) { return [item.version, item.locale, item.sha256].join('|'); }
function formatTime(value) {
  const stamp = Date.parse(String(value || ''));
  return Number.isFinite(stamp) ? new Date(stamp).toLocaleString('es-ES') : 'Fecha no disponible';
}
function renderHistory(detail, uid, history) {
  const old = detail.querySelector('[data-traveler-location-consent-history]');
  if (old) old.remove();
  ensureStyles();
  const documents = new Map((history.documents || []).map(item => [documentKey(item), item]));
  const events = (history.events || []).slice().sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
  let content = '';
  if (!events.length) {
    content = '<p>Sin aceptaciones ni rechazos registrados para este viajero.</p>';
  } else {
    content = events.map(event => {
      const accepted = event.accepted === true;
      const decision = accepted ? 'Aceptado' : 'Rechazado';
      const localizedDocument = documents.get(documentKey(event));
      const releaseContent = localizedDocument
        ? '<p><b>' + escapeHtml(localizedDocument.title) + '</b></p>' +
          (localizedDocument.sections || []).map(section =>
            '<details class="tl-consent-section"><summary>' + escapeHtml(section.title || section.key) + '</summary>' +
            '<div class="tl-consent-content">' + safeMarkup(section.html) + '</div></details>'
          ).join('')
        : '<p>Contenido histórico no disponible o hash no coincidente.</p>';
      return '<details class="tl-consent-event"><summary>' + decision + ' · ' + escapeHtml(event.version) + ' · ' +
        escapeHtml(String(event.locale || '').toUpperCase()) + ' · ' + escapeHtml(formatTime(event.recordedAt)) + '</summary>' +
        '<p class="tl-consent-meta">Versión: ' + escapeHtml(event.version) + ' · Idioma: ' + escapeHtml(event.locale) +
        ' · Fecha de aceptación/rechazo: ' + escapeHtml(formatTime(event.recordedAt)) +
        (event.appVersion ? ' · App: ' + escapeHtml(event.appVersion) : '') +
        '<br>SHA-256: ' + escapeHtml(event.sha256) + '</p>' +
        '<details class="tl-consent-document"><summary>Contenido validado en ' + escapeHtml(String(event.locale || '').toUpperCase()) + '</summary>' +
        releaseContent + '</details></details>';
    }).join('');
  }
  const section = document.createElement('section');
  section.className = 'tl-consent-history';
  section.dataset.travelerLocationConsentHistory = uid;
  section.innerHTML = '<h3>Consentimiento de ubicación</h3>' +
    '<p class="tl-consent-meta">Historial de aceptaciones/rechazos, release, idioma, fecha y contenido legal firmado.</p>' + content;
  detail.append(section);
}
function activeUsersPage() {
  return location.hash.replace(/^#\/?/, '').split('/')[0] === 'usuarios';
}
async function syncHistory() {
  const detail = document.querySelector('#userDetail');
  if (!detail || !activeUsersPage()) return;
  const uid = document.querySelector('#userRows tr.selected[data-user-id]')?.getAttribute('data-user-id') || '';
  if (!uid) return;
  if (detail.dataset.travelerLocationConsentUser === uid && detail.querySelector('[data-traveler-location-consent-history]')) return;
  detail.dataset.travelerLocationConsentUser = uid;
  const old = detail.querySelector('[data-traveler-location-consent-history]');
  if (old) old.remove();
  ensureStyles();
  const placeholder = document.createElement('section');
  placeholder.className = 'tl-consent-history';
  placeholder.dataset.travelerLocationConsentHistory = uid;
  placeholder.innerHTML = '<h3>Consentimiento de ubicación</h3><p class="tl-consent-loading" role="status">Cargando historial…</p>';
  detail.append(placeholder);
  if (cache.has(uid)) {
    renderHistory(detail, uid, cache.get(uid));
    return;
  }
  if (inFlight.has(uid)) {
    inFlight.get(uid).then(history => {
      if (activeUsersPage() && document.querySelector('#userRows tr.selected[data-user-id]')?.getAttribute('data-user-id') === uid && detail.isConnected) renderHistory(detail, uid, history);
    }).catch(() => {});
    return;
  }
  const request = fetchSupabaseTravelerLocationConsentHistory(uid);
  inFlight.set(uid, request);
  try {
    const history = await request;
    cache.set(uid, history);
    if (activeUsersPage() && document.querySelector('#userRows tr.selected[data-user-id]')?.getAttribute('data-user-id') === uid && detail.isConnected) renderHistory(detail, uid, history);
  } catch (error) {
    if (detail.isConnected && detail.dataset.travelerLocationConsentUser === uid) {
      placeholder.innerHTML = '<h3>Consentimiento de ubicación</h3><p class="tl-consent-loading" role="status">No se pudo cargar el historial: ' + escapeHtml(error.message || error) + '</p>';
    }
  } finally {
    inFlight.delete(uid);
  }
}
const observer = new MutationObserver(() => { void syncHistory(); });
observer.observe(document.body, {subtree: true, childList: true});
window.addEventListener('hashchange', () => { void syncHistory(); });
window.addEventListener('load', () => { void syncHistory(); });
document.addEventListener('click', event => {
  if (event.target.closest('#userRows tr[data-user-id]')) setTimeout(() => { void syncHistory(); }, 0);
});
