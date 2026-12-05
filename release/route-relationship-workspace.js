(() => {
  const entityTypes = ['routes', 'stages', 'populations', 'accommodations', 'service_types'];
  const labels = {
    routes: 'Camino',
    stages: 'Etapas',
    populations: 'Poblaciones',
    accommodations: 'Alojamientos',
    service_types: 'Servicios'
  };
  const singular = {
    routes: 'Camino',
    stages: 'Etapa',
    populations: 'Población',
    accommodations: 'Alojamiento',
    service_types: 'Servicio'
  };
  const relationEntities = {
    route: 'routes', routes: 'routes',
    stage: 'stages', stages: 'stages',
    population: 'populations', populations: 'populations',
    accommodation: 'accommodations', accommodations: 'accommodations',
    service: 'service_types', services: 'service_types', service_types: 'service_types'
  };
  const cache = window.__routeRelationshipCache || (window.__routeRelationshipCache = new Map());

  const rowsFrom = value => Array.isArray(value) ? value : value ? [value] : [];
  const addRows = (target, values, extra = {}) => {
    rowsFrom(values).forEach(item => {
      if (!item?.id) return;
      const key = String(item.id), previous = target.get(key) || {};
      const merged = { ...previous, ...item, ...extra };
      if (extra._stageId || item._stageId || previous._stageId) {
        merged._stageIds = [...new Set([...(previous._stageIds || []), ...(item._stageIds || []), ...(previous._stageId ? [previous._stageId] : []), ...(item._stageId ? [item._stageId] : []), ...(extra._stageId ? [extra._stageId] : [])].map(String))];
        merged._stageId = merged._stageIds[0] || '';
      }
      target.set(key, merged);
    });
  };

  async function loadRelationships({ route, record, snapshotId, fetchBatch, name }) {
    const cacheKey = `${snapshotId || ''}:${route.id}`;
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    const pending = (async () => {
      const relations = record?.relations || {};
      const stageRefs = rowsFrom(relations.stages).filter(item => item?.id);
      const stageMap = new Map(stageRefs.map(item => [String(item.id), { ...item }]));
      const populationMap = new Map();
      addRows(populationMap, relations.populations);
      const stageRows = [...stageRefs];

      for (let offset = 0; offset < stageRefs.length; offset += 50) {
        const refs = stageRefs.slice(offset, offset + 50);
        const response = await fetchBatch({ entity: 'stages', entityIds: refs.map(item => String(item.id)) });
        if (snapshotId && response.recordsBatch?.snapshotId !== snapshotId) throw new Error('Cambió el snapshot de relaciones. Actualiza el mapa.');
        (response.recordsBatch?.items || []).forEach((item, index) => {
          const ref = refs[index] || {};
          const row = { ...ref, ...(item.record || {}), id: item.record?.id || ref.id };
          if (!row.id) return;
          stageMap.set(String(row.id), row);
          const previousIndex = stageRows.findIndex(item => String(item.id) === String(row.id));
          if (previousIndex >= 0) stageRows[previousIndex] = row;
          else stageRows.push(row);
          const stageName = name('stages', row);
          addRows(populationMap, item.relations?.populations, { _stageId: String(row.id), _stageName: stageName });
        });
      }

      const accommodationMap = new Map();
      addRows(accommodationMap, relations.accommodations);
      const serviceMap = new Map();
      addRows(serviceMap, relations.services || relations.service_types);
      populationMap.forEach(population => {
        const populationName = name('populations', population);
        const extra = { _populationId: String(population.id), _populationName: populationName };
        addRows(accommodationMap, population.relations?.accommodations, extra);
        addRows(serviceMap, population.relations?.services || population.relations?.service_types, extra);
      });
      const accommodations = [...accommodationMap.values()];
      accommodations.forEach(item => {
        const population = item._populationId && populationMap.get(String(item._populationId));
        if (population) item._populationName = name('populations', population);
      });
      return {
        stages: stageRows,
        populations: [...populationMap.values()],
        accommodations,
        service_types: [...serviceMap.values()]
      };
    })();
    cache.set(cacheKey, pending);
    try { return await pending; }
    catch (error) { cache.delete(cacheKey); throw error; }
  }

  window.mountRouteRelationshipWorkspace = async options => {
    const { detail, route, record, snapshotId, map, L, fetchBatch, fetchEntity, loadTrack, loadStageTrack,
      name, facts, coordinate, safe, formatCount, statusBadge, canEdit, editEntity, historyEntity } = options;
    if (!detail || !route || !map || !L) return;
    detail.querySelector('.route-relationship-workspace')?.remove();
    const actions = detail.querySelector('.detail-actions');
    const workspace = document.createElement('section');
    workspace.className = 'route-relationship-workspace';
    workspace.innerHTML = `
      <header class="route-workspace-header">
        <div><small>Explorador relacionado</small><h2>Contenido del camino</h2></div>
        <p data-route-workspace-status aria-live="polite">Cargando etapas, poblaciones y servicios…</p>
      </header>
      <nav class="route-workspace-tabs" role="tablist" aria-label="Entidades del camino">
        ${entityTypes.map(type => `<button type="button" role="tab" data-workspace-tab="${type}" aria-selected="false">${labels[type]} <span data-workspace-count="${type}">0</span></button>`).join('')}
      </nav>
      <div class="route-workspace-content">
        <section class="route-workspace-list" aria-label="Elementos relacionados">
          <label class="route-workspace-search">Buscar elemento<input type="search" data-workspace-search placeholder="Nombre, población o estado" autocomplete="off"></label>
          <div class="route-workspace-items" data-workspace-items></div>
          <button type="button" class="btn route-workspace-more" data-workspace-more hidden>Mostrar más</button>
        </section>
        <section class="route-workspace-detail" data-workspace-detail aria-live="polite"><div class="empty"><h3>Selecciona un elemento</h3><p>El mapa y la ficha mostrarán la misma selección.</p></div></section>
      </div>`;
    const mapSection = detail.querySelector('.inventory-map-section');
    if (mapSection) mapSection.after(workspace);
    else if (actions) actions.before(workspace);
    else detail.append(workspace);

    const list = workspace.querySelector('[data-workspace-items]');
    const info = workspace.querySelector('[data-workspace-detail]');
    const search = workspace.querySelector('[data-workspace-search]');
    const status = workspace.querySelector('[data-route-workspace-status]');
    const mapStatus = detail.querySelector('[data-route-map-status]');
    const setStatus = value => { status.textContent = value; if (mapStatus) mapStatus.textContent = value; };
    const more = workspace.querySelector('[data-workspace-more]');
    let activeType = 'routes', selected = null, detailRequest = 0, visibleLimit = 60;
    let entities, relationWarning = '';
    try {
      entities = await loadRelationships({ route, record, snapshotId, fetchBatch, name });
    } catch (error) {
      relationWarning = error.message || String(error);
      setStatus(`Relaciones parciales: ${relationWarning}`);
      entities = { stages: rowsFrom(record?.relations?.stages), populations: rowsFrom(record?.relations?.populations), accommodations: rowsFrom(record?.relations?.accommodations), service_types: rowsFrom(record?.relations?.services) };
    }
    if (!workspace.isConnected) return;
    entities.routes = [route];
    entityTypes.forEach(type => {
      const count = workspace.querySelector(`[data-workspace-count="${type}"]`);
      if (count) count.textContent = formatCount(entities[type]?.length || 0);
    });

    const layers = {
      stages: L.layerGroup(),
      populations: L.layerGroup(),
      accommodations: L.layerGroup()
    };
    const markers = new Map();
    const markerColors = { stages: '#47783b', populations: '#c08025', accommodations: '#317da1' };
    const markerRenderer = L.canvas ? L.canvas() : undefined;
    const layerInputs = [...detail.querySelectorAll('[data-route-detail-layer]')];
    const trackLayer = L.layerGroup();
    const selectedStageTrackLayer = L.layerGroup();
    let trackSegments = [], trackLoadPromise = null, stageMarkersPromise = null, selectedStageRequest = 0, selectionRevision = 0;
    const setLayer = (type, visible) => {
      if (type === 'gpx') {
        if (!visible) { selectedStageRequest++; selectedStageTrackLayer.clearLayers(); map.removeLayer(trackLayer); map.removeLayer(selectedStageTrackLayer); }
        else if (trackLayer.getLayers().length) { trackLayer.addTo(map); if (selectedStageTrackLayer.getLayers().length) selectedStageTrackLayer.addTo(map); }
        else void loadGpx();
        return;
      }
      const layer = layers[type];
      if (!layer) return;
      if (visible) layer.addTo(map);
      else map.removeLayer(layer);
    };
    layerInputs.forEach(input => input.addEventListener('change', () => {
      const type = input.dataset.routeDetailLayer;
      setLayer(type, input.checked);
      if (type === 'stages' && input.checked) void addStageMapMarkers();
      if (type === 'gpx' && input.checked && selected?.type === 'stages' && selected.row) void focusStageTrack(selected.row);
    }));

    const relationRows = type => entities[type] || [];
    const labelOf = (type, row) => name(type, row) || row?.name || row?.title || row?.id || singular[type];
    const subtitleOf = (type, row) => {
      const values = [
        type === 'stages' ? [row.origin, row.destination].filter(Boolean).join(' → ') : '',
        type === 'populations' ? [row.province, row.region].filter(Boolean).join(' · ') : '',
        type === 'accommodations' ? row._populationName || row.population_name || row.populationName || row.address || '' : '',
        row.distance_km != null ? `${row.distance_km} km` : '',
        row.status || ''
      ].filter(Boolean);
      return values.join(' · ') || 'Abrir ficha';
    };
    const fits = [];
    const addMarkers = type => {
      const rows = relationRows(type);
      rows.forEach(row => {
        const point = coordinate(row);
        const markerKey = row?.id ? `${type}:${row.id}` : '';
        if (!point || !markerKey || markers.has(markerKey)) return;
        const marker = L.circleMarker(point, { radius: 7, color: '#fff', weight: 2, fillColor: markerColors[type], fillOpacity: .96, renderer: markerRenderer })
          .bindTooltip(`${safe(labelOf(type, row))}${subtitleOf(type, row) !== 'Abrir ficha' ? ` · ${safe(subtitleOf(type, row))}` : ''}`);
        marker.on('click', () => void select(type, row, { fromMap: true }));
        layers[type].addLayer(marker);
        markers.set(markerKey, marker);
        fits.push(point);
      });
      if (detail.querySelector(`[data-route-detail-layer="${type}"]`)?.checked) layers[type].addTo(map);
    };
    const updateCount = type => {
      const count = workspace.querySelector(`[data-workspace-count="${type}"]`);
      if (count) count.textContent = formatCount(relationRows(type).length);
    };
    const mergeEntities = (type, rows, extra = {}) => {
      if (!entityTypes.includes(type)) return;
      const merged = new Map(relationRows(type).map(row => [String(row.id), row]));
      addRows(merged, rows, extra);
      entities[type] = [...merged.values()];
      updateCount(type);
      if (layers[type]) addMarkers(type);
      if (activeType === type) renderList();
    };
    async function addStageMapMarkers() {
      if (!loadStageTrack || stageMarkersPromise) return stageMarkersPromise;
      stageMarkersPromise = Promise.all(relationRows('stages').map(async stage => {
        const markerKey = `stages:${stage.id}`;
        if (markers.has(markerKey)) return;
        let segments = [];
        try { segments = await loadStageTrack(stage, route) || []; } catch { return; }
        if (!workspace.isConnected) return;
        const line = segments.find(segment => segment?.length > 1);
        const point = coordinate(stage) || line?.[Math.floor(line.length / 2)];
        if (!point || markers.has(markerKey)) return;
        const marker = L.circleMarker(point, { radius: 7, color: '#fff', weight: 2, fillColor: markerColors.stages, fillOpacity: .96, renderer: markerRenderer })
          .bindTooltip(`${safe(labelOf('stages', stage))} · ${safe(subtitleOf('stages', stage))}`);
        marker.on('click', () => void select('stages', stage, { fromMap: true }));
        layers.stages.addLayer(marker);
        markers.set(markerKey, marker);
        fits.push(point);
      })).then(() => {
        if (detail.querySelector('[data-route-detail-layer="stages"]')?.checked) layers.stages.addTo(map);
      }).catch(() => { stageMarkersPromise = null; });
      return stageMarkersPromise;
    }
    ['stages', 'populations', 'accommodations'].forEach(addMarkers);

    const routeTitle = labelOf('routes', route);
    async function loadGpx() {
      if (trackLoadPromise) return trackLoadPromise;
      const focusRevision = selectionRevision;
      trackLoadPromise = (async () => {
        try {
          setStatus('Cargando trazado GPX…');
          const loadedTrack = await loadTrack(route, relationRows('stages'));
          trackSegments = Array.isArray(loadedTrack) ? loadedTrack : [];
          if (!workspace.isConnected) return trackSegments;
          trackSegments.forEach(segment => {
            if (segment?.length < 2) return;
            L.polyline(segment, { color: '#286c56', weight: 6, opacity: .9, lineCap: 'round', lineJoin: 'round' })
              .bindTooltip(`${safe(routeTitle)} · GPX`).addTo(trackLayer);
            segment.forEach(point => fits.push(point));
          });
          if (detail.querySelector('[data-route-detail-layer="gpx"]')?.checked) trackLayer.addTo(map);
          if (fits.length && (focusRevision === selectionRevision || selected?.type === 'routes')) map.fitBounds(fits, { padding: [30, 30], maxZoom: 12 });
          setStatus((trackSegments.length ? `GPX disponible · ${formatCount(trackSegments.length)} segmentos` : 'Sin GPX disponible · entidades relacionadas visibles') + (relationWarning ? ' · Relaciones parciales' : ''));
          return trackSegments;
        } catch (error) {
          trackLoadPromise = null;
          setStatus(`No se pudo cargar el GPX: ${error.message || error}` + (relationWarning ? ' · Relaciones parciales' : ''));
          return [];
        }
      })();
      return trackLoadPromise;
    }
    if (detail.querySelector('[data-route-detail-layer="gpx"]')?.checked) void loadGpx();
    else setStatus(`GPX oculto · activa la capa para cargar${relationWarning ? ' · relaciones parciales' : ''}`);
    if (detail.querySelector('[data-route-detail-layer="stages"]')?.checked) void addStageMapMarkers();
    if (!fits.length) {
      entityTypes.forEach(type => relationRows(type).forEach(row => { const point = coordinate(row); if (point) fits.push(point); }));
    }
    if (fits.length) map.fitBounds(fits, { padding: [30, 30], maxZoom: 12 });

    async function focusStageTrack(stage) {
      const request = ++selectedStageRequest;
      selectedStageTrackLayer.clearLayers();
      map.removeLayer(selectedStageTrackLayer);
      if (!stage || !loadStageTrack) return;
      const gpxInput = detail.querySelector('[data-route-detail-layer="gpx"]');
      if (!gpxInput?.checked) return;
      setStatus(`Cargando trazado · ${labelOf('stages', stage)}…`);
      try {
        const [, segments] = await Promise.all([loadGpx(), loadStageTrack(stage, route)]);
        if (request !== selectedStageRequest || !workspace.isConnected) return;
        const lines = Array.isArray(segments) ? segments.filter(segment => segment?.length > 1) : [];
        if (!lines.length) {
          setStatus(trackSegments.length ? `GPX disponible · sin segmento identificado para ${labelOf('stages', stage)}` : `Sin GPX disponible para ${labelOf('stages', stage)}`);
          return;
        }
        lines.forEach(segment => {
          L.polyline(segment, { color: '#fff', weight: 10, opacity: .96, lineCap: 'round', lineJoin: 'round' }).addTo(selectedStageTrackLayer);
          L.polyline(segment, { color: '#d28c13', weight: 6, opacity: 1, lineCap: 'round', lineJoin: 'round' })
            .bindTooltip(`${safe(routeTitle)} · ${safe(labelOf('stages', stage))}`)
            .on('click', () => void select('stages', stage, { fromMap: true }))
            .addTo(selectedStageTrackLayer);
        });
        if (gpxInput.checked) selectedStageTrackLayer.addTo(map);
        map.fitBounds(lines.flat(), { padding: [36, 36], maxZoom: 13 });
        setStatus(`GPX visible · ${labelOf('stages', stage)}`);
      } catch (error) {
        if (request === selectedStageRequest) setStatus(`No se pudo cargar el GPX de la etapa: ${error.message || error}`);
      }
    }

    const renderInfo = async (type, row, isOverview = false) => {
      const request = ++detailRequest;
      if (isOverview) {
        const count = relationRows(type).length;
        info.innerHTML = `<small>Vista general · ${safe(routeTitle)}</small><h3>${safe(type === 'routes' ? routeTitle : ({ stages: 'Todas las etapas', populations: 'Todas las poblaciones', accommodations: 'Todos los alojamientos', service_types: 'Todos los servicios' })[type])}</h3><p>${formatCount(count)} ${labels[type].toLowerCase()} relacionadas. Selecciona una fila o un marcador para abrir su ficha.</p>${type === 'routes' ? `<dl>${facts('routes', record?.record || route) || ''}</dl>` : ''}`;
        return;
      }
      const context = type === 'stages' ? routeTitle : type === 'populations' ? row._stageName || routeTitle : type === 'accommodations' ? row._populationName || routeTitle : routeTitle;
      info.innerHTML = `<small>${safe(context)} · ${singular[type]}</small><h3>${safe(labelOf(type, row))}</h3><p>Cargando ficha…</p>`;
      try {
        const response = type === 'routes' ? { recordResult: record } : await fetchEntity(type, row);
        if (request !== detailRequest || !workspace.isConnected) return;
        const result = response?.recordResult || response || {};
        const source = result.record || row;
        const relations = result.relations || {};
        const relationExtra = type === 'stages'
          ? { _stageId: String(source.id), _stageName: labelOf('stages', source) }
          : type === 'populations'
            ? { _populationId: String(source.id), _populationName: labelOf('populations', source) }
            : {};
        Object.entries(relations).forEach(([key, value]) => {
          const target = relationEntities[key];
          if (target && target !== type) mergeEntities(target, value, relationExtra);
        });
        const mapNote = !coordinate(source) ? '<p class="route-workspace-map-note">Sin coordenadas propias; el mapa mantiene visibles el camino y las entidades ubicadas.</p>' : '';
        const linkedRows = new Map();
        const links = Object.entries(relations).flatMap(([key, value]) => {
          const target = relationEntities[key];
          if (!target || target === type) return [];
          return rowsFrom(value).filter(item => item?.id).map(item => { linkedRows.set(`${target}:${item.id}`, item); return { target, item }; });
        });
        const linked = links.length ? `<section class="route-workspace-linked"><h4>Relaciones</h4>${links.slice(0, 16).map(({ target, item }) => `<button type="button" data-workspace-related="${target}" data-workspace-id="${safe(String(item.id))}">${safe(labelOf(target, item))}</button>`).join('')}</section>` : '';
        info.innerHTML = `<small>${safe(context)} · ${singular[type]}</small><h3>${safe(labelOf(type, source))} ${source.status ? statusBadge(source.status) : ''}</h3><dl>${facts(type, source) || '<div><dt>Estado</dt><dd>Sin información adicional</dd></div>'}</dl>${mapNote}${linked}<div class="route-workspace-actions">${canEdit ? `<button class="btn primary" type="button" data-workspace-edit>Editar ${singular[type].toLowerCase()}</button><button class="btn" type="button" data-workspace-history>Versiones</button>` : ''}</div>`;
        info.querySelectorAll('[data-workspace-related]').forEach(button => button.addEventListener('click', event => {
          event.preventDefault();
          event.stopPropagation();
          const target = button.dataset.workspaceRelated;
          const linkedRow = linkedRows.get(`${target}:${button.dataset.workspaceId}`);
          if (linkedRow) { mergeEntities(target, [linkedRow]); void select(target, linkedRow, { fromMap: true }); }
        }));
        info.querySelector('[data-workspace-edit]')?.addEventListener('click', () => editEntity(type, source));
        info.querySelector('[data-workspace-history]')?.addEventListener('click', () => historyEntity(type, source));
      } catch (error) {
        if (request === detailRequest) info.innerHTML = `<p class="inventory-page-status">No se pudo cargar la ficha: ${safe(error.message || error)}</p>`;
      }
    };

    const renderList = () => {
      const query = normalizeQuery(search.value);
      const rows = relationRows(activeType).filter(row => !query || normalizeQuery(`${labelOf(activeType, row)} ${subtitleOf(activeType, row)}`).includes(query));
      const allLabel = ({ routes: 'Este camino', stages: 'Todas las etapas', populations: 'Todas las poblaciones', accommodations: 'Todos los alojamientos', service_types: 'Todos los servicios' })[activeType];
      const allSummary = activeType === 'routes' ? 'Trazado y contenido relacionado' : `${formatCount(rows.length)} disponibles en este camino`;
      const visible = rows.slice(0, visibleLimit);
      const itemMarkup = item => `<button type="button" class="route-workspace-item ${selected?.type === activeType && String(selected.row?.id) === String(item.id) ? 'selected' : ''}" data-workspace-item="${safe(String(item.id))}" aria-pressed="${selected?.type === activeType && String(selected.row?.id) === String(item.id)}"><span><b>${safe(labelOf(activeType, item))}</b><small>${safe(subtitleOf(activeType, item))}</small></span></button>`;
      let groupedMarkup = '';
      if (activeType === 'populations' || activeType === 'accommodations' || activeType === 'service_types') {
        const groups = activeType === 'populations'
          ? relationRows('stages').map(stage => ({ id: String(stage.id), title: labelOf('stages', stage), rows: visible.filter(item => (item._stageIds || [item._stageId]).map(String).includes(String(stage.id))) }))
          : relationRows('populations').map(population => ({ id: String(population.id), title: labelOf('populations', population), rows: visible.filter(item => String(item._populationId || item.population_id || item.populationId || '') === String(population.id)) }));
        const groupedIds = new Set(groups.flatMap(group => group.rows.map(item => String(item.id))));
        groupedMarkup = groups.filter(group => group.rows.length).map(group => `<h4 class="route-workspace-group">${safe(group.title)} <small>${formatCount(group.rows.length)}</small></h4>${group.rows.map(itemMarkup).join('')}`).join('');
        const others = visible.filter(item => !groupedIds.has(String(item.id)));
        if (others.length) groupedMarkup += `<h4 class="route-workspace-group">${activeType === 'populations' ? 'Otras poblaciones' : 'Sin población vinculada'}</h4>${others.map(itemMarkup).join('')}`;
      } else groupedMarkup = visible.map(itemMarkup).join('');
      list.innerHTML = `<button type="button" class="route-workspace-item route-workspace-all ${selected?.type !== activeType || !selected?.row ? 'selected' : ''}" data-workspace-all aria-pressed="${selected?.type !== activeType || !selected?.row}"><span><b>${safe(allLabel)}</b><small>${safe(allSummary)}</small></span><strong>${formatCount(rows.length)}</strong></button>${groupedMarkup || `<p class="route-workspace-empty">Sin ${labels[activeType].toLowerCase()} vinculadas.</p>`}`;
      more.hidden = rows.length <= visibleLimit;
      more.textContent = `Mostrar ${formatCount(rows.length - visibleLimit)} más`;
      list.querySelector('[data-workspace-all]')?.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        void select(activeType, null, { overview: true });
      });
      list.querySelectorAll('[data-workspace-item]').forEach(button => button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        const item = rows.find(row => String(row.id) === button.dataset.workspaceItem);
        if (item) void select(activeType, item);
      }));
    };

    async function select(type, row, { overview = false, fromMap = false } = {}) {
      if (!entityTypes.includes(type)) return;
      selectionRevision++;
      const selectedPoint = row && coordinate(row), layer = layers[type], markerKey = row?.id ? `${type}:${row.id}` : '';
      if (selectedPoint && layer && markerKey && !markers.has(markerKey)) {
        const marker = L.circleMarker(selectedPoint, { radius: 7, color: '#fff', weight: 2, fillColor: markerColors[type], fillOpacity: .96, renderer: markerRenderer })
          .bindTooltip(safe(labelOf(type, row)));
        marker.on('click', () => void select(type, row, { fromMap: true }));
        markers.set(markerKey, marker);
        layer.addLayer(marker);
        if (detail.querySelector(`[data-route-detail-layer="${type}"]`)?.checked) layer.addTo(map);
        fits.push(selectedPoint);
      }
      const selectedLayerInput = detail.querySelector(`[data-route-detail-layer="${type}"]`);
      if (row && layer && selectedLayerInput && !selectedLayerInput.checked) {
        selectedLayerInput.checked = true;
        setLayer(type, true);
      }
      if (type === 'stages' && row) {
        const gpxInput = detail.querySelector('[data-route-detail-layer="gpx"]');
        if (gpxInput && !gpxInput.checked) { gpxInput.checked = true; setLayer('gpx', true); }
      }
      activeType = type;
      selected = row ? { type, row } : { type, row: null };
      if (fromMap && row) {
        const matching = relationRows(type).filter(item => !normalizeQuery(search.value) || normalizeQuery(`${labelOf(type, item)} ${subtitleOf(type, item)}`).includes(normalizeQuery(search.value)));
        if (!matching.some(item => String(item.id) === String(row.id))) search.value = '';
        const index = relationRows(type).findIndex(item => String(item.id) === String(row.id));
        if (index >= visibleLimit) visibleLimit = Math.ceil((index + 1) / 60) * 60;
      }
      detail.classList.toggle('route-workspace-child-selected', type !== 'routes');
      workspace.querySelectorAll('[data-workspace-tab]').forEach(button => {
        const active = button.dataset.workspaceTab === type;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', String(active));
      });
      renderList();
      markers.forEach((marker, key) => {
        marker.setRadius(7); marker.setStyle({ weight: 2, fillOpacity: .78 });
        if (row && key === `${type}:${row.id}`) { marker.setRadius(11); marker.setStyle({ weight: 3, fillOpacity: 1 }); }
      });
      const point = selectedPoint;
      if (point) map.flyTo(point, 13, { duration: .35 });
      else if (overview && fits.length) map.fitBounds(fits, { padding: [30, 30], maxZoom: 12 });
      if (type === 'stages' && row) void focusStageTrack(row);
      else { selectedStageRequest++; selectedStageTrackLayer.clearLayers(); map.removeLayer(selectedStageTrackLayer); }
      if (fromMap) {
        const selectedButton = [...list.querySelectorAll('[data-workspace-item]')].find(button => button.dataset.workspaceItem === String(row.id));
        selectedButton?.scrollIntoView({ block: 'nearest' });
      }
      await renderInfo(type, row || route, overview || !row);
    }

    workspace.querySelectorAll('[data-workspace-tab]').forEach(button => button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      visibleLimit = 60;
      search.value = '';
      void select(button.dataset.workspaceTab, null, { overview: true });
    }));
    search.addEventListener('input', () => { visibleLimit = 60; renderList(); });
    more.addEventListener('click', () => { visibleLimit += 60; renderList(); });
    renderList();
    await select('routes', route);
  };

  function normalizeQuery(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
})();
