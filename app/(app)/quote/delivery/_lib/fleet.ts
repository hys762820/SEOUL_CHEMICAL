// 기사(차량)에게 노선(창고 출발 → 배송지 → 창고 복귀 한 번)을 나눠 준다.
//
// 회사는 지정된 기사님들에게 배차한다 (2차 미팅: 회사가 지정한 기사, 4.7톤·5톤).
// - 기사마다 차 톤수(4.5 / 4.7 / 5톤)와 주 방면이 있다. 노선에 실은 양이 차 톤수보다 많으면 그 기사에게 줄 수 없다.
// - 기사 1명은 하루 K노선까지 돈다 (1노선 → 창고 복귀 → 다시 싣고 2노선 …).
// - 2노선부터는 복귀 마감 안에 돌아올 수 있어야 준다.
// - 긴급은 기사가 모자랄 때만 본다 (assignTripsUrgentIfShort). 다 보낼 수 있으면 긴급을 따지지 않고
//   효율대로 배정하고(그날 가는 건 같으니 시간은 전화로 맞춘다), 못 보내는 노선이 생기면 긴급이 없는 노선부터 남긴다.
// - 같은 우선순위 안에서는 오래 걸리는 노선부터, 가장 일찍 끝나는 기사에게 준다. 주 방면이 맞는 기사를 먼저 고른다.
// - 약속 시간대가 있으면: 마감이 이른 노선부터 주고, 늦게 받는 곳(오후 등)이 있는 노선은 뒤로 미룬다.
//   기사를 고를 때 약속에 늦는 기사·오래 기다려야 하는 기사는 뒤로 친다.
// - 추천을 계산할 때는 기사를 필요한 만큼 늘려서, 몇 명이 필요한지 센다 (grow).

import { planDay, type DayPlan, type Rest, type RestSpot, type Timeline } from "./dispatch";
import type { PlannedVehicle } from "./types";

export type Driver = {
  id: string;
  /** 기사 이름 또는 "○○물류 이천" 같은 표시 */
  name: string;
  /** 차 톤수 (kg) */
  capacityKg: number;
  /** 주 방면 (권역 id). 비어 있으면 어디든 */
  regions: string[];
  /** 오늘 배차에 나오는지 */
  active: boolean;
  /** 회사가 오늘만 정한 방면 (배차 계획에서 바꾼 것, 기사 정보에는 저장 안 함). 이 방면 노선을 이 기사에게 먼저 준다 */
  areaToday?: boolean;
} & DriverDetails;

/**
 * 기사 관리(운영 관리 화면)에서 넣는 연락처·차량 정보. 모두 비어 있어도 배차는 된다.
 * 배차 화면은 이 값을 읽기만 하고 DB 에 쓰지 않는다 (store-db.ts).
 */
export type DriverDetails = {
  /** 휴대폰 (개인정보: DB 에서만 읽는다) */
  phone?: string;
  vehicleNo?: string;
  /** 카고·윙바디·탑차 등 */
  vehicleType?: string;
  /** 차 높이·길이 (cm), 총중량 (kg). 비면 톤수 기본값 (_adapters/route/tmap.ts truckSpecOf) */
  heightCm?: number;
  lengthCm?: number;
  totalKg?: number;
  /** 직영 / 용차 */
  employment?: "direct" | "contract";
  /** 위치 수집 동의한 날 (YYYY-MM-DD) */
  locationConsentOn?: string;
  memo?: string;
};

export type FleetRules = {
  /** 기사 1명 하루 최대 노선 수 */
  tripsPerTruck: number;
  /** 노선 사이 창고에서 다시 싣는 시간(분) */
  reloadMin: number;
  /** 이 시각(분)까지 창고에 돌아와야 한다 */
  endMin?: number;
  /** 기사 휴식 (하루 한 번, 범위 안에서 약속에 지장 없는 자리). 없으면 안 쉼. 쓰려면 opts.timelineOf 도 줘야 한다 */
  rest?: Rest | null;
};

type Truck = { id: string; name: string; capacityKg: number; regions: string[]; areaToday?: boolean; trips: string[]; endMin: number; vs: PlannedVehicle[]; prevBack?: number; restDone?: boolean; day?: DayPlan };

