const KEY = "allocat-wrapped-muted";

/** Per-device choice to silence Wrapped's background music. Default: sound on. */
export function readMusicMuted(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function writeMusicMuted(muted: boolean): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(KEY, muted ? "1" : "0");
  } catch {
    /* private mode: the choice lasts this session only */
  }
}
