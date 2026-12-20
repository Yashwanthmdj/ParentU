/** Opens a clean printable page; the browser's print dialog saves it as a PDF. */
export function printExpenses(r: { title: string; total: string; head: string[]; rows: string[][] }) {
  if (typeof window === "undefined") return;
  const w = window.open("", "_blank");
  if (!w) return;
  const d = w.document,
    el = (tag: string, text?: string) => {
      const x = d.createElement(tag);
      if (text !== undefined) x.textContent = text;
      return x;
    };
  d.title = r.title;
  const style = el(
      "style",
      "body{font:14px system-ui;margin:40px;color:#15231F}table{width:100%;border-collapse:collapse;margin-top:24px}td,th{padding:8px;border-bottom:1px solid #DDE3DE;text-align:left}td:last-child,th:last-child{text-align:right}",
    ),
    table = el("table"),
    tr = (cells: string[], tag: string) => {
      const x = el("tr");
      cells.forEach((c) => x.append(el(tag, c)));
      table.append(x);
    };
  d.head.append(style);
  tr(r.head, "th");
  r.rows.forEach((x) => tr(x, "td"));
  d.body.append(el("h1", r.title), el("h2", r.total), table);
  w.focus();
  w.print();
}
