import{firebaseConfig,firebaseMode,vapidKey,collections}from'./firebase-config.js?v=20260802-03';
import{buildAirMessageMigrationPayload,buildCommunityMigrationPayload,COMMUNITY_EXPORT_PATHS}from'./firebase-migration-export.js?v=20261008-01';
import{requestAdminSettingsStaging,requestAdminSettingsStagingHistory,requestAdminSettingsStagingImport,requestAdminSettingsStagingEdit}from'./supabase-editorial-client.js?v=20261007-04';
import{requestAdminTravelerLocationMap,requestTravelerLocationLegal,publishTravelerLocationLegal}from'./supabase-editorial-client.js?v=20261207-01';
import{requestGameConfigStaging,requestGameConfigStagingHistory,requestGameConfigStagingImport,requestGameConfigStagingEdit,requestGameConfigPublish,requestGameConfigPublication,requestAdminGameProfiles,requestAdminUsers,requestAdminUserActivity,requestAdminTravelerLocationConsentHistory}from'./supabase-editorial-client.js?v=20261206-21';
import{requestPushCampaigns,requestPushCampaignHistory,requestPushCampaignCreate,requestPushCampaignTestDispatch,requestPushCampaignTestHistory}from'./supabase-editorial-client.js?v=20261011-01';
import{requestCommunityStagingPosts as requestCommunityStagingPostsFresh,requestCommunityStagingProfiles as requestCommunityStagingProfilesFresh,requestCommunityStagingPostEdit as requestCommunityStagingPostEditFresh,requestCommunityStagingPostHistory as requestCommunityStagingPostHistoryFresh,requestAirMessageStagingPage as requestAirMessageStagingPageFresh,requestAirMessageStagingEdit as requestAirMessageStagingEditFresh,requestAirMessageStagingHistory as requestAirMessageStagingHistoryFresh,requestAirRuntimePromotion as requestAirRuntimePromotionFresh,requestPrivateStagingAudit as requestPrivateStagingAuditFresh,requestSupabaseAdminUserPhotos as requestSupabaseAdminUserPhotosFresh,fetchCommunityMobileModeration,fetchCommunityMobileReports,moderateCommunityMobilePost,moderateCommunityMobileReport,fetchAirMobileAdminPage,moderateAirMobileMessage,createAirMobileAdminMessage}from'./supabase-editorial-client.js?v=20261206-01';
import{requestEditorialAdminSnapshot,requestInventoryAdminSummary,requestInventoryAdminDashboard,requestInventoryAdminPage,clearInventoryAdminPageCache,requestInventoryAdminRecord,requestInventoryExportPage,requestInventoryEditorialPayloadPage,requestInventoryRouteCreate,requestInventoryStageCreate,requestInventoryPopulationCreate,requestInventoryAccommodationCreate,requestInventoryRouteEdit,requestInventoryRouteCategoryBatch,requestInventoryRouteHistory,requestInventoryCategoryCreate,requestInventoryCategoryEdit,requestInventoryCategoryHistory,requestInventoryEntityEdit,requestInventoryEntityHistory,requestSupabaseLegalContent,requestSupabaseLegalContentEdit,requestSupabaseLegalContentHistory,requestSupabaseTravelerContent,requestSupabaseTravelerContentEdit,requestSupabaseTravelerContentHistory,requestSupabaseNewsContent,requestSupabaseNewsContentEdit,requestSupabaseNewsContentHistory,requestSupabaseFaqContent,requestSupabaseFaqContentEdit,requestSupabaseFaqContentHistory,requestSupabaseRecommendations,requestSupabaseRecommendationEdit,requestSupabaseRecommendationHistory,requestProviderReleasePrepare,requestProviderReleasePublish,requestProviderReleaseValidationNotification,requestCommunityStagingImport,requestCommunityStagingPosts,requestCommunityStagingPostEdit,requestCommunityStagingPostHistory,requestFirebaseMediaMigration,requestFirebaseMediaUpload,requestFirebaseMediaExportPage,requestFirebaseMediaExportObject,filterPublicEditorialMediaSources,requestInventoryStagePopulationCandidates,requestInventoryStagePopulationEdit}from'./supabase-editorial-client.js?v=20261206-01';
const SUPABASE_URL='https://jfkrppxqygynbldjuvjr.supabase.co',SUPABASE_PUBLISHABLE_KEY='sb_publishable_Ycx6BD88Z4-3eSXWVxpxAA_taY6kEA7',SUPABASE_ADMIN_AUTH=`${SUPABASE_URL}/functions/v1/admin-auth`,SUPABASE_ADMIN_SESSION_KEY='micamino-supabase-admin-session-v1';
import{requestInventoryAdminRecordsBatch}from'./supabase-editorial-client.js?v=20261027-126';
import{requestAccommodationRatingSummary,requestAccommodationRatingCreate}from'./supabase-editorial-client.js?v=20261030-150';
const legacyFirebaseEnabled=firebaseMode==='firebase';
const [appSdk,authSdk,firestoreSdk,storageSdk,databaseSdk,functionsSdk]=legacyFirebaseEnabled
  ? await Promise.all([
    import('https://www.gstatic.com/firebasejs/12.15.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js'),
    import('https://www.gstatic.com/firebasejs/12.15.0/firebase-storage.js'),
    import('https://www.gstatic.com/firebasejs/12.15.0/firebase-database.js'),
    import('https://www.gstatic.com/firebasejs/12.15.0/firebase-functions.js'),
  ]).catch(error=>{console.warn('Compatibilidad Firebase no disponible',error);return []})
  : [];
