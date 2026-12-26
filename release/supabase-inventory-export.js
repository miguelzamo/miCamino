export const SUPABASE_EXPORT_ENTITIES = Object.freeze([
  {countKey:'categories',entity:'categories'},
  {countKey:'routes',entity:'routes'},
  {countKey:'itineraries',entity:'itineraries'},
  {countKey:'stages',entity:'stages'},
  {countKey:'populations',entity:'populations'},
  {countKey:'routePopulations',entity:'route_populations'},
  {countKey:'serviceTypes',entity:'service_types'},
  {countKey:'accommodations',entity:'accommodations'},
  {countKey:'accommodationPopulations',entity:'accommodation_populations'},
  {countKey:'accommodationRoutes',entity:'accommodation_routes'},
  {countKey:'populationServices',entity:'population_services'},
  {countKey:'accommodationServices',entity:'accommodation_services'},
  {countKey:'tracks',entity:'tracks'},
  {countKey:'trackPoints',entity:'track_points'},
  {countKey:'unresolvedReferences',entity:'unresolved_references'},
  {countKey:'conversionIssues',entity:'conversion_issues'},
  {countKey:'editorialDocuments',entity:'editorial_documents'},
]);

export function validateInventoryRelationIntegrity(entities){
  const ids={};
  for(const name of ['categories','routes','itineraries','stages','populations','service_types','accommodations','tracks']){
    const items=entities[name];
    if(!Array.isArray(items))throw new Error(`SUPABASE_EXPORT_ENTITY_MISSING:${name}`);
    const seen=new Set();
    for(const item of items){
      const id=String(item?.id??'').trim();
      if(!id)throw new Error(`SUPABASE_EXPORT_ID_MISSING:${name}`);
      if(seen.has(id))throw new Error(`SUPABASE_EXPORT_DUPLICATE_ID:${name}:${id}`);
      seen.add(id);
    }
    ids[name]=seen;
  }
  const requireRef=(item,entity,field,target)=>{
    const value=String(item?.[field]??'').trim();
    if(!value||!ids[target].has(value))throw new Error(`SUPABASE_EXPORT_ORPHAN:${entity}:${field}:${value}`);
    return value;
  };
  const relation=(entity,fields,targets)=>{
    if(!Array.isArray(entities[entity]))throw new Error(`SUPABASE_EXPORT_ENTITY_MISSING:${entity}`);
    const seen=new Set();
    for(const item of entities[entity]){
      const key=fields.map((field,index)=>requireRef(item,entity,field,targets[index])).join('\0');
      if(seen.has(key))throw new Error(`SUPABASE_EXPORT_DUPLICATE_RELATION:${entity}`);
      seen.add(key);
    }
  };
  for(const item of entities.routes)requireRef(item,'routes','category_id','categories');
  for(const entity of ['itineraries','stages','tracks'])
    for(const item of entities[entity])requireRef(item,entity,'route_id','routes');
  relation('route_populations',['route_id','population_id'],['routes','populations']);
  relation('accommodation_populations',['accommodation_id','population_id'],['accommodations','populations']);
  relation('accommodation_routes',['accommodation_id','route_id'],['accommodations','routes']);
  relation('population_services',['population_id','service_type_id'],['populations','service_types']);
  relation('accommodation_services',['accommodation_id','service_type_id'],['accommodations','service_types']);
  if(!Array.isArray(entities.track_points))throw new Error('SUPABASE_EXPORT_ENTITY_MISSING:track_points');
  const pointKeys=new Set();
  for(const item of entities.track_points){
    const trackId=requireRef(item,'track_points','track_id','tracks');
    const sequence=item?.sequence;
    if(!Number.isInteger(sequence)||sequence<0)throw new Error(`SUPABASE_EXPORT_TRACK_SEQUENCE_INVALID:${trackId}`);
    const key=`${trackId}\0${sequence}`;
    if(pointKeys.has(key))throw new Error(`SUPABASE_EXPORT_DUPLICATE_TRACK_POINT:${trackId}:${sequence}`);
    pointKeys.add(key);
  }
  return true;
}

