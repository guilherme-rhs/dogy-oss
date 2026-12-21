import { useEffect, useMemo, useState } from "react";
import { Button, Loader } from "@mantine/core";
import Papa from "papaparse";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import {
  columnName,
  MAX_SHEET_COLUMNS,
  MAX_SHEET_ROWS,
  readWorkbook,
  Sheet,
  SheetCell,
  Workbook,
} from "./xlsx-reader";
import { decodeText, guessDelimiter } from "./decode-text";
import { PreviewError } from "./preview-states";
import classes from "./file-preview.module.css";

function SheetTable({ sheet, withTabs }: { sheet: Sheet; withTabs: boolean }) {
  const { t } = useTranslation();
  const columns = Array.from({ length: sheet.columnCount }, (_, i) => columnName(i));

  if (!sheet.rows.length) {
    return <div className={classes.center}>{t("This sheet is empty")}</div>;
  }

  return (
    <>
      <table className={clsx(classes.sheet, withTabs && classes.withTabs)}>
        <thead>
          <tr>
            <th aria-hidden="true" />
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.rows.map((row, r) => (
            <tr key={r}>
              <th scope="row">{r + 1}</th>
              {row.map((cell: SheetCell, c) =>
                cell.hidden ? null : (
                  <td
                    key={c}
                    colSpan={cell.colSpan}
                    rowSpan={cell.rowSpan}
                    className={cell.numeric ? classes.numeric : undefined}
                  >
                    {cell.text}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {sheet.truncated && (
        <div className={classes.note}>
          {t("Showing the first {{rows}} rows and {{cols}} columns of {{totalRows}} × {{totalCols}}. Download the file to see everything.", {
            rows: Math.min(sheet.totalRows, MAX_SHEET_ROWS),
            cols: Math.min(sheet.totalColumns, MAX_SHEET_COLUMNS),
            totalRows: sheet.totalRows,
            totalCols: sheet.totalColumns,
          })}
        </div>
      )}
    </>
  );
}

function WorkbookView({ workbook }: { workbook: Workbook }) {
  const { t } = useTranslation();
  const [active, setActive] = useState(0);
  const sheet = workbook.sheets[active];
  if (!sheet) return <div className={classes.center}>{t("This sheet is empty")}</div>;
  const withTabs = workbook.sheets.length > 1;

  return (
    <>
      {withTabs && (
        <div className={classes.sheetTabs} role="tablist" aria-label={t("Sheets")}>
          {workbook.sheets.map((s, i) => (
            <Button
              key={`${s.name}-${i}`}
              size="compact-sm"
              variant={i === active ? "filled" : "default"}
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
            >
              {s.name}
            </Button>
          ))}
        </div>
      )}
      <SheetTable key={active} sheet={sheet} withTabs={withTabs} />
    </>
  );
}

/** Decimal separator of the reader's language, so 54.08 shows as 54,08 in pt-BR. */
function decimalFor(language: string | undefined): string {
  try {
    const parts = new Intl.NumberFormat(language || undefined).formatToParts(1.5);
    return parts.find((p) => p.type === "decimal")?.value ?? ".";
  } catch {
    return ".";
  }
}

export function XlsxViewer({ data }: { data: ArrayBuffer }) {
  const { i18n } = useTranslation();
  const decimal = decimalFor(i18n.language);
  const [state, setState] = useState<{ workbook?: Workbook; failed?: boolean }>({});

  useEffect(() => {
    let alive = true;
    setState({});
    readWorkbook(data, { decimal })
      .then((workbook) => alive && setState({ workbook }))
      .catch(() => alive && setState({ failed: true }));
    return () => {
      alive = false;
    };
  }, [data, decimal]);

  if (state.failed) return <PreviewError />;
  if (!state.workbook) {
    return (
      <div className={classes.center}>
        <Loader size="sm" />
      </div>
    );
  }
  return <WorkbookView workbook={state.workbook} />;
}

export function csvToSheet(text: string, name: string): Sheet {
  const parsed = Papa.parse<string[]>(text, {
    delimiter: guessDelimiter(text, name),
    skipEmptyLines: "greedy",
    // Enough to count the rows of any normal file without freezing the page.
    preview: 200000,
  });
  const all = parsed.data;
  const totalColumns = all.reduce((m, r) => Math.max(m, r.length), 0);
  const columnCount = Math.min(totalColumns, MAX_SHEET_COLUMNS);
  const rows = all.slice(0, MAX_SHEET_ROWS).map((r) =>
    Array.from({ length: columnCount }, (_, c) => {
      const text = r[c] ?? "";
      return /^-?\d+([.,]\d+)?$/.test(text.trim()) ? { text, numeric: true } : { text };
    }),
  );
  const truncated = all.length > MAX_SHEET_ROWS || totalColumns > columnCount;
  return {
    name,
    rows,
    columnCount,
    totalRows: all.length,
    totalColumns,
    truncated,
  };
}

export function CsvViewer({ data, name }: { data: ArrayBuffer; name: string }) {
  const sheet = useMemo(() => csvToSheet(decodeText(data), name), [data, name]);
  return <SheetTable sheet={sheet} withTabs={false} />;
}
