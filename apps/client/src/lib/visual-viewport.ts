/**
 * Keeps `--visual-height` and `--visual-top` equal to the part of the page
 * above the on-screen keyboard, so dialogs can end there. Browsers that shrink
 * the page themselves need nothing, and a zoomed page keeps the full size.
 */
export function trackVisualViewport() {
  const viewport = window.visualViewport;
  if (!viewport) return;

  const update = () => {
    const { style } = document.documentElement;
    const keyboard = window.innerHeight - viewport.height;
    if (Math.abs(viewport.scale - 1) < 0.01 && keyboard > 100) {
      style.setProperty("--visual-height", `${viewport.height}px`);
      style.setProperty("--visual-top", `${viewport.offsetTop}px`);
    } else {
      style.removeProperty("--visual-height");
      style.removeProperty("--visual-top");
    }
  };
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
}
