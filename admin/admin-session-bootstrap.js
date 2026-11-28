(()=>{
  if(window.__adminAuthRecoveryBootstrap){window.__micaminoAdminBootstrap=Promise.resolve(null);return}
  const url='https://jfkrppxqygynbldjuvjr.supabase.co',key='sb_publishable_Ycx6BD88Z4-3eSXWVxpxAA_taY6kEA7',sessionKey='micamino-supabase-admin-session-v1',adminUrl=`${url}/functions/v1/admin-auth`;
  const fail=(code,status=0)=>{const error=new Error(code);error.status=status;return error};
  const request=async(input,init={})=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),60000);try{return await fetch(input,{...init,signal:controller.signal})}catch(error){if(error?.name==='AbortError')throw fail('SUPABASE_AUTH_TIMEOUT',408);throw error}finally{clearTimeout(timer)}};
  const read=()=>{try{const value=JSON.parse(localStorage.getItem(sessionKey)||'null');return value?.access_token&&value?.refresh_token?value:null}catch{return null}};
  const save=value=>{if(!value?.access_token||!value?.refresh_token)throw fail('SUPABASE_SESSION_INVALID');localStorage.setItem(sessionKey,JSON.stringify(value));return value};
  const refresh=async session=>{
    if(Number(session.expires_at||0)*1000>Date.now()+60_000)return session;
    const response=await request(`${url}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token}),cache:'no-store'}),body=await response.json().catch(()=>null);
    if(!response.ok)throw fail(body?.error_description||body?.msg||body?.error||'SUPABASE_SESSION_REFRESH_FAILED',response.status);
    return save(body);
  };
  window.__micaminoAdminBootstrap=(async()=>{
    const stored=read();
    if(!stored)return null;
    let session;
    try{session=await refresh(stored)}catch(error){localStorage.removeItem(sessionKey);if(error?.status===401)return null;throw error}
    const response=await request(adminUrl,{headers:{apikey:key,Authorization:`Bearer ${session.access_token}`,Accept:'application/json'},cache:'no-store'}),body=await response.json().catch(()=>null);
    if(!response.ok){
      if(response.status===401){localStorage.removeItem(sessionKey);return null}
      throw fail(body?.error||`ADMIN_AUTH_HTTP_${response.status}`,response.status);
    }
    if(!body?.admin)throw fail('ADMIN_REQUIRED',403);
    return {admin:body.admin,accessToken:session.access_token};
  })();
})();
