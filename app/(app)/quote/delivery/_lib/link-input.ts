// 배차 결과 노선 → 기사 링크에 넣을 내용 (배차 화면 [확정 목록]에서 링크를 만들 때 쓴다)

import { itemSummary, formatKg } from "./stops";
import type { NewLinkInput } from "./driver-view";
import type { RestSpot } from "./dispatch";
import type { RoutedVehicle, Stop } from "./types";

/** 배차 결과 노선 → 링크에 넣을 내용 */
/** lateOkOf: 배송지 id → 약속을 못 지키는 줄 알고 확정한 이유 (확정 노선에 저장된 값) */
/** loadSeqs: 창고 id → 그 창고에서 싣는 배송지 번호 (1부터, 기사 화면 '①② 싣기') */
export function linkInput(
  v: RoutedVehicle,
  stopById: Record<string, Stop>,
  date: string,
  departMin: number,
  driverId: string,
  lateOkOf?: (stopId: string) => string | undefined,
  spot?: RestSpot | null,
  loadSeqs?: Record<string, number[]>,
  /** 창고 id → 그 창고에서 실을 품목 글 (기사 화면 '먼저 창고에서 싣기', line-depots.ts tripLoadItems) */
  loadItems?: Record<string, string[]>,
): NewLinkInput {
  return {
    deliveryDate: date,
    tripId: v.id,
    driverId,
    plannedStartMin: departMin,
    backDriveMin: v.legs[v.stops.length]?.durationMin ?? 0,
    rest: spot ? { afterSeq: spot.afterStop + 1, len: spot.len } : null,
    source: v.source,
    depot: v.depot ? { name: v.depot.name, addr: v.depot.address, seqs: loadSeqs?.[v.depot.id] ?? [], items: loadItems?.[v.depot.id] ?? [] } : null,
    pickups: (v.pickups ?? []).map((p) => ({ name: p.name, addr: p.address, seqs: loadSeqs?.[p.id] ?? [], items: loadItems?.[p.id] ?? [] })),
    end: v.end ? { name: v.end.name, addr: v.end.address } : null,
    gov: v.stops.some(({ stopId }) => !!stopById[stopId]?.gov),
    stops: v.stops.map(({ stopId, pieceKg }, i) => {
      const s = stopById[stopId];
      const split = s && pieceKg < s.weightKg ? ` · 이번 ${formatKg(pieceKg)}` : "";
      return {
        quoteNos: (s?.orders ?? []).map((o) => o.quoteNo).filter(Boolean),
        apt: s?.apartment ?? "",
        addr: s?.address ?? "",
        items: s ? `${itemSummary(s)}${split}` : "",
        unloadPlace: s?.unloadPlace ?? "",
        unloadMethod: s?.unloadMethod ?? "",
        tonbag: (s?.orders ?? []).some((o) => /톤백/.test(`${o.unitRaw} ${o.item}`)),
        window: s?.timeWindow ?? null,
        driveMin: v.legs[i]?.durationMin ?? 0,
        driveKm: v.legs[i] ? Math.round(v.legs[i].distanceM / 100) / 10 : null,
        contactName: s?.contactName ?? "",
        contactMobile: s?.contactMobile ?? "",
        contactOffice: s?.contactOffice ?? "",
        lateOk: lateOkOf?.(stopId),
      };
    }),
  };
}
