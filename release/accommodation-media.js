const ALLOWED_ACCOMMODATION_IMAGE_HOSTS=new Set([
  'r-ec.bstatic.com','q-ec.bstatic.com','www.micaminodesantiago.org',
  'raw.githubusercontent.com','www.aucoeurduchemin.org',
  'www.paroisse-saint-jean-pied-de-port.com','www.refuge-orisson.com'
]);

export function safeAccommodationImage(value){
  const raw=String(value||'').trim();
  if(!raw)return'';
  let url;
  try{url=new URL(raw)}catch{return''}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.port||
    !ALLOWED_ACCOMMODATION_IMAGE_HOSTS.has(url.hostname.toLowerCase()))return'';
  url.protocol='https:';
  return url.href;
}

export function accommodationGalleryImages(record){
  const raw=[record?.image_url,...(Array.isArray(record?.image_urls)?record.image_urls:[])];
  return [...new Set(raw.map(safeAccommodationImage).filter(Boolean))];
}

export function safeAccommodationBookingUrl(value){
  const raw=String(value||'').trim();
  if(!raw)return'';
  let url;
  try{url=new URL(raw)}catch{return''}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return'';
  const host=url.hostname.toLowerCase();
  if(url.protocol==='http:'&&(host==='booking.com'||host.endsWith('.booking.com'))){
    url.protocol='https:';
    return url.href;
  }
  return url.protocol==='https:'?url.href:'';
}

export function displayAccommodationPrice(value){
  const text=String(value??'').trim();
  return /^consultar(?:\s+consultar)+$/i.test(text)?'Consultar':text;
}
