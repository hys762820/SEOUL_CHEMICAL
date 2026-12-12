// 출고지시서 = 회사 거래명세표 양식 (2026-12-09 회사 캡처).
// 견적 한 건이 A4 한 장: 같은 명세표 3장(공급처 · 견적번호 · 납품일자 / 도착지 · 주소 · 연락처 / 품명 · 단위 · 수량(포) · 수량(KG) · 비고) + 맨 아래 차량번호.
// 운행 순서대로 장을 놓는다. 비고에는 나눠 실음 · 지하 독차 · 출고 창고만 넣는다. 견적·단가·운임·결제 메모는 넣지 않는다.
// 회사 전화·팩스 줄은 공개 저장소라 넣지 않는다.
// 새 창에 띄우고 인쇄 창을 연다. 팩스·카톡 발송은 하지 않는다 (모의).

import { soloOfTrip, type RestSpot } from "./dispatch";
import type { OrderRow, RoutedVehicle, Stop } from "./types";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const SUPPLIER = "서울케미칼";
/** 품목 칸 줄 수 (양식처럼 빈 줄을 채운다) */
const ITEM_ROWS = 4;
/** 같은 명세표를 몇 장 찍는지 */
const COPIES = 3;

const kgText = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}kg`;
const dateText = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d.slice(0, 4)}. ${d.slice(5, 7)}. ${d.slice(8, 10)}` : d);

