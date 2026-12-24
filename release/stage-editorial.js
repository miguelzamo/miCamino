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
  const fields = STAGE_EDITORIAL_FIELDS.map(([key, label, type]) => {
    const value = values?.[key];
    const content = Array.isArray(value) ? value.join('\n') : value || '';
    const rows = key === 'description' ? 6 : 3;
    return `<label class="field full">${label}<textarea name="${key}" rows="${rows}" maxlength="${stageEditorialLimit(key)}">${escape(content)}</textarea></label>`;
  }).join('');
  return `<fieldset class="stage-editor-section full"><legend>Información del peregrino</legend>${fields}</fieldset>`;
}

export function stageEditorialDetails(row, escape) {
  const parts = [];
  if (row.description) parts.push(['Descripción', escape(row.description)]);
  if (Array.isArray(row.highlights) && row.highlights.length)
    parts.push(['Hitos', '<ul>' + row.highlights.map(item => {
      const location = (row.highlight_locations || []).find(value => value.label === item);
      return `<li>${escape(item)}${location ? ` · ${escape(location.locality)} · ${escape(String(location.latitude))}, ${escape(String(location.longitude))}` : ''}</li>`;
    }).join('') + '</ul>']);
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
  const segments = Array.isArray(trail.segments) ? trail.segments : [];
  return `<fieldset class="stage-editor-section full" data-stage-trail-editor>
    <legend>Dificultad y tramos</legend>
    <label class="field full">Dificultad orientativa<select name="trail_difficulty">
    ${['','baja','media','alta'].map(d => `<option value="${d}" ${d === (trail.difficulty || '') ? 'selected' : ''}>${d || 'Sin valorar'}</option>`).join('')}
    </select></label><label class="field full">Terreno<textarea name="trail_terrain" rows="3" maxlength="2000">${escape(trail.terrain || '')}</textarea></label>
    <fieldset class="stage-editor-segments"><legend>Tramos relevantes</legend>
      <div data-stage-segments>${(segments.length ? segments : [{}]).map(s=>stageSegmentForm(s,escape)).join('')}</div>
      <button class="btn" type="button" data-add-stage-segment>Añadir tramo</button>
    </fieldset></fieldset>`;
}

function stageSegmentForm(segment, escape) {
  return `<div class="stage-editor-segment" data-stage-segment>
    <label class="field">Origen<input name="trail_segment_from" maxlength="180" value="${escape(segment.from || '')}"></label>
    <label class="field">Destino<input name="trail_segment_to" maxlength="180" value="${escape(segment.to || '')}"></label>
    <label class="field full">Consejo<textarea name="trail_segment_advice" rows="3" maxlength="1000">${escape(segment.advice || '')}</textarea></label>
    <button class="btn" type="button" data-remove-stage-segment>Quitar tramo</button>
  </div>`;
}

export function bindStageTrailForm(form, escape) {
  const editor = form.querySelector('[data-stage-trail-editor]');
  if (!editor) return;
  const list = editor.querySelector('[data-stage-segments]');
  const add = editor.querySelector('[data-add-stage-segment]');
  const update = () => { add.disabled = list.children.length >= 8; };
  editor.addEventListener('click', event => {
    if (event.target.closest('[data-add-stage-segment]') && list.children.length < 8) {
      list.insertAdjacentHTML('beforeend', stageSegmentForm({}, escape));
      list.lastElementChild.querySelector('input')?.focus();
    }
    const remove = event.target.closest('[data-remove-stage-segment]');
    if (remove) {
      remove.closest('[data-stage-segment]').remove();
      if (!list.children.length) list.insertAdjacentHTML('beforeend', stageSegmentForm({}, escape));
    }
    update();
  });
  update();
}

