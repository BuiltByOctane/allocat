"use client";

import { Capacitor } from "@capacitor/core";
import { Icon } from "@/components/ui/Icon";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics/client";
import { fetchCardFile } from "@/lib/wrapped/share";
import type { WrappedPayload } from "@/lib/wrapped/payload";
import { CardArt } from "./CardArt";
import { sfxDing } from "./sfx";
import { domCardFonts } from "./fonts";
import { fz } from "./FitCanvas";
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
  const native = Capacitor.isNativePlatform();
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Web: fetch the PNG as soon as the reveal shows, so the Share tap can call
  // navigator.share with no await before it (Safari drops the user gesture
  // across an await, which turned Share into a download on iPhone).
  useEffect(() => {
    if (native) return;
    let live = true;
    fetchCardFile(data.shareUrl)
      .then((f) => live && setFile(f))
      .catch((err) => {
        console.warn("[wrapped] share card unavailable:", err);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [native, data.shareUrl, attempt]);

  const canShareFiles =
    !native && !!file && typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

  const done = (method: Method) => {
    sfxDing();
    track("wrapped_shared", { method, persona: data.persona.id });
  };

  function share() {
    if (native) {
      void import("@capacitor/browser")
        .then(({ Browser }) => Browser.open({ url: new URL(data.shareUrl, window.location.origin).toString() }))
        .then(() => done("browser"))
        .catch((err) => console.warn("[wrapped] open in browser failed:", err));
      return;
    }
    if (!file) return;
    if (canShareFiles) {
      navigator
        .share({ files: [file], title: "My 2026, wrapped" })
        .then(() => done("share_sheet"))
        .catch((e: Error) => {
          if (e.name !== "AbortError") console.warn("[wrapped] share failed:", e);
        });
      return;
    }
    download(file);
    done("download");
  }

  function save() {
    if (!file) return;
    download(file);
    done("download");
  }

  const retry = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };
  const preparing = !native && !file && !failed;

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
                fontUnit={fz}
                fonts={domCardFonts}
                anim={{ rise: s.up, pop: s.pop }}
                images={{
                  back: "/wrapped/layers/back.jpg",
                  logoLight: "/wrapped/logo-white.svg",
                  coin: "/wrapped/coins/rupee.png",
                }}
              />
            </div>
          </div>
        )}
      </div>

      <div className={s.actions}>
        {native ? (
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={share}>
            <Icon name="solar:download-minimalistic-linear" style={{ fontSize: 18 }} /> Save image
          </button>
        ) : failed ? (
          <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={retry}>
            <Icon name="solar:restart-linear" style={{ fontSize: 18 }} /> Try again
          </button>
        ) : (
          <>
            <button type="button" className={`${s.btn} ${s.btnPrimary}`} onClick={share} disabled={preparing}>
              <Icon name="solar:share-linear" style={{ fontSize: 18 }} /> {preparing ? "Preparing…" : "Share"}
            </button>
            <button type="button" className={`${s.btn} ${s.btnSecondary}`} onClick={save} disabled={preparing}>
              <Icon name="solar:download-minimalistic-linear" style={{ fontSize: 18 }} /> Save
            </button>
          </>
        )}
        <button type="button" aria-label="Replay" className={`${s.btn} ${s.btnSecondary}`} style={{ flex: "0 0 50px" }} onClick={onReplay}>
          <Icon name="solar:restart-linear" style={{ fontSize: 18 }} />
        </button>
      </div>
      {native && <div className={s.hint}>Opens in your browser. Long-press the image to save or share it.</div>}
      {failed && <div className={s.hint}>Couldn&apos;t prepare your image. Check your connection.</div>}
    </div>
  );
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
