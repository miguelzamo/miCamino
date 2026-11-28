const text=value=>value==null?'':String(value).trim();
const values=value=>Array.isArray(value)?value.map(text).filter(Boolean):text(value)?[text(value)]:[];
const refs=(item,...keys)=>[...new Set(keys.flatMap(key=>values(item?.[key])))];
const archived=item=>text(item?.status||item?.publicationStatus).toLocaleLowerCase('es')==='archivado';

const LEGACY_POPULATION_ALIASES=new Map([
  ['camino-madrid-021-coca','via-verde-valle-del-eresma-p-010-coca'],
  ['camino-madrid-035-cuenca-de-campos','via-verde-tierra-de-campos-p-001-cuenca-de-campos'],
  ['camino-madrid-012-segovia','via-verde-valle-del-eresma-p-001-segovia'],
  ['camino-madrid-015-los-huertos','via-verde-valle-del-eresma-p-004-los-huertos'],
  ['camino-madrid-036-villalon-de-campos','via-verde-tierra-de-campos-p-002-villalon-de-campos'],
  ['camino-madrid-020-nava-de-la-asuncion','via-verde-valle-del-eresma-p-009-nava-de-la-asuncion'],
  ['camino-madrid-013-zamarrimala','camino-madrid-013-zamarramala'],
]);
const LEGACY_POPULATION_ROUTE_ALIASES=new Map([['9',['e59591ec-1380-4c73-a656-f46f9f0667cc','camino-invierno']]]);

function sourceMap(documents){return new Map(documents.map(({documentId,data})=>[String(documentId),{...data,__id:String(documentId)}]));}
function numeric(value){if(value==null||value==='')return null;const parsed=Number(value);return Number.isFinite(parsed)?parsed:null;}
function key(...parts){return parts.map(value=>String(value??'')).join('\0');}
function canonicalAuditValue(value){if(Array.isArray(value))return value.map(canonicalAuditValue);if(value&&typeof value==='object'){if(typeof value.toMillis==='function'&&Number.isInteger(value.seconds)&&Number.isInteger(value.nanoseconds))return{$firestoreType:'timestamp',seconds:value.seconds,nanoseconds:value.nanoseconds};const result=Object.fromEntries(Object.keys(value).sort().map(name=>[name,canonicalAuditValue(value[name])]));const marker=String(result.$firestoreType??result.type??'').toLowerCase();if(Number.isInteger(result.seconds)&&Number.isInteger(result.nanoseconds)&&marker.includes('timestamp')){delete result.type;result.$firestoreType='timestamp'}return Object.fromEntries(Object.keys(result).sort().map(name=>[name,result[name]]))}return value??null}
function stableJson(value){return JSON.stringify(canonicalAuditValue(value));}

export function buildExpectedInventoryRelations({routes=[],populations=[],accommodations=[],serviceTypes=[]}={}){
  const routeById=sourceMap(routes.filter(({data})=>!archived(data)));
  const populationById=sourceMap(populations);
  const serviceById=sourceMap(serviceTypes);
  const expected={route_populations:new Map(),population_services:new Map(),accommodation_populations:new Map(),accommodation_routes:new Map(),accommodation_services:new Map()};
  const populationRoutes=new Map();

  for(const [populationId,item] of populationById){
    const routeData=item.routeData&&typeof item.routeData==='object'&&!Array.isArray(item.routeData)?item.routeData:{};
    const routeIds=[...new Set([...refs(item,'caminoIds','caminoId','id_camino','idCamino'),...Object.keys(routeData)])];
    for(let index=0;index<routeIds.length;index++){
      const sourceRouteId=routeIds[index];
      if(routeById.has(sourceRouteId)){
        const rd=routeData[sourceRouteId]&&typeof routeData[sourceRouteId]==='object'?routeData[sourceRouteId]:{};
        const rawOrder=rd.order??(Array.isArray(item.orders)?item.orders[index]:undefined)??item.order;
        const rawDistance=rd.kilometers??rd.distance??(Array.isArray(item.kilometers)?item.kilometers[index]:undefined);
        const sort=numeric(rawOrder),distance=numeric(rawDistance);
        expected.route_populations.set(key(sourceRouteId,populationId),{route_id:sourceRouteId,population_id:populationId,
          sort_order:sort==null?null:Math.max(0,Math.floor(sort)),distance_km:distance,
          stage_label:text(rd.stageLabel||rd.stageName)||null,route_data:rd});
        if(!populationRoutes.has(populationId))populationRoutes.set(populationId,new Set());
        populationRoutes.get(populationId).add(sourceRouteId);
      }else{
        const aliasTargets=LEGACY_POPULATION_ROUTE_ALIASES.get(sourceRouteId)||[];
        if(aliasTargets.length&&aliasTargets.every(id=>routeById.has(id))){
          const rd=routeData[sourceRouteId]&&typeof routeData[sourceRouteId]==='object'?routeData[sourceRouteId]:{};
          const rawOrder=rd.order??(Array.isArray(item.orders)?item.orders[index]:undefined)??item.order;
          const rawDistance=rd.kilometers??rd.distance??(Array.isArray(item.kilometers)?item.kilometers[index]:undefined);
          const sort=numeric(rawOrder),distance=numeric(rawDistance);
          for(const target of aliasTargets){
            expected.route_populations.set(key(target,populationId),{route_id:target,population_id:populationId,
              sort_order:sort==null?null:Math.max(0,Math.floor(sort)),distance_km:distance,
              stage_label:text(rd.stageLabel||rd.stageName)||null,route_data:rd});
            if(!populationRoutes.has(populationId))populationRoutes.set(populationId,new Set());
            populationRoutes.get(populationId).add(target);
          }
        }
      }
    }
    for(const serviceId of refs(item,'serviceTypeIds'))if(serviceById.has(serviceId))
      expected.population_services.set(key(populationId,serviceId),{population_id:populationId,service_type_id:serviceId});
  }

  for(const {documentId,data:item} of accommodations){
    const accommodationId=String(documentId);
    const populationIds=refs(item,'poblacionIds','poblacionId','populationIds','populationId','id_pob');
    const directRoutes=refs(item,'caminoIds','caminoId','id_camino','idCamino');
    const relatedRoutes=new Set(directRoutes.filter(id=>routeById.has(id)));
    for(const populationId of populationIds){
      let resolvedPopulationId=populationId;
      if(!populationById.has(resolvedPopulationId)){
        const alias=LEGACY_POPULATION_ALIASES.get(populationId),candidate=alias?populationById.get(alias):null;
        const candidateRoutes=candidate?refs(candidate,'caminoIds','caminoId','id_camino','idCamino'):[];
        if(candidate&&directRoutes.some(routeId=>candidateRoutes.includes(routeId)))resolvedPopulationId=alias;
      }
      if(!populationById.has(resolvedPopulationId))continue;
      const primary=populationId===text(item.poblacionId)||resolvedPopulationId===text(item.poblacionId);
      expected.accommodation_populations.set(key(accommodationId,resolvedPopulationId),{
        accommodation_id:accommodationId,population_id:resolvedPopulationId,is_primary:primary});
      for(const routeId of populationRoutes.get(resolvedPopulationId)||[])relatedRoutes.add(routeId);
    }
    for(const routeId of relatedRoutes)expected.accommodation_routes.set(key(accommodationId,routeId),{accommodation_id:accommodationId,route_id:routeId});
    for(const serviceId of refs(item,'serviceTypeIds'))if(serviceById.has(serviceId))
      expected.accommodation_services.set(key(accommodationId,serviceId),{accommodation_id:accommodationId,service_type_id:serviceId,availability:null});
  }
  return expected;
}