export function stageTrailFromForm(form) {
  const difficulty = String(form.get('trail_difficulty') || '').trim();
  const terrain = String(form.get('trail_terrain') || '').trim();
  const from = form.getAll('trail_segment_from'), to = form.getAll('trail_segment_to'), advice = form.getAll('trail_segment_advice');
  if ((difficulty && !['baja','media','alta'].includes(difficulty)) || terrain.length > 2000 || from.length > 8)
    throw new Error('Dificultad, terreno o tramos inválidos.');
  const segments = from.map((value,i) => ({
    from:String(value || '').trim(), to:String(to[i] || '').trim(), advice:String(advice[i] || '').trim()
  })).filter(segment => segment.from || segment.to || segment.advice);
  if (segments.some(s=>!s.from || !s.to || !s.advice || s.from.length>180 || s.to.length>180 || s.advice.length>1000))
    throw new Error('Cada tramo requiere origen, destino y consejo.');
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

function highlightLocationRow(label, value, escape) {
  return `<details class="stage-editor-segment" data-highlight-location><summary>${escape(label)}</summary>
    <input type="hidden" name="highlight_label" value="${escape(label)}">
    <label class="field">Localidad<input name="highlight_locality" maxlength="180" value="${escape(value.locality || '')}"></label>
    <label class="field">Latitud<input name="highlight_latitude" type="number" step="any" min="-90" max="90" value="${escape(value.latitude ?? '')}"></label>
    <label class="field">Longitud<input name="highlight_longitude" type="number" step="any" min="-180" max="180" value="${escape(value.longitude ?? '')}"></label>
    <label class="field">Precisión<select name="highlight_precision">${[['point','Punto'],['locality','Localidad'],['area','Área']]
      .map(([key,title])=>`<option value="${key}" ${(value.precision || 'point')===key?'selected':''}>${title}</option>`).join('')}</select></label>
    <label class="field full">URL de referencia<input name="highlight_source" type="url" maxlength="2048" value="${escape(value.sourceUrl || '')}"></label></details>`;
}

export function stageHighlightLocationForm(row, escape) {
  const locations = new Map((row?.highlight_locations || []).map(x=>[x.label,x]));
  return `<fieldset class="stage-editor-section full" data-highlight-locations><legend>Ubicación de hitos</legend><div data-highlight-rows>
    ${(row?.highlights || []).map(label=>highlightLocationRow(label,locations.get(label)||{},escape)).join('')}</div></fieldset>`;
}

export function bindStageHighlightLocations(form, escape) {
  const container=form.querySelector('[data-highlight-rows]'), input=form.querySelector('[name="highlights"]');
  if(!container || !input) return;
  input.addEventListener('change',()=>{
    const saved=new Map([...container.querySelectorAll('[data-highlight-location]')].map(row=>{
      const get=name=>row.querySelector(`[name="${name}"]`).value;
      return [get('highlight_label'),{locality:get('highlight_locality'),latitude:get('highlight_latitude'),
        longitude:get('highlight_longitude'),precision:get('highlight_precision'),sourceUrl:get('highlight_source')}];
    }));
    container.innerHTML=stageLines(input.value).map(label=>highlightLocationRow(label,saved.get(label)||{},escape)).join('');
  });
}

export function stageHighlightLocationsFromForm(form) {
  const values=key=>form.getAll(key).map(v=>String(v).trim());
  const labels=values('highlight_label'), localities=values('highlight_locality'), latitudes=values('highlight_latitude');
  const longitudes=values('highlight_longitude'), precisions=values('highlight_precision'), sources=values('highlight_source');
  const result=[];
  labels.forEach((label,i)=>{
    const locality=localities[i]||'', lat=latitudes[i]||'', lon=longitudes[i]||'', sourceUrl=sources[i]||'';
    if(!locality && !lat && !lon && !sourceUrl) return;
    const latitude=Number(lat), longitude=Number(lon), precision=precisions[i];
    if(!locality || !lat || !lon || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
       Math.abs(latitude)>90 || Math.abs(longitude)>180 || (!latitude && !longitude) ||
       !['point','locality','area'].includes(precision) || (sourceUrl && !/^https:\/\/[a-z0-9][a-z0-9.-]*(?:[/?#][^\s]*)?$/i.test(sourceUrl)))
      throw new Error('Cada hito requiere localidad, coordenadas válidas y referencia HTTPS opcional.');
    result.push({label,locality,latitude,longitude,precision,...(sourceUrl?{sourceUrl}:{})});
  });
  return result;
}

export function sameStageHighlightLocations(a, b) {
  const normalize=items=>(items||[]).map(x=>[x.label,x.locality,x.latitude,x.longitude,x.precision,x.sourceUrl||'']);
  return JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
}
