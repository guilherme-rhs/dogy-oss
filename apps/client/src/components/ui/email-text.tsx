import { Fragment } from "react";

/** A long e-mail wraps after "@" or "." before it breaks a word. */
export const EmailText = ({ children }: { children?: string }) =>
  (children ?? "").split(/(?<=[@.])/).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ));
