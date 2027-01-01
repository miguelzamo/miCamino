
import{requestAdminSettingsStaging,requestAdminSettingsStagingHistory,requestAdminSettingsStagingImport,requestAdminSettingsStagingEdit}from'./supabase-editorial-client.js?v=20261007-04';
import{requestAdminTravelerLocationMap,requestTravelerLocationLegal,publishTravelerLocationLegal}from'./supabase-editorial-client.js?v=20261207-01';
import{requestGameConfigStaging,requestGameConfigStagingHistory,requestGameConfigStagingImport,requestGameConfigStagingEdit,requestGameConfigPublish,requestGameConfigPublication,requestAdminGameProfiles,requestAdminUsers,requestAdminUserActivity,requestAdminTravelerLocationConsentHistory}from'./supabase-editorial-client.js?v=20261206-21';
import{requestPushCampaigns,requestPushCampaignHistory,requestPushCampaignCreate,requestPushCampaignTestDispatch,requestPushCampaignTestHistory}from'./supabase-editorial-client.js?v=20261011-01';
import{requestCommunityStagingPosts as requestCommunityStagingPostsFresh,requestCommunityStagingProfiles as requestCommunityStagingProfilesFresh,requestCommunityStagingPostEdit as requestCommunityStagingPostEditFresh,requestCommunityStagingPostHistory as requestCommunityStagingPostHistoryFresh,requestAirMessageStagingPage as requestAirMessageStagingPageFresh,requestAirMessageStagingEdit as requestAirMessageStagingEditFresh,requestAirMessageStagingHistory as requestAirMessageStagingHistoryFresh,requestAirRuntimePromotion as requestAirRuntimePromotionFresh,requestPrivateStagingAudit as requestPrivateStagingAuditFresh,requestSupabaseAdminUserPhotos as requestSupabaseAdminUserPhotosFresh,fetchCommunityMobileModeration,fetchCommunityMobileReports,moderateCommunityMobilePost,moderateCommunityMobileReport,fetchAirMobileAdminPage,moderateAirMobileMessage,createAirMobileAdminMessage}from'./supabase-editorial-client.js?v=20261206-01';
import{requestEditorialAdminSnapshot,requestInventoryAdminSummary,requestInventoryAdminDashboard,requestInventoryAdminPage,clearInventoryAdminPageCache,requestInventoryAdminRecord,requestInventoryExportPage,requestInventoryEditorialPayloadPage,requestInventoryRouteCreate,requestInventoryStageCreate,requestInventoryPopulationCreate,requestInventoryAccommodationCreate,requestInventoryRouteEdit,requestInventoryRouteCategoryBatch,requestInventoryRouteHistory,requestInventoryCategoryCreate,requestInventoryCategoryEdit,requestInventoryCategoryHistory,requestInventoryEntityEdit,requestInventoryEntityHistory,requestSupabaseLegalContent,requestSupabaseLegalContentEdit,requestSupabaseLegalContentHistory,requestSupabaseTravelerContent,requestSupabaseTravelerContentEdit,requestSupabaseTravelerContentHistory,requestSupabaseNewsContent,requestSupabaseNewsContentEdit,requestSupabaseNewsContentHistory,requestSupabaseFaqContent,requestSupabaseFaqContentEdit,requestSupabaseFaqContentHistory,requestSupabaseRecommendations,requestSupabaseRecommendationEdit,requestSupabaseRecommendationHistory,requestProviderReleasePrepare,requestProviderReleasePublish,requestProviderReleaseValidationNotification,requestCommunityStagingImport,requestCommunityStagingPosts,requestCommunityStagingPostEdit,requestCommunityStagingPostHistory,requestFirebaseMediaMigration,requestFirebaseMediaUpload,requestFirebaseMediaExportPage,requestFirebaseMediaExportObject,filterPublicEditorialMediaSources,requestInventoryStagePopulationCandidates,requestInventoryStagePopulationEdit}from'./supabase-editorial-client.js?v=20261206-01';
const SUPABASE_URL='https://jfkrppxqygynbldjuvjr.supabase.co',SUPABASE_PUBLISHABLE_KEY='sb_publishable_Ycx6BD88Z4-3eSXWVxpxAA_taY6kEA7',SUPABASE_ADMIN_AUTH=`${SUPABASE_URL}/functions/v1/admin-auth`,SUPABASE_ADMIN_SESSION_KEY='micamino-supabase-admin-session-v1';
import{requestInventoryAdminRecordsBatch}from'./supabase-editorial-client.js?v=20261027-126';
import{requestAccommodationRatingSummary,requestAccommodationRatingCreate}from'./supabase-editorial-client.js?v=20261030-150';
export const firebaseReady=()=>false;
const authListeners=new Set();
export const observeAuth=callback=>{authListeners.add(callback);notifySupabaseAuth();return()=>authListeners.delete(callback)};
export async function login(email,password){const session=await supabasePasswordLogin(email,password);await requireSupabaseAdmin();await notifySupabaseAuth();return session}
export async function requestPasswordRecovery(email){const address=String(email||'').trim().toLowerCase();if(!/^\S+@\S+\.\S+$/.test(address))throw new Error('EMAIL_INVALID');const response=await fetch(`${SUPABASE_URL}/auth/v1/recover`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:address,redirect_to:`${location.origin}${location.pathname}`}),cache:'no-store'}),body=await response.json().catch(()=>null);if(!response.ok)throw new Error(body?.error_description||body?.msg||body?.error||`SUPABASE_RECOVERY_HTTP_${response.status}`);return true}
export function hasPasswordRecovery(){const fragment=new URLSearchParams(location.hash.slice(1));return fragment.get('type')==='recovery'&&Boolean(fragment.get('access_token'))&&Boolean(fragment.get('refresh_token'))}
export async function completePasswordRecovery(password){const fragment=new URLSearchParams(location.hash.slice(1)),accessToken=fragment.get('access_token'),refreshToken=fragment.get('refresh_token');if(fragment.get('type')!=='recovery'||!accessToken||!refreshToken)throw new Error('RECOVERY_LINK_INVALID');const session=saveSupabaseSession({access_token:accessToken,refresh_token:refreshToken,expires_at:Number(fragment.get('expires_at')||0)}),response=await fetch(`${SUPABASE_URL}/auth/v1/user`,{method:'PUT',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({password:String(password||'')}),cache:'no-store'}),body=await response.json().catch(()=>null);if(!response.ok)throw new Error(body?.msg||body?.error_description||body?.error||`SUPABASE_PASSWORD_HTTP_${response.status}`);location.replace(`${location.pathname}${location.search}#inicio`);return session}
export async function loginGoogle(){location.assign(`${location.pathname}?auth=google`)}
export async function logout(){await clearSupabaseSession();await notifySupabaseAuth()}
function storedSupabaseSession(){try{const value=JSON.parse(localStorage.getItem(SUPABASE_ADMIN_SESSION_KEY)||'null');return value?.access_token&&value?.refresh_token?value:null}catch{return null}}
function saveSupabaseSession(value){if(!value?.access_token||!value?.refresh_token)throw new Error('SUPABASE_SESSION_INVALID');localStorage.setItem(SUPABASE_ADMIN_SESSION_KEY,JSON.stringify(value));return value}
async function supabaseTokenRequest(path,payload){const response=await fetch(`${SUPABASE_URL}${path}`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'}),body=await response.json().catch(()=>null);if(!response.ok)throw new Error(body?.error_description||body?.msg||body?.error||`SUPABASE_AUTH_HTTP_${response.status}`);return saveSupabaseSession(body)}
async function supabasePasswordLogin(email,password){return supabaseTokenRequest('/auth/v1/token?grant_type=password',{email:String(email||'').trim(),password:String(password||'')})}
async function supabaseGoogleLogin(idToken){return supabaseTokenRequest('/auth/v1/token?grant_type=id_token',{provider:'google',id_token:idToken})}
async function supabaseAdminSession(){let session=storedSupabaseSession();if(!session)throw new Error('SUPABASE_ADMIN_SESSION_REQUIRED');if(Number(session.expires_at||0)*1000>Date.now()+60_000)return session;session=await supabaseTokenRequest('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token});return session}
async function clearSupabaseSession(){const session=storedSupabaseSession();localStorage.removeItem(SUPABASE_ADMIN_SESSION_KEY);if(!session?.access_token)return;await fetch(`${SUPABASE_URL}/auth/v1/logout`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${session.access_token}`},cache:'no-store'}).catch(()=>{})}
async function adminAuthRequest(session){const response=await fetch(SUPABASE_ADMIN_AUTH,{method:'GET',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${session.access_token}`,Accept:'application/json'},cache:'no-store'}),body=await response.json().catch(()=>null);if(!response.ok){const error=new Error(body?.error||`ADMIN_AUTH_HTTP_${response.status}`);error.status=response.status;throw error}return body?.admin}
async function requireSupabaseAdmin(){const bootstrap=typeof window==='undefined'?null:window.__micaminoAdminBootstrap;if(bootstrap){const cached=await bootstrap,current=storedSupabaseSession();if(cached?.admin&&cached.accessToken&&current?.access_token===cached.accessToken)return cached.admin}return adminAuthRequest(await supabaseAdminSession())}
async function supabaseCurrentUser(){const session=await supabaseAdminSession(),response=await fetch(`${SUPABASE_URL}/auth/v1/user`,{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${session.access_token}`},cache:'no-store'});if(!response.ok)throw new Error(`SUPABASE_USER_HTTP_${response.status}`);return response.json()}
async function notifySupabaseAuth(){let value=null;try{const access=await requireSupabaseAdmin();value={user:{email:access?.email||'',displayName:''},claims:{admin:access.role==='admin',superadmin:access.role==='superadmin'},isAdmin:true,supabase:access}}catch(error){if(!String(error?.message||'').includes('SUPABASE_ADMIN_SESSION_REQUIRED'))console.error('Supabase admin session',error);value={error}}for(const callback of authListeners)callback(value)}
async function supabaseAdminToken(){const session=await supabaseAdminSession();await requireSupabaseAdmin();return session.access_token}
const supabaseInventoryRecordCache=new Map();
const supabaseInventoryRecordPrefetch=new Map();
function notifySupabaseInventoryChanged(){clearInventoryAdminPageCache();if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('supabase:inventory-changed'))}
export async function uploadGithubReleaseImage(file, section) {
  const {optimizeReleaseImage, requestReleaseImage} = await import('./github-release-media.js?v=20261128-1');
  const token = await supabaseAdminToken();
  const optimized = await optimizeReleaseImage(file, section);
  return requestReleaseImage({
    file: optimized, section, token,
    endpoint: 'https://jfkrppxqygynbldjuvjr.supabase.co/functions/v1/editorial-admin/release-image',
  });
}
export async function fetchEditorialAdminSnapshot(){return requestEditorialAdminSnapshot({idToken:await supabaseAdminToken()})}
export async function fetchSupabaseInventorySummary(){return requestInventoryAdminSummary({idToken:await supabaseAdminToken()})}
export async function fetchSupabaseInventoryDashboard(options={}){return requestInventoryAdminDashboard({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseInventoryPage(options={}){return requestInventoryAdminPage({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseInventoryRecord(options={}){if(typeof window!=='undefined'&&window.__routeCatalogSummaryOnly&&options.entity==='routes')return{recordResult:{snapshotId:String(window.__routeCatalogSnapshotId||''),entity:'routes',record:{id:String(options.entityId||'')},relations:{populations:[],stages:[]}}};const cacheKey=`${options.entity||''}:${options.entityId||''}`;const prefetched=supabaseInventoryRecordPrefetch.get(cacheKey);if(prefetched){supabaseInventoryRecordPrefetch.delete(cacheKey);if(prefetched.expiresAt>Date.now())return{recordResult:prefetched.record}}if(supabaseInventoryRecordCache.has(cacheKey))return{recordResult:supabaseInventoryRecordCache.get(cacheKey)};return requestInventoryAdminRecord({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseAccommodationRating(options={}){return requestAccommodationRatingSummary({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseAccommodationRating(options={}){return requestAccommodationRatingCreate({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseInventoryRecordsBatch(options={}){return requestInventoryAdminRecordsBatch({...options,idToken:await supabaseAdminToken()})}
export async function prefetchSupabaseInventoryRecordsBatch(options={}){const response=await fetchSupabaseInventoryRecordsBatch(options);if(response.recordsBatch.snapshotId!==options.snapshotId)throw new Error('El snapshot cambió durante la consulta. Actualiza.');const expiresAt=Date.now()+120000;response.recordsBatch.items.forEach(item=>supabaseInventoryRecordPrefetch.set(`${options.entity}:${item.record.id}`,{record:item,expiresAt}));return response}
export async function fetchSupabaseInventoryExportPage(options={}){return requestInventoryExportPage({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseEditorialPayloadPage(options={}){return requestInventoryEditorialPayloadPage({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseInventoryRouteEdit(options={}){const result=await requestInventoryRouteEdit({...options,idToken:await supabaseAdminToken()});notifySupabaseInventoryChanged();return result}
export async function saveSupabaseInventoryRouteCategoryBatch(options={}){const result=await requestInventoryRouteCategoryBatch({...options,idToken:await supabaseAdminToken()});notifySupabaseInventoryChanged();return result}
export async function createSupabaseInventoryRoute(options={}){const result=await requestInventoryRouteCreate({...options,idToken:await supabaseAdminToken()});const edit=result?.edit;if(edit?.routeId&&edit?.payload){supabaseInventoryRecordCache.set(`routes:${edit.routeId}`,{snapshotId:edit.snapshotId,record:{...edit.payload,edit_version:Number(edit.version)||1},relations:{}});notifySupabaseInventoryChanged()}return result}
export async function createSupabaseInventoryStage(options={}){const result=await requestInventoryStageCreate({...options,idToken:await supabaseAdminToken()});const edit=result?.edit;if(edit?.stageId&&edit?.payload){supabaseInventoryRecordCache.set(`stages:${edit.stageId}`,{snapshotId:edit.snapshotId,record:{...edit.payload,edit_version:Number(edit.version)||1},relations:{}});notifySupabaseInventoryChanged()}return result}
export async function createSupabaseInventoryPopulation(options={}){const result=await requestInventoryPopulationCreate({...options,idToken:await supabaseAdminToken()});const edit=result?.edit;if(edit?.populationId&&edit?.payload){supabaseInventoryRecordCache.set(`populations:${edit.populationId}`,{snapshotId:edit.snapshotId,record:{...edit.payload,edit_version:Number(edit.version)||1},relations:{}});notifySupabaseInventoryChanged()}return result}
export async function createSupabaseInventoryAccommodation(options={}){const result=await requestInventoryAccommodationCreate({...options,idToken:await supabaseAdminToken()});const edit=result?.edit;if(edit?.accommodationId&&edit?.payload){supabaseInventoryRecordCache.set(`accommodations:${edit.accommodationId}`,{snapshotId:edit.snapshotId,record:{...edit.payload,edit_version:Number(edit.version)||1},relations:{}});notifySupabaseInventoryChanged()}return result}
export async function fetchSupabaseInventoryRouteHistory(options={}){return requestInventoryRouteHistory({...options,idToken:await supabaseAdminToken()})}
export async function createSupabaseInventoryCategory(options={}){const result=await requestInventoryCategoryCreate({...options,idToken:await supabaseAdminToken()});const edit=result?.edit;if(edit?.categoryId&&edit?.payload){supabaseInventoryRecordCache.set(`categories:${edit.categoryId}`,{snapshotId:edit.snapshotId,record:{...edit.payload,edit_version:1},relations:{}});notifySupabaseInventoryChanged()}return result}
export async function saveSupabaseInventoryCategoryEdit(options={}){const result=await requestInventoryCategoryEdit({...options,idToken:await supabaseAdminToken()});notifySupabaseInventoryChanged();return result}
export async function fetchSupabaseInventoryCategoryHistory(options={}){return requestInventoryCategoryHistory({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseInventoryEntityEdit(options={}){const result=await requestInventoryEntityEdit({...options,idToken:await supabaseAdminToken()});notifySupabaseInventoryChanged();return result}
export async function fetchSupabaseInventoryStagePopulationCandidates(options={}){return requestInventoryStagePopulationCandidates({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseInventoryStagePopulations(options={}){const result=await requestInventoryStagePopulationEdit({...options,idToken:await supabaseAdminToken()});supabaseInventoryRecordCache.delete(`stages:${options.stageId||''}`);notifySupabaseInventoryChanged();return result}
export async function fetchSupabaseInventoryEntityHistory(options={}){return requestInventoryEntityHistory({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseLegalContent(options={}){return requestSupabaseLegalContent({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseLegalContent(options={}){return requestSupabaseLegalContentEdit({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseLegalContentHistory(options={}){return requestSupabaseLegalContentHistory({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseTravelerContent(options={}){return requestSupabaseTravelerContent({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseTravelerContent(options={}){return requestSupabaseTravelerContentEdit({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseTravelerContentHistory(options={}){return requestSupabaseTravelerContentHistory({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseNewsContent(options={}){return requestSupabaseNewsContent({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseNewsContent(options={}){return requestSupabaseNewsContentEdit({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseNewsContentHistory(options={}){return requestSupabaseNewsContentHistory({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseFaqContent(options={}){return requestSupabaseFaqContent({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseFaqContent(options={}){return requestSupabaseFaqContentEdit({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseFaqContentHistory(options={}){return requestSupabaseFaqContentHistory({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseRecommendations(options={}){return requestSupabaseRecommendations({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseRecommendationEdit(options={}){return requestSupabaseRecommendationEdit({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseRecommendationHistory(options={}){return requestSupabaseRecommendationHistory({...options,idToken:await supabaseAdminToken()})}
export async function prepareSupabaseProviderRelease(options={}){return requestProviderReleasePrepare({...options,idToken:await supabaseAdminToken()})}
export async function publishSupabaseProviderRelease(releaseId){return requestProviderReleasePublish({releaseId,idToken:await supabaseAdminToken()})}
export async function notifySupabaseProviderReleaseValidation({release=68}={}){return requestProviderReleaseValidationNotification({release,idToken:await supabaseAdminToken()})}
export async function importSupabaseCommunityStaging(options={}){return requestCommunityStagingImport({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseCommunityStagingPosts(options={}){return requestCommunityStagingPostsFresh({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseCommunityStagingProfiles(options={}){return requestCommunityStagingProfilesFresh({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabasePrivateStagingAudit(options={}){return requestPrivateStagingAuditFresh({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseAirMessageStagingPage(options={}){return requestAirMessageStagingPageFresh({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseAdminUserPhotos(options={}){return requestSupabaseAdminUserPhotosFresh({...options,idToken:await supabaseAdminToken()})}
export async function promoteSupabaseAirMessageRuntime(options={}){return requestAirRuntimePromotionFresh({...options,idToken:await supabaseAdminToken()})}
export async function editSupabaseAirMessageStaging(options={}){return requestAirMessageStagingEditFresh({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseAirMessageStagingHistory(options={}){return requestAirMessageStagingHistoryFresh({...options,idToken:await supabaseAdminToken()})}
export async function editSupabaseCommunityStagingPost(options={}){return requestCommunityStagingPostEditFresh({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseCommunityStagingPostHistory(options={}){return requestCommunityStagingPostHistoryFresh({...options,idToken:await supabaseAdminToken()})}
async function requestRuntimeModerationWithAdminToken(request){return request(await supabaseAdminToken())}
export async function fetchSupabaseCommunityRuntimePosts(options={}){return requestRuntimeModerationWithAdminToken(idToken=>fetchCommunityMobileModeration({status:'all',...options,idToken}))}
export async function fetchSupabaseCommunityRuntimeReports(options={}){return requestRuntimeModerationWithAdminToken(idToken=>fetchCommunityMobileReports({status:'open',...options,idToken}))}
export async function moderateSupabaseCommunityRuntimePost(id,status){return requestRuntimeModerationWithAdminToken(idToken=>moderateCommunityMobilePost({id:String(id),status,idToken}))}
export async function moderateSupabaseCommunityRuntimeReport(id,status){return requestRuntimeModerationWithAdminToken(idToken=>moderateCommunityMobileReport({id:String(id),status,idToken}))}
export async function fetchSupabaseAirRuntimeMessages(options={}){return requestRuntimeModerationWithAdminToken(idToken=>fetchAirMobileAdminPage({...options,idToken}))}
export async function moderateSupabaseAirRuntimeMessage(id,status){return requestRuntimeModerationWithAdminToken(idToken=>moderateAirMobileMessage({id:String(id),status,idToken}))}
export async function createSupabaseAirRuntimeMessage(message){
  const expiresAt=Number(message?.expiresAt||0);
  const value={title:String(message?.title||''),body:String(message?.body||''),status:message?.status==='review'?'review':'active',latitude:Number(message?.latitude),longitude:Number(message?.longitude),radiusMeters:Number(message?.radiusMeters),expiresAt,locationLabel:String(message?.locationLabel||''),category:String(message?.category||''),language:String(message?.language||''),segmentId:String(message?.segmentId||''),segmentName:String(message?.segmentName||'')};
  const result=await requestRuntimeModerationWithAdminToken(idToken=>createAirMobileAdminMessage({message:value,idToken}));
  return {...value,id:result.messageId,status:result.status,createdAt:result.createdAt,expiresAt:result.expiresAt};
}
export async function migrateSupabaseFirebaseMedia(options={}){return requestFirebaseMediaMigration({...options,idToken:await supabaseAdminToken()})}
export async function uploadSupabaseFirebaseMedia(options={}){return requestFirebaseMediaUpload({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseFirebaseMediaExportPage(options={}){return requestFirebaseMediaExportPage({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseFirebaseMediaExportObject(options={}){return requestFirebaseMediaExportObject({...options,idToken:await supabaseAdminToken()})}
export function filterSupabaseEditorialMediaSources(sourceDocuments){return filterPublicEditorialMediaSources(sourceDocuments)}
async function withFreshAdminToken(operation){throw new Error('LEGACY_BACKEND_RETIRED')}
async function getAdminDocument(collectionName,documentId='admin'){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function fetchEntities(type,max=250){return[];}
export async function fetchFirebaseEntitySample(collectionName,max=5){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function fetchFirebaseEntityAuditPage(collectionName,{cursor=null,pageSize=200}={}){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function fetchFirebaseEntityDocument(collectionName,documentId){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function fetchFirebaseDocumentPath(documentPath){throw new Error('LEGACY_BACKEND_RETIRED')}
function searchPrefix(value){return value.trim().toLowerCase().replace(/(^|\s)\S/g,letter=>letter.toUpperCase())}
export async function countEntities(type,search=''){return 0;}
export async function fetchEntityPage(type,{pageSize=25,cursor=null,search=''}={}){return{items:[],cursor:null};}
function linkedValues(item,...keys){return keys.flatMap(key=>{const value=item?.[key];return Array.isArray(value)?value:value==null?[]:[value]}).map(String)}
export async function fetchCaminosForCategory(categoryId){return(await fetchEntities('caminos',1000)).filter(item=>linkedValues(item,'categoryId','categoryIds').includes(String(categoryId)))}
export async function fetchPopulationsForCamino(caminoId){return(await fetchEntities('poblaciones',5000)).filter(item=>linkedValues(item,'caminoIds','caminoId','id_camino','idCamino').includes(String(caminoId)))}
export async function fetchPopulationsForCategory(categoryId){const caminoIds=new Set((await fetchCaminosForCategory(categoryId)).flatMap(item=>linkedValues(item,'id','legacyId')));return(await fetchEntities('poblaciones',5000)).filter(item=>linkedValues(item,'caminoIds','caminoId','id_camino','idCamino').some(id=>caminoIds.has(id)))}
export async function fetchEntitiesByIds(type,ids=[]){return[];}
export async function fetchAccommodationsForPopulation(populationId){const id=String(populationId);return(await fetchEntities('alojamientos',2000)).filter(item=>linkedValues(item,'poblacionIds','poblacionId','legacyTid','tid').includes(id))}
export async function fetchRouteGpxPoints(assetPath){return []}
export async function fetchRecentActivityLogs(max=100){return[];}
export async function fetchPushCampaigns(max=100){return[];}
export async function fetchAdminSettings(){return null;}
export async function saveAdminSettings(settings){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function fetchSupabaseAdminSettingsStaging(){return requestAdminSettingsStaging({idToken:await supabaseAdminToken()})}
export async function fetchSupabaseAdminSettingsStagingHistory(){return requestAdminSettingsStagingHistory({idToken:await supabaseAdminToken()})}
export async function importSupabaseAdminSettingsStaging(options={}){return requestAdminSettingsStagingImport({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseAdminSettingsStaging(options={}){return requestAdminSettingsStagingEdit({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseGameConfigStaging(){return requestGameConfigStaging({idToken:await supabaseAdminToken()})}
export async function fetchSupabaseGameConfigStagingHistory(){return requestGameConfigStagingHistory({idToken:await supabaseAdminToken()})}
export async function importSupabaseGameConfigStaging(options={}){return requestGameConfigStagingImport({...options,idToken:await supabaseAdminToken()})}
export async function saveSupabaseGameConfigStaging(options={}){return requestGameConfigStagingEdit({...options,idToken:await supabaseAdminToken()})}
export async function publishSupabaseGameConfig(options={}){return requestGameConfigPublish({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseGameConfigPublication(){return requestGameConfigPublication({idToken:await supabaseAdminToken()})}
export async function fetchSupabasePushCampaigns(options={}){return requestPushCampaigns({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabasePushCampaignHistory(campaignId){return requestPushCampaignHistory({campaignId,idToken:await supabaseAdminToken()})}
export async function createSupabasePushCampaign({campaignId,payload}){return requestPushCampaignCreate({campaignId,payload,idToken:await supabaseAdminToken()})}
export async function dispatchSupabasePushCampaignTest({campaignId}){return requestPushCampaignTestDispatch({campaignId,idToken:await supabaseAdminToken()})}
export async function fetchSupabasePushCampaignTestHistory(campaignId){return requestPushCampaignTestHistory({campaignId,idToken:await supabaseAdminToken()})}
export async function fetchAccommodationRatings(accommodationId){return{ratings:[],mine:null};}
export async function createAccommodationRating(accommodationId,value){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function ensureDefaultCaminoCategory(){return;}
export async function countActiveAirMessages(){return(await fetchAirMessages(500)).filter(item=>item.status==='active'&&Number(item.expiresAt||Infinity)>Date.now()).length}
export async function fetchNewsCategories(){return[];}
export async function fetchNewsItems(){return[];}
export async function saveNewsCategory(category){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function deleteNewsCategory(id){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function saveNewsItem(item){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function deleteNewsItem(id){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function publishNewsChanges(categories,items){await Promise.all(categories.map(saveNewsCategory));await Promise.all(items.map(saveNewsItem));return{categories:categories.length,items:items.length}}
export async function fetchProviderReleases(){return{releases:[],current:null};}
export async function getProviderReleaseDownloadUrl(storagePath){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function publishProviderRelease(payload){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function publishProviderCategoryRelease(categoryId){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function saveEntity(type,entity){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function uploadMedia(file,entityType,entityId){throw new Error('LEGACY_BACKEND_RETIRED')}
const MEDIA_TYPES=['image/jpeg','image/png','image/webp','image/gif','application/pdf','application/gpx+xml','application/vnd.google-earth.kml+xml','application/geo+json','application/json','text/xml','application/xml'];
function mediaDate(value){return value?.toDate?.()?.toISOString?.()||value||null}
function communityMedia(post){return(post.imageUrls||[]).filter(Boolean).map((url,index)=>({id:`community-${post.id}-${index}`,name:(post.fileNames||[])[index]||`Publicación ${post.id}`,url,storagePath:(post.storagePaths||[])[index]||url,type:'image',mimeType:'image/*',size:0,alt:post.altTexts?.[index]||post.text||'',latitude:Number.isFinite(Number(post.latitude??post.lat))?Number(post.latitude??post.lat):null,longitude:Number.isFinite(Number(post.longitude??post.lng))?Number(post.longitude??post.lng):null,locationName:post.locationName||'',entityType:'communityPost',entityId:post.id,galleryId:`community-${post.id}`,order:index,isPrimary:index===0,source:'user',authorName:post.authorDisplayName||post.authorName||'',createdAt:post.createdAt||null,managed:false}));}
export async function fetchMediaAssets(max=500){return[];}
async function fileHash(file){const bytes=await file.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',bytes);return[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('')}
function mediaKind(file){return file.type.startsWith('image/')?'image':/gpx|kml|geo\+json|xml|json/i.test(file.type)||/\.(gpx|kml|geojson)$/i.test(file.name)?'gps':'document'}
export async function uploadMediaAsset(file,metadata={},replace=null){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function saveMediaAsset(id,changes){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function deleteMediaAsset(asset){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function reorderMediaAssets(assets){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function setPrimaryMediaAsset(asset,assets){throw new Error('LEGACY_BACKEND_RETIRED')}

export async function fetchHelpContent(){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function saveHelpContent(content){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function generateHelpTranslations(fields){
  const session=await supabaseAdminSession(),languages=['en','fr','pt','de','it','ko'];
  const response=await fetch(SUPABASE_URL+'/functions/v1/editorial-admin/faq-translate',{
    method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    cache:'no-store',body:JSON.stringify({sourceLanguage:'es',targetLanguages:languages,fields})
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||'No se pudieron generar las traducciones');
  if(!result.translations||languages.some(lang=>!result.translations[lang]||Object.keys(fields).some(key=>typeof result.translations[lang][key]!=='string')))throw new Error('TRANSLATION_RESPONSE_INVALID');
  return {es:fields,...Object.fromEntries(languages.map(lang=>[lang,Object.fromEntries(Object.keys(fields).map(key=>[key,result.translations[lang][key]]))]))};
}
export async function fetchLegalContent(){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function saveLegalContent(content,{publish=false}={}){throw new Error('LEGACY_BACKEND_RETIRED')}

const TRAVELER_COLLECTIONS={faq:'helpContent',phones:'travelerPhones',links:'travelerLinks',recommendations:'travelerRecommendations',news:'travelerNews'};
const APP_TRAVELER_COLLECTIONS={faq:'helpContent',phones:'phoneContent',links:'linkContent',recommendations:'recommendationContent',news:'newsContent'};
function travelerCollection(type,map=TRAVELER_COLLECTIONS){const key=map[type];if(!key)throw new Error(`Tipo de contenido no valido: ${type}`);return key}
function travelerAppCollection(type){return APP_TRAVELER_COLLECTIONS[type]||travelerCollection(type)}
export async function fetchTravelerContent(type){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function saveTravelerContent(type,content){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function uploadTravelerImage(file,type,entityId){return uploadMedia(file,travelerCollection(type),entityId)}

export async function registerWebPush(){throw new Error('WEB_PUSH_NOT_CONFIGURED')}
export async function createPushCampaign(campaign){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function fetchCommunityPosts(max=100){return[];}
export async function fetchAirMessages(max=100){
  if(!Number.isInteger(max)||max<1||max>100000)throw new Error('AIR_MOBILE_ARGUMENT_INVALID');
  const items=[],pageSize=Math.min(100,max);
  for(let page=1;items.length<max;page++){
    const result=await fetchSupabaseAirRuntimeMessages({status:'all',page,pageSize});
    items.push(...result.items);
    if(!result.items.length||items.length>=result.total)break;
  }
  return items.slice(0,max);
}
export async function createAirMessage(message){return createSupabaseAirRuntimeMessage(message)}
export async function moderateCommunityPost(id,status){throw new Error('LEGACY_BACKEND_RETIRED')}
export async function moderateAirMessage(id,status){return moderateSupabaseAirRuntimeMessage(id,status)}
export async function fetchGameProfiles(){const items=[],first=await requestAdminGameProfiles({idToken:await supabaseAdminToken(),page:1,pageSize:100});items.push(...first.items);for(let page=2;items.length<first.total&&page<=10000;page++){const next=await requestAdminGameProfiles({idToken:await supabaseAdminToken(),page,pageSize:100});items.push(...next.items)}return items.map(item=>({id:item.ownerUid,uid:item.ownerUid,displayName:item.displayName,totalPoints:item.totalPoints,bestScore:item.bestScore,treasures:item.treasures,completedRoutes:item.completedRoutes,distanceKm:item.distanceKm,updatedAt:item.updatedAt}))}
export async function fetchSupabaseAdminUsers(){const items=[],pageSize=100;for(let page=1;page<=10;page++){const next=await requestAdminUsers({idToken:await supabaseAdminToken(),page,pageSize});items.push(...next.items);if(!next.hasMore)return items}throw new Error('ADMIN_USERS_PAGE_LIMIT_REACHED')}
export async function fetchSupabaseAdminUserActivity(options={}){return requestAdminUserActivity({...options,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseTravelerLocationConsentHistory(userId){return requestAdminTravelerLocationConsentHistory({userId,idToken:await supabaseAdminToken()})}
export async function fetchSupabaseTravelerLocationMap(){return requestAdminTravelerLocationMap({idToken:await supabaseAdminToken()})}
export async function fetchSupabaseTravelerLocationLegal(){return requestTravelerLocationLegal({idToken:await supabaseAdminToken()})}
export async function publishSupabaseTravelerLocationLegal(translations){return publishTravelerLocationLegal({idToken:await supabaseAdminToken(),translations})}
export async function translateSupabaseTravelerLocationLegal(fields){return generateHelpTranslations(fields)}
export async function fetchGameConfig(){
  const publication=await fetchSupabaseGameConfigPublication().catch(()=>null);
  if(publication)return publication.payload;
  const staging=await fetchSupabaseGameConfigStaging().catch(()=>null);
  return staging?.payload||{enabled:true,seasonName:'Temporada permanente'};
}
export async function saveGameConfig(config){
  if(typeof config?.enabled!=='boolean'||typeof config?.seasonName!=='string')throw new Error('GAME_CONFIG_ARGUMENT_INVALID');
  const payload={enabled:config.enabled,seasonName:config.seasonName.trim()};
  if(!payload.seasonName||payload.seasonName.length>80)throw new Error('GAME_CONFIG_ARGUMENT_INVALID');
  const staging=await fetchSupabaseGameConfigStaging();
  if(!staging)throw new Error('GAME_CONFIG_STAGING_REQUIRED');
  const edit=await saveSupabaseGameConfigStaging({payload,expectedVersion:staging.version});
  return edit.payload;
}

