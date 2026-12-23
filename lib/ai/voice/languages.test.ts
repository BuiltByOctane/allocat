import { describe, expect, it } from "vitest";
import { toVoiceLanguage, VOICE_LANGUAGES, voiceLanguageName } from "./languages";

describe("voice languages", () => {
  it("lists Auto first, then the ten spoken languages", () => {
    expect(VOICE_LANGUAGES).toHaveLength(11);
    expect(VOICE_LANGUAGES[0].code).toBe("auto");
    expect(VOICE_LANGUAGES.map((l) => l.code)).toEqual(["auto", "en", "hi", "ta", "te", "kn", "ml", "bn", "mr", "gu", "pa"]);
  });

  it("reads a known code and turns anything else into auto", () => {
    expect(toVoiceLanguage("ml")).toBe("ml");
    expect(toVoiceLanguage("xx")).toBe("auto");
    expect(toVoiceLanguage("")).toBe("auto");
    expect(toVoiceLanguage(undefined)).toBe("auto");
    expect(toVoiceLanguage(42)).toBe("auto");
  });

  it("names a language", () => {
    expect(voiceLanguageName("ml")).toBe("Malayalam");
  });
});
