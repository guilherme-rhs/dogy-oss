import { useEffect, useRef, useState } from "react";
import { Loader } from "@mantine/core";
import { PreviewError } from "./preview-states";
import classes from "./file-preview.module.css";

// Dogy: shows a Word file with docx-preview (Apache-2.0). The pages are drawn inside a
// shadow root, so the document's own styles cannot change the rest of the Dogy.

const BASE_CSS = `
:host { display: block; }
.docx-wrapper { background: transparent !important; padding: 12px 0 !important; align-items: center; }
.docx-wrapper > section.docx { margin-bottom: 12px !important; box-shadow: 0 1px 3px rgba(0,0,0,.18) !important; }
.fit { transform-origin: top left; }
`;

const SAFE_LINK = /^(https?:|mailto:|#)/i;

// Only web, e-mail and in-document links stay clickable.
export function sanitizeLinks(root: ParentNode) {
  for (const a of Array.from(root.querySelectorAll("a"))) {
    const href = a.getAttribute("href") ?? "";
    if (!SAFE_LINK.test(href.trim())) {
      a.removeAttribute("href");
      continue;
    }
    if (!href.startsWith("#")) {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    }
  }
}

export default function DocxViewer({ data }: { data: ArrayBuffer }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let alive = true;
    setStatus("loading");

    const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    root.replaceChildren();
    const base = document.createElement("style");
    base.textContent = BASE_CSS;
    const styles = document.createElement("div");
    const fit = document.createElement("div");
    fit.className = "fit";
    const body = document.createElement("div");
    fit.append(body);
    root.append(base, styles, fit);

    // Pages keep their real width and are scaled down to fit the panel.
    const resize = () => {
      const page = body.querySelector<HTMLElement>("section.docx");
      if (!page) return;
      const pageWidth = page.offsetWidth + 24;
      const scale = Math.min(1, host.clientWidth / pageWidth);
      fit.style.transform = scale < 1 ? `scale(${scale})` : "";
      fit.style.width = scale < 1 ? `${100 / scale}%` : "";
      host.style.height = scale < 1 ? `${Math.ceil(fit.offsetHeight * scale)}px` : "";
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    import("docx-preview")
      .then(({ renderAsync }) =>
        renderAsync(data, body, styles, {
          className: "docx",
          inWrapper: true,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          renderComments: false,
          renderChanges: false,
          // Embedded web pages inside the document are never shown.
          renderAltChunks: false,
          useBase64URL: true,
          experimental: false,
        }),
      )
      .then(() => {
        if (!alive) return;
        sanitizeLinks(body);
        setStatus("ready");
        requestAnimationFrame(resize);
      })
      .catch(() => alive && setStatus("failed"));

    return () => {
      alive = false;
      observer.disconnect();
      root.replaceChildren();
    };
  }, [data]);

  return (
    <>
      {status === "loading" && (
        <div className={classes.center}>
          <Loader size="sm" />
        </div>
      )}
      {status === "failed" && <PreviewError />}
      <div ref={hostRef} className={classes.docxHost} hidden={status === "failed"} />
    </>
  );
}
