const NAV_SOURCES = Object.freeze({
  inicio: 'FB',
  dashboard: 'FB',
  categorias: 'SP',
  caminos: 'SP',
  etapas: 'SP',
  poblaciones: 'SP',
  servicios: 'SP',
  alojamientos: 'SP',
  recomendaciones: 'SP',
  ayuda: 'SP',
  legal: 'SP',
  comunidad: 'SP',
  mensajes: 'SP',
  juego: 'SP',
  usuarios: 'FB',
  push: 'FB',
  multimedia: 'FB',
  configuracion: 'FB',
  supabase: 'SP',
});

const SP_ROUTE_MODULES = new Set([
  'inicio', 'dashboard', 'categorias', 'caminos', 'etapas', 'poblaciones', 'servicios',
  'alojamientos', 'recomendaciones', 'legal', 'multimedia', 'usuarios',
]);

function withLocalFallback(source, localOnly) {
  return localOnly && source === 'FB' ? 'LOCAL' : source;
}

export function getModuleNavSource(page, {
  localOnly = false,
  settingsSource = '',
  airMessageSource = '',
} = {}) {
  let source = NAV_SOURCES[page] || 'LOCAL';
  if (page === 'configuracion' && settingsSource === 'supabase') source = 'SP';
  if (page === 'mensajes' && ['firebase', 'legacy'].includes(airMessageSource)) source = 'FB';
  return withLocalFallback(source, localOnly);
}

export function getActiveModuleSource(page, {
  hash = '',
  localOnly = false,
  settingsSource = '',
  airMessageSource = '',
} = {}) {
  const [activePage, mode, submode] = String(hash).replace(/^#/, '').split('/');
  let source = getModuleNavSource(page, {settingsSource, airMessageSource});

  if (activePage === page && SP_ROUTE_MODULES.has(page)) {
    source = mode === 'sp' ? 'SP' : 'FB';
  } else if (activePage === 'ayuda' && page === 'ayuda') {
    source = submode === 'sp' ? 'SP' : 'FB';
  } else if ((page === 'comunidad' || page === 'recomendaciones' || page === 'legal')
      && activePage === page) {
    source = page === 'comunidad'
      ? (mode === 'firebase' ? 'FB' : 'SP')
      : (mode === 'sp' ? 'SP' : 'FB');
  } else if (page === 'mensajes' && activePage === page) {
    source = mode === 'sp' ? 'SP' : mode === 'firebase' || ['firebase', 'legacy'].includes(airMessageSource) ? 'FB' : 'SP';
  } else if (page === 'configuracion') {
    source = settingsSource === 'supabase' ? 'SP' : 'FB';
  }

  return withLocalFallback(source, localOnly);
}
