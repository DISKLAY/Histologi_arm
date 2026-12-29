export function publicUrl(path: string): string {
  const configuredBase = import.meta.env.BASE_URL || '/';
  const base = configuredBase.endsWith('/') ? configuredBase : `${configuredBase}/`;
  return `${base}${path.replace(/^\//, '')}`;
}

export function assetUrl(path: string): string {
  return publicUrl(`offline/${path}`);
}

export function licenseUrl(path: string): string {
  return publicUrl(`licenses/${path}`);
}
