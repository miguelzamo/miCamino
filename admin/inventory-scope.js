const ids=value=>(Array.isArray(value)?value:value==null||value===''?[]:[value]).filter(item=>item!=null&&item!=='').map(String);
const unique=values=>[...new Set(values)];
const normalized=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

export function routeCategoryIds(route){
  const current=unique([
    ...ids(route?.categoryId),...ids(route?.categoryIds),...ids(route?.category_id),...ids(route?.category_ids),
    ...ids(route?.category?.id),...ids(route?.category?.ids)
  ]);
  return current.length?current:unique([...ids(route?.sourceCategoryId),...ids(route?.source_category_id)]);
}

export function recordRouteIds(record){
  return unique([
    ...ids(record?.caminoIds),...ids(record?.caminoId),...ids(record?.id_camino),...ids(record?.idCamino),
    ...ids(record?.routeIds),...ids(record?.routeId),...ids(record?.route_ids),...ids(record?.route_id),
    ...ids(record?.camino_ids),...ids(record?.camino_id),...ids(record?.pathIds),...ids(record?.pathId),
    ...ids(record?.parentRouteId),...ids(record?.parent_route_id),...ids(record?.route?.id),
    ...ids(record?.routes?.map?.(item=>item?.id)),...ids(record?.caminos?.map?.(item=>item?.id)),
    ...Object.keys(record?.routeData&&typeof record.routeData==='object'&&!Array.isArray(record.routeData)?record.routeData:{})
  ]);
}

export function buildRouteRelationIndex(rows,{recordKey,routeKey='route_id'}={}){
  if(!recordKey||!Array.isArray(rows))throw new Error('RELATION_INDEX_ARGUMENT_INVALID');
  const index=new Map();
  for(const row of rows){
    const recordId=String(row?.[recordKey]??''),routeId=String(row?.[routeKey]??'');
    if(!recordId||!routeId)throw new Error('RELATION_INDEX_ROW_INVALID');
    if(!index.has(recordId))index.set(recordId,new Set());
    if(index.get(recordId).has(routeId))throw new Error('RELATION_INDEX_DUPLICATE');
    index.get(recordId).add(routeId);
  }
  return index;
}

export function recordBelongsToRoute(record,route,relationIndex){
  if(!record||!route?.id)return false;
  const routeIds=new Set([String(route.id),...ids(route.legacyId)]);
  const related=relationIndex?.get(String(record.id));
  if(relationIndex)return related?[...related].some(id=>routeIds.has(id)):false;
  const linked=recordRouteIds(record);
  if(linked.length)return linked.some(id=>routeIds.has(id));
  const name=normalized(route.name);
  return Boolean(name)&&[
    record.parent,record.camino,record.caminoName,record.routeName,record.route_name,
    record.pathName,record.path_name,record.route?.name,record.camino?.name
  ].some(value=>normalized(value)===name);
}

export function routesForCategory(routes,categoryId){
  if(categoryId==='all')return routes;
  return routes.filter(route=>routeCategoryIds(route).includes(String(categoryId)));
}

export function recordInCategory(entity,record,routes,categoryId,relationIndex){
  if(categoryId==='all')return true;
  if(entity==='routes')return routeCategoryIds(record).includes(String(categoryId));
  return routesForCategory(routes,categoryId).some(route=>recordBelongsToRoute(record,route,relationIndex));
}
