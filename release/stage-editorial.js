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
  return parts.map(([label, content]) => `<div><dt>${label}</dt><dd class="stage-editorial-text">${content}</dd></div>`).join('');
}