export type Assignment = {
  trucks: Truck[];
  byTrip: Record<string, { truckId: string; name: string; capacityKg: number; tripNo: number }>;
  unassigned: { tripId: string; reason: string }[];
};

export const tonLabel = (kg: number) => `${Number((kg / 1000).toFixed(1))}톤`;

export function assignTrips(
  trips: PlannedVehicle[],
  drivers: Pick<Driver, "id" | "name" | "capacityKg" | "regions" | "areaToday">[],
  rules: FleetRules,
  opts: {
    departMin: number;
    /** 노선 시간(분). startMin 에 출발했을 때 (약속 시간 기다림 포함) */
    durationOf: (t: PlannedVehicle, startMin: number) => number;
    urgentCount: (t: PlannedVehicle) => number;
    /** 노선 안 약속 시간: 가장 이른 마감(to), 가장 늦은 시작(from). 없으면 Infinity / 0 */
    windowOf?: (t: PlannedVehicle) => { to: number; from: number };
    /** startMin 에 출발하면 약속에 늦는 시간·기다리는 시간 합(분) */
    windowCost?: (t: PlannedVehicle, startMin: number) => { late: number; wait: number };
    /** 있으면 기사가 모자랄 때 이 톤수의 기사를 새로 만든다 (추천 계산용) */
    grow?: { capacityKg: number };
    /**
     * 이미 확정된 노선 (기사 id → 확정 노선 수, 마지막 확정 노선이 창고에 돌아오는 시각).
     * 그 기사에게는 확정 노선 다음 번호부터, 복귀·상차 뒤에 준다.
     */
    taken?: Record<string, { trips: number; endMin: number; restDone?: boolean }>;
    /** 쉬는 자리를 넣어 노선 시간을 계산 (rules.rest 가 있을 때 하루 전체로 쉬는 자리를 정한다) */
    timelineOf?: (t: PlannedVehicle, startMin: number, spot: RestSpot | null) => Timeline;
  },
): Assignment {
  const trucks: Truck[] = drivers.map((d) => {
    const t = opts.taken?.[d.id];
    return { ...d, trips: t ? Array.from({ length: t.trips }, (_, i) => `확정-${i + 1}`) : [], endMin: t ? t.endMin : opts.departMin, vs: [], prevBack: t?.endMin, restDone: t?.restDone };
  });
  // 휴식이 있으면 노선을 하나 더 줬을 때 그 기사의 하루를 다시 짠다 (쉬는 자리가 앞 노선으로 옮겨질 수 있다)
  const withRest = !!(rules.rest && opts.timelineOf);
  const dayWith = (k: Truck, t: PlannedVehicle): DayPlan => {
    const list = [...k.vs, t];
    return planDay({
      count: list.length,
      firstStart: k.prevBack != null ? k.prevBack + rules.reloadMin : opts.departMin,
      prevBack: k.prevBack ?? null,
      reloadMin: rules.reloadMin,
      rest: k.restDone ? null : (rules.rest ?? null),
      tl: (i, start, spot) => opts.timelineOf!(list[i], start, spot),
    });
  };
  const noWin = { to: Infinity, from: 0 };
  const order = trips
    .map((t) => ({ t, urgent: opts.urgentCount(t), dur: opts.durationOf(t, opts.departMin), win: opts.windowOf?.(t) ?? noWin }))
    .sort((a, b) => b.urgent - a.urgent || a.win.to - b.win.to || a.win.from - b.win.from || b.dur - a.dur);

  const byTrip: Assignment["byTrip"] = {};
  const unassigned: Assignment["unassigned"] = [];
  for (const { t } of order) {
    const days = new Map<Truck, DayPlan>();
    const dayOf = (k: Truck) => {
      let d = days.get(k);
      if (!d) days.set(k, (d = dayWith(k, t)));
      return d;
    };
    const start = (k: Truck) => (withRest ? dayOf(k).starts[k.vs.length] : k.endMin + (k.trips.length > 0 ? rules.reloadMin : 0));
    const finish = (k: Truck) => (withRest ? dayOf(k).tls[k.vs.length].back : start(k) + opts.durationOf(t, start(k)));
    // 첫 노선은 마감을 넘어도 준다 (안 그러면 먼 곳은 영영 못 간다). 2노선부터는 마감 안에 끝나야 한다.
    const inTime = (k: Truck) => k.trips.length === 0 || rules.endMin == null || finish(k) <= rules.endMin;
    const fits = (k: Truck) => k.capacityKg >= t.loadKg;
    const free = trucks.filter((k) => fits(k) && k.trips.length < rules.tripsPerTruck && inTime(k));
    // 가장 일찍 끝나는 기사. 주 방면이 맞으면 1시간 앞선 것으로 치고, 큰 차를 작은 짐에 쓰면 조금 늦은 것으로 친다.
    // 약속 시간: 늦으면 1분에 3분, 기다리면 1분에 0.5분 늦게 끝나는 것으로 친다.
    const windowPenalty = (k: Truck) => {
      if (withRest) {
        // 하루 전체 (쉬는 자리 때문에 앞 노선이 늦어지는 것까지)
        const d = dayOf(k);
        const late = d.tls.reduce((n, x) => n + x.late.reduce((a, b) => a + b, 0), 0) - (k.day ? k.day.tls.reduce((n, x) => n + x.late.reduce((a, b) => a + b, 0), 0) : 0);
        const wait = d.tls[k.vs.length].wait.reduce((a, b) => a + b, 0);
        return late * 3 + wait * 0.5;
      }
      if (!opts.windowCost) return 0;
      const c = opts.windowCost(t, start(k));
      return c.late * 3 + c.wait * 0.5;
    };
    // 회사가 오늘만 정한 방면이 맞으면 10시간 앞선 것으로 친다 (그 기사가 되는 한 꼭 그 기사에게)
    const areaBonus = (k: Truck) => (k.regions.length > 0 && k.regions.includes(t.regionId) ? (k.areaToday ? 600 : 60) : k.regions.length === 0 ? 60 : 0);
    const score = (k: Truck) => k.endMin - areaBonus(k) + (k.capacityKg - t.loadKg) / 100 + windowPenalty(k);
    let pick: Truck | undefined = free.sort((x, y) => score(x) - score(y))[0];
    if (!pick && opts.grow && opts.grow.capacityKg >= t.loadKg) {
      pick = { id: `추가-${trucks.length + 1}`, name: `추가 기사 ${trucks.length - drivers.length + 1}`, capacityKg: opts.grow.capacityKg, regions: [], trips: [], endMin: opts.departMin, vs: [] };
      trucks.push(pick);
    }
    if (!pick) {
      const anyFits = trucks.some(fits);
      const busyByTime = trucks.some((k) => fits(k) && k.trips.length < rules.tripsPerTruck && !inTime(k));
      unassigned.push({
        tripId: t.id,
        reason: !anyFits ? `${tonLabel(t.loadKg)}을 실을 차 없음` : busyByTime ? "마감 시각 안에 못 돌아옴" : "기사 부족",
      });
      continue;
    }
    const end = finish(pick);
    if (withRest) pick.day = dayOf(pick);
    pick.vs.push(t);
    pick.trips.push(t.id);
    pick.endMin = end;
    byTrip[t.id] = { truckId: pick.id, name: pick.name, capacityKg: pick.capacityKg, tripNo: pick.trips.length };
  }
  return { trucks, byTrip, unassigned };
}

