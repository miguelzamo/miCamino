const signedRouteMediaPattern = /^https:\/\/jfkrppxqygynbldjuvjr\.supabase\.co\/storage\/v1\/object\/sign\/migration-media\//;
const supportedRouteMediaPattern = /^https:\/\/(?:influential-bit-632\.web\.app\/|miguelzamo\.github\.io\/|raw\.githubusercontent\.com\/|jfkrppxqygynbldjuvjr\.supabase\.co\/storage\/v1\/object\/public\/)/i;

export function routeImageEditState(row = {}) {
  const currentImage = String(row.image_url || row.imageUrl || row.cover_image || row.coverImage || '');
  const signedCurrentImage = signedRouteMediaPattern.test(currentImage);
  const editableImage = signedCurrentImage ? '' : currentImage;
  const initialAlt = String(row.image_alt || row.imageAlt || `Imagen de ${row.name || 'camino'}`);
  return {currentImage, signedCurrentImage, editableImage, initialAlt};
}

export function routeImageEditPatch(state, {image = '', alt = '', remove = false} = {}) {
  const nextImage = String(image ?? '').trim();
  const nextAlt = String(alt ?? '').trim();
  if (remove && nextImage) throw new Error('Quita la imagen o indica una sustituta, no ambas.');
  if (signedRouteMediaPattern.test(nextImage)) throw new Error('La URL temporal no puede guardarse como imagen.');
  if (nextImage && nextImage !== state.editableImage && !supportedRouteMediaPattern.test(nextImage)) throw new Error('URL de imagen no admitida por el catálogo.');
  const patch = {};
  if (remove) patch.image_url = '';
  else if (nextImage !== state.editableImage && (nextImage || !state.signedCurrentImage)) patch.image_url = nextImage;
  if (nextAlt !== state.initialAlt) patch.image_alt = nextAlt;
  return patch;
}
