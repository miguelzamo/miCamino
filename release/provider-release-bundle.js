const PROVIDER = "micamino";
const REQUIRED_CATEGORIES = ["micamino", "faqs", "enlaces", "telefonos", "noticias", "legal", "community-config"];
const OPTIONAL_CATEGORIES = ["recomendaciones"];
const DOMAIN_TYPES = new Set(["camino", "itinerario", "etapa", "poblacion", "servicio", "alojamiento", "traza"]);
const DROP_FIELDS = new Set(["snapshot_id", "edit_version", "source_database_id", "source_document_path",
  "source_category_id", "source_population_path", "source_route_id", "route_track_url", "image_url",
  "image_urls", "official_description", "updatedBy", "updated_by", "originalImageUrl",
  "original_image_url", "mainImageBytes", "imageBytes", "thumbnailBytes"]);
const LEGACY_IMAGE_HOSTS = new Set(["r-ec.bstatic.com", "q-ec.bstatic.com", "www.micaminodesantiago.org",
  "raw.githubusercontent.com", "www.aucoeurduchemin.org", "www.paroisse-saint-jean-pied-de-port.com",
  "www.refuge-orisson.com"]);
const GITHUB_MEDIA = /^https:\/\/miguelzamo\.github\.io\/miCamino\/release\/micamino\/media\/[a-z-]+\/[a-f0-9]{64}\.webp$/;
const utf8 = new TextEncoder();

