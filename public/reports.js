import { days, plusMonths, add, charges } from "./core.js";
export const aggregate = (rows, k) =>
  rows.some((r) => r[k] == null) ? null : rows.reduce((s, r) => s + r[k], 0);
export function statements(d, month, archive = true) {
  const start = month + "-01",
    end = add(-1, plusMonths(start, 1)),
    result = [];
  for (const c of d.cars) {
    const source = archive && d.statements?.[month + ":" + c.id];
    const contracts = d.rents.filter((r) => r.car == c.id);
    const groups = new Map();
    for (const r of contracts) {
      const n = Math.max(
        0,
        1 -
          Number(
            r.start >= start &&
              (r.closed || r.end) <= end &&
              (r.returnTime || r.endTime || "23:59") < (r.startTime || "00:00"),
          ) +
          days(
            r.start < start ? start : r.start,
            (r.closed || r.end) > end ? end : r.closed || r.end,
          ),
      );
      const entries = charges(r).filter(
        (x) => d.paid[x.key] && x.label !== "Caução" && x.due.startsWith(month),
      );
      if (!n && !entries.length) continue;
      const id = String(r.owner || c.owner);
      if (!groups.has(id)) groups.set(id, []);
      groups
        .get(id)
        .push({ r, n, amount: aggregate(entries, "amount"), entries });
    }
    if (source) {
      const key = String(source.owner),
        list = groups.get(key) || [];
      groups.clear();
      groups.set(key, list);
    }
    if (!groups.size) groups.set(String(c.owner), []);
    for (const [id, items] of groups) {
      const owner = d.owners.find((o) => o.id == id);
      const gross = aggregate(items, "amount"),
        active = aggregate(items, "n");
      const jobs = d.jobs.filter(
        (j) =>
          j.status === "Concluída" &&
          j.car == c.id &&
          j.date.startsWith(month) &&
          id == c.owner,
      );
      const expense = jobs.reduce(
        (s, j) => s + Math.round((+j.cost || 0) * 100),
        0,
      );
      const fixed =
        items[0]?.r.monthlyFee ?? (c.feeMode === "monthly" ? +c.fee : null);
      const fee =
        fixed != null
          ? Math.round((fixed * 100 * Math.min(active, 30)) / 30)
          : items.reduce(
              (s, x) =>
                s + Math.round((x.amount * (100 - (x.r.share ?? 70))) / 100),
              0,
            );
      const unknown = items.some((x) => x.amount && x.r.importBills);
      const rule =
        fixed != null
          ? "Fixo R$ " + fixed + "/30 dias"
          : Array.from(
              new Set(
                items.map((x) => +(100 - (x.r.share ?? 70)).toFixed(2) + "%"),
              ),
            ).join(", ") || "Percentual";
      const row = {
        gross,
        days: active,
        interest: unknown ? null : 0,
        base: unknown ? null : gross,
        expense,
        net: gross - expense - fee,
        fee,
        rule,
        ...source,
      };
      const key = [month, id, c.id].join("-"),
        record = d.transfers?.[key];
      result.push({
        ...row,
        c,
        owner,
        key,
        record,
        items,
        jobs,
        archive: !!source,
        status: record
          ? record.net === row.net
            ? "Pago"
            : "Conferir"
          : "Pendente",
      });
    }
  }
  return result.sort(
    (a, b) =>
      a.owner.name.localeCompare(b.owner.name) ||
      a.c.plate.localeCompare(b.c.plate),
  );
}
const load = (src) =>
  new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = ok;
    s.onerror = () => fail(Error("Falha ao carregar o gerador de PDF."));
    document.head.append(s);
  });
let ready;
export async function pdf(title, subtitle, sections, filename) {
  ready ??= load("/relpdf/pdfmake.min.js").then(() =>
    load("/relpdf/vfs_fonts.js"),
  );
  await ready;
  const ink = "#152235",
    gold = "#FBC363",
    muted = "#566780";
  const block = (text, options = {}) => ({ text, ...options });
  const content = [
    {
      table: {
        widths: ["*", "auto"],
        body: [
          [
            block(title, {
              color: "white",
              fontSize: 21,
              bold: true,
              margin: [12, 13],
            }),
            block("ELO   /   LOCAÇÕES", {
              color: gold,
              bold: true,
              margin: [12, 19],
            }),
          ],
        ],
      },
      layout: {
        fillColor: () => ink,
        hLineWidth: () => 0,
        vLineWidth: () => 0,
      },
    },
    block(subtitle, { fontSize: 11, color: muted, margin: [0, 12, 0, 10] }),
  ];
  for (const s of sections) {
    if (s.title)
      content.push(
        block(s.title, {
          fontSize: 13,
          bold: true,
          margin: [0, 12, 0, 6],
          headlineLevel: 1,
        }),
      );
    if (s.text)
      content.push(block(s.text, { color: muted, margin: [0, 3, 0, 6] }));
    if (s.head)
      content.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          keepWithHeaderRows: 1,
          widths: s.widths || s.head.map(() => "*"),
          body: [s.head, ...s.rows].map((row, i) =>
            row.map((v, k) =>
              block(String(v ?? "—"), {
                alignment: s.right?.includes(k) ? "right" : "left",
                color: i ? ink : "white",
                bold: !i || (!!s.total && i === s.rows.length),
                margin: [3, 5],
              }),
            ),
          ),
        },
        layout: {
          hLineWidth: () => 0,
          vLineWidth: () => 0,
          fillColor: (i) =>
            !i
              ? "#293C54"
              : s.total && i === s.rows.length
                ? "#FFEDCB"
                : i % 2
                  ? "#F0F4F8"
                  : "#FAFBFC",
        },
      });
  }
  const doc = {
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [32, 30, 32, 42],
    content,
    defaultStyle: { fontSize: 9, color: ink },
    pageBreakBefore: (node, next) =>
      node.headlineLevel === 1 && next.length === 0,
    footer: (i, n) => ({
      columns: [
        "Uso restrito   •   Emitido em " + new Date().toLocaleString("pt-BR"),
        { text: i + " / " + n, alignment: "right" },
      ],
      margin: [32, 15],
      color: muted,
    }),
  };
  window.pdfMake.createPdf(doc).download(filename + ".pdf");
}
