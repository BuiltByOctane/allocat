"use client";

import { Capacitor } from "@capacitor/core";
import { Download, RotateCcw, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics/client";
import { coinFor } from "@/lib/wrapped/card-token";
import type { WrappedPayload } from "@/lib/wrapped/payload";
import { CardArt } from "./CardArt";
import { domCardFonts } from "./fonts";
import s from "./wrapped.module.css";

const W = 360;
const H = 640;

/** Fits the 360×640 card into the space left above the buttons. */
function useFitScale() {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      setScale(Math.min((width - 32) / W, height / H));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, scale };
}

type Method = "share_sheet" | "download" | "browser";

/** Final slide: the envelope opens, then Share / Save. */
export function Reveal({ data, onReplay }: { data: WrappedPayload; onReplay: () => void }) {
  const { ref, scale } = useFitScale();
  const [busy, setBusy] = useState(false);
  const native = Capacitor.isNativePlatform();
  const [canShareFiles, setCanShareFiles] = useState(false);

  useEffect(() => {
    try {
      const probe = new File([new Blob()], "x.png", { type: "image/png" });
      setCanShareFiles(!native && typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] }));
    } catch {
      setCanShareFiles(false);
    }
  }, [native]);

  const done = (method: Method) => track("wrapped_shared", { method, persona: data.persona.id });
  const absolute = () => new URL(data.shareUrl, window.location.origin).toString();

  async function share() {
    if (busy) return;
    setBusy(true);
    try {
      if (native) {
        const { Browser } = await import("@capacitor/browser");
        await Browser.open({ url: absolute() });
        done("browser");
        return;
      }
      const blob = await (await fetch(data.shareUrl)).blob();
      const file = new File([blob], "allocat-wrapped-2026.png", { type: "image/png" });
      if (canShareFiles) {
        try {
          await navigator.share({ files: [file], title: "My 2026, wrapped" });
          done("share_sheet");
          return;
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
        }
      }
      download(blob);
      done("download");
    } catch (err) {
      console.warn("[wrapped] share failed:", err);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      download(await (await fetch(data.shareUrl)).blob());
      done("download");
    } catch (err) {
      console.warn("[wrapped] save failed:", err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.revealStage}>
      <div className={s.cardBox} ref={ref}>
        {scale > 0 && (
          <div style={{ position: "relative", width: W * scale, height: H * scale }}>
            <div className={s.cardScaler} style={{ width: W, height: H, transform: `scale(${scale})` }}>
              <CardArt
                persona={data.persona}
                card={data.card}
                scale={1}
                fonts={domCardFonts}
                anim={{ letter: s.letter, pop: s.pop }}
                images={{
                  back: "/wrapped/layers/back.jpg",
                  card: "/wrapped/layers/card.png",
                  front: "/wrapped/layers/front.png",
                  logo: "/wrapped/logo.svg",
                  star: "/wrapped/3d/star.png",
                  trophy: "/wrapped/3d/trophy.png",
                  coin: coinFor(data.stats.currency),
                  heroIcon: data.card.hero?.kind === "spends" ? "/wrapped/3d/tick.png" : "/wrapped/3d/clock.png",
                }}
              />
            </div>
          </div>
        )}
      </div>

      <div className={s.actions}>
        {native ? (
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={share} disabled={busy}>
            <Download size={18} strokeWidth={2.4} /> Save image
          </button>
        ) : (
          <>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={share} disabled={busy}>
              <Share2 size={18} strokeWidth={2.4} /> Share
            </button>
            <button type="button" className={`${s.btn} ${s.btnSecondary}`} onClick={save} disabled={busy}>
              <Download size={18} strokeWidth={2.4} /> Save
            </button>
          </>
        )}
        <button type="button" aria-label="Replay" className={`${s.btn} ${s.btnSecondary}`} style={{ flex: "0 0 50px" }} onClick={onReplay}>
          <RotateCcw size={18} strokeWidth={2.4} />
        </button>
      </div>
      {native && <div className={s.hint}>Opens in your browser. Long-press the image to save or share it.</div>}
    </div>
  );
}

function download(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "allocat-wrapped-2026.png";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