export function releaseOrderHtml(opts: {
  deliveryDate: string;
  weekday: string;
  /** 예전 양식(도착 예정 시각)에서 쓰던 값. 지금 양식에는 시각이 없다 */
  departOf?: Record<string, number>;
  spotOf?: (id: string) => RestSpot | null;
  vehicles: RoutedVehicle[];
  stopById: Record<string, Stop>;
  /** 기사 관리에 적어 둔 차량번호 */
  vehicleNoOf?: (truckId?: string) => string | undefined;
  /** 이 곳 품목의 출고 창고 (예: 'A창고 제설제 · B창고 염화칼슘'). 창고를 여러 곳 들르는 운행에만 비고에 적는다 */
  depotNoteOf?: (stopId: string) => string;
  /** 메일 본문용: 안내 문구와 인쇄 창 여는 코드를 뺀다 */
  mail?: boolean;
}): string {
  const pages: string[] = [];
  for (const v of opts.vehicles) {
    const solo = soloOfTrip(v, opts.stopById);
    const plate = opts.vehicleNoOf?.(v.truckId) ?? "";
    const tripText = [v.driverName, v.tripNo ? `${v.tripNo}번째 운행` : v.driverName ? "" : v.id].filter(Boolean).join(" · ");
    v.stops.forEach((s, i) => {
      const st = opts.stopById[s.stopId];
      if (!st) return;
      // 비고 (첫 줄에): 나눠 실음 · 지하 독차 · 출고 창고
      const split = s.pieceKg < st.weightKg - 1e-6 ? `이 차에 ${kgText(s.pieceKg)}만 (전체 ${kgText(st.weightKg)})` : "";
      const from = v.pickups?.length ? (opts.depotNoteOf?.(s.stopId) ?? "") : "";
      const note = [split, solo === "관공서" ? "관공서" : solo ? "지하 · 독차" : "", from && `출고: ${from}`].filter(Boolean).join(" / ");
      // 견적번호마다 한 장 (한 곳에 견적이 여럿이면 장도 여럿)
      const byQuote = new Map<string, OrderRow[]>();
      for (const o of st.orders ?? []) byQuote.set(o.quoteNo, [...(byQuote.get(o.quoteNo) ?? []), o]);
      if (!byQuote.size) byQuote.set("", []);
      for (const [quoteNo, lines] of byQuote) {
        const contact = st.contactMobile || st.contactOffice || "";
        const items = lines
          .map((o, k) => {
            const kg = o.unitKg != null && o.bags != null ? o.unitKg * o.bags : null;
            return `<tr><td class="c">${esc(o.item)}</td><td class="c">${esc(o.unitKg != null ? String(o.unitKg) : o.unitRaw)}</td><td class="c">${o.bags ?? ""}</td><td class="c">${kg != null ? kgText(kg) : ""}</td><td class="s">${k === 0 ? esc(note) : ""}</td></tr>`;
          })
          .concat(lines.length ? [] : [`<tr><td></td><td></td><td></td><td></td><td class="s">${esc(note)}</td></tr>`]);
        while (items.length < ITEM_ROWS) items.push(`<tr><td></td><td></td><td></td><td></td><td></td></tr>`);
        const copy = `<div class="copy">
          <div class="sup"><b>공급처 :</b> <span class="big">${SUPPLIER}</span></div>
          <table class="kv"><colgroup><col style="width:90px"><col style="width:120px"></colgroup>
            <tr><th>견적번호</th><td class="c">${esc(quoteNo)}</td></tr>
            <tr><th>납품일자</th><td class="c"><b>${esc(dateText(opts.deliveryDate))}</b></td></tr>
          </table>
          <table class="to"><colgroup><col style="width:80px"><col></colgroup>
            <tr><th>도착지</th><td class="c"><b>${esc(st.apartment)}</b></td></tr>
            <tr><th>주소</th><td class="c"><b>${esc(st.address)}</b></td></tr>
            <tr><th>연락처</th><td class="c"><b>${esc(contact)}</b></td></tr>
          </table>
          <table class="items"><colgroup><col style="width:22%"><col style="width:17%"><col style="width:17%"><col style="width:17%"><col style="width:27%"></colgroup>
            <thead><tr><th>품명</th><th>단위 (kg)</th><th>수량 (포)</th><th>수량 (KG)</th><th>비고</th></tr></thead>
            <tbody>${items.join("")}</tbody>
          </table>
        </div>`;
        pages.push(`<section>
          <h1>거래명세표</h1>
          ${Array.from({ length: COPIES }, () => copy).join(`<div class="cut">절취선</div>`)}
          <div class="cut">절취선</div>
          <table class="car"><tr><th>차량번호</th></tr><tr><td class="c plate">${esc(plate)}</td></tr></table>
          <p class="trip">${esc(tripText)}${tripText ? ` · ${i + 1}번째 곳` : ""}</p>
        </section>`);
      }
    });
  }
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>출고지시서 ${esc(opts.deliveryDate)}</title>
  <style>
    body{font-family:"Malgun Gothic",sans-serif;color:#111;margin:24px;font-size:12px}
    section{page-break-after:always;margin:0 auto 40px;max-width:720px}
    h1{font-size:20px;text-align:center;margin:0 0 4px;letter-spacing:2px}
    /* 여백 0 이면 크롬이 날짜·주소(머리글·바닥글)를 찍지 않는다. 여백은 장마다 section 안쪽으로 */
    @page{size:A4;margin:0}
    table{border-collapse:collapse;table-layout:fixed;margin-bottom:4px}
    th,td{border:1px solid #333;padding:2px 6px;height:15px;word-break:keep-all;overflow-wrap:anywhere}
    th{background:#eee;font-weight:bold;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .copy{margin-bottom:2px}.sup{margin:0 0 3px}.big{font-size:15px;font-weight:bold;margin-left:6px}
    .kv{width:210px}.to{width:76%;border:2px solid #111}.items{width:100%;border:2px solid #111}
    .c{text-align:center}.s{font-size:11px;color:#333}
    .cut{border-top:1px dashed #666;text-align:center;color:#a33;font-size:10px;margin:4px 0}
    .car{width:100%;border:2px solid #111}.car th{text-align:left}.plate{font-size:18px;font-weight:bold;height:28px}
    .trip{color:#666;font-size:10.5px;margin:2px 0 0}
    .note{color:#a00;margin-bottom:12px}
    @media print{.note{display:none}body{margin:0}section{padding:8mm 12mm;margin:0 auto;break-inside:avoid}}
  </style></head><body>
  ${opts.mail ? "" : `<p class="note">인쇄 창에서 팩스 프린터를 고르면 팩스로 보낼 수 있어요. 견적 한 건이 한 장이에요 (같은 명세표 3장 + 차량번호).</p>`}
  ${pages.join("")}
  ${opts.mail ? "" : `<script>window.onload=function(){window.print()}</script>`}
  </body></html>`;
}
