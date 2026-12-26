export function mergeMicaminoWorld(content, catalog) {
  const source = catalog?.group;
  if (!Array.isArray(content?.categories) || catalog?.schemaVersion !== 1 ||
      catalog.segmentId !== "micamino" || source?.id !== "micamino-world" ||
      !Array.isArray(source.items)) throw new Error("Catálogo mundial no válido");
  const next = structuredClone(content);
  let group = next.categories.find(entry => entry.id === source.id);
  if (group && group.segmentId !== "micamino") throw new Error("Categoría de otro segmento");
  if (!group) {
    group = { ...structuredClone(source), items: [],
      order: Math.max(-1, ...next.categories.map(entry => Number(entry.order) || 0)) + 1 };
    next.categories.push(group);
  }
  let added = 0, updated = 0;
  for (const item of source.items) {
    if (item.segmentId !== "micamino" || !/^micamino-world-[a-z]+$/.test(item.id) ||
        !item.name || !item.description || !item.url?.startsWith("https://") ||
        (item.phone && !/^\+[1-9]\d{6,14}$/.test(item.phone))) throw new Error("Enlace mundial no válido");
    const index = group.items.findIndex(entry => entry.id === item.id);
    if (index < 0) { group.items.push(structuredClone(item)); added++; }
    else { group.items[index] = { ...group.items[index], ...structuredClone(item) }; updated++; }
  }
  return { content: next, added, updated };
}
