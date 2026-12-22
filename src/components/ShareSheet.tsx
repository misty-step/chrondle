"use client";

import { useRef, useState, useEffect } from "react";
import { cardContent, type CardData } from "@/lib/scorecard";
import { playSound } from "@/lib/sound/soundEngine";

async function draw(canvas: HTMLCanvasElement, data: CardData) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const image = new Image();
  image.src = "/edition.jpg";
  const fonts = getComputedStyle(document.documentElement);
  const face = fonts.getPropertyValue("--mb-display").trim() || "Georgia,serif";
  const mono = fonts.getPropertyValue("--mb-mono").trim() || "monospace";
  await Promise.all([
    image.decode(),
    document.fonts.load("400 96px " + face),
    document.fonts.load("500 30px " + mono),
  ]);
  ctx.fillStyle = "#f7efde";
  ctx.fillRect(0, 0, 1080, 1080);
  const ink = "#10363a",
    color = data.mode === "Classic" ? "#195c52" : data.mode === "Order" ? "#80451c" : "#ab411b";
  const line = (
    str: string,
    x: number,
    y: number,
    size: number,
    font: string,
    fill = ink,
    width = 924,
  ) => {
    ctx.font = (font === face ? "400 " : "500 ") + size + "px " + font;
    ctx.fillStyle = fill;
    ctx.fillText(str, x, y, width);
  };
  const row = ["Classic", "Order", "Table"].indexOf(data.mode);
  ctx.drawImage(image, 0, row * 512 + 60, 1024, 392, 0, 0, 1080, 414);
  line("Chrondle", 66, 546, 116, face);
  ctx.textAlign = "right";
  line(
    (data.mode + (data.number ? "  #" + data.number : "")).toUpperCase(),
    1007,
    532,
    36,
    mono,
    color,
    460,
  );
  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  ctx.fillRect(70, 586, 937, 3);
  ctx.fillRect(70, 594, 937, 1);
  line(data.summary, 68, 737, 106, face, color);
  const [first, second] = data.detail.split("\n");
  line(first, 72, 822, 36, mono);
  if (second) line(second, 72, 901, 42, mono, color);
  ctx.fillStyle = ink;
  ctx.fillRect(70, 951, 937, 2);
  if (data.seal) {
    ctx.textAlign = "right";
    line("✦ " + data.seal.toUpperCase(), 1008, 1027, 30, mono, "#984019", 500);
    ctx.textAlign = "left";
  }
  line(
    cardContent(data, location.origin).url.replace(/^https?:\/\/(www\.)?/, ""),
    72,
    1027,
    34,
    mono,
    ink,
    data.seal ? 398 : 924,
  );
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((file) => (file ? resolve(file) : reject(new Error("No card"))), "image/png"),
  );
}

export function ShareSheet({
  data,
  label = "Share result",
  primary = !data.invite,
}: {
  data: CardData;
  label?: string;
  primary?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [manual, setManual] = useState(false);
  const [failed, setFailed] = useState(false);
  const { copy, title, text, promise, url } = cardContent(data, globalThis.location?.origin);
  const [href, setHref] = useState("");
  useEffect(() => {
    if (!file) return;
    const object = URL.createObjectURL(file);
    setHref(object);
    return () => URL.revokeObjectURL(object);
  }, [file]);
  function show() {
    playSound("press");
    setOpen(true);
    setManual(false);
    setFailed(false);
    setMessage("");
    setFile(null);
    setHref("");
    dialog.current?.showModal();
    if (canvas.current)
      void draw(canvas.current, data)
        .then((blob) =>
          setFile(
            new File([blob], "chrondle-" + data.mode.toLowerCase() + ".png", { type: blob.type }),
          ),
        )
        .catch(() => setFailed(true));
  }
  async function copyText() {
    try {
      await navigator.clipboard.writeText(copy);
      setMessage("Copied");
      playSound("chime");
    } catch {
      setManual(true);
      setMessage("Select the text to copy it.");
    }
  }
  async function send(image = false) {
    const payload: ShareData = { title, text: text + "\n" + promise, url };
    if (image && file) payload.files = [file];
    try {
      await navigator.share(payload);
      setMessage("Shared");
    } catch (error) {
      if ((error as Error)?.name !== "AbortError")
        setMessage("Sharing unavailable. Copy the text or save the card.");
    }
  }
  const native = open && typeof navigator.share === "function";
  let files = false;
  try {
    files = !!(native && file && navigator.canShare?.({ files: [file], title, text, url }));
  } catch {
    /* Text is still available. */
  }
  return (
    <>
      <button
        type="button"
        className={!primary ? "press" : data.invite ? "ink-btn" : "ink-btn open-share"}
        onClick={show}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-label={label}
        className="share-page"
        onClose={() => {
          setOpen(false);
          setFile(null);
        }}
        onPointerDown={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div>
          <header>
            <h2>{label}</h2>
            <button
              type="button"
              aria-label="Close share sheet"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </header>
          <canvas width="1080" height="1080" ref={canvas} aria-label={copy} hidden={failed} />
          {failed && <p className="share-copy">{copy}</p>}
          <div className="share-actions">
            {native && (
              <button type="button" className="ink-btn" onClick={() => void send(files)}>
                {files ? "Share card" : "Share"}
              </button>
            )}
            <button
              type="button"
              className={native ? "press" : "ink-btn"}
              onClick={() => void copyText()}
            >
              Copy text
            </button>
            {href && (
              <a className="press" href={href} download={file?.name}>
                Save image
              </a>
            )}
            {data.invite && (
              <button
                type="button"
                className="press"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    setMessage("Link copied");
                  } catch {
                    setManual(true);
                  }
                }}
              >
                Copy link
              </button>
            )}
          </div>
          {manual && (
            <textarea
              readOnly
              aria-label="Share text"
              value={copy}
              onFocus={(e) => e.currentTarget.select()}
            />
          )}
          <p role="status">{message}</p>
        </div>
      </dialog>
    </>
  );
}
