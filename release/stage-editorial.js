export const STAGE_EDITORIAL_FIELDS = [
  ['description', 'Descripción', 'textarea'],
  ['highlights', 'Hitos (uno por línea)', 'lines'],
  ['practical_notes', 'Notas prácticas', 'textarea'],
  ['source_urls', 'Fuentes (una URL por línea)', 'lines']
];

export function stageEditorialLimit(key) {
  return {description: 12000, highlights: 4819, practical_notes: 4000, source_urls: 40979}[key] || 12000;
}

export function stageLines(value) {
  return String(value || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

export function validStageSourceUrl(value) {
  return typeof value === 'string' && value.length <= 2048 &&
    /^https?:\/\/[a-z0-9][a-z0-9.-]*(?::[0-9]{1,5})?(?:[/?#][^\s]*)?$/i.test(value);
}

export function validateStageEditorial(value) {
  for (const [key, limit] of [['description', 12000], ['practical_notes', 4000]]) {
    if (value[key] != null && (typeof value[key] !== 'string' || value[key].length > limit))
      throw new Error('Texto editorial demasiado largo o inválido.');
  }
  for (const key of ['highlights', 'source_urls']) {
    if (!(key in value)) continue;
    const items = value[key];
    if (!Array.isArray(items) || items.length > 20 || items.some(item =>
      typeof item !== 'string' || !item.trim() ||
      (key === 'highlights' ? item.length > 240 : !validStageSourceUrl(item))))
      throw new Error(key === 'highlights' ? 'Máximo 20 hitos de 240 caracteres.' : 'Máximo 20 URLs HTTP o HTTPS válidas.');
  }
}

export function stageEditorialForm(values, escape) {
  return STAGE_EDITORIAL_FIELDS.map(([key, label, type]) => {
    const value = values?.[key];
    const content = Array.isArray(value) ? value.join('\n') : value || '';
    return `<label class="field full">${label}<textarea name="${key}" maxlength="${stageEditorialLimit(key)}">${escape(content)}</textarea></label>`;
  }).join('');
}

export function stageEditorialDetails(row, escape) {
  const parts = [];
  if (row.description) parts.push(['Descripción', escape(row.description)]);
  if (Array.isArray(row.highlights) && row.highlights.length)
    parts.push(['Hitos', '<ul>' + row.highlights.map(item => `<li>${escape(item)}</li>`).join('') + '</ul>']);
  if (row.practical_notes) parts.push(['Notas prácticas', escape(row.practical_notes)]);
  if (Array.isArray(row.source_urls)) {
    const urls = row.source_urls.filter(validStageSourceUrl);
    if (urls.length) parts.push(['Fuentes', '<ul>' + urls.map(url =>
      `<li><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(url)}</a></li>`).join('') + '</ul>']);
  }
  const trail = row.trail_details || {};
  if (trail.difficulty) parts.push(['Dificultad orientativa', escape(trail.difficulty)]);
  if (trail.terrain) parts.push(['Terreno', escape(trail.terrain)]);
  if (Array.isArray(trail.segments) && trail.segments.length) parts.push(['Tramos relevantes',
    '<ul>' + trail.segments.map(s => `<li><b>${escape(s.from)} → ${escape(s.to)}</b> · ${escape(s.advice)}</li>`).join('') + '</ul>']);
  return parts.map(([label, content]) => `<div><dt>${label}</dt><dd class="stage-editorial-text">${content}</dd></div>`).join('');
}

export function stageTrailForm(row, escape) {
  const trail = row?.trail_details || {};
  const segments = (trail.segments || []).map(s => [s.from, s.to, s.advice].join(' | ')).join('\n');
  return `<label class="field full">Dificultad orientativa<select name="trail_difficulty">
    ${['','baja','media','alta'].map(d => `<option value="${d}" ${d === (trail.difficulty || '') ? 'selected' : ''}>${d || 'Sin valorar'}</option>`).join('')}
    </select></label><label class="field full">Terreno<textarea name="trail_terrain" maxlength="2000">${escape(trail.terrain || '')}</textarea></label>
    <label class="field full">Tramos · origen | destino | consejo<textarea name="trail_segments" maxlength="10000">${escape(segments)}</textarea></label>`;
}

export function stageTrailFromForm(form) {
  const difficulty = String(form.get('trail_difficulty') || '').trim();
  const terrain = String(form.get('trail_terrain') || '').trim();
  const lines = stageLines(form.get('trail_segments'));
  if ((difficulty && !['baja','media','alta'].includes(difficulty)) || terrain.length > 2000 || lines.length > 8)
    throw new Error('Dificultad, terreno o tramos inválidos.');
  const segments = lines.map(line => {
    const [from, to, advice, ...extra] = line.split('|').map(s => s.trim());
    if (!from || !to || !advice || extra.length || from.length > 180 || to.length > 180 || advice.length > 1000)
      throw new Error('Cada tramo requiere origen | destino | consejo.');
    return {from, to, advice};
  });
  const result = {};
  if (difficulty) result.difficulty = difficulty;
  if (terrain) result.terrain = terrain;
  if (segments.length) result.segments = segments;
  return result;
}

export function sameStageTrail(a, b) {
  const normalize = t => [t?.difficulty || '', t?.terrain || '', (t?.segments || []).map(s => [s.from, s.to, s.advice])];
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}
