const KINDS = new Set(["tourism", "association", "physiotherapy", "luggage", "local-transport", "pilgrim-info"]);
const GROUPS = new Map([
  ["micamino-tourism-offices", "tourism"], ["micamino-path-associations", "association"],
  ["micamino-physiotherapy", "physiotherapy"], ["micamino-luggage-transport", "luggage"],
  ["micamino-local-transport", "local-transport"], ["micamino-pilgrim-information", "pilgrim-info"]
]);
const normalized = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const spanishPhone = value => String(value || "").replace(/\D/g, "").replace(/^34(?=\d{9}$)/, "");
const legacyGroup = (group, id) => {
  const name = normalized(group.name);
  if (id === "micamino-tourism-offices") return /oficinas? (de )?turismo/.test(name) || name === "l oficina turismo";
  if (id === "micamino-path-associations") return /asociaciones.*(camino|amigos)/.test(name) || ["asociaciones", "l asociaciones"].includes(name);
  return ({
    "micamino-physiotherapy": ["fisioterapia", "fisioterapeutas"],
    "micamino-luggage-transport": ["transporte de mochilas", "traslado de mochilas"],
    "micamino-local-transport": ["transporte local y taxis", "taxis"],
    "micamino-pilgrim-information": ["informacion al peregrino"]
  }[id] || []).includes(name);
};

export function mergeMicaminoTourismPhones(content, catalog) {
  if (!content || !Array.isArray(content.categories) || catalog?.schemaVersion !== 1
      || catalog.segmentId !== "micamino" || !Array.isArray(catalog.groups)) {
    throw new Error("Catálogo turístico no válido");
  }
  const next = structuredClone(content);
  let added = 0, updated = 0, pending = 0;
  for (const source of catalog.groups) {
    if (!GROUPS.has(source.id)
        || !Array.isArray(source.items)) throw new Error("Grupo turístico no válido");
    let group = next.categories.find(entry => entry.id === source.id || entry.tourismCatalogGroupId === source.id);
    if (!group) {
      const candidates = next.categories.filter(entry => entry.segmentId === "micamino" && legacyGroup(entry, source.id));
      if (candidates.length === 1) {
        group = candidates[0];
        group.tourismCatalogGroupId = source.id;
        group.name = source.name;
        group.translations = { ...group.translations, ...source.translations };
      }
    }
    if (group && group.segmentId !== "micamino") throw new Error("Grupo de otra categoría");
    if (!group) {
      group = { ...structuredClone(source), items: [], order: Math.max(-1, ...next.categories.map(g => Number(g.order) || 0)) + 1 };
      next.categories.push(group);
    }
    group.name = source.name;
    group.description = source.description || group.description || "";
    group.translations = { ...group.translations, ...source.translations };
    for (const item of source.items) {
      if (item.segmentId !== "micamino" || !KINDS.has(item.contactKind) || GROUPS.get(source.id) !== item.contactKind
          || !item.id.startsWith("micamino-") || !/^\+34\d{9}$/.test(item.phone)
          || !/^https:\/\//.test(item.sourceUrl) || !item.locality || !Array.isArray(item.routeIds)
          || !item.routeIds.length) throw new Error("Contacto turístico no válido");
      let index = group.items.findIndex(entry => entry.id === item.id || entry.tourismCatalogId === item.id);
      if (index < 0) {
        const sameName = group.items.filter(entry => entry.segmentId === "micamino"
          && !entry.tourismCatalogId && !String(entry.id).startsWith("micamino-")
          && normalized(entry.name) === normalized(item.name)
          && (!entry.locality || normalized(entry.locality) === normalized(item.locality)));
        if (sameName.length === 1) index = group.items.indexOf(sameName[0]);
      }
      if (index < 0) {
        const samePhone = group.items.filter(entry => entry.segmentId === "micamino"
          && !entry.tourismCatalogId && !String(entry.id).startsWith("micamino-")
          && (!entry.locality || normalized(entry.locality) === normalized(item.locality))
          && spanishPhone(entry.phone) === spanishPhone(item.phone));
        if (samePhone.length === 1) index = group.items.indexOf(samePhone[0]);
      }
      if (index < 0 && source.id === "micamino-tourism-offices") {
        const town = normalized(item.locality);
        const candidates = group.items.filter(entry => entry.segmentId === "micamino"
          && !entry.tourismCatalogId && !String(entry.id).startsWith("micamino-")
          && [town, `oficina de turismo ${town}`, `oficina turismo ${town}`].includes(normalized(entry.name)));
        if (candidates.length === 1) index = group.items.indexOf(candidates[0]);
      }
      if (index >= 0) {
        const previous = group.items[index];
        group.items[index] = { ...previous, ...structuredClone(item), id: previous.id,
          tourismCatalogId: item.id, order: previous.order };
        updated++;
      } else {
        group.items.push({ ...structuredClone(item), order: Math.max(-1, ...group.items.map(i => Number(i.order) || 0)) + 1 });
        added++;
      }
    }
    // Preserve legacy records for review without presenting unsourced numbers as current.
    for (const item of group.items) {
      if (item.segmentId === "micamino" && item.status === "published" && !item.tourismCatalogId
          && !source.items.some(entry => entry.id === item.id) && !item.checkedAt) {
        item.status = "draft";
        item.verificationStatus = "pending";
        pending++;
      }
    }
    if (group.items.every(entry => entry.segmentId === "micamino")) {
      group.items.sort((a, b) => String(a.locality || a.name).localeCompare(String(b.locality || b.name), "es"));
      group.items.forEach((entry, order) => { entry.order = order; });
    }
  }
  return { content: next, added, updated, pending };
}
