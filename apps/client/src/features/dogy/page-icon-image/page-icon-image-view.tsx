import { useEffect, useState } from "react";
import classes from "./page-icon-image.module.css";

type Props = {
  src: string;
  size?: number;
  /** Shown when the picture fails to load. */
  fallback?: React.ReactNode;
};

/** Dogy: the uploaded picture of a top-level page, drawn as its icon. */
export function PageIconImage({ src, size = 18, fallback = null }: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed) return <>{fallback}</>;
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className={classes.image}
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}