export async function collectSupabaseInventorySnapshot({snapshotId,expectedCounts,fetchPage,fetchEditorialPage,fetchLegalContent,fetchTravelerContent,fetchFaqContent,publishedOnly=false,pageSize=1000,editorialPageSize=10,onProgress=()=>{}}={}){
  if(!/^[0-9a-f-]{36}$/i.test(String(snapshotId||''))||!expectedCounts||typeof expectedCounts!=='object'||typeof fetchPage!=='function'||typeof fetchEditorialPage!=='function'||typeof fetchLegalContent!=='function'||typeof fetchTravelerContent!=='function'||typeof fetchFaqContent!=='function'||!Number.isInteger(pageSize)||pageSize<1||pageSize>1000||!Number.isInteger(editorialPageSize)||editorialPageSize<1||editorialPageSize>10)throw new Error('SUPABASE_EXPORT_ARGUMENT_INVALID');
  const legalBefore=await fetchLegalContent({snapshotId});
  validateLegalExport(legalBefore,snapshotId);
  const faqBefore=await fetchFaqContent({snapshotId});
  validateFaqExport(faqBefore,snapshotId);
  const travelerBefore={links:await fetchTravelerContent({snapshotId,type:'links'}),phones:await fetchTravelerContent({snapshotId,type:'phones'}),recommendations:await fetchTravelerContent({snapshotId,type:'recommendations'})};
  for(const [type,value] of Object.entries(travelerBefore))validateTravelerExport(value,snapshotId,type);
  const entities={};
  let overlayFingerprint=null;
  for(const {countKey,entity} of SUPABASE_EXPORT_ENTITIES){
    const expectedTotal=expectedCounts[countKey];
    if(!Number.isInteger(expectedTotal)||expectedTotal<0)throw new Error(`SUPABASE_EXPORT_COUNT_INVALID:${entity}`);
    const rows=[];
    let page=1,total=null;
    do{
      const response=await fetchPage({snapshotId,entity,page,pageSize});
      const data=response?.page;
      if(!data||data.snapshotId!==snapshotId||data.entity!==entity||data.page!==page||data.pageSize!==pageSize||!Number.isInteger(data.total)||!Array.isArray(data.items)||typeof data.overlayFingerprint!=='string'||data.overlayFingerprint.length!==32)throw new Error(`SUPABASE_EXPORT_PAGE_INVALID:${entity}:${page}`);
      if(total===null){
        total=data.total;
        if(total!==expectedTotal)throw new Error(`SUPABASE_EXPORT_COUNT_MISMATCH:${entity}:${total}:${expectedTotal}`);
        if(overlayFingerprint===null)overlayFingerprint=data.overlayFingerprint;
        else if(overlayFingerprint!==data.overlayFingerprint)throw new Error('SUPABASE_EXPORT_OVERLAY_CHANGED');
      }else if(total!==data.total||overlayFingerprint!==data.overlayFingerprint){
        throw new Error('SUPABASE_EXPORT_SNAPSHOT_CHANGED');
      }
      if(data.items.length>pageSize||data.items.length===0&&rows.length<total)throw new Error(`SUPABASE_EXPORT_PAGE_GAP:${entity}:${page}`);
      rows.push(...data.items);
      if(rows.length>total)throw new Error(`SUPABASE_EXPORT_OVERLAP:${entity}`);
      onProgress({entity,page,loaded:rows.length,total});
      page++;
      if(page>10000)throw new Error('SUPABASE_EXPORT_PAGE_LIMIT');
    }while(rows.length<total);
    if(rows.length!==expectedTotal)throw new Error(`SUPABASE_EXPORT_COUNT_MISMATCH:${entity}:${rows.length}:${expectedTotal}`);
    entities[entity]=rows;
  }
  validateInventoryRelationIntegrity(entities);
  const editorialPayloadCount=expectedCounts.editorialDocuments;
  if(!Number.isInteger(editorialPayloadCount)||editorialPayloadCount<0)throw new Error('SUPABASE_EXPORT_COUNT_INVALID:editorial_payloads');
  const editorialPayloads=[];
  let editorialPage=1,editorialTotal=null;
  do{
    const response=await fetchEditorialPage({snapshotId,page:editorialPage,pageSize:editorialPageSize});
    const data=response?.page;
    if(!data||data.snapshotId!==snapshotId||data.page!==editorialPage||data.pageSize!==editorialPageSize||!Number.isInteger(data.total)||!Array.isArray(data.items))throw new Error(`SUPABASE_EXPORT_EDITORIAL_PAGE_INVALID:${editorialPage}`);
    if(editorialTotal===null){editorialTotal=data.total;if(editorialTotal!==editorialPayloadCount)throw new Error(`SUPABASE_EXPORT_COUNT_MISMATCH:editorial_payloads:${editorialTotal}:${editorialPayloadCount}`)}
    else if(data.total!==editorialTotal)throw new Error('SUPABASE_EXPORT_EDITORIAL_SNAPSHOT_CHANGED');
    if(data.items.length>editorialPageSize||data.items.length===0&&editorialPayloads.length<editorialTotal)throw new Error(`SUPABASE_EXPORT_EDITORIAL_PAGE_GAP:${editorialPage}`);
    for(const item of data.items){
      if(typeof item?.source_document_path!=='string'||!item.source_document_path||!item.payload||typeof item.payload!=='object'||Array.isArray(item.payload)||!/^([a-f0-9]{64})$/i.test(String(item.payload_sha256||'')))throw new Error(`SUPABASE_EXPORT_EDITORIAL_RECORD_INVALID:${editorialPage}`);
      editorialPayloads.push(item);
    }
    if(editorialPayloads.length>editorialTotal)throw new Error('SUPABASE_EXPORT_EDITORIAL_OVERLAP');
    onProgress({entity:'editorial_payloads',page:editorialPage,loaded:editorialPayloads.length,total:editorialTotal});
    editorialPage++;
    if(editorialPage>10000)throw new Error('SUPABASE_EXPORT_PAGE_LIMIT');
  }while(editorialTotal===null||editorialPayloads.length<editorialTotal);
  if(editorialPayloads.length!==editorialPayloadCount)throw new Error(`SUPABASE_EXPORT_COUNT_MISMATCH:editorial_payloads:${editorialPayloads.length}:${editorialPayloadCount}`);
  const editorialPaths=editorialPayloads.map(item=>item.source_document_path);
  if(new Set(editorialPaths).size!==editorialPaths.length)throw new Error('SUPABASE_EXPORT_EDITORIAL_DUPLICATE_PATH');
  const legalIndex=editorialPayloads.findIndex(item=>item.source_document_path==='legalContent/public');
  if(legalIndex<0)throw new Error('SUPABASE_EXPORT_LEGAL_DOCUMENT_MISSING');
  const faqIndex=editorialPayloads.findIndex(item=>item.source_document_path==='helpContent/public');
  if(faqIndex<0)throw new Error('SUPABASE_EXPORT_FAQ_DOCUMENT_MISSING');
  const travelerPaths={links:['travelerLinks/admin','linkContent/public'],phones:['travelerPhones/admin','phoneContent/public'],recommendations:['travelerRecommendations/admin','recommendationContent/public']};
  for(const [type,[adminPath,publicPath]] of Object.entries(travelerPaths)){
    const adminIndex=editorialPayloads.findIndex(item=>item.source_document_path===adminPath);
    let publicIndex=editorialPayloads.findIndex(item=>item.source_document_path===publicPath);
    if(adminIndex<0||(publicIndex<0&&type!=='recommendations'))throw new Error(`SUPABASE_EXPORT_TRAVELER_DOCUMENT_MISSING:${type}`);
    const before=travelerBefore[type],adminContent=before.content;
    if(publicIndex<0){
      const emptyPublic={schemaVersion:1,type:'recommendations',defaultLanguage:adminContent.defaultLanguage||'es',
        supportedLanguages:Array.isArray(adminContent.supportedLanguages)?adminContent.supportedLanguages:['es'],
        segmentId:adminContent.segmentId||'micamino',segmentName:adminContent.segmentName||'miCamino',
        categories:[],publicationStatus:'published'};
      const bytes=new TextEncoder().encode(canonicalJson(emptyPublic));
      editorialPayloads.push({source_document_path:publicPath,top_level_collection:'recommendationContent',
        document_id:'public',payload:emptyPublic,payload_sha256:await sha256Hex(bytes),payload_bytes:bytes.byteLength});
      publicIndex=editorialPayloads.length-1;
    }
    const publicContent=projectTravelerPublicContent(type,adminContent,editorialPayloads[publicIndex].payload);
    const adminCanonical=canonicalJson(adminContent),publicCanonical=canonicalJson(publicContent);
    const adminBytes=new TextEncoder().encode(adminCanonical),publicBytes=new TextEncoder().encode(publicCanonical);
    editorialPayloads[adminIndex]={...editorialPayloads[adminIndex],payload:adminContent,payload_sha256:await sha256Hex(adminBytes),payload_bytes:adminBytes.byteLength};
    editorialPayloads[publicIndex]={...editorialPayloads[publicIndex],payload:publicContent,payload_sha256:await sha256Hex(publicBytes),payload_bytes:publicBytes.byteLength};
  }
  const legalAfter=await fetchLegalContent({snapshotId});
  validateLegalExport(legalAfter,snapshotId);
  const legalBeforeCanonical=canonicalJson(legalBefore.content),legalAfterCanonical=canonicalJson(legalAfter.content);
  if(legalBefore.version!==legalAfter.version||legalBeforeCanonical!==legalAfterCanonical)throw new Error('SUPABASE_EXPORT_LEGAL_OVERLAY_CHANGED');
  const isPublicContent=content=>content.publicationStatus==='published'&&content.hasUnpublishedChanges!==true;
  if(!publishedOnly||isPublicContent(legalAfter.content)){
    const legalBytes=new TextEncoder().encode(legalAfterCanonical);
    editorialPayloads[legalIndex]={...editorialPayloads[legalIndex],payload:legalAfter.content,
      payload_sha256:await sha256Hex(legalBytes),payload_bytes:legalBytes.byteLength};
  }
  const faqAfter=await fetchFaqContent({snapshotId});
  validateFaqExport(faqAfter,snapshotId);
  if(faqAfter.version!==faqBefore.version||canonicalJson(faqAfter.content)!==canonicalJson(faqBefore.content))throw new Error('SUPABASE_EXPORT_FAQ_OVERLAY_CHANGED');
  if(!publishedOnly||isPublicContent(faqAfter.content)){
    const faqPublic={...faqAfter.content,publicationStatus:'published',hasUnpublishedChanges:false};
    const faqCanonical=canonicalJson(faqPublic),faqBytes=new TextEncoder().encode(faqCanonical);
    editorialPayloads[faqIndex]={...editorialPayloads[faqIndex],payload:faqPublic,
      payload_sha256:await sha256Hex(faqBytes),payload_bytes:faqBytes.byteLength};
  }
  const travelerAfter={links:await fetchTravelerContent({snapshotId,type:'links'}),phones:await fetchTravelerContent({snapshotId,type:'phones'}),recommendations:await fetchTravelerContent({snapshotId,type:'recommendations'})};
  for(const [type,value] of Object.entries(travelerAfter)){
    validateTravelerExport(value,snapshotId,type);
    if(value.version!==travelerBefore[type].version||canonicalJson(value.content)!==canonicalJson(travelerBefore[type].content))throw new Error(`SUPABASE_EXPORT_TRAVELER_OVERLAY_CHANGED:${type}`);
  }
  return{
    format:'micamino-supabase-inventory-snapshot-v2',
    source:'supabase-verified-inventory',
    releaseReady:false,
    omissions:['binary_media'],
    snapshotId,
    generatedAt:new Date().toISOString(),
    overlayFingerprint,
    entityCounts:Object.fromEntries(SUPABASE_EXPORT_ENTITIES.map(({countKey,entity})=>[entity,entities[entity].length])),
    entities,
    editorialPayloadCount:editorialPayloads.length,
    editorialPayloads,
    legalContentVersion:legalAfter.version,
    faqContentVersion:faqAfter.version,
    travelerContentVersions:Object.fromEntries(Object.entries(travelerAfter).map(([type,value])=>[type,value.version])),
  };
}

