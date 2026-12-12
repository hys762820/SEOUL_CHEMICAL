// 배차 이력 보고서 (인쇄 · 팩스 · 이메일). 화면에서 거른 줄(기간 · 기사 · 상태 · 검색) 그대로.
// 날짜 → 기사 순으로 묶고, 기사마다 운반비 합계, 맨 아래 전체 합계. A4 가로.

import { weekdayName } from "./notes";

export type ReportRow = {
  date: string;
  quoteNo: string;
  apt: string;
  driver: string;
  tripNo: number;
  depot: string;
  items: string;
  status: string;
  arrive: string;
  leave: string;
  note: string;
  /** 운반비 몫 (원). 안 넣은 날은 null */
  freight: number | null;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** period: '12/1 ~ 12/9' 같은 기간 글, filter: '기사 A-1 · 완료만' 같은 거른 조건 (없으면 빈 글) */
export function historyReportHtml(opts: { period: string; filter: string; rows: ReportRow[]; mail?: boolean }): string {
  const dates = [...new Set(opts.rows.map((r) => r.date))].sort((a, b) => b.localeCompare(a));
  const sumOf = (list: ReportRow[]) => list.reduce((s, r) => s + (r.freight ?? 0), 0);
  const anyFreight = opts.rows.some((r) => r.freight != null);
  const body = dates
    .map((date) => {
      const day = opts.rows.filter((r) => r.date === date);
      const drivers = [...new Set(day.map((r) => r.driver))].sort();
      const blocks = drivers
        .map((d) => {
          const list = day.filter((r) => r.driver === d);
          const unpaid = list.every((r) => r.freight == null);
          const lines = list
            .map(
              (r) => `<tr>
          <td class="c">${r.tripNo}</td><td>${esc(r.quoteNo || "-")}</td><td>${esc(r.apt)}</td><td>${esc(r.items || "-")}</td>
          <td class="c">${esc(r.status)}</td><td class="c">${esc(r.arrive)} → ${esc(r.leave)}</td><td>${esc(r.note)}</td>
          <td class="r">${r.freight == null ? "-" : won(r.freight)}</td></tr>`,
            )
            .join("");
          return `<tr class="drv"><td colspan="8"><b>${esc(d)}</b> · ${list.length}곳 · 출발 ${esc([...new Set(list.map((r) => r.depot))].join(", "))}
            <span class="fr">${unpaid ? "운반비 미입력" : `운반비 ${won(sumOf(list))}`}</span></td></tr>${lines}`;
        })
        .join("");
      return `<tr class="day"><td colspan="8">${md(date)} (${weekdayName(date)}) · 기사 ${drivers.length}명 · ${day.length}곳</td></tr>${blocks}`;
    })
    .join("");
  const done = opts.rows.filter((r) => r.status === "완료" || r.status === "자동 완료").length;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>배차 이력 ${esc(opts.period)}</title>
  <style>
    body{font-family:"Malgun Gothic",sans-serif;color:#111;margin:24px;font-size:11.5px}
    h1{font-size:19px;margin:0 0 4px}.sub{color:#555;margin:0 0 10px}
    /* 여백 0 이면 크롬이 날짜·주소(머리글·바닥글)를 찍지 않는다 */
    @page{size:A4 landscape;margin:0}
    table{border-collapse:collapse;width:100%;table-layout:fixed}
    th,td{border:1px solid #999;padding:4px 6px;vertical-align:top;word-break:keep-all;overflow-wrap:anywhere}
    thead th{background:#f0f2f6;white-space:nowrap}
    thead{display:table-header-group}tr{page-break-inside:avoid}
    .c{text-align:center;white-space:nowrap}.r{text-align:right;white-space:nowrap}
    .day td{background:#1f3a5f;color:#fff;font-weight:bold;font-size:13px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .drv td{background:#eef2f7;-webkit-print-color-adjust:exact;print-color-adjust:exact}.fr{float:right}
    .total{margin-top:10px;font-size:13px;text-align:right}
    .note{color:#a00;margin-bottom:10px}
    @media print{.note{display:none}body{margin:12mm}}
  </style></head><body>
  ${opts.mail ? "" : `<p class="note">인쇄 창에서 팩스 프린터를 고르면 팩스로 보낼 수 있어요.</p>`}
  <h1>배차 이력</h1>
  <p class="sub">${esc(opts.period)}${opts.filter ? ` · ${esc(opts.filter)}` : ""} · ${opts.rows.length}곳 (완료 ${done})</p>
  <table><colgroup><col style="width:5%"><col style="width:9%"><col style="width:18%"><col style="width:20%"><col style="width:8%"><col style="width:11%"><col style="width:18%"><col style="width:11%"></colgroup>
    <thead><tr><th>운행</th><th>견적번호</th><th>주소</th><th>품목 · 수량</th><th>상태</th><th>도착 → 출발</th><th>메모</th><th>운반비</th></tr></thead>
    <tbody>${body}</tbody>
  </table>
  ${anyFreight ? `<p class="total">운반비 합계 <b>${won(sumOf(opts.rows))}</b></p>` : ""}
  ${opts.mail ? "" : `<script>window.onload=function(){window.print()}</script>`}
  </body></html>`;
}
