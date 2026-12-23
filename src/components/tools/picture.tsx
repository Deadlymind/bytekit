"use client";

import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

/** Shows bytes that are a picture. The address lives only as long as the picture is on the page. */
export function Picture({ bytes, mime, alt }: { bytes: Uint8Array; mime: string; alt: string }) {
  useLocale();
  const [shown, setShown] = useState<{ url: string; width: number; height: number } | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));
    let wanted = true;
    const image = new Image();
    image.onload = () => {
      if (!wanted) return;
      setBroken(false);
      setShown({ url, width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      if (wanted) setBroken(true);
    };
    image.src = url;
    return () => {
      wanted = false;
      URL.revokeObjectURL(url);
    };
  }, [bytes, mime]);
  if (broken) return <p>{t("This browser cannot show the picture. Save it to open it elsewhere.")}</p>;
  if (!shown) return null;
  return (
    <figure className={own.picture}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture from this device, nothing to optimise */}
      <img src={shown.url} alt={alt} />
      <figcaption translate="no">
        {shown.width} × {shown.height}
      </figcaption>
    </figure>
  );
}

/** The first bytes of something that is not text. */
export function FirstBytes({ bytes, most = 192 }: { bytes: Uint8Array; most?: number }) {
  useLocale();
  const pairs = [...bytes.subarray(0, most)].map((byte) => byte.toString(16).padStart(2, "0"));
  return (
    <p className={own.bytes} translate="no" dir="ltr" aria-label={t("The first bytes in hexadecimal")}>
      {pairs.join(" ")}
      {bytes.length > most ? " …" : ""}
    </p>
  );
}
