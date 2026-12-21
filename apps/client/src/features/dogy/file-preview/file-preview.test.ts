import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { canPreview, fileExtension, getFileKind } from "./file-kind";
import {
  columnIndex,
  columnName,
  formatNumber,
  readWorkbook,
  styleOfFormat,
} from "./xlsx-reader";
import { applyColorMods, readPresentation } from "./pptx-reader";
import { decodeText, guessDelimiter } from "./decode-text";
import { sanitizeLinks } from "./docx-viewer";
import { csvToSheet } from "./sheet-viewer";

const NS_MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const NS_R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const NS_REL = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

async function zipOf(files: Record<string, string | Uint8Array>) {
  const zip = new JSZip();
  for (const [p, content] of Object.entries(files)) zip.file(p, content);
  return zip.generateAsync({ type: "uint8array" });
}

describe("file kind", () => {
  it.each([
    ["Relatório.PDF", null, "pdf"],
    ["proposta.docx", null, "docx"],
    ["aula.pptx", null, "pptx"],
    ["vendas.xlsx", null, "xlsx"],
    ["clientes.csv", null, "csv"],
    ["foto.jpeg", null, "image"],
    ["antigo.doc", null, "legacy-office"],
    ["antigo.xls", null, "legacy-office"],
    ["sem-extensao", "application/pdf", "pdf"],
    ["sem-extensao", "image/png", "image"],
    ["arquivo.zip", "application/zip", "other"],
  ])("%s (%s) is %s", (name, mime, kind) => {
    expect(getFileKind(name, mime)).toBe(kind);
  });

  it("reads the extension without query or fragment", () => {
    expect(fileExtension("/files/1/a.b.PPTX?x=1#y")).toBe("pptx");
    expect(fileExtension("README")).toBe("");
    expect(fileExtension("ponto.")).toBe("");
  });

  it("does not preview unknown or old formats", () => {
    expect(canPreview("other")).toBe(false);
    expect(canPreview("legacy-office")).toBe(false);
    expect(canPreview("xlsx")).toBe(true);
  });
});

