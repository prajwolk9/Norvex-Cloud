export function canonicalOrigin(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function allowedOrigins(
  appUrl: string | undefined = process.env.NC_APP_URL || "http://localhost:3002",
  configured: string | undefined = process.env.NC_ALLOWED_ORIGINS,
): Set<string> {
  const origins = new Set<string>();
  const appOrigin = canonicalOrigin(appUrl);
  if (appOrigin) origins.add(appOrigin);
  for (const value of configured?.split(",") ?? []) {
    const origin = canonicalOrigin(value);
    if (origin) origins.add(origin);
  }
  return origins;
}

export function isAllowedRequestOrigin(
  origin: string | null,
  appUrl: string | undefined = process.env.NC_APP_URL || "http://localhost:3002",
  configured: string | undefined = process.env.NC_ALLOWED_ORIGINS,
): boolean {
  const normalized = canonicalOrigin(origin);
  return !!normalized && allowedOrigins(appUrl, configured).has(normalized);
}