function fail(code) { throw new Error(code); }
function text(value) { return value == null ? "" : String(value).trim(); }
function rows(snapshot, entity) {
  const values = snapshot?.entities?.[entity];
  if (!Array.isArray(values) || values.some(value => !value || typeof value !== "object" || Array.isArray(value))) fail("INVALID_ENTITY:" + entity);
  return values;
}
function published(value) { return ["publicado", "published"].includes(text(value?.status).toLowerCase()); }
function idOf(value, entity) { const id = text(value?.id); if (!id) fail("MISSING_ID:" + entity); return id; }
function camel(key) { return key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()); }
function mobileValue(value) {
  if (Array.isArray(value)) return value.map(mobileValue);
  if (value && typeof value === "object") {
    const result = {};
    for (const [key, child] of Object.entries(value)) {
      if (DROP_FIELDS.has(key) || key.startsWith("source_")) continue;
      if (typeof child === "string" && /firebasestorage\.googleapis\.com|\.supabase\.co\/storage\/v1\//i.test(child)) {
        fail("UNMAPPED_MEDIA_REFERENCE:" + key);
      }
      result[camel(key)] = mobileValue(child);
    }
    return result;
  }
  return typeof value === "string" && value.toLowerCase().includes("firebasestorage.googleapis.com") ? null : value;
}
function mobileRow(value) { return mobileValue(value); }
function normalizeOrder(payload, required = false) {
  const value = payload.order;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    if (required) payload.order = 0; else delete payload.order;
  } else payload.order = Math.trunc(value);
}
function accommodationImageUrl(value) {
  const raw = text(value);
  if (!raw) return "";
  let url;
  try { url = new URL(raw); } catch { return ""; }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || !url.pathname) return "";
  if (url.hostname === "miguelzamo.github.io" && GITHUB_MEDIA.test(raw) && !url.search && !url.hash) return raw;
  if (!LEGACY_IMAGE_HOSTS.has(url.hostname) || url.port) return "";
  return "https://" + url.host + url.pathname + url.search;
}
function op(entity, id, payload, revision) {
  return {entity, id, operation: "UPSERT", revision, updatedAt: 0, payload};
}
function requireNumber(value, code) { if (typeof value !== "number" || !Number.isFinite(value)) fail(code); return value; }
function categoryOperations(snapshot, categoryId, revision, strings, unresolvedStrings) {
  const categories = rows(snapshot, "categories");
  const matches = categories.filter(value => text(value.id) === categoryId);
  if (matches.length !== 1 || !published(matches[0])) fail("CATEGORY_NOT_FOUND_OR_UNPUBLISHED:" + categoryId);
  const routes = rows(snapshot, "routes").filter(value => text(value.category_id) === categoryId && published(value));
  const routeIds = new Set(routes.map(value => idOf(value, "routes")));
  if (!routeIds.size) fail("NO_PUBLISHED_CATEGORY_ROUTES:" + categoryId);
  const populations = new Map(rows(snapshot, "populations").map(value => [idOf(value, "populations"), value]));
  const routePopulation = new Map();
  for (const relation of rows(snapshot, "route_populations")) {
    const routeId = text(relation.route_id), populationId = text(relation.population_id);
    if (!routeIds.has(routeId)) continue;
    const population = populations.get(populationId);
    if (!population) fail("ORPHAN_ROUTE_POPULATION:" + routeId + ":" + populationId);
    if (!published(population)) continue;
    if (!routePopulation.has(routeId)) routePopulation.set(routeId, new Map());
    routePopulation.get(routeId).set(populationId, relation);
  }
  const uncovered = [...routeIds].filter(routeId => !routePopulation.has(routeId));
  if (uncovered.length) fail("PUBLISHED_ROUTES_WITHOUT_POPULATIONS:" + uncovered.join(","));
  const operations = [];
  for (const route of routes) {
    const routeId = idOf(route, "routes"), payload = mobileRow(route);
    const name = typeof route.name === "string" ? route.name : route.name?.es || route.name?.en || "";
    payload.providerId = PROVIDER; payload.id = routeId; payload.name = text(name);
    if (route.distance_km != null) payload.distanceKm = route.distance_km;
    const cover = text(route.image_url);
    if (cover) {
      if (!GITHUB_MEDIA.test(cover)) fail("ROUTE_COVER_NOT_OPTIMIZED_GITHUB_WEBP:" + routeId);
      payload.coverImage = cover;
    }
    if (!payload.name) fail("PUBLISHED_ROUTE_WITHOUT_NAME:" + routeId);
    operations.push(op("camino", routeId, payload, revision));
  }
  for (const stage of rows(snapshot, "stages")) {
    const routeId = text(stage.route_id);
    if (!routeIds.has(routeId) || !published(stage)) continue;
    const stageId = routeId + "::" + idOf(stage, "stages"), payload = mobileRow(stage);
    if (Array.isArray(stage.source_urls)) payload.sourceUrls = mobileValue(stage.source_urls);
    if (Array.isArray(stage.highlight_locations)) payload.highlightLocations = mobileValue(stage.highlight_locations);
    payload.providerId = PROVIDER; payload.id = stageId; payload.caminoId = routeId;
    payload.itinerarioId = routeId; payload.name = typeof stage.name === "string" ? text(stage.name) : text(stage.name?.es || stage.name?.en);
    payload.order = stage.sort_order == null ? 0 : stage.sort_order; normalizeOrder(payload, true);
    operations.push(op("etapa", stageId, payload, revision));
  }
  for (const [routeId, linked] of routePopulation) for (const [populationId, relation] of linked) {
    const source = populations.get(populationId), latitude = requireNumber(source.latitude, "INVALID_POPULATION_COORDINATES:" + populationId);
    const longitude = requireNumber(source.longitude, "INVALID_POPULATION_COORDINATES:" + populationId);
    const identifier = routeId + "::" + populationId, payload = mobileRow(source), routeData = relation.route_data;
    if (routeData && typeof routeData === "object" && !Array.isArray(routeData)) Object.assign(payload, mobileValue(routeData));
    payload.providerId = PROVIDER; payload.id = identifier; payload.legacyId = populationId;
    payload.caminoId = routeId; payload.latitude = latitude; payload.longitude = longitude;
    payload.routeData = {[routeId]: mobileValue(routeData || {})}; normalizeOrder(payload);
    operations.push(op("poblacion", identifier, payload, revision));
  }
  const accommodationRows = rows(snapshot, "accommodations");
  const accommodationPops = new Map(), accommodationRoutes = new Map(), accommodationServices = new Map();
  const addSet = (map, key, value) => { if (!map.has(key)) map.set(key, new Set()); map.get(key).add(value); };
  for (const relation of rows(snapshot, "accommodation_populations")) addSet(accommodationPops, text(relation.accommodation_id), text(relation.population_id));
  for (const relation of rows(snapshot, "accommodation_routes")) addSet(accommodationRoutes, text(relation.accommodation_id), text(relation.route_id));
  const serviceTypes = new Map(rows(snapshot, "service_types").map(value => [text(value.id), value]));
  for (const relation of rows(snapshot, "accommodation_services")) {
    const serviceId = text(relation.service_type_id), service = serviceTypes.get(serviceId);
    if (!service) fail("ORPHAN_ACCOMMODATION_SERVICE:" + serviceId);
    if (!accommodationServices.has(text(relation.accommodation_id))) accommodationServices.set(text(relation.accommodation_id), []);
    accommodationServices.get(text(relation.accommodation_id)).push({id: serviceId,
      type: text(service.key || serviceId), name: service.name ?? null, availability: relation.availability ?? null});
  }
  for (const source of accommodationRows) {
    if (!published(source)) continue;
    const accommodationId = idOf(source, "accommodations"), linkedRoutes = [...(accommodationRoutes.get(accommodationId) || [])].filter(routeId => routeIds.has(routeId)).sort();
    for (const routeId of linkedRoutes) {
      const validPops = [...(accommodationPops.get(accommodationId) || [])].filter(populationId => routePopulation.get(routeId)?.has(populationId)).sort();
      if (validPops.length > 1) fail("AMBIGUOUS_ACCOMMODATION_ROUTE_POPULATIONS:" + accommodationId + ":" + routeId);
      const identifier = routeId + "::" + accommodationId, payload = mobileRow(source);
      for (const key of ["poblacionId", "populationId", "routeOnly", "imageUrl", "imageUrls"]) delete payload[key];
      const sourceGallery = source.image_urls == null ? [] : source.image_urls;
      if (!Array.isArray(sourceGallery) || sourceGallery.length > 16) fail("INVALID_ACCOMMODATION_GALLERY:" + accommodationId);
      const mediaInputs = [source.image_url, ...sourceGallery].filter(value => typeof value === "string" && value.trim());
      if (mediaInputs.some(value => /firebasestorage\.googleapis\.com|\.supabase\.co\/storage\/v1\//i.test(value))) {
        fail("UNMAPPED_MEDIA_REFERENCE:accommodation:" + accommodationId);
      }
      let gallery = [...new Set(sourceGallery.map(accommodationImageUrl).filter(Boolean))];
      const primary = accommodationImageUrl(source.image_url);
      if (primary) gallery = [primary, ...gallery.filter(url => url !== primary)];
      if (gallery.length) { payload.imageUrl = gallery[0]; payload.imageUrls = gallery; }
      payload.providerId = PROVIDER; payload.id = identifier; payload.legacyId = accommodationId;
      payload.caminoId = routeId; payload.services = accommodationServices.get(accommodationId) || [];
      if (validPops.length) payload.poblacionId = routeId + "::" + validPops[0]; else payload.routeOnly = true;
      operations.push(op("alojamiento", identifier, payload, revision));
    }
  }
  const populationServices = new Map();
  for (const relation of rows(snapshot, "population_services")) {
    const serviceId = text(relation.service_type_id), service = serviceTypes.get(serviceId);
    if (!service) fail("ORPHAN_POPULATION_SERVICE:" + serviceId);
    const populationId = text(relation.population_id);
    if (!populationServices.has(populationId)) populationServices.set(populationId, []);
    populationServices.get(populationId).push({id: serviceId, type: text(service.key || serviceId), name: service.name ?? null});
  }
  for (const [routeId, linked] of routePopulation) for (const populationId of linked.keys()) {
    for (const service of populationServices.get(populationId) || []) {
      const identifier = routeId + "::" + populationId + "::" + service.id;
      operations.push(op("servicio", identifier, {providerId: PROVIDER, id: identifier, caminoId: routeId,
        poblacionId: routeId + "::" + populationId, type: service.type, name: service.name}, revision));
    }
  }
  const pointsByTrack = new Map();
  for (const point of rows(snapshot, "track_points")) {
    const trackId = text(point.track_id); if (!pointsByTrack.has(trackId)) pointsByTrack.set(trackId, []);
    pointsByTrack.get(trackId).push(point);
  }
  const tracksByRoute = new Map();
  for (const track of rows(snapshot, "tracks")) {
    const routeId = text(track.route_id), trackId = idOf(track, "tracks");
    if (!routeIds.has(routeId) || !published(track)) continue;
    const points = (pointsByTrack.get(trackId) || []).slice().sort((a, b) => Number(a.sequence) - Number(b.sequence));
    const expected = Number(track.point_count || 0);
    if (points.length !== expected || expected < 2) fail("TRACK_POINT_COUNT_MISMATCH:" + trackId);
    const coordinates = points.map(point => ({latitude: requireNumber(point.latitude, "INVALID_TRACK_COORDINATE:" + trackId),
      longitude: requireNumber(point.longitude, "INVALID_TRACK_COORDINATE:" + trackId)}));
    operations.push(op("traza", trackId, {providerId: PROVIDER, id: trackId, caminoId: routeId,
      name: text(track.name), points: coordinates}, revision));
    tracksByRoute.set(routeId, (tracksByRoute.get(routeId) || 0) + 1);
  }
  const missingTracks = [...routeIds].filter(routeId => !tracksByRoute.has(routeId));
  if (categoryId === PROVIDER && missingTracks.length) fail("PUBLISHED_ROUTES_WITHOUT_TRACKS:" + missingTracks.join(","));
  for (const item of operations) {
    item.payload.categoryId = categoryId; item.payload.release = revision;
    resolveStringKeys(item.payload, strings, unresolvedStrings);
  }
  operations.sort((a, b) => a.entity < b.entity ? -1 : a.entity > b.entity ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const seen = new Set();
  for (const item of operations) {
    if (!DOMAIN_TYPES.has(item.entity)) fail("UNKNOWN_DOMAIN_ENTITY:" + item.entity);
    const key = item.entity + "\0" + item.id; if (seen.has(key)) fail("DUPLICATE_MOBILE_OPERATION:" + key); seen.add(key);
  }
  return {operations, routes: routes.length, tracks: [...tracksByRoute.values()].reduce((a, b) => a + b, 0), missingTracks};
}
function resolveStringKeys(value, strings, unresolved) {
  if (Array.isArray(value)) { for (let i = 0; i < value.length; i++) value[i] = resolveStringKeys(value[i], strings, unresolved); return value; }
  if (value && typeof value === "object") { for (const key of Object.keys(value)) value[key] = resolveStringKeys(value[key], strings, unresolved); return value; }
  if (typeof value === "string" && /^txt_[a-z0-9_]+$/i.test(value)) {
    if (typeof strings[value] === "string" && strings[value].trim()) return strings[value];
    unresolved.add(value);
  }
  return value;
}
function editorialPayloads(snapshot) {
  if (!Array.isArray(snapshot.editorialPayloads)) fail("INVALID_EDITORIAL_PAYLOADS");
  const map = new Map();
  for (const item of snapshot.editorialPayloads) {
    const path = text(item?.source_document_path);
    if (!path || !item.payload || typeof item.payload !== "object" || Array.isArray(item.payload) || map.has(path)) fail("INVALID_OR_DUPLICATE_EDITORIAL_PATH");
    map.set(path, item.payload);
  }
  return map;
}
function publishedEditorial(value) { return ["published", "publicado"].includes(text(value?.status).toLowerCase()); }
function mergeLinkTranslations(item, previous) {
  const output = {...(previous.translations && typeof previous.translations === "object" ? previous.translations : {})};
  for (const [language, value] of Object.entries(item.translations && typeof item.translations === "object" ? item.translations : {})) {
    const prior = output[language] && typeof output[language] === "object" ? output[language] : {};
    output[language] = {...prior, ...value, title: value?.title || item.name || prior.title || "",
      description: value?.description || item.description || prior.description || ""};
  }
  if (!output.es) output.es = {title: item.name || "", description: item.description || ""};
  else output.es = {...output.es, title: output.es.title || item.name || "", description: output.es.description || item.description || ""};
  return output;
}
function mergeTranslations(current, previous) {
  const output = {...(previous && typeof previous === "object" ? previous : {})};
  for (const [language, value] of Object.entries(current && typeof current === "object" ? current : {})) {
    output[language] = {...(output[language] && typeof output[language] === "object" ? output[language] : {}),
      ...(value && typeof value === "object" ? value : {})};
  }
  return output;
}
function travelerPublic(type, admin, existing) {
  if (!Array.isArray(admin.categories)) fail("TRAVELER_CATEGORIES_MISSING:" + type);
  const output = {...existing, defaultLanguage: admin.defaultLanguage || existing.defaultLanguage || "es",
    schemaVersion: admin.schemaVersion || existing.schemaVersion || 1, segmentId: admin.segmentId || existing.segmentId || "",
    segmentName: admin.segmentName || existing.segmentName || "", supportedLanguages: Array.isArray(admin.supportedLanguages) ? admin.supportedLanguages : existing.supportedLanguages || [],
    publicationStatus: "published"};
  const records = type === "links" ? (Array.isArray(existing.links) ? existing.links : []) : type === "phones" ? (Array.isArray(existing.groups) ? existing.groups : []) : (Array.isArray(existing.categories) ? existing.categories : []);
  const byId = new Map(records.map(value => [String(value.id), value]));
  const categories = admin.categories.filter(publishedEditorial);
  if (type === "links") {
    output.links = categories.flatMap(category => (Array.isArray(category.items) ? category.items : []).filter(publishedEditorial).map(item => {
      const previous = byId.get(String(item.id)) || {}, media = {...(previous.media && typeof previous.media === "object" ? previous.media : {})};
      if (item.imageUrl) media.thumbnailUrl = item.imageUrl; else if (!media.thumbnailUrl && previous.thumbnailUrl) media.thumbnailUrl = previous.thumbnailUrl;
      const record = {...previous, id: String(item.id), order: Number.isFinite(item.order) ? item.order : 0, status: "published",
        url: item.url || "", media, translations: mergeLinkTranslations(item, previous)};
      if(category.id==='micamino-world'){record.editorialCategoryId=String(category.id);record.editorialCategoryName=category.name||'El Camino en el mundo';}
      const phoneNumber = item.phone || item.phoneNumber || previous.phoneNumber;
      if (phoneNumber) record.phoneNumber = phoneNumber; else delete record.phoneNumber;
      const segmentId = item.segmentId || category.segmentId || admin.segmentId, segmentName = item.segmentName || category.segmentName || admin.segmentName;
      if (segmentId) record.segmentId = segmentId; if (segmentName) record.segmentName = segmentName;
      return record;
    }));
    delete output.groups;
  } else if (type === "phones") {
    output.groups = categories.map(category => {
      const previous = byId.get(String(category.id)) || {}, group = {...previous, id: String(category.id),
        order: Number.isFinite(category.order) ? category.order : 0, status: "published",
        translations: category.translations || previous.translations || {},
        items: (Array.isArray(category.items) ? category.items : []).filter(publishedEditorial).map(item => {
          const prior = (Array.isArray(previous.items) ? previous.items : []).find(value => String(value.id) === String(item.id)) || {};
          const phone = {...prior, id: String(item.id), order: Number.isFinite(item.order) ? item.order : 0, status: "published",
            phoneNumber: item.phone || item.phoneNumber || prior.phoneNumber || "", displayNumber: item.displayNumber || prior.displayNumber || "",
            translations: mergeTranslations(item.translations, prior.translations)};
          const sid = item.segmentId || category.segmentId || admin.segmentId, sname = item.segmentName || category.segmentName || admin.segmentName;
          if (sid) phone.segmentId = sid; if (sname) phone.segmentName = sname; return phone;
        })};
      for (const key of ["iconKey", "iconUrl", "imageKey", "imageUrl", "segmentId", "segmentName"]) {
        const value = category[key] ?? previous[key]; if (value !== undefined) group[key] = value;
      }
      return group;
    });
    delete output.links;
  } else if (type === "recommendations") {
    output.categories = categories.map(category => {
      const previous = byId.get(String(category.id)) || {};
      const segmentId = category.segmentId || admin.segmentId || existing.segmentId || "";
      const segmentName = category.segmentName || admin.segmentName || existing.segmentName || "";
      return {...previous, ...category, id:String(category.id), order:Number.isFinite(category.order) ? category.order : 0,
        status:"published", segmentId, segmentName,
        translations:mergeTranslations(category.translations, previous.translations),
        items:(Array.isArray(category.items) ? category.items : []).filter(publishedEditorial).map(item => {
          const prior = (Array.isArray(previous.items) ? previous.items : []).find(value => String(value.id) === String(item.id)) || {};
          return {...prior, ...item, id:String(item.id), order:Number.isFinite(item.order) ? item.order : 0,
            status:"published", segmentId:item.segmentId || segmentId, segmentName:item.segmentName || segmentName,
            translations:mergeTranslations(item.translations, prior.translations)};
        })};
    });
    delete output.links; delete output.groups;
  } else fail("TRAVELER_TYPE_INVALID:" + type);
  if (type !== "recommendations") delete output.categories;
  for (const key of ["type", "hasUnpublishedChanges", "updatedBy"]) delete output[key];
  return output;
}
function sanitizeEditorial(value, legacyMedia) {
  if (Array.isArray(value)) return value.filter(item => !["draft", "borrador", "archived", "archivado"].includes(text(item?.status).toLowerCase()))
    .map(item => sanitizeEditorial(item, legacyMedia));
  if (value && typeof value === "object") {
    const output = {};
    for (const [key, child] of Object.entries(value)) {
      if (DROP_FIELDS.has(key) || key.startsWith("source_")) continue;
      output[key] = sanitizeEditorial(child, legacyMedia);
    }
    return output;
  }
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    if (lower.includes("firebasestorage.googleapis.com")) {
      const transformed = value.replace(/https:\/\/firebasestorage\.googleapis\.com\/[^\s"'<>()[\]]+/gi, reference => {
        let key;
        try { key = decodeURIComponent(new URL(reference).pathname); } catch { fail("FIREBASE_EDITORIAL_MEDIA_NOT_MAPPED"); }
        const replacement = legacyMedia[key];
        if (!GITHUB_MEDIA.test(replacement || "")) fail("FIREBASE_EDITORIAL_MEDIA_NOT_MAPPED");
        return replacement;
      });
      if (transformed.toLowerCase().includes("firebasestorage.googleapis.com")) fail("FIREBASE_EDITORIAL_MEDIA_NOT_MAPPED");
      value = transformed;
    }
    if (/https:\/\/[^\s"']*\.supabase\.co\/storage\/v1\//i.test(value)) fail("SUPABASE_STORAGE_MEDIA_REFERENCE_FORBIDDEN");
  }
  return value;
}
function createEditorialDocuments(snapshot, legacyMedia) {
  const source = editorialPayloads(snapshot), docs = {};
  const get = path => { const value = source.get(path); if (!value) fail("EDITORIAL_DOCUMENT_MISSING:" + path); return value; };
  const put = (category, value) => {
    const cleaned = sanitizeEditorial(value, legacyMedia);
    if (!cleaned || typeof cleaned !== "object" || Array.isArray(cleaned)) fail("EDITORIAL_DOCUMENT_INVALID:" + category);
    cleaned.providerId = PROVIDER; cleaned.categoryId = category; cleaned.publicationStatus = "published"; docs[category] = cleaned;
  };
  const faqs = get("helpContent/public"); if (!Array.isArray(faqs.categories)) fail("EDITORIAL_CONTENT_ARRAY_MISSING:faqs"); put("faqs", faqs);
  const linksAdmin = get("travelerLinks/admin"), linksPublic = get("linkContent/public"); put("enlaces", travelerPublic("links", linksAdmin, linksPublic));
  const phonesAdmin = get("travelerPhones/admin"), phonesPublic = get("phoneContent/public"); put("telefonos", travelerPublic("phones", phonesAdmin, phonesPublic));
  const recommendationsAdmin = get("travelerRecommendations/admin"), recommendationsPublic = get("recommendationContent/public");
  const recommendations = travelerPublic("recommendations", recommendationsAdmin, recommendationsPublic);
  if (recommendations.categories.some(category => Array.isArray(category.items) && category.items.length > 0)) put("recomendaciones", recommendations);
  const legal = get("legalContent/public"); if (!Array.isArray(legal.documents)) fail("EDITORIAL_CONTENT_ARRAY_MISSING:legal"); put("legal", legal);
  const newsBase = source.get("newsContent/public") || {}, newsCategories = [], articles = [];
  for (const [path, value] of source) {
    if (path.startsWith("newsCategories/")) {
      if (text(value.segmentId) === PROVIDER && publishedEditorial(value)) newsCategories.push(sanitizeEditorial(value, legacyMedia));
    } else if (path.startsWith("news/")) {
      if (text(value.segmentId) !== PROVIDER || !publishedEditorial(value)) continue;
      const id = path.slice("news/".length), article = {...value}, metadata = source.get("newsContent/" + id);
      if (metadata && typeof metadata === "object") Object.assign(article, metadata);
      articles.push(sanitizeEditorial({...article, status:"published"}, legacyMedia));
    }
  }
  const news = sanitizeEditorial(newsBase, legacyMedia);
  if (newsCategories.length === 0 && Array.isArray(news.categories)) newsCategories.push(...news.categories);
  news.providerId = PROVIDER; news.categoryId = "noticias"; news.publicationStatus = "published";
  news.categories = newsCategories; news.articles = articles; docs.noticias = news;
  const community = source.get("communityContent/public") || {groups: [], defaultLanguage: "es"};
  if (!Array.isArray(community.groups)) fail("EDITORIAL_CONTENT_ARRAY_MISSING:community-config");
  put("community-config", community);
  for (const category of [...REQUIRED_CATEGORIES.slice(1), ...OPTIONAL_CATEGORIES.filter(id => docs[id])]) {
    const doc = docs[category];
    if (doc.providerId !== PROVIDER || doc.categoryId !== category || doc.publicationStatus !== "published") fail("EDITORIAL_DOCUMENT_CONTRACT_INVALID:" + category);
    const arrays = {faqs: ["categories"], enlaces: ["links", "items"], telefonos: ["groups"], recomendaciones:["categories"], noticias: ["articles", "items"], legal: ["documents"], "community-config": ["groups"]}[category];
    if (!arrays.some(key => Array.isArray(doc[key]))) fail("EDITORIAL_CONTENT_ARRAY_MISSING:" + category);
  }
  return docs;
}
function stable(value) {
  if (Array.isArray(value)) return "[" + value.map(child => child === undefined ? "null" : stable(child)).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).filter(key => value[key] !== undefined && typeof value[key] !== "function" && typeof value[key] !== "symbol").sort().map(key => JSON.stringify(key) + ":" + stable(value[key])).join(",") + "}";
  if (typeof value === "number" && !Number.isFinite(value)) return "null";
  return JSON.stringify(value);
}
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}
async function deflate(bytes) {
  if (typeof CompressionStream !== "function") return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    return compressed.length < bytes.length ? compressed : null;
  } catch { return null; }
}
async function zipFiles(files) {
  const locals = [], central = []; let offset = 0;
  for (const file of files) {
    const name = utf8.encode(file.path), data = file.bytes, compressed = await deflate(data), body = compressed || data;
    const method = compressed ? 8 : 0, crc = crc32(data), local = new Uint8Array(30 + name.length), view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true); view.setUint16(4, 20, true); view.setUint16(6, 0x0800, true);
    view.setUint16(8, method, true); view.setUint16(10, 0, true); view.setUint16(12, 33, true);
    view.setUint32(14, crc, true); view.setUint32(18, body.length, true); view.setUint32(22, data.length, true);
    view.setUint16(26, name.length, true); view.setUint16(28, 0, true); local.set(name, 30);
    locals.push(local, body);
    const header = new Uint8Array(46 + name.length), c = new DataView(header.buffer);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true); c.setUint16(10, method, true); c.setUint16(12, 0, true); c.setUint16(14, 33, true);
    c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true); c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true);
    c.setUint16(36, 0, true); c.setUint32(38, 0, true); c.setUint32(42, offset, true); header.set(name, 46);
    central.push(header); offset += local.length + body.length;
    if (offset > 0xffffffff) fail("RELEASE_ZIP64_UNSUPPORTED");
  }
  const centralBytes = central.reduce((sum, item) => sum + item.length, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true); e.setUint16(4, 0, true); e.setUint16(6, 0, true);
  e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, centralBytes, true);
  e.setUint32(16, offset, true); e.setUint16(20, 0, true);
  return new Blob([...locals, ...central, end], {type: "application/zip"});
}
async function sha256(bytes) {
  if (!globalThis.crypto?.subtle) fail("RELEASE_WEBCRYPTO_UNAVAILABLE");
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
}
function collectImageRefs(value, result = []) {
  if (Array.isArray(value)) for (const child of value) collectImageRefs(child, result);
  else if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) {
    if (/(image|photo|cover|thumbnail)/i.test(key)) {
      for (const url of Array.isArray(child) ? child : [child]) if (typeof url === "string" && /^https?:\/\//i.test(url)) result.push({key, url});
    }
    collectImageRefs(child, result);
  }
  return result;
}
export async function buildProviderReleaseBundle(snapshot, {releaseSeq, schemaVersion = 1, strings = {}, legacyMedia = {}, onProgress = () => {}} = {}) {
  if (!snapshot || snapshot.format !== "micamino-supabase-inventory-snapshot-v2" || snapshot.source !== "supabase-verified-inventory"
      || snapshot.releaseReady !== false || !/^[0-9a-f-]{36}$/i.test(text(snapshot.snapshotId))) fail("SNAPSHOT_NOT_VERIFIED");
  if (!Number.isSafeInteger(releaseSeq) || releaseSeq < 1 || schemaVersion !== 1) fail("RELEASE_VERSION_INVALID");
  if (Array.isArray(snapshot.omissions) && snapshot.omissions.some(value => value !== "binary_media")) fail("SNAPSHOT_OMISSIONS_UNSUPPORTED");
  const categories = rows(snapshot, "categories"), categoryIds = categories.map(value => idOf(value, "categories"));
  if (new Set(categoryIds).size !== categoryIds.length) fail("DUPLICATE_CATEGORY_ID");
  const byId = new Map(categories.map(value => [text(value.id), value]));
  if (!published(byId.get(PROVIDER))) fail("CATEGORY_NOT_FOUND_OR_UNPUBLISHED:" + PROVIDER);
  const selected = [PROVIDER];
  onProgress({phase: "domain", current: 0, total: selected.length});
  const operations = [], categoryReports = [], unresolvedStrings = new Set();
  for (const [index, categoryId] of selected.entries()) {
    const result = categoryOperations(snapshot, categoryId, releaseSeq, strings, unresolvedStrings);
    operations.push(...result.operations); categoryReports.push({id: categoryId, routes: result.routes, operations: result.operations.length,
      tracks: result.tracks, missingTracks: result.missingTracks});
    onProgress({phase: "domain", current: index + 1, total: selected.length});
  }
  if (unresolvedStrings.size) fail("UNRESOLVED_ANDROID_STRINGS:" + [...unresolvedStrings].sort().join(","));
  operations.sort((a, b) => a.entity < b.entity ? -1 : a.entity > b.entity ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const docs = createEditorialDocuments(snapshot, legacyMedia), changes = operations.map(value => stable(value)).join("\n") + "\n";
  const entries = [{path: "micamino.jsonl", text: changes}, ...Object.entries(docs).map(([category, value]) => ({path: "editorials/" + category + ".json", text: stable(value)})),
    {path: "media/index.json", text: "{\"items\":[]}\n"}];
  const files = [];
  for (const entry of entries) {
    const bytes = utf8.encode(entry.text);
    files.push({path: entry.path, bytes, sha256: await sha256(bytes), size: bytes.length});
    onProgress({phase: "hash", current: files.length, total: entries.length});
  }
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const manifest = {providerId: PROVIDER, mode: "snapshot", baseRelease: 0, releaseSeq, schemaVersion,
    categories: [{id: "micamino", changesPath: "micamino.jsonl"},
      ...REQUIRED_CATEGORIES.slice(1).map(id => ({id, documentPath: "editorials/" + id + ".json"})),
      ...OPTIONAL_CATEGORIES.filter(id => docs[id]).map(id => ({id, documentPath: "editorials/" + id + ".json"}))],
    files: files.map(file => ({path: file.path, sha256: file.sha256, bytes: file.size, required: true}))};
  const manifestBytes = utf8.encode(stable(manifest) + "\n");
  const zip = await zipFiles([{path: "manifest.json", bytes: manifestBytes}, ...files]);
  if (zip.size < 1 || zip.size > 50 * 1024 * 1024) fail("RELEASE_BUNDLE_TOO_LARGE");
  const bundleBytes = new Uint8Array(await zip.arrayBuffer()), bundleSha256 = await sha256(bundleBytes);
  const imageRefs = collectImageRefs([operations.map(item => item.payload), docs]);
  const githubRefs = imageRefs.filter(item => GITHUB_MEDIA.test(item.url)).length;
  const supabaseRefs = imageRefs.filter(item => /\.supabase\.co\/storage\/v1\//i.test(item.url)).length;
  if (supabaseRefs) fail("SUPABASE_STORAGE_MEDIA_REFERENCE_FORBIDDEN:" + supabaseRefs);
  const file = typeof File === "function" ? new File([zip], "micamino-release-" + releaseSeq + ".zip", {type: "application/zip"}) : zip;
  return {file, blob: zip, fileName: "micamino-release-" + releaseSeq + ".zip", releaseSeq, sha256: bundleSha256,
    manifest, report: {snapshotId: snapshot.snapshotId, releaseSeq, categories: categoryReports,
      operationCount: operations.length, imageReferences: imageRefs.length, githubWebpReferences: githubRefs,
      binaryMediaEntries: 0, bytes: zip.size}};
}


