import { ReactNode } from "react";
import clsx from "clsx";
import classes from "../dogy.module.css";

const PREFIXES = { ul: /^- /, ol: /^\d+\. / };

/** Shows hand-written text with `## ` headings, `- ` lists and `1. ` steps. */
export function PlainText({
  content,
  compact,
}: {
  content: string;
  compact?: boolean;
}) {
  const blocks: ReactNode[] = [];
  let list: { tag: "ul" | "ol"; items: string[] } | null = null;

  const closeList = () => {
    if (!list) return;
    const { tag: List, items } = list;
    list = null;
    blocks.push(
      <List key={blocks.length}>
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </List>,
    );
  };

  for (const line of content.split("\n").map((text) => text.trim())) {
    const tag = PREFIXES.ul.test(line)
      ? "ul"
      : PREFIXES.ol.test(line)
        ? "ol"
        : null;
    if (list?.tag !== tag) closeList();
    if (tag) {
      list ??= { tag, items: [] };
      list.items.push(line.replace(PREFIXES[tag], ""));
    } else if (line.startsWith("## ")) {
      blocks.push(<h3 key={blocks.length}>{line.slice(3)}</h3>);
    } else if (line) {
      blocks.push(<p key={blocks.length}>{line}</p>);
    }
  }
  closeList();

  return (
    <div className={clsx(classes.plainText, compact && classes.plainCompact)}>
      {blocks}
    </div>
  );
}
