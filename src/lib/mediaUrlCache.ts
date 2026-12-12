const TTL_SECONDS = 3600;
// Re-sign well before expiry; reusing the URL in between stops media reloading on refresh.
const REUSE_MS = 45 * 60 * 1000;

const cache = new Map<string, { url: string; at: number }>();

export async function getSignedMediaUrl(mediaPath: string): Promise<string> {
  const hit = cache.get(mediaPath);
  if (hit && Date.now() - hit.at < REUSE_MS) return hit.url;
  try {
    const res = await fetch("/api/media/signed-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ media_path: mediaPath, expires_in: TTL_SECONDS }),
    });
    if (!res.ok) return "";
    const json = (await res.json()) as { signed_url?: string };
    if (!json.signed_url) return "";
    cache.set(mediaPath, { url: json.signed_url, at: Date.now() });
    return json.signed_url;
  } catch {
    return "";
  }
}
