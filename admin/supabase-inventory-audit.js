const text=value=>value==null?'':String(value).trim();
const textOrNull=value=>text(value)||null;
const canonicalName=value=>typeof value==='string'?value.trim():value&&typeof value==='object'?text(value.es||value.en||Object.values(value)[0]):'';
const numberOrNull=value=>value==null||value===''?null:Number.isFinite(Number(value))?Number(value):null;
const coordinate=(value,min,max)=>{const parsed=numberOrNull(value);return parsed==null||parsed<min||parsed>max?null:parsed};
const status=item=>text(item.status||item.publicationStatus)||'unknown';
const normal=value=>value===undefined||value===null?null:Array.isArray(value)?value.map(normal):typeof value==='string'?value.trim()||null:value;
const LEGACY_TRACK_ROUTE_ALIASES=new Map([['3','5']]);

export const INVENTORY_AUDIT_CONFIG={
  categories:{collection:'categorias',project:(item,id)=>({id,name:canonicalName(item.name)||null,description:typeof item.description==='string'?item.description:null,icon:textOrNull(item.icon),image_url:textOrNull(item.imageUrl),status:text(item.status||item.publicationStatus)||null,sort_order:numberOrNull(item.order)})},
  routes:{collection:'caminos',project:(item,id)=>({id,source_category_id:text(item.categoryId||item.categoryID)||null,name:canonicalName(item.name),origin:textOrNull(item.origin),destination:textOrNull(item.destination),description:typeof item.description==='string'?item.description:null,official_description:textOrNull(item.officialDescription),distance_km:numberOrNull(item.distance),difficulty:textOrNull(item.difficulty),status:status(item),route_track_url:textOrNull(item.routeGpxDownloadUrl||item.routeGpxPublicAsset||item.routeGpxUrl||item.routeGpxAsset)})},
  itineraries:{collection:'itinerarios',project:(item,id)=>({id,route_id:text(item.caminoId||item.routeId||item.id_camino||item.idCamino),name:canonicalName(item.name),status:status(item),sort_order:numberOrNull(item.order)})},
  stages:{collection:'etapas',project:(item,id)=>({id,route_id:text(item.caminoId||item.routeId||item.id_camino||item.idCamino),itinerary_id:text(item.itinerarioId||item.itineraryId)||null,name:canonicalName(item.name),origin:textOrNull(item.origin),destination:textOrNull(item.destination),distance_km:numberOrNull(item.distance),sort_order:Math.max(0,Math.floor(numberOrNull(item.order)||0)),status:status(item)})},
  populations:{collection:'poblaciones',project:(item)=>({name:canonicalName(item.name),country:textOrNull(item.country),region:textOrNull(item.region),province:textOrNull(item.province),population_type:textOrNull(item.type),latitude:coordinate(item.latitude??item.lat,-90,90),longitude:coordinate(item.longitude??item.lng??item.lon,-180,180),description:typeof item.description==='string'?item.description:null,status:status(item)})},
  service_types:{collection:'servicios',project:(item,id)=>({id,key:text(item.key||id),name:canonicalName(item.name),group_name:textOrNull(item.group),scope:textOrNull(item.scope),icon:textOrNull(item.icon),aliases:Array.isArray(item.aliases)?item.aliases.map(text).filter(Boolean):text(item.aliases)?[text(item.aliases)]:[],active:item.active!==false,sort_order:numberOrNull(item.order)})},
  accommodations:{collection:'alojamientos',project:(item,id)=>({id,name:canonicalName(item.name),accommodation_type:text(item.type||item.accommodationType)||'unknown',status:status(item),active:typeof item.active==='boolean'?item.active:null,featured:typeof item.featured==='boolean'?item.featured:null,address:textOrNull(item.address),description:typeof item.description==='string'?item.description:null,latitude:coordinate(item.latitude??item.lat,-90,90),longitude:coordinate(item.longitude??item.lng??item.lon,-180,180),phone:text(item.phone||item.mobile)||null,email:textOrNull(item.email),website:textOrNull(item.website),booking_url:textOrNull(item.bookingUrl),price_text:item.price==null?null:String(item.price),capacity:numberOrNull(item.capacity)})},
  tracks:{collection:'trazas',project:(item,id)=>({id,name:canonicalName(item.name)||null,format:textOrNull(item.format),status:status(item),route_id:text(item.caminoId||item.routeId||item.route_id)||null,point_count:numberOrNull(item.pointCount??item.point_count??item.points?.length)})},
};

