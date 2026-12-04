export const CARD_FILE_NAME = "allocat-wrapped-2026.png";

/**
 * Fetch the share PNG as a File. Throws on any non-image answer (expired link
 * 404, rate limit 429, renderer 500, an HTML error page) so the UI never
 * shares or saves a broken file named .png.
 */
export async function fetchCardFile(url: string, fetchImpl: typeof fetch = fetch): Promise<File> {
  const res = await fetchImpl(url);
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/png")) {
    throw new Error(`share card unavailable (${res.status} ${type})`);
  }
  return new File([await res.blob()], CARD_FILE_NAME, { type: "image/png" });
}
