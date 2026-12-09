// 출고지시서 (기본 양식). 회사 양식을 받으면 이 파일만 바꾼다.
// 비고에는 배송·하차 메모만 넣는다. 견적·단가·운임·결제 메모는 기사·창고에 보내지 않는다 (memo.ts).
// 새 창에 표를 띄우고 인쇄 창을 연다. 팩스·카톡 발송은 하지 않는다 (모의).

import { DEPOT, REGION_BY_ID } from "./regions";
import { areaLabel } from "./address";
import { fromMinutes, soloOfTrip, timeline, type RestSpot } from "./dispatch";
import { fieldMemo } from "./memo";
import { formatKg, itemSummary } from "./stops";
import { isFree, windowLabel } from "./time-window";
import type { RoutedVehicle, Stop } from "./types";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function releaseOrderHtml(opts: {
  deliveryDate: string;
  weekday: string;
  /** 노선별 출발 시각(분) */
  departOf: Record<string, number>;
  /** 노선 안 쉬는 자리 (도착 예정 시각에 넣는다) */
  spotOf?: (id: string) => RestSpot | null;
  vehicles: RoutedVehicle[];
  stopById: Record<string, Stop>;
  /** 기사 관리에 적어 둔 차량번호 */
  vehicleNoOf?: (truckId?: string) => string | undefined;
  /** 메일 본문용: 안내 문구와 인쇄 창 여는 코드를 뺀다 */
  mail?: boolean;
}): string {
  const pages = opts.vehicles.map((v) => {
    const unload = v.stops.map((s) => opts.stopById[s.stopId]?.unloadMin ?? 30);
    const departMin = opts.departOf[v.id] ?? 480;
    const t = timeline(departMin, v.legs, unload, v.stops.map((s) => opts.stopById[s.stopId]?.timeWindow), opts.spotOf?.(v.id));
    // 실제로 가는 지역을 다 (예: 시흥·남동). 주소에서 못 뽑으면 대표 권역 이름
    const area = areaLabel(v.stops.map((s) => opts.stopById[s.stopId]?.address ?? "")) || (REGION_BY_ID[v.regionId]?.name ?? "");
    const solo = soloOfTrip(v, opts.stopById);
    // 같은 기사의 다음 운행이 있으면 창고로 돌아오고, 없으면 마지막 하차 뒤 퇴근
    const hasNext = !!v.truckId && opts.vehicles.some((x) => x.truckId === v.truckId && (x.tripNo ?? 0) > (v.tripNo ?? 0));
    const endLabel = hasNext ? "창고 복귀" : "배송 끝";
    const endMin = hasNext ? t.back : (t.leave[t.leave.length - 1] ?? t.back);
    const title = v.driverName && v.tripNo ? `${v.driverName} · ${v.tripNo}번째 운행` : v.id;
    const rows = v.stops
      .map((s, i) => {
        const st = opts.stopById[s.stopId];
        if (!st) return "";
        const split = s.pieceKg < st.weightKg ? ` (전체 ${formatKg(st.weightKg)} 중)` : "";
        return `<tr>
          <td class="c">${i + 1}</td>
          <td><b>${esc(st.apartment)}</b><br><span class="s">${esc(st.address)}</span></td>
          <td>${esc(itemSummary(st))}</td>
          <td class="r">${formatKg(s.pieceKg)}${split}</td>
          <td>${esc(st.unloadMethod)}<br><span class="s">${esc(st.unloadPlace)}</span></td>
          <td class="c">${fromMinutes(t.arrive[i])}<br><span class="s">하차 ${st.unloadMin}분</span>${
            isFree(st.timeWindow) ? "" : `<br><b>약속 ${esc(windowLabel(st.timeWindow))}</b>${t.late[i] > 0 ? ` <span class="late">${t.late[i]}분 늦음</span>` : ""}`
          }</td>
          <td class="s">${esc(fieldMemo(st.notes).join(" / "))}</td>
        </tr>`;
      })
      .join("");
    return `<section>
      <h1>출고지시서 <small>${esc(title)}</small></h1>
      ${solo ? `<div class="solo">지하 · 독차 — 다른 곳과 섞지 않고 혼자 가는 운행</div>` : ""}
      <table class="meta"><colgroup><col style="width:10%"><col style="width:24%"><col style="width:10%"><col style="width:23%"><col style="width:10%"><col style="width:23%"></colgroup><tr>
        <th>배송일</th><td>${esc(opts.deliveryDate)} (${esc(opts.weekday)})</td>
        <th>차량</th><td>${esc(v.type)} 차 · 적재 ${formatKg(v.loadKg)}</td>
        <th>지역</th><td>${esc(area)}${solo ? " <b>(지하 · 독차)</b>" : ""}</td>
      </tr><tr>
        <th>출발</th><td>${esc(v.depot?.name ?? DEPOT.name)} ${fromMinutes(departMin)}${v.tripNo ? ` (${v.tripNo}번째 운행)` : ""}</td>
        <th>${endLabel}</th><td>${fromMinutes(endMin)}${hasNext ? "" : " · 퇴근"}</td>
        <th>총 거리</th><td>${(t.totalDistanceM / 1000).toFixed(1)}km ${v.source === "tmap" ? "(화물차 경로)" : v.source === "car" ? "(승용차 경로)" : "(임시)"}</td>
      </tr><tr>
        <th>기사</th><td>${esc(v.driverName ?? "")}</td><th>차량번호</th><td>${esc(opts.vehicleNoOf?.(v.truckId) ?? "")}</td><th>확인</th><td></td>
      </tr></table>
      <table class="list"><colgroup><col style="width:6%"><col style="width:25%"><col style="width:23%"><col style="width:9%"><col style="width:10%"><col style="width:12%"><col style="width:15%"></colgroup>
        <thead><tr><th>순번</th><th>납품처 · 주소</th><th>품목</th><th>수량</th><th>하차</th><th>도착 예정</th><th>비고</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>`;
  });
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>출고지시서 ${esc(opts.deliveryDate)}</title>
  <style>
    body{font-family:"Malgun Gothic",sans-serif;color:#111;margin:24px;font-size:12px}
    section{page-break-after:always;margin-bottom:40px}
    h1{font-size:20px;margin:0 0 10px}h1 small{font-size:14px;color:#555;margin-left:8px}
    /* 여백 0 이면 크롬이 날짜·주소(머리글·바닥글)를 찍지 않는다. 여백은 장마다 section 안쪽으로 */
    @page{size:A4;margin:0}
    table{border-collapse:collapse;width:100%;table-layout:fixed;margin-bottom:10px}
    th,td{border:1px solid #888;padding:5px 6px;vertical-align:top;word-break:keep-all;overflow-wrap:anywhere}
    th{background:#f0f2f6;white-space:nowrap}
    .meta th{width:70px}.c{text-align:center}.r{text-align:right;white-space:nowrap}.s{color:#555;font-size:11px}
    .note{color:#a00;margin-bottom:12px}.late{color:#a00;font-weight:bold}.solo{background:#c2410c;color:#fff;font-weight:bold;font-size:15px;padding:6px 10px;margin:0 0 8px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    @media print{.note{display:none}body{margin:0}section{padding:12mm;margin:0}}
  </style></head><body>
  ${opts.mail ? "" : `<p class="note">인쇄 창에서 팩스 프린터를 고르면 팩스로 보낼 수 있어요. 회사 양식을 받으면 그 양식으로 바꿉니다.</p>`}
  ${pages.join("")}
  ${opts.mail ? "" : `<script>window.onload=function(){window.print()}</script>`}
  </body></html>`;
}
