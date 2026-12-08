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

  window.calculateStagePopulationMileage = async ({ stage, populations = [], route = {}, stages = [], loadStageTrack, coordinate } = {}) => {
    const km = (...values) => {
      for (const value of values) {
        if (value === null || value === undefined || String(value).trim() === '') continue;
        const parsed = Number(String(value).trim().replace(',', '.'));
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
      return null;
    };
    const orderedStages = [...stages].sort((a, b) => {
      const left = km(a?.sort_order, a?.sortOrder, a?.stage_number, a?.stageNumber, a?.order, a?.number);
      const right = km(b?.sort_order, b?.sortOrder, b?.stage_number, b?.stageNumber, b?.order, b?.number);
      return left !== null && right !== null ? left - right : left !== null ? -1 : right !== null ? 1 : 0;
    });
    const currentStageIndex = orderedStages.findIndex(item => String(item?.id) === String(stage?.id));
    const explicitStart = km(stage?.route_track_start_km, stage?.routeTrackStartKm, stage?.start_km, stage?.startKm);
    const explicitEnd = km(stage?.route_track_end_km, stage?.routeTrackEndKm, stage?.end_km, stage?.endKm);
    const stageDistance = km(stage?.distance_km, stage?.distanceKm, stage?.distance) ?? (explicitStart !== null && explicitEnd !== null ? Math.abs(explicitEnd - explicitStart) : null);
    const previousStages = currentStageIndex >= 0 ? orderedStages.slice(0, currentStageIndex) : [];
    const previousStageDistances = previousStages.map(item => km(item?.distance_km, item?.distanceKm, item?.distance));
    const precedingDistance = currentStageIndex === 0 ? 0 : currentStageIndex > 0 && previousStageDistances.every(value => value !== null)
      ? previousStageDistances.reduce((sum, value) => sum + value, 0)
      : null;
    const stageStart = explicitStart ?? precedingDistance;
    const routeDistanceFromStages = orderedStages.map(item => km(item?.distance_km, item?.distanceKm, item?.distance));
    const routeDistanceByStages = routeDistanceFromStages.length && routeDistanceFromStages.every(value => value !== null)
      ? routeDistanceFromStages.reduce((sum, value) => sum + value, 0)
      : null;
    const routeDistance = km(route?.distance_km, route?.distanceKm, route?.distance, route?.kilometers) ?? routeDistanceByStages;
    const routeDataOf = population => ({
      ...(population?.routeData?.[String(route?.legacyId)] || {}),
      ...(population?.routeData?.[String(route?.id)] || {}),
      ...(population?.route_data && typeof population.route_data === 'object' ? population.route_data : {})
    });
    const values = populations.map(population => {
      const routeData = routeDataOf(population);
      const stagePosition = km(population?.stage_position_km, population?.stagePositionKm, population?.distance_in_stage_km, population?.distanceInStageKm, population?.km_in_stage, population?.kmInStage, population?.stage_km, population?.stageKm, routeData.stage_position_km, routeData.stagePositionKm, routeData.distance_in_stage_km, routeData.distanceInStageKm, routeData.km_in_stage, routeData.kmInStage, routeData.stage_km, routeData.stageKm);
      const from = km(population?.distance_from_start, population?.distanceFromStart, population?.km_from_start, population?.kmFromStart, population?.accumulated_km, population?.accumulatedKm, population?.cumulative_km, population?.cumulativeKm, routeData.distance_from_start, routeData.distanceFromStart, routeData.km_from_start, routeData.kmFromStart, routeData.accumulatedKm, routeData.cumulativeKm);
      const remaining = km(population?.remaining_km, population?.remainingKm, population?.km_to_end, population?.kmToEnd, population?.distanceToDestiny, population?.distance_to_destiny, population?.kmsToEnd, population?.kilometersToEnd, population?.kms_final, routeData.remaining_km, routeData.remainingKm, routeData.km_to_end, routeData.kmToEnd, routeData.distanceToDestiny, routeData.distance_to_destiny, routeData.kmsToEnd, routeData.kilometersToEnd, routeData.kms_final);
      const associated = km(population?.distance_km, population?.distanceKm, routeData.distance_km, routeData.kilometers, routeData.distance, Array.isArray(population?.kilometers) && population.kilometers.length === 1 ? population.kilometers[0] : null);
      return { stagePosition, from, remaining, associated };
    });
    const haversine = (a, b) => {
      const radians = value => value * Math.PI / 180;
      const dLat = radians(b[0] - a[0]), dLng = radians(b[1] - a[1]);
      const value = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a[0])) * Math.cos(radians(b[0])) * Math.sin(dLng / 2) ** 2;
      return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
    };
    const pointOf = population => {
      const result = coordinate?.(population) || [population?.latitude ?? population?.lat, population?.longitude ?? population?.lng ?? population?.lon];
      if (!Array.isArray(result) || result.length < 2) return null;
      const point = [Number(result[0]), Number(result[1])];
      return point.every(Number.isFinite) && Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180 ? point : null;
    };
    const nearestAlongTrack = (point, segments) => {
      let totalOffset = 0, nearest = null;
      for (const line of segments || []) {
        let lineOffset = 0;
        for (let index = 1; index < line.length; index++) {
          const a = line[index - 1], b = line[index], length = haversine(a, b);
          const scaleY = 111.32, scaleX = 111.32 * Math.cos(((a[0] + b[0] + point[0]) / 3) * Math.PI / 180);
          const dx = (b[1] - a[1]) * scaleX, dy = (b[0] - a[0]) * scaleY;
          const px = (point[1] - a[1]) * scaleX, py = (point[0] - a[0]) * scaleY;
          const squared = dx * dx + dy * dy, ratio = squared ? Math.max(0, Math.min(1, (px * dx + py * dy) / squared)) : 0;
          const distance = Math.hypot(px - ratio * dx, py - ratio * dy);
          if (!nearest || distance < nearest.distance) nearest = { distance, km: totalOffset + lineOffset + ratio * length };
          lineOffset += length;
        }
        totalOffset += lineOffset;
      }
      return nearest && nearest.distance <= 15 ? nearest.km : null;
    };
    let positions = null, positionSource = 'route-data', positionSources = null;
    if (typeof loadStageTrack === 'function' && populations.length > 1) {
      try {
        const segments = (await loadStageTrack(stage, route) || []).filter(segment => Array.isArray(segment) && segment.length > 1);
        const trackLength = segments.reduce((sum, line) => sum + line.slice(1).reduce((lineSum, point, index) => lineSum + haversine(line[index], point), 0), 0);
        const projected = trackLength > 0 ? populations.map(population => {
          const point = pointOf(population);
          return point ? nearestAlongTrack(point, segments) : null;
        }) : [];
        if (projected.length === populations.length && projected.every(value => value !== null)) {
          if (projected[0] > projected.at(-1)) projected.forEach((value, index) => { projected[index] = trackLength - value; });
          const monotonic = projected.every((value, index) => index === 0 || value + .2 >= projected[index - 1]);
          if (monotonic) {
            const total = stageDistance ?? trackLength, scale = total / trackLength;
            positions = projected.map(value => Math.max(0, Math.min(total, value * scale)));
            positionSource = 'gpx';
          }
        }
      } catch { /* Se usa el kilometraje del camino cuando falta GPX de etapa. */ }
    }
    if (!positions && populations.length) {
      const stagePositions = values.map(value => value.stagePosition).filter(value => value !== null);
      const fromValues = values.map(value => value.from).filter(value => value !== null);
      const remainingValues = values.map(value => value.remaining).filter(value => value !== null);
      const associatedValues = values.map(value => value.associated);
      const knownAssociated = associatedValues.filter(value => value !== null);
      const associatedDescending = knownAssociated.length > 1 && knownAssociated.at(-1) < knownAssociated[0];
      const associatedAscending = knownAssociated.length > 1 && knownAssociated.at(-1) > knownAssociated[0];
      const localFrom = stageDistance !== null && fromValues.length > 0 && fromValues.every(value => value <= stageDistance + 1);
      const localRemaining = stageDistance !== null && remainingValues.length > 0 && remainingValues.every(value => value <= stageDistance + 1);
      const localAssociated = stageDistance !== null && knownAssociated.length > 0 && knownAssociated.every(value => value <= stageDistance + 1);
      const calculated = populations.map((_, index) => {
        const value = values[index];
        if (value.stagePosition !== null) return { km: value.stagePosition, source: 'stage-data' };
        if (value.from !== null) return localFrom
          ? { km: value.from, source: 'stage-data' }
          : { km: stageStart !== null ? value.from - stageStart : value.from - (values.find(item => item.from !== null)?.from ?? value.from), source: stageStart !== null ? 'route-data' : 'first-population' };
        if (value.remaining !== null) {
          if (localRemaining) return { km: stageDistance - value.remaining, source: 'stage-data' };
          const originRemaining = routeDistance !== null && stageStart !== null ? routeDistance - stageStart : values.find(item => item.remaining !== null)?.remaining ?? value.remaining;
          return { km: originRemaining - value.remaining, source: routeDistance !== null && stageStart !== null ? 'route-data' : 'first-population' };
        }
        if (value.associated !== null) {
          if (localAssociated) return { km: associatedDescending ? stageDistance - value.associated : value.associated, source: 'stage-data' };
          if (associatedDescending && routeDistance !== null && stageStart !== null) return { km: routeDistance - stageStart - value.associated, source: 'route-data' };
          if (associatedAscending && stageStart !== null) return { km: value.associated - stageStart, source: 'route-data' };
          const first = knownAssociated[0] ?? value.associated;
          return { km: associatedDescending ? first - value.associated : value.associated - first, source: 'first-population' };
        }
        return { km: null, source: 'route-data' };
      });
      positions = calculated.map(value => value.km);
      positionSources = calculated.map(value => value.source);
      if (stageDistance !== null) positions = positions.map(value => value === null ? null : value >= -2 && value <= stageDistance + 5 ? Math.max(0, Math.min(stageDistance, value)) : null);
      else positions = positions.map(value => value === null ? null : Math.max(0, value));
      if (positions.every(value => value === null)) { positions = null; positionSources = null; }
      else if (positionSources?.every(value => value === 'first-population')) positionSource = 'first-population';
    }
    const output = new Map();
    populations.forEach((population, index) => {
      const next = index < populations.length - 1 ? index + 1 : -1;
      const distanceToNext = positions && next >= 0 && positions[index] !== null && positions[next] !== null
        ? Math.max(0, positions[next] - positions[index])
        : next >= 0 && values[index].associated !== null && values[next].associated !== null
          ? Math.abs(values[next].associated - values[index].associated)
          : next >= 0 && values[index].remaining !== null && values[next].remaining !== null
            ? Math.abs(values[next].remaining - values[index].remaining)
            : positions?.[index] !== null && positions?.[index] !== undefined && stageDistance !== null && positionSources?.[index] !== 'first-population'
              ? Math.max(0, stageDistance - positions[index])
              : null;
      output.set(String(population?.id ?? index), {
        stageKm: positions?.[index] ?? null,
        stageTotalKm: stageDistance,
        distanceToNextKm: distanceToNext,
        positionSource: positionSources?.[index] || positionSource
      });
    });
    return output;
  };

  window.mountRouteRelationshipWorkspace = async options => {
    const { detail, route, record, snapshotId, map, L, fetchBatch, fetchEntity, loadTrack, loadStageTrack,
      name, facts, officialInfo, coordinate, safe, formatCount, statusBadge, canEdit, editEntity, historyEntity } = options;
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
      const count = detail.querySelector(`[data-workspace-count="${type}"]`);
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
    const trackLayer = L.layerGroup();
    const selectedStageTrackLayer = L.layerGroup();
    const overlayLayers = new Map([
      [trackLayer, 'gpx'],
      [layers.stages, 'stages'],
      [layers.populations, 'populations'],
      [layers.accommodations, 'accommodations']
    ]);
    const overlayLabels = { gpx: 'GPX', stages: 'Etapas', populations: 'Poblaciones', accommodations: 'Alojamientos' };
    overlayLayers.forEach((type, layer) => map._baseMapLayersControl?.addOverlay(layer, overlayLabels[type]));
    let trackSegments = [], trackLoadPromise = null, stageMarkersPromise = null, selectedStageRequest = 0, selectionRevision = 0;
    const setLayer = (type, visible) => {
      const layer = type === 'gpx' ? trackLayer : layers[type];
      if (!layer) return;
      if (visible) layer.addTo(map);
      else map.removeLayer(layer);
    };
    map.on('overlayadd', event => {
      const type = overlayLayers.get(event.layer);
      if (type === 'gpx') {
        if (!trackLayer.getLayers().length) void loadGpx();
        else if (selectedStageTrackLayer.getLayers().length) selectedStageTrackLayer.addTo(map);
        if (selected?.type === 'stages' && selected.row) void focusStageTrack(selected.row);
      } else if (type === 'stages') void addStageMapMarkers();
    });
    map.on('overlayremove', event => {
      if (event.layer !== trackLayer) return;
      selectedStageRequest++;
      selectedStageTrackLayer.clearLayers();
      map.removeLayer(selectedStageTrackLayer);
    });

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
    };
    const updateCount = type => {
      const count = detail.querySelector(`[data-workspace-count="${type}"]`);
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
      if (stageMarkersPromise) return stageMarkersPromise;
      stageMarkersPromise = Promise.all(relationRows('stages').map(async stage => {
        const markerKey = `stages:${stage.id}`;
        if (markers.has(markerKey)) return;
        let point = coordinate(stage);
        if (!point && loadStageTrack) {
          let segments = [];
          try { segments = await loadStageTrack(stage, route) || []; } catch { return; }
          const line = segments.find(segment => segment?.length > 1);
          point = line?.[Math.floor(line.length / 2)];
        }
        if (!workspace.isConnected) return;
        if (!point || markers.has(markerKey)) return;
        const marker = L.circleMarker(point, { radius: 7, color: '#fff', weight: 2, fillColor: markerColors.stages, fillOpacity: .96, renderer: markerRenderer })
          .bindTooltip(`${safe(labelOf('stages', stage))} · ${safe(subtitleOf('stages', stage))}`);
        marker.on('click', () => void select('stages', stage, { fromMap: true }));
        layers.stages.addLayer(marker);
        markers.set(markerKey, marker);
        fits.push(point);
      })).catch(() => { stageMarkersPromise = null; });
      return stageMarkersPromise;
    }
    ['stages', 'populations', 'accommodations'].forEach(addMarkers);
    Object.values(layers).forEach(layer => layer.addTo(map));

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
          if (map.hasLayer(trackLayer)) trackLayer.addTo(map);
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
    trackLayer.addTo(map);
    if (!fits.length) {
      entityTypes.forEach(type => relationRows(type).forEach(row => { const point = coordinate(row); if (point) fits.push(point); }));
    }
    if (fits.length) map.fitBounds(fits, { padding: [30, 30], maxZoom: 12 });

    async function focusStageTrack(stage) {
      const request = ++selectedStageRequest;
      selectedStageTrackLayer.clearLayers();
      map.removeLayer(selectedStageTrackLayer);
      if (!stage || !loadStageTrack) return;
      if (!map.hasLayer(trackLayer)) return;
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
        if (map.hasLayer(trackLayer)) selectedStageTrackLayer.addTo(map);
        map.fitBounds(lines.flat(), { padding: [36, 36], maxZoom: 13 });
        setStatus(`GPX visible · ${labelOf('stages', stage)}`);
      } catch (error) {
        if (request === selectedStageRequest) setStatus(`No se pudo cargar el GPX de la etapa: ${error.message || error}`);
      }
    }

    const routeSupplement = source => {
      if (!source) return '';
      const description = String(source.description || '').trim();
      const official = officialInfo?.(source) || '';
      return `${description ? `<p class="route-workspace-description">${safe(description)}</p>` : ''}${official ? `<details class="route-workspace-extra"><summary>Fuentes e información oficial</summary>${official}</details>` : ''}`;
    };
    const kilometerValue = (...values) => {
      for (const value of values) {
        if (value === null || value === undefined || String(value).trim() === '') continue;
        const parsed = Number(typeof value === 'string' ? value.trim().replace(',', '.') : value);
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
      return null;
    };
    const formatKilometers = value => `${value.toLocaleString('es-ES', { maximumFractionDigits: 2 })} km`;
    const populationMileageValues = population => {
      const routeData = {
        ...(population.routeData?.[String(route.legacyId)] || {}),
        ...(population.routeData?.[String(route.id)] || {}),
        ...(population.route_data && typeof population.route_data === 'object' ? population.route_data : {})
      };
      const fromStart = kilometerValue(population.distance_from_start, population.distanceFromStart, population.km_from_start, population.kmFromStart, population.accumulated_km, population.accumulatedKm, population.cumulative_km, population.cumulativeKm, routeData.distance_from_start, routeData.distanceFromStart, routeData.km_from_start, routeData.kmFromStart, routeData.accumulatedKm, routeData.cumulativeKm);
      const remaining = kilometerValue(population.remaining_km, population.remainingKm, population.km_to_end, population.kmToEnd, population.distanceToDestiny, population.distance_to_destiny, population.kmsToEnd, population.kilometersToEnd, population.kms_final, routeData.remaining_km, routeData.remainingKm, routeData.km_to_end, routeData.kmToEnd, routeData.distanceToDestiny, routeData.distance_to_destiny, routeData.kmsToEnd, routeData.kilometersToEnd, routeData.kms_final, routeData.kilometers);
      const distance = kilometerValue(population.distance_km, population.distanceKm, routeData.distance_km, routeData.kilometers, routeData.distance);
      return { fromStart, remaining, distance };
    };
    const populationMileage = population => {
      const values = populationMileageValues(population);
      if (values.fromStart !== null) return { label: 'Km desde el inicio', value: formatKilometers(values.fromStart) };
      if (values.remaining !== null) return { label: 'Km restantes', value: formatKilometers(values.remaining) };
      return values.distance !== null ? { label: 'Distancia asociada', value: formatKilometers(values.distance) } : { label: 'Kilometraje', value: 'Sin dato' };
    };
    const stagePopulationsFor = (source, relations) => {
      const stageId = String(source?.id || '');
      const byId = new Map(relationRows('populations').map(population => [String(population.id), population]));
      const rows = new Map();
      const addPopulation = population => {
        if (!population?.id) return;
        const id = String(population.id);
        const base = byId.get(id) || {};
        const routeData = { ...(base.routeData || {}), ...(population.routeData || {}) };
        Object.keys(base.routeData || {}).forEach(routeId => {
          const baseRoute = base.routeData[routeId], nextRoute = population.routeData?.[routeId];
          if (baseRoute && typeof baseRoute === 'object' && nextRoute && typeof nextRoute === 'object') routeData[routeId] = { ...baseRoute, ...nextRoute };
        });
        rows.set(id, { ...base, ...population,
          route_data: { ...(base.route_data || {}), ...(population.route_data || {}) },
          routeData
        });
      };
      rowsFrom(relations.populations).forEach(addPopulation);
      relationRows('populations')
        .filter(population => (population._stageIds || [population._stageId]).map(String).includes(stageId))
        .forEach(addPopulation);
      rowsFrom(source.stagePopulationIds ?? source.stage_population_ids ?? source.populationIds ?? source.population_ids)
        .map(population => typeof population === 'object' ? population.id : population)
        .map(String)
        .forEach(id => addPopulation(byId.get(id)));
      return [...rows.values()].map((population, index) => ({ population, index,
        order: kilometerValue(population.sort_order, population.sortOrder, population.order, population.route_data?.sort_order, population.route_data?.order, population.routeData?.[String(route.id)]?.order)
      })).sort((a, b) => a.order !== null && b.order !== null ? a.order - b.order || a.index - b.index : a.order !== null ? -1 : b.order !== null ? 1 : a.index - b.index)
        .map(item => item.population);
    };
    const renderInfo = async (type, row, isOverview = false) => {
      const request = ++detailRequest;
      if (isOverview) {
        const count = relationRows(type).length;
        const source = type === 'routes' ? record?.record || route : null;
        info.innerHTML = `<small>Vista general · ${safe(routeTitle)}</small><h3>${safe(type === 'routes' ? routeTitle : ({ stages: 'Todas las etapas', populations: 'Todas las poblaciones', accommodations: 'Todos los alojamientos', service_types: 'Todos los servicios' })[type])}</h3><p>${formatCount(count)} ${labels[type].toLowerCase()} relacionadas. Selecciona una fila o un marcador para abrir su ficha.</p>${source ? `${routeSupplement(source)}<dl>${facts('routes', source) || ''}</dl>` : ''}`;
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
        const stagePopulations = type === 'stages' ? stagePopulationsFor(source, relations) : [];
        stagePopulations.forEach(population => linkedRows.set(`populations:${population.id}`, population));
        const stageDistance = type === 'stages' ? kilometerValue(source.distance_km, source.distanceKm, source.distance) : null;
        const rangeStart = type === 'stages' ? kilometerValue(source.route_track_start_km, source.routeTrackStartKm) : null;
        const rangeEnd = type === 'stages' ? kilometerValue(source.route_track_end_km, source.routeTrackEndKm) : null;
        const rangeLabel = rangeStart !== null && rangeEnd !== null ? `${rangeStart.toLocaleString('es-ES', { maximumFractionDigits: 2 })}–${rangeEnd.toLocaleString('es-ES', { maximumFractionDigits: 2 })} km` : '';
        const stageMetrics = type === 'stages' ? `<section class="route-workspace-stage-metrics" aria-label="Resumen kilométrico de la etapa"><div><small>Distancia de etapa</small><strong>${stageDistance !== null ? safe(formatKilometers(stageDistance)) : 'Sin dato'}</strong></div>${rangeLabel ? `<div><small>Tramo del camino</small><strong>${safe(rangeLabel)}</strong></div>` : ''}<div><small>Poblaciones</small><strong>${formatCount(stagePopulations.length)}</strong></div></section>` : '';
        const stagePopulationList = type === 'stages' ? `<section class="route-workspace-stage-populations" aria-labelledby="routeWorkspaceStagePopulations"><header><div><h4 id="routeWorkspaceStagePopulations">Poblaciones de la etapa</h4><p>Tramo y distancia entre paradas; selecciona una para localizarla en el mapa.</p></div><strong>${formatCount(stagePopulations.length)}</strong></header>${stagePopulations.length ? `<ol>${stagePopulations.map((population, index) => {
          const mileage = populationMileage(population);
          const positionLabel = rangeStart !== null ? 'Km en la etapa' : 'Progreso de etapa';
          const gap = `<span class="route-workspace-stage-gap" data-stage-gap="${index}"><i aria-hidden="true"></i><small>Calculando distancia al siguiente punto…</small></span>`;
          const place = [population.province, population.region, population.country].filter(Boolean).join(' · ');
          const isSelected = selected?.type === 'populations' && String(selected.row?.id) === String(population.id);
          return `<li class="route-workspace-stage-stop"><button type="button" class="route-workspace-population ${isSelected ? 'selected' : ''}" data-workspace-related="populations" data-workspace-id="${safe(String(population.id))}" aria-label="Mostrar ${safe(labelOf('populations', population))} en el mapa" aria-pressed="${isSelected}"><span class="route-workspace-population-order">${index + 1}</span><span class="route-workspace-population-copy"><b>${safe(labelOf('populations', population))}</b><small>${safe([place, population.status].filter(Boolean).join(' · ') || 'Población vinculada')}</small></span><span class="route-workspace-population-km"><span><small>${safe(mileage.label)}</small><b>${safe(mileage.value)}</b></span><span class="route-workspace-stage-position" data-stage-position="${index}"><small>${safe(positionLabel)}</small><b>Calculando…</b></span></span></button>${gap}</li>`;
        }).join('')}</ol>` : '<p class="route-workspace-stage-empty">No hay poblaciones vinculadas a esta etapa.</p>'}</section>` : '';
        const otherLinks = type === 'stages' ? links.filter(({ target }) => target !== 'populations') : links;
        const linked = otherLinks.length ? `<section class="route-workspace-linked"><h4>Relaciones</h4>${otherLinks.slice(0, 16).map(({ target, item }) => `<button type="button" data-workspace-related="${target}" data-workspace-id="${safe(String(item.id))}">${safe(labelOf(target, item))}</button>`).join('')}</section>` : '';
        info.innerHTML = `<small>${safe(context)} · ${singular[type]}</small><h3>${safe(labelOf(type, source))} ${source.status ? statusBadge(source.status) : ''}</h3>${type === 'routes' ? routeSupplement(source) : ''}<dl>${facts(type, source) || '<div><dt>Estado</dt><dd>Sin información adicional</dd></div>'}</dl>${stageMetrics}${stagePopulationList}${mapNote}${linked}<div class="route-workspace-actions">${canEdit ? `<button class="btn primary" type="button" data-workspace-edit>Editar ${singular[type].toLowerCase()}</button><button class="btn" type="button" data-workspace-history>Versiones</button>` : ''}</div>`;
        info.querySelectorAll('[data-workspace-related]').forEach(button => button.addEventListener('click', event => {
          event.preventDefault();
          event.stopPropagation();
          const target = button.dataset.workspaceRelated;
          const linkedRow = linkedRows.get(`${target}:${button.dataset.workspaceId}`);
          if (linkedRow) { mergeEntities(target, [linkedRow]); void select(target, linkedRow, { fromMap: true }); }
        }));
        info.querySelector('[data-workspace-edit]')?.addEventListener('click', () => editEntity(type, source));
        info.querySelector('[data-workspace-history]')?.addEventListener('click', () => historyEntity(type, source));
        if (type === 'stages' && stagePopulations.length && typeof window.calculateStagePopulationMileage === 'function') {
          void window.calculateStagePopulationMileage({ stage: source, populations: stagePopulations, route, stages: relationRows('stages'), loadStageTrack, coordinate })
            .then(measurements => {
              if (request !== detailRequest || !workspace.isConnected) return;
              stagePopulations.forEach((population, index) => {
                const measurement = measurements.get(String(population.id));
                const position = info.querySelector(`[data-stage-position="${index}"]`);
                const positionLabel = position?.querySelector('small'), positionValue = position?.querySelector('b');
                const segment = info.querySelector(`[data-stage-gap="${index}"] small`);
                if (!measurement) return;
                if (positionLabel && positionValue) {
                  positionLabel.textContent = measurement.positionSource === 'first-population' ? 'Desde primera población' : 'Km de etapa';
                  positionValue.textContent = measurement.stageKm === null
                    ? 'Sin referencia'
                    : measurement.positionSource === 'first-population'
                      ? formatKilometers(measurement.stageKm)
                      : `${formatKilometers(measurement.stageKm)}${measurement.stageTotalKm !== null ? ` de ${formatKilometers(measurement.stageTotalKm)}` : ' de etapa'}`;
                }
                if (segment) {
                  const target = index < stagePopulations.length - 1 ? ` hasta ${labelOf('populations', stagePopulations[index + 1])}` : ' hasta el final de etapa';
                  segment.textContent = measurement.distanceToNextKm === null ? 'Distancia entre poblaciones sin dato' : `${formatKilometers(measurement.distanceToNextKm)}${target}`;
                }
              });
            })
            .catch(() => {
              if (request !== detailRequest) return;
              info.querySelectorAll('[data-stage-position] b').forEach(element => { element.textContent = 'Sin referencia'; });
              info.querySelectorAll('[data-stage-gap] small').forEach((element, index) => { element.textContent = index < stagePopulations.length - 1 ? 'Distancia entre poblaciones sin dato' : 'Fin de etapa'; });
            });
        }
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
      const itemMarkup = item => `<button type="button" class="route-workspace-item ${selected?.type === activeType && String(selected.row?.id) === String(item.id) ? 'selected' : ''}" data-workspace-entity="${activeType}" data-workspace-item="${safe(String(item.id))}" aria-pressed="${selected?.type === activeType && String(selected.row?.id) === String(item.id)}"><span><b>${safe(labelOf(activeType, item))}</b><small>${safe(subtitleOf(activeType, item))}</small></span></button>`;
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
        fits.push(selectedPoint);
      }
      if (row && layer && !map.hasLayer(layer)) setLayer(type, true);
      if (type === 'stages' && row && !map.hasLayer(trackLayer)) setLayer('gpx', true);
      activeType = type;
      selected = row ? { type, row } : { type, row: null };
      if (fromMap && row) {
        const matching = relationRows(type).filter(item => !normalizeQuery(search.value) || normalizeQuery(`${labelOf(type, item)} ${subtitleOf(type, item)}`).includes(normalizeQuery(search.value)));
        if (!matching.some(item => String(item.id) === String(row.id))) search.value = '';
        const index = relationRows(type).findIndex(item => String(item.id) === String(row.id));
        if (index >= visibleLimit) visibleLimit = Math.ceil((index + 1) / 60) * 60;
      }
      detail.classList.toggle('route-workspace-child-selected', type !== 'routes');
      detail.querySelectorAll('[data-workspace-tab]').forEach(button => {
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

    detail.querySelectorAll('[data-workspace-tab]').forEach(button => button.addEventListener('click', event => {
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