export function compareInventorySample(entity,documentId,source,imported){
  const config=INVENTORY_AUDIT_CONFIG[entity];
  if(!config)throw new Error('INVENTORY_AUDIT_ENTITY_UNSUPPORTED');
  const expected=config.project(source,documentId),differences=[],qualityIssues=[];
  let remappedId=null;
  for(const [field,value] of Object.entries(expected)){
    const expectedValue=normal(value),actualValue=normal(imported[field]);
    const coordinateMatch=['latitude','longitude'].includes(field)&&Number.isFinite(expectedValue)&&Number.isFinite(actualValue)&&Math.abs(expectedValue-actualValue)<=1e-8;
    const intentionalTrackRouteAlias=entity==='tracks'&&field==='route_id'
      &&String(imported.source_route_id??'')===String(expectedValue??'')
      &&LEGACY_TRACK_ROUTE_ALIASES.get(String(expectedValue??''))===String(actualValue??'');
    if(intentionalTrackRouteAlias)remappedId={source:String(expectedValue),target:String(actualValue)};
    if(!coordinateMatch&&!intentionalTrackRouteAlias&&JSON.stringify(expectedValue)!==JSON.stringify(actualValue))differences.push({field,expected:expectedValue,actual:actualValue});
    if(['name','origin','destination','description','official_description'].includes(field)){
      for(const [side,candidate] of [['Firebase',expectedValue],['Supabase',actualValue]]){
        if(typeof candidate==='string'&&/^txt_[a-z0-9_]+$/i.test(candidate))
          qualityIssues.push({field,value:candidate,side,kind:'unresolved_localization_key'});
      }
    }
  }
  if(entity==='populations'&&imported.id!==documentId)return{differences,remappedId:{source:documentId,target:imported.id},qualityIssues};
  return{differences,remappedId,qualityIssues};
}

export function isArchivedInventorySource(item){return text(item?.status||item?.publicationStatus).toLocaleLowerCase('es')==='archivado'}

function trackPointCoordinates(point){
  if(!point||typeof point!=='object')return null;
  const latitude=numberOrNull(point.latitude??point.lat),longitude=numberOrNull(point.longitude??point.lng??point.lon);
  return latitude!=null&&longitude!=null&&latitude>=-90&&latitude<=90&&longitude>=-180&&longitude<=180?[latitude,longitude]:null;
}

export function compareInventoryTrackGeometry(sourceTrack,inventoryTrack,inventoryPoints,{tolerance=1e-8}={}){
  const sourcePoints=Array.isArray(sourceTrack?.points)?sourceTrack.points:[],rows=Array.isArray(inventoryPoints)?inventoryPoints:[];
  const orderedRows=[...rows].sort((left,right)=>Number(left.sequence)-Number(right.sequence));
  const declaredSource=numberOrNull(sourceTrack?.pointCount??sourceTrack?.point_count??sourcePoints.length);
  const declaredInventory=numberOrNull(inventoryTrack?.point_count);
  const issues=[];
  if(!Array.isArray(sourceTrack?.points))issues.push({kind:'source-points-missing',detail:'Firebase no contiene points como array'});
  if(declaredSource!==sourcePoints.length)issues.push({kind:'source-point-count',expected:declaredSource,actual:sourcePoints.length});
  if(declaredInventory!==rows.length)issues.push({kind:'supabase-point-count',expected:declaredInventory,actual:rows.length});
  if(sourcePoints.length!==rows.length)issues.push({kind:'point-count',expected:sourcePoints.length,actual:rows.length});
  let compared=0,coordinateDifferences=0,invalidSource=0,invalidSupabase=0;
  const samples=[];
  const total=Math.min(sourcePoints.length,orderedRows.length);
  for(let index=0;index<total;index++){
    const expected=trackPointCoordinates(sourcePoints[index]),actual=trackPointCoordinates(orderedRows[index]);
    if(!expected){invalidSource++;continue}
    if(!actual){invalidSupabase++;continue}
    compared++;
    if(Math.abs(expected[0]-actual[0])>tolerance||Math.abs(expected[1]-actual[1])>tolerance){
      coordinateDifferences++;
      if(samples.length<10)samples.push({sequence:orderedRows[index].sequence??index,expected,actual});
    }
  }
  if(invalidSource)issues.push({kind:'invalid-source-points',count:invalidSource});
  if(invalidSupabase)issues.push({kind:'invalid-supabase-points',count:invalidSupabase});
  if(coordinateDifferences)issues.push({kind:'coordinate-differences',count:coordinateDifferences,samples});
  return{sourcePointCount:sourcePoints.length,declaredSourcePointCount:declaredSource,supabasePointCount:rows.length,declaredSupabasePointCount:declaredInventory,compared,coordinateDifferences,invalidSource,invalidSupabase,issues};
}