const relationDefinitions={
  route_populations:{key:row=>key(row.route_id,row.population_id),fields:['sort_order','distance_km','stage_label','route_data']},
  population_services:{key:row=>key(row.population_id,row.service_type_id),fields:[]},
  accommodation_populations:{key:row=>key(row.accommodation_id,row.population_id),fields:['is_primary']},
  accommodation_routes:{key:row=>key(row.accommodation_id,row.route_id),fields:[]},
  accommodation_services:{key:row=>key(row.accommodation_id,row.service_type_id),fields:['availability']},
};

export function compareInventoryRelations(expected,actualByEntity){
  return Object.entries(relationDefinitions).map(([entity,definition])=>{
    const expectedRows=expected[entity]||new Map(),actualRows=actualByEntity[entity]||[];
    const actualByKey=new Map(),duplicates=[];
    for(const row of actualRows){const rowKey=definition.key(row);if(actualByKey.has(rowKey))duplicates.push(row);else actualByKey.set(rowKey,row)}
    const missing=[...expectedRows].filter(([rowKey])=>!actualByKey.has(rowKey)).map(([,row])=>row);
    const extra=[...actualByKey].filter(([rowKey])=>!expectedRows.has(rowKey)).map(([,row])=>row);
    const differences=[];
    for(const [rowKey,source] of expectedRows){
      const imported=actualByKey.get(rowKey);if(!imported)continue;
      const fields=definition.fields.filter(field=>stableJson(source[field])!==stableJson(imported[field]));
      if(fields.length)differences.push({key:rowKey.split('\0').join(' / '),fields,expected:source,actual:imported});
    }
    return{entity,expected:expectedRows.size,actual:actualRows.length,coinciden:expectedRows.size===actualRows.length&&missing.length===0&&extra.length===0&&duplicates.length===0&&differences.length===0,
      missing,extra,duplicates:duplicates.length,differences};
  });
}

export function diffEditorialDocumentPayload(source,imported,{limit=30}={}){
  const differences=[];
  const isTimestamp=value=>value&&typeof value==='object'&&Number.isInteger(value.seconds)&&Number.isInteger(value.nanoseconds)
    &&(typeof value.toMillis==='function'||String(value.$firestoreType??value.type??'').toLowerCase().includes('timestamp'));
  const visit=(left,right,path)=>{
    if(differences.length>=limit||stableJson(left)===stableJson(right))return;
    if(isTimestamp(left)&&isTimestamp(right)&&left.seconds===right.seconds&&left.nanoseconds===right.nanoseconds)return;
    if(Array.isArray(left)&&Array.isArray(right)){
      if(left.length!==right.length)differences.push(`${path}.length`);
      for(let index=0;index<Math.min(left.length,right.length)&&differences.length<limit;index++)visit(left[index],right[index],`${path}[${index}]`);
      return;
    }
    if(left&&right&&typeof left==='object'&&typeof right==='object'&&!Array.isArray(left)&&!Array.isArray(right)){
      const keys=[...new Set([...Object.keys(left),...Object.keys(right)])].sort();
      for(const name of keys){if(differences.length>=limit)break;if(!Object.hasOwn(left,name)||!Object.hasOwn(right,name))differences.push(`${path}.${name}`);else visit(left[name],right[name],`${path}.${name}`)}
      return;
    }
    differences.push(path);
  };
  visit(source,imported,'$');
  return differences;
}
export function compareEditorialDocumentPayload(source,imported){return diffEditorialDocumentPayload(source,imported,{limit:1}).length===0;}
