/**
 * Resolves static public asset paths against Vite's BASE_URL
 * so images load cleanly both locally (/) and on GitHub Pages (/ColorAI/).
 */
export function resolveAssetUrl(path?: string): string | undefined {
  if (!path) return path;
  if (path.startsWith('data:') || path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:')) {
    return path;
  }
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  if (cleanPath.startsWith(normalizedBase.replace(/^\//, '')) && normalizedBase !== '/') {
    return `/${cleanPath}`;
  }
  return `${normalizedBase}${cleanPath}`;
}
