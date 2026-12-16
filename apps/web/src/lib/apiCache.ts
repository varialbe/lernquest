const CACHEABLE_API_ROUTES = [
  /^levels\//,
  /^knowledge\//,
  /^path$/,
  /^me$/,
  /^config$/,
  /^shop$/,
  /^practice$/,
  /^v2\/(?:levels\/|free\/levels\/|practice$)/,
] as const;

/** Recognizes authenticated GET paths whose localized responses may be kept for offline use. */
export function isCacheableApiPath(pathname: string, base: string): boolean {
  const basePath = base.endsWith('/') ? base : `${base}/`;
  if (!pathname.startsWith(basePath)) return false;
  const relativePath = pathname.slice(basePath.length);
  if (!relativePath.startsWith('api/')) return false;
  const route = relativePath.slice('api/'.length);
  return CACHEABLE_API_ROUTES.some((pattern) => pattern.test(route));
}