/**
 * 긴급은 기사가 모자랄 때만 앞세운다.
 * 먼저 긴급을 보지 않고 배정해 보고, 다 보낼 수 있으면 그대로 쓴다.
 * 못 보내는 노선이 생기면 긴급 노선을 먼저 주는 방식으로 다시 배정한다.
 */
export function assignTripsUrgentIfShort(...args: Parameters<typeof assignTrips>): Assignment {
  const [trips, drivers, rules, opts] = args;
  const plain = assignTrips(trips, drivers, rules, { ...opts, urgentCount: () => 0 });
  if (plain.unassigned.length === 0) return plain;
  return assignTrips(trips, drivers, rules, opts);
}

/** 노선마다 출발 시각: 같은 기사의 앞 노선이 창고에 돌아온 뒤 다시 싣는 시간만큼 지나서 (휴식은 daySchedule) */
export function tripDepartures(
  trips: { id: string; truckId?: string; tripNo?: number }[],
  departMin: number,
  reloadMin: number,
  backOf: (id: string, depart: number) => number,
): Record<string, number> {
  const out: Record<string, number> = {};
  const byTruck = new Map<string, { id: string; tripNo: number }[]>();
  for (const t of trips) {
    const k = t.truckId ?? t.id;
    const list = byTruck.get(k) ?? [];
    list.push({ id: t.id, tripNo: t.tripNo ?? 1 });
    byTruck.set(k, list);
  }
  for (const list of byTruck.values()) {
    let at = departMin;
    for (const t of list.sort((a, b) => a.tripNo - b.tripNo)) {
      out[t.id] = at;
      at = backOf(t.id, at) + reloadMin;
    }
  }
  return out;
}

