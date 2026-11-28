const values=value=>Array.isArray(value)?value:value==null||value===''?[]:[value];
const normalized=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const keys=value=>[value?.id,value?.source_document_id,value?.sourceDocumentId,value?.legacyTid,value?.tid].filter(item=>item!=null&&item!=='').map(String);
export function stageMatchesSearch(stage,query){
  const needle=normalized(query);
  if(!needle)return true;
  const fields=[stage?.id,stage?.name,stage?.origin,stage?.destination,...(Array.isArray(stage?._stagePopulationNames)?stage._stagePopulationNames:[])];
  return fields.some(value=>normalized(value).includes(needle));
}
export function compareStageOrder(a,b){
  const order=row=>{const value=row?.sort_order??row?.order;return value===null||value===undefined||String(value).trim()===''||!Number.isFinite(Number(value))?Infinity:Number(value)};
  return order(a)-order(b)||String(a?.name||'').localeCompare(String(b?.name||''),'es',{numeric:true})||String(a?.id||'').localeCompare(String(b?.id||''),'es');
}
const point=value=>{
  const rawLatitude=value?.latitude??value?.lat,rawLongitude=value?.longitude??value?.lng;
  if(rawLatitude==null||rawLongitude==null||String(rawLatitude).trim()===''||String(rawLongitude).trim()==='')return null;
  const latitude=Number(rawLatitude),longitude=Number(rawLongitude);
  return Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180?[latitude,longitude]:null;
};

// Route-scoped candidates are not proof of stage membership. Source IDs win;
// names/endpoints are only provisional map hints when no IDs exist.
export function stagePopulationModel(stage,routePopulations){
  const populations=Array.isArray(routePopulations)?routePopulations:[];
  const ids=[...new Set(values(stage?.stagePopulationIds??stage?.stage_population_ids??stage?.populationIds??stage?.population_ids).filter(Boolean).map(String))];
  const editorial=stage?.populationLinkSource==='editorial_overlay';
  const names=values(stage?.stagePopulationNames??stage?.stage_population_names).map(normalized).filter(Boolean);
  const byId=new Map(populations.flatMap(population=>keys(population).map(key=>[key,population])));
  const uniqueName=name=>{
    const matches=populations.filter(population=>normalized(population.name)===name);
    return matches.length===1?matches[0]:null;
  };
  const selected=[],seen=new Set(),add=population=>{
    if(!population)return;
    const key=String(population.id??population.source_document_id??population.name??'');
    if(!key||seen.has(key))return;
    seen.add(key);selected.push(population);
  };
  for(const id of ids)add(byId.get(id));
  const verifiedPopulations=[...selected];
  if(!ids.length&&!editorial){
    for(const name of names)add(uniqueName(name));
  }
  if(!ids.length&&!selected.length&&!editorial){
    for(const name of [stage?.origin,stage?.destination].map(normalized).filter(Boolean))add(uniqueName(name));
  }
  return {
    populations:selected,
    points:selected.map(population=>({population,coordinates:point(population)})).filter(item=>item.coordinates),
    verifiedPopulations,
    verifiedPoints:verifiedPopulations.map(population=>({population,coordinates:point(population)})).filter(item=>item.coordinates),
    unresolvedIds:ids.filter(id=>!byId.has(id)),
    source:editorial?'editorial_overlay':ids.length?'ids':names.length?'names':'endpoints'
  };
}
