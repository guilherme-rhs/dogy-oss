import { CSSProperties, Fragment, useEffect, useState } from "react";
import { Badge, Loader } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  freePresentation,
  Presentation,
  readPresentation,
  Slide,
  SlideItem,
  SlideParagraph,
} from "./pptx-reader";
import { PreviewError } from "./preview-states";
import classes from "./file-preview.module.css";

const EMU_PER_PT = 12700;

type Scale = { width: number; height: number; widthPt: number };

// Sizes follow the slide width (cqw), so text keeps its place at any panel width.
function cqw(pt: number, scale: Scale) {
  return `${((pt / scale.widthPt) * 100).toFixed(4)}cqw`;
}

function pct(v: number, total: number) {
  return `${((v / total) * 100).toFixed(4)}%`;
}

function fontStack(font?: string) {
  if (!font) return undefined;
  return `"${font.replace(/["\\;{}]/g, "")}", Calibri, Carlito, Arial, sans-serif`;
}

function Paragraphs({
  paragraphs,
  scale,
  fontScale = 1,
}: {
  paragraphs: SlideParagraph[];
  scale: Scale;
  fontScale?: number;
}) {
  return (
    <>
      {paragraphs.map((p, i) => {
        const size = cqw(p.sizePt * fontScale, scale);
        const empty = !p.runs.some((r) => r.text !== "");
        return (
          <p
            key={i}
            className={classes.slideText}
            style={{
              textAlign: p.align,
              fontSize: size,
              paddingLeft: p.level ? cqw(p.level * 24, scale) : undefined,
            }}
          >
            {p.bullet && <span className={classes.slideBullet}>{p.bullet}</span>}
            {empty
              ? "\u00a0"
              : p.runs.map((r, j) => (
                  <Fragment key={j}>
                    <span
                      style={{
                        fontSize: cqw(r.sizePt * fontScale, scale),
                        fontWeight: r.bold ? 700 : undefined,
                        fontStyle: r.italic ? "italic" : undefined,
                        textDecoration:
                          [r.underline && "underline", r.strike && "line-through"]
                            .filter(Boolean)
                            .join(" ") || undefined,
                        color: r.color,
                        fontFamily: fontStack(r.font),
                      }}
                    >
                      {r.text}
                    </span>
                    {r.breakAfter && <br />}
                  </Fragment>
                ))}
          </p>
        );
      })}
    </>
  );
}

function SlideItemView({ item, scale }: { item: SlideItem; scale: Scale }) {
  const { t } = useTranslation();
  const style: CSSProperties = {
    left: pct(item.x, scale.width),
    top: pct(item.y, scale.height),
    width: pct(item.w, scale.width),
    height: pct(item.h, scale.height),
    transform: item.rot ? `rotate(${item.rot}deg)` : undefined,
  };

  if (item.kind === "image") {
    if (!item.src) {
      return (
        <div className={`${classes.slideItem} ${classes.slideMissing}`} style={style}>
          {t("Picture")}
        </div>
      );
    }
    return (
      <div className={classes.slideItem} style={style}>
        <img className={classes.slideImage} src={item.src} alt="" draggable={false} />
      </div>
    );
  }

  if (item.kind === "table") {
    return (
      <div className={classes.slideItem} style={style}>
        <table className={classes.slideTable}>
          <tbody>
            {item.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>
                    <Paragraphs paragraphs={cell} scale={scale} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (item.kind === "other") {
    const label =
      item.label === "chart" ? t("Chart") : item.label === "diagram" ? t("Diagram") : t("Object");
    return (
      <div className={`${classes.slideItem} ${classes.slideMissing}`} style={style}>
        {t("{{what}} (not shown in the preview)", { what: label })}
      </div>
    );
  }

  const justify =
    item.anchor === "middle" ? "center" : item.anchor === "bottom" ? "flex-end" : "flex-start";
  return (
    <div
      className={classes.slideItem}
      style={{
        ...style,
        justifyContent: justify,
        backgroundColor: item.fill,
        backgroundImage: item.image ? `url("${item.image}")` : undefined,
        border: item.line ? `max(1px, ${cqw(item.lineWidthPt ?? 0.75, scale)}) solid ${item.line}` : undefined,
        borderRadius: item.geometry === "ellipse" ? "50%" : item.geometry === "round" ? "8%" : undefined,
        padding: `${pct(item.insets.t, scale.width)} ${pct(item.insets.r, scale.width)} ${pct(item.insets.b, scale.width)} ${pct(item.insets.l, scale.width)}`,
      }}
    >
      {item.paragraphs.length > 0 && (
        <div>
          <Paragraphs paragraphs={item.paragraphs} scale={scale} fontScale={item.fontScale} />
        </div>
      )}
    </div>
  );
}

function SlideView({ slide, scale, total }: { slide: Slide; scale: Scale; total: number }) {
  const { t } = useTranslation();
  return (
    <section aria-label={t("Slide {{n}} of {{total}}", { n: slide.number, total })}>
      <div className={classes.slideLabel}>
        <span>{t("Slide {{n}} of {{total}}", { n: slide.number, total })}</span>
        {slide.hidden && (
          <Badge size="xs" variant="light" color="gray">
            {t("Hidden slide")}
          </Badge>
        )}
      </div>
      <div
        className={classes.slide}
        style={{
          aspectRatio: `${scale.width} / ${scale.height}`,
          backgroundColor: slide.background.color,
          backgroundImage: slide.background.image ? `url("${slide.background.image}")` : undefined,
        }}
      >
        {slide.items.map((item, i) => (
          <SlideItemView key={i} item={item} scale={scale} />
        ))}
      </div>
      {slide.notes && (
        <details className={classes.notes}>
          <summary>{t("Speaker notes")}</summary>
          {slide.notes}
        </details>
      )}
    </section>
  );
}

export default function PptxViewer({ data }: { data: ArrayBuffer }) {
  const { t } = useTranslation();
  const [state, setState] = useState<{ pres?: Presentation; failed?: boolean }>({});

  useEffect(() => {
    let alive = true;
    let loaded: Presentation | undefined;
    setState({});
    readPresentation(data)
      .then((pres) => {
        loaded = pres;
        if (alive) setState({ pres });
        else freePresentation(pres);
      })
      .catch(() => alive && setState({ failed: true }));
    return () => {
      alive = false;
      freePresentation(loaded);
    };
  }, [data]);

  if (state.failed) return <PreviewError />;
  if (!state.pres) {
    return (
      <div className={classes.center}>
        <Loader size="sm" />
      </div>
    );
  }

  const { pres } = state;
  if (!pres.slides.length) return <div className={classes.center}>{t("This presentation has no slides")}</div>;
  const scale: Scale = { width: pres.width, height: pres.height, widthPt: pres.width / EMU_PER_PT };

  return (
    <div className={classes.slides}>
      {pres.slides.map((slide) => (
        <SlideView key={slide.number} slide={slide} scale={scale} total={pres.slides.length} />
      ))}
    </div>
  );
}