describe("xlsx reader", () => {
  it("names columns like Excel", () => {
    expect(columnName(0)).toBe("A");
    expect(columnName(25)).toBe("Z");
    expect(columnName(26)).toBe("AA");
    expect(columnName(701)).toBe("ZZ");
    expect(columnIndex("AA")).toBe(26);
    expect(columnIndex("ZZ")).toBe(701);
  });

  it("detects date, time and percent formats", () => {
    expect(styleOfFormat(14)).toBe("date");
    expect(styleOfFormat(22)).toBe("datetime");
    expect(styleOfFormat(10)).toBe("percent");
    expect(styleOfFormat(164, "dd/mm/yyyy")).toBe("date");
    expect(styleOfFormat(165, "hh:mm")).toBe("time");
    expect(styleOfFormat(166, '"R$" #,##0.00')).toBe("general");
    expect(styleOfFormat(167, "[Red]0.00")).toBe("general");
    expect(styleOfFormat(168, "0.0%")).toBe("percent");
  });

  it("formats numbers, dates and percents", () => {
    expect(formatNumber("45292", "date")).toBe("01/01/2024");
    expect(formatNumber("0.5", "time")).toBe("12:00");
    expect(formatNumber("0.125", "percent")).toBe("12.5%");
    expect(formatNumber("0.30000000000000004", "general")).toBe("0.3");
    expect(formatNumber("54.08", "general", ",")).toBe("54,08");
    expect(formatNumber("0.125", "percent", ",")).toBe("12,5%");
  });

  it("reads sheets, shared strings, merges and skips hidden sheets", async () => {
    const data = await zipOf({
      "xl/workbook.xml": `<workbook ${NS_MAIN} ${NS_R}><sheets>
        <sheet name="Vendas" sheetId="1" r:id="rId1"/>
        <sheet name="Oculta" sheetId="2" state="hidden" r:id="rId2"/>
        <sheet name="Resumo" sheetId="3" r:id="rId3"/>
      </sheets></workbook>`,
      "xl/_rels/workbook.xml.rels": `<Relationships ${NS_REL}>
        <Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/>
        <Relationship Id="rId2" Type="${REL}/worksheet" Target="worksheets/sheet2.xml"/>
        <Relationship Id="rId3" Type="${REL}/worksheet" Target="/xl/worksheets/sheet3.xml"/>
        <Relationship Id="rId4" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/>
        <Relationship Id="rId5" Type="${REL}/styles" Target="styles.xml"/>
      </Relationships>`,
      "xl/sharedStrings.xml": `<sst ${NS_MAIN}><si><t>Produto</t></si><si><r><t>Pão </t></r><r><t>de queijo</t></r></si><si><t>Total</t></si></sst>`,
      "xl/styles.xml": `<styleSheet ${NS_MAIN}><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
      "xl/worksheets/sheet1.xml": `<worksheet ${NS_MAIN}><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Data</t></is></c></row>
        <row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>12.5</v></c><c r="C2" s="1"><v>45292</v></c></row>
        <row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3"><f>SUM(B2)</f><v>12.5</v></c><c r="C3" t="b"><v>1</v></c></row>
      </sheetData><mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells></worksheet>`,
      "xl/worksheets/sheet2.xml": `<worksheet ${NS_MAIN}><sheetData/></worksheet>`,
      "xl/worksheets/sheet3.xml": `<worksheet ${NS_MAIN}><sheetData><row r="2"><c r="B2" t="str"><v>ok</v></c><c r="C2"><f>A1+1</f></c></row></sheetData></worksheet>`,
    });

    const wb = await readWorkbook(data);
    expect(wb.sheets.map((s) => s.name)).toEqual(["Vendas", "Resumo"]);
    const [vendas, resumo] = wb.sheets;
    expect(vendas.columnCount).toBe(3);
    expect(vendas.rows.map((r) => r.map((c) => c.text))).toEqual([
      ["Produto", "", "Data"],
      ["Pão de queijo", "12.5", "01/01/2024"],
      ["Total", "12.5", "TRUE"],
    ]);
    expect(vendas.rows[0][0].colSpan).toBe(2);
    expect(vendas.rows[0][1].hidden).toBe(true);
    expect(vendas.rows[1][1].numeric).toBe(true);
    expect(vendas.rows[1][2].numeric).toBeFalsy();
    expect(resumo.rows[1][1].text).toBe("ok");
    expect(resumo.rows[0][0].text).toBe("");
    expect(resumo.rows[1][2].text).toBe("=A1+1");
  });

  it("rejects files that are not workbooks", async () => {
    const data = await zipOf({ "hello.txt": "oi" });
    await expect(readWorkbook(data)).rejects.toThrow();
  });
});

describe("pptx reader", () => {
  const NS_P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const NS_A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
  const PNG = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);

  async function samplePresentation() {
    return zipOf({
      "ppt/presentation.xml": `<p:presentation ${NS_P} ${NS_R}>
        <p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/></p:sldIdLst>
        <p:sldSz cx="9144000" cy="5143500"/></p:presentation>`,
      "ppt/_rels/presentation.xml.rels": `<Relationships ${NS_REL}>
        <Relationship Id="rId2" Type="${REL}/slide" Target="slides/slide1.xml"/>
        <Relationship Id="rId3" Type="${REL}/slide" Target="slides/slide2.xml"/>
      </Relationships>`,
      "ppt/slideMasters/slideMaster1.xml": `<p:sldMaster ${NS_P} ${NS_A} ${NS_R}>
        <p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></p:bgPr></p:bg><p:spTree>
          <p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
            <p:spPr><a:xfrm><a:off x="457200" y="200000"/><a:ext cx="8229600" cy="800000"/></a:xfrm></p:spPr>
            <p:txBody><a:bodyPr anchor="ctr"/><a:p><a:r><a:t>Clique para editar</a:t></a:r></a:p></p:txBody></p:sp>
          <p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
            <p:spPr><a:xfrm><a:off x="457200" y="1200000"/><a:ext cx="8229600" cy="3000000"/></a:xfrm></p:spPr></p:sp>
          <p:sp><p:nvSpPr><p:cNvPr id="4" name="Faixa"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
            <p:spPr><a:xfrm><a:off x="0" y="5000000"/><a:ext cx="9144000" cy="143500"/></a:xfrm><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:spPr></p:sp>
        </p:spTree></p:cSld>
        <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"/>
        <p:txStyles>
          <p:titleStyle><a:lvl1pPr><a:buNone/><a:defRPr sz="4400"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:defRPr></a:lvl1pPr></p:titleStyle>
          <p:bodyStyle><a:lvl1pPr><a:buChar char="•"/><a:defRPr sz="2800"/></a:lvl1pPr><a:lvl2pPr><a:buChar char="–"/><a:defRPr sz="2400"/></a:lvl2pPr></p:bodyStyle>
          <p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle>
        </p:txStyles></p:sldMaster>`,
      "ppt/slideMasters/_rels/slideMaster1.xml.rels": `<Relationships ${NS_REL}>
        <Relationship Id="rId1" Type="${REL}/theme" Target="../theme/theme1.xml"/></Relationships>`,
      "ppt/theme/theme1.xml": `<a:theme ${NS_A}><a:themeElements><a:clrScheme name="x">
        <a:dk1><a:sysClr val="windowText" lastClr="111111"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
        <a:dk2><a:srgbClr val="222222"/></a:dk2><a:lt2><a:srgbClr val="EEEEEE"/></a:lt2>
        <a:accent1><a:srgbClr val="FF8800"/></a:accent1></a:clrScheme></a:themeElements></a:theme>`,
      "ppt/slideLayouts/slideLayout1.xml": `<p:sldLayout ${NS_P} ${NS_A}><p:cSld><p:spTree>
          <p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>
        </p:spTree></p:cSld></p:sldLayout>`,
      "ppt/slideLayouts/_rels/slideLayout1.xml.rels": `<Relationships ${NS_REL}>
        <Relationship Id="rId1" Type="${REL}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`,
      "ppt/slides/slide1.xml": `<p:sld ${NS_P} ${NS_A} ${NS_R}><p:cSld><p:spTree>
          <p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/>
            <p:txBody><a:bodyPr/><a:p><a:r><a:rPr b="1"/><a:t>Receitas da padaria</a:t></a:r></a:p></p:txBody></p:sp>
          <p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>
            <p:txBody><a:bodyPr/><a:p><a:r><a:t>Pão de queijo</a:t></a:r></a:p><a:p><a:pPr lvl="1"/><a:r><a:t>Polvilho</a:t></a:r></a:p></p:txBody></p:sp>
          <p:pic><p:nvPicPr><p:cNvPr id="4" name="Foto"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
            <p:blipFill><a:blip r:embed="rId9"/></p:blipFill>
            <p:spPr><a:xfrm><a:off x="6000000" y="3000000"/><a:ext cx="2000000" cy="1500000"/></a:xfrm></p:spPr></p:pic>
          <p:grpSp><p:nvGrpSpPr><p:cNvPr id="5" name="Grupo"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
            <p:grpSpPr><a:xfrm><a:off x="1000000" y="1000000"/><a:ext cx="2000000" cy="2000000"/><a:chOff x="0" y="0"/><a:chExt cx="1000000" cy="1000000"/></a:xfrm></p:grpSpPr>
            <p:sp><p:nvSpPr><p:cNvPr id="6" name="Bola"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
              <p:spPr><a:xfrm><a:off x="500000" y="0"/><a:ext cx="500000" cy="500000"/></a:xfrm><a:prstGeom prst="ellipse"/><a:solidFill><a:srgbClr val="00AA00"/></a:solidFill></p:spPr></p:sp>
          </p:grpSp>
        </p:spTree></p:cSld></p:sld>`,
      "ppt/slides/_rels/slide1.xml.rels": `<Relationships ${NS_REL}>
        <Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
        <Relationship Id="rId9" Type="${REL}/image" Target="../media/image1.png"/>
        <Relationship Id="rId8" Type="${REL}/notesSlide" Target="../notesSlides/notesSlide1.xml"/></Relationships>`,
      "ppt/notesSlides/notesSlide1.xml": `<p:notes ${NS_P} ${NS_A}><p:cSld><p:spTree>
          <p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>
            <p:txBody><a:bodyPr/><a:p><a:r><a:t>Falar do forno</a:t></a:r></a:p></p:txBody></p:sp>
        </p:spTree></p:cSld></p:notes>`,
      "ppt/slides/slide2.xml": `<p:sld ${NS_P} ${NS_A} show="0"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="000000"/></a:solidFill></p:bgPr></p:bg><p:spTree>
          <p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="2" name="Tabela"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>
            <p:xfrm><a:off x="0" y="0"/><a:ext cx="4000000" cy="1000000"/></p:xfrm>
            <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl>
              <a:tr h="100"><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>Item</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:bodyPr/><a:p><a:r><a:t>Preço</a:t></a:r></a:p></a:txBody></a:tc></a:tr>
            </a:tbl></a:graphicData></a:graphic></p:graphicFrame>
          <p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="3" name="Grafico"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>
            <p:xfrm><a:off x="0" y="2000000"/><a:ext cx="4000000" cy="1000000"/></p:xfrm>
            <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"/></a:graphic></p:graphicFrame>
        </p:spTree></p:cSld></p:sld>`,
      "ppt/slides/_rels/slide2.xml.rels": `<Relationships ${NS_REL}>
        <Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`,
      "ppt/media/image1.png": PNG,
    });
  }

  it("reads slides with inherited placeholders, styles, theme colors and notes", async () => {
    const created: string[] = [];
    const original = URL.createObjectURL;
    URL.createObjectURL = () => {
      const url = `blob:test/${created.length}`;
      created.push(url);
      return url;
    };
    try {
      const pres = await readPresentation(await samplePresentation());
      expect(pres.width).toBe(9144000);
      expect(pres.slides).toHaveLength(2);

      const [first, second] = pres.slides;
      expect(first.background.color).toBe("#ffffff");
      expect(first.notes).toBe("Falar do forno");

      // Master decoration first (the accent band), then the slide content.
      const band = first.items[0];
      expect(band.kind).toBe("shape");
      expect(band.kind === "shape" && band.fill).toBe("#ff8800");

      const title = first.items.find(
        (i) => i.kind === "shape" && i.paragraphs[0]?.runs[0]?.text === "Receitas da padaria",
      );
      expect(title).toBeDefined();
      if (title?.kind !== "shape") throw new Error("title");
      expect(title.x).toBe(457200);
      expect(title.anchor).toBe("middle");
      expect(title.paragraphs[0].sizePt).toBe(44);
      expect(title.paragraphs[0].bullet).toBeUndefined();
      expect(title.paragraphs[0].runs[0].bold).toBe(true);
      expect(title.paragraphs[0].runs[0].color).toBe("#111111");

      const body = first.items.find(
        (i) => i.kind === "shape" && i.paragraphs[0]?.runs[0]?.text === "Pão de queijo",
      );
      if (body?.kind !== "shape") throw new Error("body");
      expect(body.y).toBe(1200000);
      expect(body.paragraphs.map((p) => [p.bullet, p.sizePt, p.level])).toEqual([
        ["•", 28, 0],
        ["–", 24, 1],
      ]);

      const pic = first.items.find((i) => i.kind === "image");
      expect(pic?.kind === "image" && pic.src).toBe(created[0]);

      const ball = first.items.find((i) => i.kind === "shape" && i.geometry === "ellipse");
      expect(ball).toMatchObject({ x: 2000000, y: 1000000, w: 1000000, h: 1000000, fill: "#00aa00" });

      // Prompts from the master and layout ("Clique para editar") are not shown.
      const texts = first.items.flatMap((i) => (i.kind === "shape" ? i.paragraphs.flatMap((p) => p.runs.map((r) => r.text)) : []));
      expect(texts).not.toContain("Clique para editar");

      expect(second.hidden).toBe(true);
      expect(second.background.color).toBe("#000000");
      const table = second.items.find((i) => i.kind === "table");
      expect(table?.kind === "table" && table.rows[0].map((c) => c[0].runs[0].text)).toEqual(["Item", "Preço"]);
      expect(second.items.find((i) => i.kind === "other")).toMatchObject({ label: "chart" });
      expect(pres.urls).toEqual(created);
    } finally {
      URL.createObjectURL = original;
    }
  });

  it("applies PowerPoint color changes", () => {
    const doc = new DOMParser().parseFromString(
      `<a:srgbClr ${NS_A} val="FF0000"><a:lumMod val="50000"/></a:srgbClr>`,
      "application/xml",
    );
    expect(applyColorMods("FF0000", doc.documentElement)).toBe("#800000");
    const alpha = new DOMParser().parseFromString(
      `<a:srgbClr ${NS_A} val="000000"><a:alpha val="50000"/></a:srgbClr>`,
      "application/xml",
    );
    expect(applyColorMods("000000", alpha.documentElement)).toBe("rgba(0, 0, 0, 0.5)");
  });

  it("rejects files that are not presentations", async () => {
    await expect(readPresentation(await zipOf({ "a.txt": "x" }))).rejects.toThrow();
  });
});

describe("text and csv", () => {
  it("reads UTF-8 and falls back to Windows-1252", () => {
    expect(decodeText(new TextEncoder().encode("\ufeffPão"))).toBe("Pão");
    expect(decodeText(Uint8Array.from([0x50, 0xe3, 0x6f]))).toBe("Pão");
  });

  it("guesses the CSV separator", () => {
    expect(guessDelimiter("nome;preço;qtd\na;1,5;2")).toBe(";");
    expect(guessDelimiter("a,b,c")).toBe(",");
    expect(guessDelimiter("a,b", "x.tsv")).toBe("\t");
  });

  it("turns CSV into a sheet", () => {
    const sheet = csvToSheet("nome;preço\nPão;1,50\nBolo;12\n", "x.csv");
    expect(sheet.rows.map((r) => r.map((c) => c.text))).toEqual([
      ["nome", "preço"],
      ["Pão", "1,50"],
      ["Bolo", "12"],
    ]);
    expect(sheet.rows[1][1].numeric).toBe(true);
    expect(sheet.truncated).toBe(false);
  });
});

describe("docx links", () => {
  it("keeps only web, e-mail and in-document links", () => {
    const div = document.createElement("div");
    div.innerHTML = `<a href="javascript:alert(1)">x</a><a href=" JaVaScRiPt:1">y</a><a href="https://ex.com">ok</a><a href="mailto:a@b.c">m</a><a href="#t1">t</a><a href="file:///c:/x">f</a>`;
    sanitizeLinks(div);
    const links = Array.from(div.querySelectorAll("a"));
    expect(links.map((a) => a.getAttribute("href"))).toEqual([null, null, "https://ex.com", "mailto:a@b.c", "#t1", null]);
    expect(links[2].getAttribute("rel")).toBe("noopener noreferrer");
    expect(links[2].getAttribute("target")).toBe("_blank");
    expect(links[4].getAttribute("target")).toBeNull();
  });
});
