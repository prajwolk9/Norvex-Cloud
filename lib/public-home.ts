export function hostnameOnly(value: string | null | undefined): string {
  if (!value) return "";
  const first = value.split(",")[0]?.trim();
  if (!first) return "";
  try {
    return new URL(first.includes("://") ? first : `http://${first}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}