function validateFaqExport(value,snapshotId){
  if(!value||value.snapshotId!==snapshotId||value.contentType!=='faq'||!Number.isInteger(value.version)||value.version<0
      ||!value.content||typeof value.content!=='object'||Array.isArray(value.content)||!Array.isArray(value.content.categories))
    throw new Error('SUPABASE_EXPORT_FAQ_CONTENT_INVALID');
}

function validateLegalExport(value,snapshotId){
  if(!value||value.snapshotId!==snapshotId||!Number.isInteger(value.version)||value.version<0
      ||!value.content||typeof value.content!=='object'||Array.isArray(value.content)||!Array.isArray(value.content.documents))
    throw new Error('SUPABASE_EXPORT_LEGAL_CONTENT_INVALID');
}

function validateTravelerExport(value,snapshotId,type){
  if(!value||value.snapshotId!==snapshotId||value.contentType!==type||!Number.isInteger(value.version)||value.version<0
      ||!value.content||typeof value.content!=='object'||Array.isArray(value.content)||!Array.isArray(value.content.categories))throw new Error(`SUPABASE_EXPORT_TRAVELER_CONTENT_INVALID:${type}`);
}

function projectTravelerPublicContent(type,adminContent,existingPublic){
  if(!Array.isArray(adminContent.categories))throw new Error(`SUPABASE_EXPORT_TRAVELER_CONTENT_INVALID:${type}`);
  const publicRoot={...existingPublic,
    defaultLanguage:adminContent.defaultLanguage||existingPublic.defaultLanguage||'es',
    schemaVersion:adminContent.schemaVersion||existingPublic.schemaVersion||1,
    segmentId:adminContent.segmentId||existingPublic.segmentId||'',
    segmentName:adminContent.segmentName||existingPublic.segmentName||'',
    supportedLanguages:Array.isArray(adminContent.supportedLanguages)?adminContent.supportedLanguages:existingPublic.supportedLanguages||[],
    publicationStatus:'published'};
  const existingRecords=type==='links'?(Array.isArray(existingPublic.links)?existingPublic.links:[]):type==='phones'?
    (Array.isArray(existingPublic.groups)?existingPublic.groups:[]):(Array.isArray(existingPublic.categories)?existingPublic.categories:[]);
  const existingById=new Map(existingRecords.map(record=>[String(record.id),record]));
  const publishedCategories=adminContent.categories.filter(isPublished);

  if(type==='links'){
    publicRoot.links=publishedCategories.flatMap(category=>(Array.isArray(category.items)?category.items:[])
      .filter(isPublished).map(item=>{
        const previous=existingById.get(String(item.id))||{};
        const translations=mergeLinkTranslations(item,previous);
        const media={...(previous.media&&typeof previous.media==='object'?previous.media:{})};
        if(item.imageUrl)media.thumbnailUrl=item.imageUrl;
        else if(!media.thumbnailUrl&&previous.thumbnailUrl)media.thumbnailUrl=previous.thumbnailUrl;
        const output={...previous,
          id:String(item.id),order:Number.isFinite(item.order)?item.order:0,
          status:'published',url:item.url||'',media,translations};
        if(category.id==='micamino-world'){output.editorialCategoryId=String(category.id);output.editorialCategoryName=category.name||'El Camino en el mundo';}
        const phoneNumber=item.phone||item.phoneNumber||previous.phoneNumber;
        if(phoneNumber)output.phoneNumber=phoneNumber;
        else delete output.phoneNumber;
        const segmentId=item.segmentId||category.segmentId||adminContent.segmentId;
        const segmentName=item.segmentName||category.segmentName||adminContent.segmentName;
        if(segmentId)output.segmentId=segmentId;
        if(segmentName)output.segmentName=segmentName;
        return output;
      }));
    delete publicRoot.groups;
  }else if(type==='phones'){
    publicRoot.groups=publishedCategories.map(category=>{
      const previous=existingById.get(String(category.id))||{};
      const output={...previous,id:String(category.id),order:Number.isFinite(category.order)?category.order:0,
        status:'published',translations:category.translations||previous.translations||{},
        items:(Array.isArray(category.items)?category.items:[]).filter(isPublished).map(item=>{
          const previousItem=(Array.isArray(previous.items)?previous.items:[]).find(entry=>String(entry.id)===String(item.id))||{};
          const phone={...previousItem,id:String(item.id),order:Number.isFinite(item.order)?item.order:0,
            status:'published',phoneNumber:item.phone||item.phoneNumber||previousItem.phoneNumber||'',
            displayNumber:item.displayNumber||previousItem.displayNumber||'',
            translations:mergeTranslations(item.translations,previousItem.translations)};
          const segmentId=item.segmentId||category.segmentId||adminContent.segmentId;
          const segmentName=item.segmentName||category.segmentName||adminContent.segmentName;
          if(segmentId)phone.segmentId=segmentId;
          if(segmentName)phone.segmentName=segmentName;
          return phone;
        })};
      for(const key of ['iconKey','iconUrl','imageKey','imageUrl','segmentId','segmentName']){
        const value=category[key]??previous[key];
        if(value!==undefined)output[key]=value;
      }
      return output;
    });
    delete publicRoot.links;
  }else if(type==='recommendations'){
    publicRoot.categories=publishedCategories.map(category=>{
      const previous=existingById.get(String(category.id))||{},segmentId=category.segmentId||adminContent.segmentId||'',segmentName=category.segmentName||adminContent.segmentName||'';
      return{...previous,...category,id:String(category.id),order:Number.isFinite(category.order)?category.order:0,status:'published',segmentId,segmentName,
        translations:mergeTranslations(category.translations,previous.translations),
        items:(Array.isArray(category.items)?category.items:[]).filter(isPublished).map(item=>{
          const previousItem=(Array.isArray(previous.items)?previous.items:[]).find(entry=>String(entry.id)===String(item.id))||{};
          return{...previousItem,...item,id:String(item.id),order:Number.isFinite(item.order)?item.order:0,status:'published',
            segmentId:item.segmentId||segmentId,segmentName:item.segmentName||segmentName,
            translations:mergeTranslations(item.translations,previousItem.translations)};
        })};
    });
    delete publicRoot.links; delete publicRoot.groups;
  }else throw new Error(`SUPABASE_EXPORT_TRAVELER_CONTENT_INVALID:${type}`);
  if(type!=='recommendations')delete publicRoot.categories;
  delete publicRoot.type;
  delete publicRoot.hasUnpublishedChanges;
  delete publicRoot.updatedBy;
  return publicRoot;
}

