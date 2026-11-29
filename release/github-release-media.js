const SECTIONS = new Set(['caminos', 'faqs', 'enlaces', 'telefonos', 'noticias', 'legal']);
const MAX_BYTES = 512 * 1024;
const WEBP_SITE = 'https://miguelzamo.github.io/miCamino/release/micamino/media/';

export async function optimizeReleaseImage(file, section) {
  if (!SECTIONS.has(section) || !file || file.size < 1 || file.size > 8 * 1024 * 1024
      || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Selecciona un PNG, JPG o WebP de hasta 8 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const limit = section === 'caminos' || section === 'noticias' ? 1600 : 960;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    for (const [maxEdge, quality] of [[limit, 0.82], [limit, 0.70], [Math.floor(limit * 0.75), 0.70]]) {
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
      if (image?.type === 'image/webp' && image.size <= MAX_BYTES) return image;
    }
    throw new Error('No se pudo generar un WebP de hasta 512 KB.');
  } finally {
    bitmap.close();
  }
}

export async function requestReleaseImage({file, section, token, endpoint, fetchImpl = fetch}) {
  if (!token || !SECTIONS.has(section) || file?.type !== 'image/webp' || !file.size || file.size > MAX_BYTES) {
    throw new Error('Imagen o sesión administrativa inválida.');
  }
  const response = await fetchImpl(`${endpoint}?section=${section}`, {
    method: 'POST',
    headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'image/webp'},
    body: file,
  });
  const body = await response.json().catch(() => null);
  if (body?.error === 'RELEASE_IMAGE_GITHUB_NOT_CONFIGURED') {
    throw new Error('La publicación de imágenes en GitHub aún no está configurada.');
  }
  if (!response.ok) throw new Error(body?.error || `Error de GitHub (${response.status})`);
  const image = body?.image;
  if (!/^[a-f0-9]{64}$/.test(image?.sha256 ?? '') || image.bytes !== file.size
      || image.url !== `${WEBP_SITE}${section}/${image.sha256}.webp`) {
    throw new Error('La respuesta no identifica la imagen WebP solicitada.');
  }
  return image;
}