/** 노선 하나의 일정: 출발 시각, 쉬는 자리 (afterStop = null 이면 이 노선 출발 전 창고에서), 휴식이 애매한 이유 */
export type TripSchedule = {
  start: number;
  /** 이 노선 안(하차 뒤) 휴식 */
  spot: RestSpot | null;
  /** 이 노선 출발 전 창고에서 실으면서 쉼 */
  depotRest: { from: number; to: number } | null;
  /** 점심이 범위 밖으로 밀린 이유 (그 기사 노선 모두에 같은 값). trip 은 tripIds 안 번호 */
  issue: (NonNullable<DayPlan["issue"]> & { tripIds: string[] }) | null;
  /** 그 기사가 실제로 쉬는 시각 (분) */
  restFrom: number | null;
  /** 확정할 때 고정한 출발 시각. start 가 이보다 늦으면 앞 회전이 늦게 와서 그 시각에 못 나감 */
  pinned?: number;
};

/**
 * 기사별 하루 일정: 같은 기사 노선을 순서대로 이어 출발 시각과 쉬는 자리를 정한다 (planDay).
 * tl: 노선 id, 출발 시각, 쉬는 자리 → 노선 시간표
 */
export function daySchedule(
  trips: { id: string; truckId?: string; tripNo?: number; locked?: boolean }[],
  departMin: number,
  reloadMin: number,
  rest: Rest | null,
  tl: (id: string, start: number, spot: RestSpot | null) => Timeline,
  /** 출발 시각을 고정한 노선 (확정할 때 정한 값) */
  fixedOf?: (id: string) => number | null | undefined,
): Record<string, TripSchedule> {
  const out: Record<string, TripSchedule> = {};
  const byTruck = new Map<string, { id: string; tripNo: number; locked: boolean }[]>();
  for (const t of trips) {
    const k = t.truckId ?? t.id;
    const list = byTruck.get(k) ?? [];
    list.push({ id: t.id, tripNo: t.tripNo ?? 1, locked: !!t.locked });
    byTruck.set(k, list);
  }
  for (const list of byTruck.values()) {
    list.sort((a, b) => a.tripNo - b.tripNo);
    // 확정 노선(앞쪽)은 확정 노선만으로 하루를 짠 값 그대로 둔다: 뒤 노선을 고쳐도 기사님이 받은 시간이 안 바뀌게.
    // 확정 노선 안에서 쉬었으면 뒤 노선에선 안 쉬고, 아니면 뒤 노선에서만 쉬는 자리를 고른다.
    let fixed = 0;
    while (fixed < list.length && list[fixed].locked) fixed++;
    const parts = [list.slice(0, fixed), list.slice(fixed)].filter((x) => x.length);
    let firstStart = departMin;
    let prevBack: number | null = null;
    let restLeft = rest;
    for (const part of parts) {
      const d = planDay({
        count: part.length,
        firstStart,
        prevBack,
        reloadMin,
        rest: restLeft,
        tl: (i, start, spot) => tl(part[i].id, start, spot),
        fixed: fixedOf ? (i) => fixedOf(part[i].id) : undefined,
      });
      // 확정 노선 다 돌고 창고에서 쉬는 것으로 나왔으면 아직 안 쉰 것 (뒤 노선 앞에서 다시 고른다)
      const restIn = d.rest && d.rest.trip < part.length ? d.rest : null;
      const issue = restIn || part === parts[parts.length - 1] ? d.issue : null;
      const ids = list.map((x) => x.id);
      part.forEach((x, i) => {
        out[x.id] = {
          start: d.starts[i],
          spot: restIn && restIn.trip === i && restIn.afterStop !== null ? { afterStop: restIn.afterStop, len: restIn.to - restIn.from } : null,
          depotRest: restIn && restIn.trip === i && restIn.afterStop === null ? { from: restIn.from, to: restIn.to } : null,
          issue: issue ? { ...(issue.kind === "promise" ? { ...issue, trip: issue.trip + list.indexOf(part[0]) } : issue), tripIds: ids } : null,
          restFrom: restIn ? restIn.from : null,
          ...(fixedOf?.(x.id) != null ? { pinned: fixedOf(x.id)! } : {}),
        };
      });
      if (restIn) restLeft = null;
      prevBack = d.tls[part.length - 1].back;
      firstStart = prevBack + reloadMin;
    }
    // 점심 시각과 밀린 이유는 같은 기사 노선 모두에 같은 값으로
    const shared = list.map((x) => out[x.id].issue).find(Boolean) ?? null;
    const restFrom = list.map((x) => out[x.id].restFrom).find((x) => x != null) ?? null;
    for (const x of list) {
      if (!out[x.id].issue) out[x.id].issue = shared;
      out[x.id].restFrom = restFrom;
    }
  }
  return out;
}