const {initializeApp,getApps,getApp}=appSdk||{};
const {getAuth,onAuthStateChanged,setPersistence,browserLocalPersistence,signInWithEmailAndPassword,signInWithPopup,signInWithRedirect,GoogleAuthProvider,signOut}=authSdk||{};
const {getFirestore,collection,doc,getDoc,getDocs,getCountFromServer,setDoc,addDoc,deleteDoc,writeBatch,query,where,limit,orderBy,documentId,startAfter,startAt,endAt,serverTimestamp,Timestamp}=firestoreSdk||{};
const {getStorage,ref,uploadBytes,getDownloadURL,deleteObject}=storageSdk||{};
const {getDatabase,ref:databaseRef,get,query:databaseQuery,orderByChild,limitToLast,update}=databaseSdk||{};
const {getFunctions,httpsCallable}=functionsSdk||{};
let app,auth={currentUser:null},db,storage,realtime,functions,ready=false;
if(appSdk){
  try{
    app=getApps().length?getApp():initializeApp(firebaseConfig);
    auth=getAuth(app);
    setPersistence(auth,browserLocalPersistence).catch(error=>console.warn('Auth persistence',error));
    db=getFirestore(app,'micamino-admin');
    storage=getStorage(app);
    realtime=getDatabase(app);
    ready=true;
  }catch(error){console.error('Firebase init',error)}
  try{if(app)functions=getFunctions(app,'europe-west1')}catch(error){console.error('Firebase Functions init',error)}
}
export const firebaseReady=()=>ready;
const authListeners=new Set();
export const observeAuth=callback=>{authListeners.add(callback);notifySupabaseAuth();return()=>authListeners.delete(callback)};
export async function login(email,password){const session=await supabasePasswordLogin(email,password);await requireSupabaseAdmin();if(ready){try{await signInWithEmailAndPassword(auth,email,password)}catch(error){console.warn('Puente Firebase legacy no disponible',error)}}await notifySupabaseAuth();return session}
export async function requestPasswordRecovery(email){const address=String(email||'').trim().toLowerCase();if(!/^\S+@\S+\.\S+$/.test(address))throw new Error('EMAIL_INVALID');const response=await fetch(`${SUPABASE_URL}/auth/v1/recover`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:address,redirect_to:`${location.origin}${location.pathname}`}),cache:'no-store'}),body=await response.json().catch(()=>null);if(!response.ok)throw new Error(body?.error_description||body?.msg||body?.error||`SUPABASE_RECOVERY_HTTP_${response.status}`);return true}
export function hasPasswordRecovery(){const fragment=new URLSearchParams(location.hash.slice(1));return fragment.get('type')==='recovery'&&Boolean(fragment.get('access_token'))&&Boolean(fragment.get('refresh_token'))}
export async function completePasswordRecovery(password){const fragment=new URLSearchParams(location.hash.slice(1)),accessToken=fragment.get('access_token'),refreshToken=fragment.get('refresh_token');if(fragment.get('type')!=='recovery'||!accessToken||!refreshToken)throw new Error('RECOVERY_LINK_INVALID');const session=saveSupabaseSession({access_token:accessToken,refresh_token:refreshToken,expires_at:Number(fragment.get('expires_at')||0)}),response=await fetch(`${SUPABASE_URL}/auth/v1/user`,{method:'PUT',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({password:String(password||'')}),cache:'no-store'}),body=await response.json().catch(()=>null);if(!response.ok)throw new Error(body?.msg||body?.error_description||body?.error||`SUPABASE_PASSWORD_HTTP_${response.status}`);location.replace(`${location.pathname}${location.search}#inicio`);return session}
export async function loginGoogle(){if(!ready){location.assign(`${location.pathname}?auth=google`);return;}const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});const result=await signInWithPopup(auth,provider);try{const idToken=GoogleAuthProvider.credentialFromResult(result)?.idToken,firebaseToken=await result.user.getIdToken(true);if(!idToken||!firebaseToken)throw new Error('SUPABASE_GOOGLE_ID_TOKEN_MISSING');const session=await supabaseGoogleLogin(idToken);await adminAuthRequest(session,firebaseToken);await notifySupabaseAuth();return session}catch(error){await signOut(auth);await clearSupabaseSession();throw error}}
export async function logout(){await Promise.allSettled([ready?signOut(auth):Promise.resolve(),clearSupabaseSession()]);await notifySupabaseAuth()}
function storedSupabaseSession(){try{const value=JSON.parse(localStorage.getItem(SUPABASE_ADMIN_SESSION_KEY)||'null');return value?.access_token&&value?.refresh_token?value:null}catch{return null}}
function saveSupabaseSession(value){if(!value?.access_token||!value?.refresh_token)throw new Error('SUPABASE_SESSION_INVALID');localStorage.setItem(SUPABASE_ADMIN_SESSION_KEY,JSON.stringify(value));return value}
async function supabaseTokenRequest(path,payload){const response=await fetch(`${SUPABASE_URL}${path}`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'}),body=await response.json().catch(()=>null);if(!response.ok)throw new Error(body?.error_description||body?.msg||body?.error||`SUPABASE_AUTH_HTTP_${response.status}`);return saveSupabaseSession(body)}
async function supabasePasswordLogin(email,password){return supabaseTokenRequest('/auth/v1/token?grant_type=password',{email:String(email||'').trim(),password:String(password||'')})}
async function supabaseGoogleLogin(idToken){return supabaseTokenRequest('/auth/v1/token?grant_type=id_token',{provider:'google',id_token:idToken})}
async function supabaseAdminSession(){let session=storedSupabaseSession();if(!session)throw new Error('SUPABASE_ADMIN_SESSION_REQUIRED');if(Number(session.expires_at||0)*1000>Date.now()+60_000)return session;session=await supabaseTokenRequest('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token});return session}
async function clearSupabaseSession(){const session=storedSupabaseSession();localStorage.removeItem(SUPABASE_ADMIN_SESSION_KEY);if(!session?.access_token)return;await fetch(`${SUPABASE_URL}/auth/v1/logout`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${session.access_token}`},cache:'no-store'}).catch(()=>{})}
async function adminAuthRequest(session,firebaseToken=''){const headers={apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${session.access_token}`,Accept:'application/json'};if(firebaseToken)headers['x-firebase-authorization']=`Bearer ${firebaseToken}`;const response=await fetch(SUPABASE_ADMIN_AUTH,{method:firebaseToken?'POST':'GET',headers,cache:'no-store'}),body=await response.json().catch(()=>null);if(!response.ok){const error=new Error(body?.error||`ADMIN_AUTH_HTTP_${response.status}`);error.status=response.status;throw error}return body?.admin}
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
async function requestRuntimeModerationWithAdminToken(request){const supabaseToken=await supabaseAdminToken();try{return await request(supabaseToken)}catch(error){if(error?.status!==401||!auth?.currentUser)throw error;const firebaseToken=await auth.currentUser.getIdToken(true);if(!firebaseToken||firebaseToken===supabaseToken)throw error;return request(firebaseToken)}}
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
async function withFreshAdminToken(operation){try{return await operation()}catch(error){if(error?.code!=='permission-denied'||!auth.currentUser)throw error;await auth.currentUser.getIdToken(true);return operation()}}
async function getAdminDocument(collectionName,documentId='admin'){return withFreshAdminToken(()=>getDoc(doc(db,collectionName,documentId)))}
export async function fetchEntities(type,max=250){if(!ready||!collections[type])return[];const snap=await withFreshAdminToken(()=>getDocs(query(collection(db,collections[type]),limit(max))));return snap.docs.map(item=>({id:item.id,...item.data()}))}
export async function fetchFirebaseEntitySample(collectionName,max=5){if(!ready||!auth?.currentUser)throw new Error('Firebase no autenticado');const safeLimit=Math.max(1,Math.min(10,Math.floor(Number(max)||5)));const snap=await withFreshAdminToken(()=>getDocs(query(collection(db,String(collectionName)),limit(safeLimit))));return snap.docs.map(item=>({documentId:item.id,data:item.data()}))}
export async function fetchFirebaseEntityAuditPage(collectionName,{cursor=null,pageSize=200}={}){if(!ready||!auth?.currentUser)throw new Error('Firebase no autenticado');const safeCollection=String(collectionName||'').trim(),safePageSize=Math.max(1,Math.min(200,Math.floor(Number(pageSize)||200)));if(!safeCollection||safeCollection.includes('/')||safeCollection.length>100)throw new Error('Colección Firebase no válida');const constraints=[orderBy(documentId())];if(cursor)constraints.push(startAfter(cursor));constraints.push(limit(safePageSize));const snap=await withFreshAdminToken(()=>getDocs(query(collection(db,safeCollection),...constraints)));return{items:snap.docs.map(item=>({documentId:item.id,data:item.data()})),cursor:snap.docs.length?snap.docs[snap.docs.length-1]:null}}
export async function fetchFirebaseEntityDocument(collectionName,documentId){if(!ready||!auth?.currentUser)throw new Error('Firebase no autenticado');const safeCollection=String(collectionName||'').trim(),safeId=String(documentId||'').trim();if(!safeCollection||!safeId||safeId.includes('/')||safeId.length>100)throw new Error('Colección o ID Firebase no válido');const snapshot=await withFreshAdminToken(()=>getDoc(doc(db,safeCollection,safeId)));return snapshot.exists()?{documentId:snapshot.id,data:snapshot.data()}:null}
export async function fetchFirebaseDocumentPath(documentPath){if(!ready||!auth?.currentUser)throw new Error('Firebase no autenticado');const safePath=String(documentPath||'').trim(),segments=safePath.split('/');if(safePath.length>1000||segments.length<2||segments.length>20||segments.length%2!==0||segments.some(part=>!part||part==='.'||part==='..'||part.length>1500))throw new Error('Ruta de documento Firebase no válida');const snapshot=await withFreshAdminToken(()=>getDoc(doc(db,...segments)));return snapshot.exists()?{documentId:snapshot.id,data:snapshot.data(),path:safePath}:null}
function searchPrefix(value){return value.trim().toLowerCase().replace(/(^|\s)\S/g,letter=>letter.toUpperCase())}
export async function countEntities(type,search=''){if(!ready||!collections[type])return 0;const ref=collection(db,collections[type]);const prefix=searchPrefix(search);const target=prefix?query(ref,orderBy('name'),startAt(prefix),endAt(prefix+'\uf8ff')):ref;return(await getCountFromServer(target)).data().count}
export async function fetchEntityPage(type,{pageSize=25,cursor=null,search=''}={}){if(!ready||!collections[type])return{items:[],cursor:null};const ref=collection(db,collections[type]);const prefix=searchPrefix(search);const constraints=[orderBy('name')];if(prefix)constraints.push(startAt(prefix),endAt(prefix+'\uf8ff'));else if(cursor)constraints.push(startAfter(cursor));constraints.push(limit(pageSize));const snap=await getDocs(query(ref,...constraints));return{items:snap.docs.map(item=>({id:item.id,...item.data()})),cursor:snap.docs.length?snap.docs[snap.docs.length-1]:null}}
function linkedValues(item,...keys){return keys.flatMap(key=>{const value=item?.[key];return Array.isArray(value)?value:value==null?[]:[value]}).map(String)}
export async function fetchCaminosForCategory(categoryId){return(await fetchEntities('caminos',1000)).filter(item=>linkedValues(item,'categoryId','categoryIds').includes(String(categoryId)))}
export async function fetchPopulationsForCamino(caminoId){return(await fetchEntities('poblaciones',5000)).filter(item=>linkedValues(item,'caminoIds','caminoId','id_camino','idCamino').includes(String(caminoId)))}
export async function fetchPopulationsForCategory(categoryId){const caminoIds=new Set((await fetchCaminosForCategory(categoryId)).flatMap(item=>linkedValues(item,'id','legacyId')));return(await fetchEntities('poblaciones',5000)).filter(item=>linkedValues(item,'caminoIds','caminoId','id_camino','idCamino').some(id=>caminoIds.has(id)))}
export async function fetchEntitiesByIds(type,ids=[]){if(!ready||!collections[type])return[];const unique=[...new Set(ids.filter(Boolean).map(String))];const results=await Promise.all(unique.map(async id=>{const snap=await getDoc(doc(db,collections[type],id));return snap.exists()?{id:snap.id,...snap.data()}:null}));return results.filter(Boolean)}
export async function fetchAccommodationsForPopulation(populationId){const id=String(populationId);return(await fetchEntities('alojamientos',2000)).filter(item=>linkedValues(item,'poblacionIds','poblacionId','legacyTid','tid').includes(id))}
export async function fetchRouteGpxPoints(assetPath){
  const source=String(assetPath||'').trim();
  if(!source||!storage)return[];
  let url;
  if(/^https?:\/\//i.test(source))url=source;
  else if(source.startsWith('/'))url=new URL(source,location.href).href;
  else{try{url=await getDownloadURL(ref(storage,source))}catch(error){url=`https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(firebaseConfig.storageBucket)}/o/${encodeURIComponent(source)}?alt=media`;console.warn('GPX: descarga autenticada no disponible; probando URL directa',error)}}
  const response=await fetch(url,{cache:'no-store'});
  if(!response.ok)throw new Error(`GPX no disponible (${response.status})`);
  const xml=await response.text(),doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.querySelector('parsererror'))throw new Error('GPX inválido');
  const nodes=[...doc.getElementsByTagNameNS('*','trkpt'),...doc.getElementsByTagName('trkpt'),...doc.getElementsByTagNameNS('*','rtept'),...doc.getElementsByTagName('rtept')],unique=[...new Set(nodes)],points=unique.map(point=>[Number(point.getAttribute('lat')),Number(point.getAttribute('lon'))]).filter(([lat,lng])=>Number.isFinite(lat)&&Number.isFinite(lng));
  if(points.length>1)return points;
  return[...xml.matchAll(/<(?:[A-Za-z_][\w.-]*:)?(?:trkpt|rtept)\b[^>]*\blat=["']([^"']+)["'][^>]*\blon=["']([^"']+)["'][^>]*>/gi)].map(match=>[Number(match[1]),Number(match[2])]).filter(([lat,lng])=>Number.isFinite(lat)&&Number.isFinite(lng))
}
export async function fetchRecentActivityLogs(max=100){if(!ready)return[];const snap=await getDocs(query(collection(db,'activityLogs'),limit(max)));return snap.docs.map(item=>({id:item.id,...item.data()}))}
export async function fetchPushCampaigns(max=100){if(!ready)return[];const snap=await getDocs(query(collection(db,'pushCampaigns'),limit(max)));return snap.docs.map(item=>({id:item.id,...item.data()}))}
export async function fetchAdminSettings(){if(!ready)return null;const snap=await getDoc(doc(db,'adminSettings','global'));return snap.exists()?snap.data():null}
export async function saveAdminSettings(settings){if(!auth.currentUser)throw new Error('Firebase no autenticado');await setDoc(doc(db,'adminSettings','global'),{...settings,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid},{merge:true})}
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
export async function fetchAccommodationRatings(accommodationId){if(!auth.currentUser)return{ratings:[],mine:null};const snap=await getDocs(collection(db,'alojamientos',String(accommodationId),'ratings'));const ratings=snap.docs.map(item=>({id:item.id,...item.data()}));return{ratings,mine:ratings.find(item=>item.userId===auth.currentUser.uid)||null}}
export async function createAccommodationRating(accommodationId,value){if(!auth.currentUser)throw new Error('Firebase no autenticado');const rating=Number(value);if(!Number.isInteger(rating)||rating<1||rating>5)throw new Error('Valoración no válida');const ref=doc(db,'alojamientos',String(accommodationId),'ratings',auth.currentUser.uid);const existing=await getDoc(ref);if(existing.exists())throw new Error('Ya existe una valoración para este alojamiento');await setDoc(ref,{userId:auth.currentUser.uid,value:rating,createdAt:serverTimestamp()});return rating}
export async function ensureDefaultCaminoCategory(){if(!auth.currentUser)return;await setDoc(doc(db,'categorias','micamino'),{id:'micamino',name:'miCamino',status:'Publicado',updatedAt:serverTimestamp()},{merge:true})}
export async function countActiveAirMessages(){return(await fetchAirMessages(500)).filter(item=>item.status==='active'&&Number(item.expiresAt||Infinity)>Date.now()).length}
export async function fetchNewsCategories(){if(!ready)return[];const snap=await getDocs(collection(db,'newsCategories'));return snap.docs.map(item=>({id:item.id,...item.data()}))}
export async function fetchNewsItems(){if(!ready)return[];const snap=await getDocs(collection(db,'news'));return snap.docs.map(item=>({id:item.id,...item.data()}))}
export async function saveNewsCategory(category){if(!auth.currentUser)throw new Error('Firebase no autenticado');const id=String(category.id||crypto.randomUUID());await setDoc(doc(db,'newsCategories',id),{...category,id,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid},{merge:true});return id}
export async function deleteNewsCategory(id){if(!auth.currentUser)throw new Error('Firebase no autenticado');await deleteDoc(doc(db,'newsCategories',String(id)))}
export async function saveNewsItem(item){if(!auth.currentUser)throw new Error('Firebase no autenticado');const id=String(item.id||crypto.randomUUID());await setDoc(doc(db,'news',id),{...item,id,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid},{merge:true});return id}
export async function deleteNewsItem(id){if(!auth.currentUser)throw new Error('Firebase no autenticado');await deleteDoc(doc(db,'news',String(id)))}
export async function publishNewsChanges(categories,items){await Promise.all(categories.map(saveNewsCategory));await Promise.all(items.map(saveNewsItem));return{categories:categories.length,items:items.length}}
export async function fetchProviderReleases(){if(!ready)return{releases:[],current:null};const current=await getDoc(doc(db,'providerSync','micamino'));const releases=await getDocs(query(collection(db,'providerSync','micamino','releases'),limit(100)));return{current:current.exists()?current.data():null,releases:releases.docs.map(item=>({id:item.id,...item.data()}))}}
export async function getProviderReleaseDownloadUrl(storagePath){if(!storage||!storagePath)throw new Error('Release sin archivo');return getDownloadURL(ref(storage,String(storagePath)))}
export async function publishProviderRelease(payload){if(!functions||!auth.currentUser)throw new Error('Firebase no autenticado');const call=httpsCallable(functions,'publishProviderRelease');return(await call({providerId:'micamino',...payload})).data}
export async function publishProviderCategoryRelease(categoryId){if(!functions||!auth.currentUser)throw new Error('Firebase no autenticado');const call=httpsCallable(functions,'publishProviderCategoryRelease');return(await call({providerId:'micamino',categoryId:String(categoryId)})).data}
export async function saveEntity(type,entity){if(!ready||!auth.currentUser)throw new Error('Firebase no autenticado');const id=String(entity.id||crypto.randomUUID());const payload={...entity,id,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid};delete payload.updated;await setDoc(doc(db,collections[type],id),payload,{merge:true});await addDoc(collection(db,'activityLogs'),{action:'entity.upsert',entityType:type,entityId:id,actorUid:auth.currentUser.uid,createdAt:serverTimestamp()});return id}
export async function uploadMedia(file,entityType,entityId){if(!file?.type?.startsWith('image/'))throw new Error('Solo imágenes');if(file.size>8*1024*1024)throw new Error('Máximo 8 MB');const target=ref(storage,`admin/${entityType}/${entityId}/${crypto.randomUUID()}-${file.name.replace(/[^a-z0-9._-]/gi,'_')}`);await uploadBytes(target,file,{contentType:file.type,customMetadata:{uploadedBy:auth.currentUser.uid}});return getDownloadURL(target)}
const MEDIA_TYPES=['image/jpeg','image/png','image/webp','image/gif','application/pdf','application/gpx+xml','application/vnd.google-earth.kml+xml','application/geo+json','application/json','text/xml','application/xml'];
function mediaDate(value){return value?.toDate?.()?.toISOString?.()||value||null}
function communityMedia(post){return(post.imageUrls||[]).filter(Boolean).map((url,index)=>({id:`community-${post.id}-${index}`,name:(post.fileNames||[])[index]||`Publicación ${post.id}`,url,storagePath:(post.storagePaths||[])[index]||url,type:'image',mimeType:'image/*',size:0,alt:post.altTexts?.[index]||post.text||'',latitude:Number.isFinite(Number(post.latitude??post.lat))?Number(post.latitude??post.lat):null,longitude:Number.isFinite(Number(post.longitude??post.lng))?Number(post.longitude??post.lng):null,locationName:post.locationName||'',entityType:'communityPost',entityId:post.id,galleryId:`community-${post.id}`,order:index,isPrimary:index===0,source:'user',authorName:post.authorDisplayName||post.authorName||'',createdAt:post.createdAt||null,managed:false}));}
export async function fetchMediaAssets(max=500){
  if(!auth.currentUser)return[];
  const[catalog,posts]=await Promise.all([
    getDocs(query(collection(db,'mediaAssets'),orderBy('createdAt','desc'),limit(max))).catch(()=>getDocs(query(collection(db,'mediaAssets'),limit(max)))),
    fetchCommunityPosts(Math.min(max,250)).catch(()=>[])
  ]);
  const managed=catalog.docs.map(item=>{const value=item.data();return{id:item.id,...value,createdAt:mediaDate(value.createdAt),updatedAt:mediaDate(value.updatedAt),managed:true}});
  const knownUrls=new Set(managed.map(item=>item.url));
  return[...managed,...posts.flatMap(communityMedia).filter(item=>!knownUrls.has(item.url))];
}
async function fileHash(file){const bytes=await file.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',bytes);return[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('')}
function mediaKind(file){return file.type.startsWith('image/')?'image':/gpx|kml|geo\+json|xml|json/i.test(file.type)||/\.(gpx|kml|geojson)$/i.test(file.name)?'gps':'document'}
export async function uploadMediaAsset(file,metadata={},replace=null){
  if(!auth.currentUser)throw new Error('Firebase no autenticado');
  const kind=mediaKind(file),allowed=MEDIA_TYPES.includes(file.type)||/\.(gpx|kml|geojson)$/i.test(file.name);
  if(!allowed)throw new Error(`Tipo no permitido: ${file.name}`);
  if(file.size>(kind==='image'?8:20)*1024*1024)throw new Error(`Archivo demasiado grande: ${file.name}`);
  const hash=await fileHash(file),duplicate=await getDocs(query(collection(db,'mediaAssets'),where('hash','==',hash),limit(1)));
  if(!duplicate.empty&&duplicate.docs[0].id!==replace?.id)return{id:duplicate.docs[0].id,...duplicate.docs[0].data(),duplicate:true};
  const id=replace?.id||crypto.randomUUID(),safeName=file.name.replace(/[^a-z0-9._-]/gi,'_'),storagePath=`admin/media/${id}/${crypto.randomUUID()}-${safeName}`,target=ref(storage,storagePath);
  await uploadBytes(target,file,{contentType:file.type||'application/octet-stream',customMetadata:{uploadedBy:auth.currentUser.uid,assetId:id,sha256:hash}});
  const url=await getDownloadURL(target),payload={name:file.name,url,storagePath,type:kind,mimeType:file.type||'application/octet-stream',size:file.size,hash,alt:'',galleryId:'general',order:Date.now(),isPrimary:false,latitude:null,longitude:null,locationName:'',entityType:'',entityId:'',source:'admin',...metadata,id,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid};
  if(!replace)payload.createdAt=serverTimestamp();
  await setDoc(doc(db,'mediaAssets',id),payload,{merge:true});
  if(replace?.storagePath&&replace.storagePath!==storagePath)await deleteObject(ref(storage,replace.storagePath)).catch(()=>{});
  await addDoc(collection(db,'activityLogs'),{action:replace?'media.replace':'media.upload',entityType:'mediaAsset',entityId:id,actorUid:auth.currentUser.uid,createdAt:serverTimestamp()});
  return{id,...payload,url,storagePath,duplicate:false};
}
export async function saveMediaAsset(id,changes){if(!auth.currentUser)throw new Error('Firebase no autenticado');const clean={...changes,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid};delete clean.id;delete clean.url;delete clean.storagePath;delete clean.hash;await setDoc(doc(db,'mediaAssets',id),clean,{merge:true});return id}
export async function deleteMediaAsset(asset){if(!auth.currentUser)throw new Error('Firebase no autenticado');if(!asset?.managed)throw new Error('El archivo de usuario se gestiona desde Comunidad');if(asset.storagePath)await deleteObject(ref(storage,asset.storagePath)).catch(error=>{if(error.code!=='storage/object-not-found')throw error});await deleteDoc(doc(db,'mediaAssets',asset.id));await addDoc(collection(db,'activityLogs'),{action:'media.delete',entityType:'mediaAsset',entityId:asset.id,actorUid:auth.currentUser.uid,createdAt:serverTimestamp()})}
export async function reorderMediaAssets(assets){if(!auth.currentUser)throw new Error('Firebase no autenticado');const batch=writeBatch(db);assets.forEach((asset,index)=>batch.set(doc(db,'mediaAssets',asset.id),{order:index,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid},{merge:true}));await batch.commit()}
export async function setPrimaryMediaAsset(asset,assets){if(!auth.currentUser)throw new Error('Firebase no autenticado');const batch=writeBatch(db);assets.filter(item=>item.managed&&item.galleryId===asset.galleryId).forEach(item=>batch.set(doc(db,'mediaAssets',item.id),{isPrimary:item.id===asset.id,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid},{merge:true}));await batch.commit()}

export async function fetchHelpContent(){
  if(!auth.currentUser)throw new Error('Firebase no autenticado');
  const snapshot=await getAdminDocument('helpContent');
  return snapshot.exists()?snapshot.data():null;
}
export async function saveHelpContent(content){
  if(!auth.currentUser)throw new Error('Firebase no autenticado');
  const categories=(content.categories||[]).map((category,categoryOrder)=>({...category,order:categoryOrder,questions:(category.questions||[]).map((question,questionOrder)=>({...question,order:questionOrder}))}));
  const base={schemaVersion:1,defaultLanguage:'es',supportedLanguages:['es','en','fr','pt','de','it','ko']};
  const adminPayload={...content,...base,categories,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid};
  const publicCategories=categories.filter(category=>category.status==='published').map(category=>({...category,questions:(category.questions||[]).filter(question=>question.status==='published')}));
  const publicPayload={...base,categories:publicCategories,updatedAt:serverTimestamp()};
  const batch=writeBatch(db),logRef=doc(collection(db,'activityLogs'));
  batch.set(doc(db,'helpContent','admin'),adminPayload);
  batch.set(doc(db,'helpContent','public'),publicPayload);
  batch.set(logRef,{action:'help.publish',entityType:'helpContent',entityId:'public',actorUid:auth.currentUser.uid,createdAt:serverTimestamp()});
  await batch.commit();
}
export async function generateHelpTranslations(fields){
  if(!auth.currentUser)throw new Error('Firebase no autenticado');
  const token=await auth.currentUser.getIdToken();
  const endpoint=`https://europe-west1-${firebaseConfig.projectId}.cloudfunctions.net/translateHelpContent`;
  const response=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({sourceLanguage:'es',targetLanguages:['en','fr','pt','de','it','ko'],fields})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.message||result.error||'No se pudieron generar las traducciones');
  return{es:fields,...result.translations};
}

export async function fetchLegalContent(){
  if(!auth.currentUser)throw new Error('Firebase no autenticado');
  const snapshot=await getAdminDocument('legalContent');
  return snapshot.exists()?snapshot.data():null;
}
export async function saveLegalContent(content,{publish=false}={}){
  if(!auth.currentUser)throw new Error('Firebase no autenticado');
  const documents=(content.documents||[]).map((item,order)=>({...item,order}));
  const base={schemaVersion:1,providerId:'micamino',categoryId:'legal',defaultLanguage:'es',supportedLanguages:['es','en','fr','pt','de','it','ko']};
  const adminPayload={...content,...base,documents,publicationStatus:publish?'published':'draft',hasUnpublishedChanges:!publish,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid};
  const publicPayload={...base,publicationStatus:'published',documents:documents.filter(item=>item.status==='published'),updatedAt:serverTimestamp()};
  const batch=writeBatch(db),logRef=doc(collection(db,'activityLogs'));
  batch.set(doc(db,'legalContent','admin'),adminPayload);
  if(publish)batch.set(doc(db,'legalContent','public'),publicPayload);
  batch.set(logRef,{action:publish?'legal.publish':'legal.save',entityType:'legalContent',entityId:publish?'public':'admin',actorUid:auth.currentUser.uid,createdAt:serverTimestamp()});
  await batch.commit();
  return adminPayload;
}

const TRAVELER_COLLECTIONS={faq:'helpContent',phones:'travelerPhones',links:'travelerLinks',recommendations:'travelerRecommendations',news:'travelerNews'};
const APP_TRAVELER_COLLECTIONS={faq:'helpContent',phones:'phoneContent',links:'linkContent',recommendations:'recommendationContent',news:'newsContent'};
function travelerCollection(type,map=TRAVELER_COLLECTIONS){const key=map[type];if(!key)throw new Error(`Tipo de contenido no valido: ${type}`);return key}
function travelerAppCollection(type){return APP_TRAVELER_COLLECTIONS[type]||travelerCollection(type)}
export async function fetchTravelerContent(type){if(!auth.currentUser)throw new Error('Firebase no autenticado');const snapshot=await getAdminDocument(travelerCollection(type));return snapshot.exists()?snapshot.data():null}
export async function saveTravelerContent(type,content){if(!auth.currentUser)throw new Error('Firebase no autenticado');const categories=(content.categories||[]).map((category,order)=>({...category,order,items:(category.items||[]).map((item,itemOrder)=>({...item,order:itemOrder}))}));const adminPayload={...content,categories,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid};const publicPayload={...content,categories:categories.filter(category=>category.status==='published').map(category=>({...category,items:category.items.filter(item=>item.status==='published')})),updatedAt:serverTimestamp()};const batch=writeBatch(db);batch.set(doc(db,travelerCollection(type),'admin'),adminPayload);batch.set(doc(db,travelerAppCollection(type),'public'),publicPayload);await batch.commit()}
export async function uploadTravelerImage(file,type,entityId){return uploadMedia(file,travelerCollection(type),entityId)}

export async function registerWebPush(){const{getMessaging,getToken,isSupported}=await import('https://www.gstatic.com/firebasejs/12.15.0/firebase-messaging.js');if(!vapidKey)throw new Error('Falta VAPID pública');if(!await isSupported())throw new Error('FCM no soportado');if(await Notification.requestPermission()!=='granted')throw new Error('Permiso denegado');const token=await getToken(getMessaging(app),{vapidKey});await setDoc(doc(db,'devices',token),{uid:auth.currentUser.uid,token,platform:'web',updatedAt:serverTimestamp()},{merge:true});return token}
export async function createPushCampaign(campaign){if(!auth.currentUser)throw new Error('Firebase no autenticado');const payload={...campaign,scheduledAt:campaign.scheduledAt?Timestamp.fromDate(new Date(campaign.scheduledAt)):null,expiresAt:campaign.expiresAt?Timestamp.fromDate(new Date(campaign.expiresAt)):null,createdBy:auth.currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};return addDoc(collection(db,'pushCampaigns'),payload)}
function realtimeItems(snapshot){const value=snapshot.val()||{};return Object.entries(value).map(([id,item])=>({id,...item})).sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0))}
export async function fetchCommunityPosts(max=100){if(!auth.currentUser)return[];return(await fetchCommunityMobileModeration({idToken:await auth.currentUser.getIdToken(true),status:'all'})).slice(0,max)}
export async function fetchAirMessages(max=100){if(!auth.currentUser)return[];return realtimeItems(await get(databaseQuery(databaseRef(realtime,'airMessages'),orderByChild('createdAt'),limitToLast(max))))}
export async function exportCommunityMigrationPayload(){if(!auth.currentUser)throw new Error('Firebase no autenticado');await auth.currentUser.getIdToken(true);const source={},denied=[];for(const [key,path] of Object.entries(COMMUNITY_EXPORT_PATHS)){try{const snapshot=await get(databaseRef(realtime,path));source[key]=snapshot.exists()?snapshot.val():null}catch(error){denied.push(`${key}:${error?.code||'unknown'}`)}}if(denied.length)throw new Error(`COMMUNITY_SOURCE_READ_FAILED:${denied.join(',')}`);return buildCommunityMigrationPayload(source)}
export async function exportAirMessageMigrationPayload(){if(!auth.currentUser)throw new Error('Firebase no autenticado');const snapshot=await get(databaseRef(realtime,'airMessages'));return buildAirMessageMigrationPayload(snapshot.exists()?snapshot.val():null)}
export async function createAirMessage(message){
  if(!auth.currentUser)throw new Error('Firebase no autenticado');
  const id=crypto.randomUUID(),createdAt=Date.now(),latitude=Number(message.latitude),longitude=Number(message.longitude),radiusMeters=Number(message.radiusMeters),expiresAt=Number(message.expiresAt);
  if(!message.title?.trim()||message.title.trim().length>80)throw new Error('Titulo no valido');
  if(!message.body?.trim()||message.body.trim().length>500)throw new Error('Mensaje no valido');
  if(!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180)throw new Error('Coordenadas no validas');
  if(!Number.isFinite(radiusMeters)||radiusMeters<25||radiusMeters>500)throw new Error('Radio no valido');
  if(!Number.isFinite(expiresAt)||expiresAt<=createdAt||expiresAt>createdAt+5*864e5)throw new Error('Validez no valida');
  const payload={
    id,title:message.title.trim(),body:message.body.trim(),authorUid:auth.currentUser.uid,
    authorName:auth.currentUser.displayName||auth.currentUser.email||'Administracion miCamino',authorRole:'admin',
    status:'active',latitude,longitude,radiusMeters,locationLabel:String(message.locationLabel||'').trim(),
    category:String(message.category||'local_info'),language:String(message.language||'es'),audience:'authenticated',
    source:'admin',reports:0,createdAt,expiresAt
  };
  await update(databaseRef(realtime,`airMessages/${id}`),payload);
  try{await addDoc(collection(db,'activityLogs'),{action:'air_message.create',entityType:'airMessage',entityId:id,actorUid:auth.currentUser.uid,createdAt:serverTimestamp()})}catch(error){console.warn('No se pudo registrar la auditoria',error)}
  return payload;
}
export async function moderateCommunityPost(id,status){if(!auth.currentUser)throw new Error('Firebase no autenticado');return moderateCommunityMobilePost({idToken:await auth.currentUser.getIdToken(true),id:String(id),status})}
export async function moderateAirMessage(id,status){if(!auth.currentUser)throw new Error('Firebase no autenticado');return update(databaseRef(realtime,`airMessages/${id}`),{status,moderatedAt:Date.now(),moderatedBy:auth.currentUser.uid})}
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