function isPublished(record){
  const status=String(record?.status||'').trim().toLowerCase();
  return status==='published'||status==='publicado';
}

function mergeLinkTranslations(item,previous){
  const output={...(previous.translations&&typeof previous.translations==='object'?previous.translations:{})};
  for(const [language,value] of Object.entries(item.translations&&typeof item.translations==='object'?item.translations:{})){
    const prior=output[language]&&typeof output[language]==='object'?output[language]:{};
    output[language]={...prior,...value,
      title:value?.title||item.name||prior.title||'',
      description:value?.description||item.description||prior.description||''};
  }
  if(!output.es)output.es={title:item.name||'',description:item.description||''};
  else output.es={...output.es,title:output.es.title||item.name||'',description:output.es.description||item.description||''};
  return output;
}

function mergeTranslations(current,previous){
  const output={...(previous&&typeof previous==='object'?previous:{})};
  for(const [language,value] of Object.entries(current&&typeof current==='object'?current:{})){
    output[language]={...(output[language]&&typeof output[language]==='object'?output[language]:{}),
      ...(value&&typeof value==='object'?value:{})};
  }
  return output;
}

function canonicalJson(value){
  if(Array.isArray(value))return`[${value.map(canonicalJson).join(',')}]`;
  if(value&&typeof value==='object')return`{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

async function sha256Hex(bytes){
  if(!globalThis.crypto?.subtle)throw new Error('SUPABASE_EXPORT_WEBCRYPTO_UNAVAILABLE');
  const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}