/**
 * 기사들의 차 톤수에 맞춰 권역마다 한 노선 한도를 고른다.
 * 모두 5톤으로 짜면 4.5톤·4.7톤 차는 실을 노선이 없어 논다. 톤수별로 짠 배차(plans) 중에서,
 * 그날 실어 보낼 수 있는 양이 가장 많이 늘어나는 권역부터 작은 한도로 바꾼다.
 * (보낼 수 있는 양: 노선을 무거운 것부터, 그 노선을 실을 수 있는 가장 작은 차의 빈자리에 넣어 본 합)
 */
export function chooseRegionPlans(
  plans: { capKg: number; vehicles: PlannedVehicle[] }[],
  drivers: Pick<Driver, "capacityKg">[],
  tripsPerTruck: number,
): { vehicles: PlannedVehicle[]; capOf: Record<string, number> } {
  const sorted = plans.slice().sort((a, b) => b.capKg - a.capKg);
  const base = sorted[0];
  const regions = [...new Set(base.vehicles.map((v) => v.regionId))];
  const choice: Record<string, number> = Object.fromEntries(regions.map((r) => [r, base.capKg]));
  const current = () => regions.flatMap((r) => sorted.find((p) => p.capKg === choice[r])!.vehicles.filter((v) => v.regionId === r));
  const slots = drivers.flatMap((d) => Array.from({ length: tripsPerTruck }, () => d.capacityKg)).sort((a, b) => a - b);
  const deliverable = (list: PlannedVehicle[]) => {
    const free = slots.slice();
    let sum = 0;
    for (const v of list.slice().sort((a, b) => b.loadKg - a.loadKg)) {
      const i = free.findIndex((c) => c >= v.loadKg);
      if (i < 0) continue;
      free.splice(i, 1);
      sum += v.loadKg;
    }
    return sum;
  };
  if (sorted.length > 1 && slots.length > 0) {
    for (;;) {
      const now = deliverable(current());
      let best: { r: string; cap: number } | null = null;
      let bestGain = 1;
      for (const r of regions) {
        for (const p of sorted) {
          if (p.capKg >= choice[r]) continue;
          const prev = choice[r];
          choice[r] = p.capKg;
          const gain = deliverable(current()) - now;
          choice[r] = prev;
          if (gain > bestGain) {
            bestGain = gain;
            best = { r, cap: p.capKg };
          }
        }
      }
      if (!best) break;
      choice[best.r] = best.cap;
    }
  }
  return { vehicles: current().map((v, i) => ({ ...v, id: `t${i + 1}` })), capOf: choice };
}

/** 기본 기사 3명 (상담: 기사 3명 기준, 평택 / 서울 / 인천·김포 방면). 회사 기사 정보를 받으면 화면에서 바꾼다. */
export const DEFAULT_DRIVERS: Driver[] = [
  { id: "d1", name: "기사 1 (평택 방면)", capacityKg: 5000, regions: ["pyeongtaek", "suwon", "siheung"], active: true },
  { id: "d2", name: "기사 2 (서울 방면)", capacityKg: 5000, regions: ["seoul-sw", "seoul-nw", "seoul-ne", "seoul-se"], active: true },
  { id: "d3", name: "기사 3 (인천·김포 방면)", capacityKg: 5000, regions: ["incheon-s", "incheon-n"], active: true },
];

/** 주 방면 고르기에 쓰는 묶음 */
export const AREA_GROUPS: { id: string; name: string; regions: string[] }[] = [
  { id: "all", name: "어디든", regions: [] },
  { id: "seoul", name: "서울", regions: ["seoul-sw", "seoul-nw", "seoul-ne", "seoul-se"] },
  { id: "incheon", name: "인천·김포·부천", regions: ["incheon-s", "incheon-n"] },
  { id: "south", name: "평택·수원·시흥 (경기 남부)", regions: ["pyeongtaek", "suwon", "siheung"] },
  { id: "southeast", name: "성남·안양 (경기 동남)", regions: ["seongnam", "anyang"] },
  { id: "north", name: "고양·의정부·남양주 (경기 북부)", regions: ["goyang", "uijeongbu", "namyangju"] },
  { id: "far", name: "충청·강원 (원거리)", regions: ["far"] },
];

/**
 * 오늘 켤 기사 수를 need 명에 맞춘다.
 *  - 모자라면: 꺼진 정직원(·구분 미정) 기사를 켠다. 용달은 연락해 봐야 하므로 저절로 켜지 않는다.
 *    그래도 모자라면: 꺼진 용달이 있으면 그대로 두고(화면에 '용달 N명 더 필요'), 없으면 새 기사(5톤)를 더한다
 *  - 남으면: 용달부터, 그다음 오늘 권역과 주 방면이 덜 맞는 기사부터 끈다 (같으면 뒤 순서부터)
 * 기사 목록(이름·톤수·주 방면)은 그대로 두고 '오늘' 켜짐만 바꾼다.
 */
export function fitDrivers(drivers: Driver[], need: number, todayRegions: Iterable<string>): Driver[] {
  const regions = new Set(todayRegions);
  const hit = (d: Driver) => d.regions.filter((r) => regions.has(r)).length;
  const next = drivers.map((d) => ({ ...d }));
  const on = next.filter((d) => d.active);
  if (on.length > need) {
    const keep = new Set(
      on
        .map((d, i) => ({ d, i }))
        .sort((a, b) => Number(isContract(a.d)) - Number(isContract(b.d)) || hit(b.d) - hit(a.d) || a.i - b.i)
        .slice(0, Math.max(0, need))
        .map((x) => x.d.id),
    );
    for (const d of next) if (d.active && !keep.has(d.id)) d.active = false;
    return next;
  }
  let count = on.length;
  // 꺼진 기사 중 정직원 → 구분 미정 순, 같으면 오늘 권역에 맞는 기사부터 켠다 (용달은 켜지 않음)
  const rank = (d: Driver) => (d.employment === "direct" ? 0 : 1);
  const off = next
    .map((d, i) => ({ d, i }))
    .filter((x) => !x.d.active && !isContract(x.d))
    .sort((a, b) => rank(a.d) - rank(b.d) || hit(b.d) - hit(a.d) || a.i - b.i);
  for (const { d } of off) {
    if (count >= need) break;
    d.active = true;
    count++;
  }
  // 용달 기사가 있으면 새 기사를 만들지 않는다 (담당자가 연락해 보고 켠다)
  if (count < need && next.some((d) => !d.active && isContract(d))) return next;
  let n = next.length;
  while (count < need) {
    n++;
    next.push({ id: `d${Date.now()}-${n}`, name: `기사 ${n}`, capacityKg: 5000, regions: [], active: true });
    count++;
  }
  return next;
}

const isContract = (d: Driver) => d.employment === "contract";

/** 추천 인원보다 모자랄 때 연락해 볼 용달 기사 (꺼진 용달) */
export function contractToCall(drivers: Driver[], need: number): { short: number; candidates: Driver[] } {
  const short = Math.max(0, need - drivers.filter((d) => d.active).length);
  return { short, candidates: short ? drivers.filter((d) => !d.active && isContract(d)) : [] };
}

