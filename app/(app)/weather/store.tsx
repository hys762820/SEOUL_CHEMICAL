"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { aggregate, type RegionAgg } from "@/lib/weather/aggregate";
import { regionInfo, type Cell, type RegionInfo, type SnowEvent, type SnowWarn } from "@/lib/weather/engine";
import { calendar, fmt, fromInputs, hm, isoDate, REGION_META, STAGE_NAMES, type Cal, type RegionMeta } from "@/lib/weather/forecast";
import { recentJobs, stages as stagesOf, type Stage } from "@/lib/weather/history";
import { formatDateTime } from "@/lib/shared/date-format";
import { SMS_NAME_MARK, forRecipient, mailHTML, message, smsText, type Message } from "@/lib/weather/message";
import { applyRecipientPatch, bundleKey, bundleTargets, defaultChannels, defaultSigOn, hasContact, includedRowNames, inBundle, sigMatch, sigUnits, unitNameOf, type BundleKey, type Target } from "@/lib/weather/recipients";
import type { Settings } from "@/lib/weather/settings";
import { KIND_NAME, KINDS, type AlertRow, type Channel, type FilterRow, type JobRow, type Recipient, type RecipientKind, type RecipientType, type StageId, type WeatherData, type WeatherState } from "@/lib/weather/types";
import type { NewRecipient, RecipientPatch } from "@/lib/weather/server/recipients";
import { ackAction, approveAction, cancelAction, editAction, skipAction, undoSkipAction, optoutAction, recipientAddAction, recipientDeleteAction, recipientEditAction, resendAction, saveFilterAction, saveSettingsAction, setSampleModeAction } from "./actions";

/* ───────── 상태 모양 ───────── */
export type DrawerFilter = "all" | "check";
/** kind 가 'etc'(기타)면 발송 묶음이 아닌 목록 보기 */
export type DrawerState = { open: boolean; k: string; kind: RecipientType; q: string; f: DrawerFilter; exp: Set<string>; more: Record<string, number> };
export type QueueItem = { k: string; kind: RecipientKind; stage: StageId };
export type ModalState = {
  mode: "approve" | "edit";
  k: string;
  kind: RecipientKind;
  stage: StageId;
  job: JobRow | null;
  send: "sched" | "now";
  ch: Set<Channel>;
  date: string;
  time: string;
  /** 이 창 뒤에 차례로 뜰 승인 창 수 */
  left: number;
  title?: string;
  busy?: boolean;
  /**
   * 채널별 승인 흐름 (2026-12-07): home 채널 고르기 → check 수신처·번호 확인 → approve 미리보기 승인·발송 → home (다음 채널).
   * 승인 창에 담은 묶음 전체를 채널 하나씩 한 번에 보낸다. auto = '승인 후 발송'(팩스부터 차례로 이어짐)
   */
  /** home 1 채널 고르기 · check 2 번호 확인 · preview 3 알림 미리보기(2026-12-09) · approve 4 최종 확인 및 발송 */
  step?: "home" | "check" | "preview" | "approve";
  chan?: Channel;
  sent?: Channel[];
  skipped?: Channel[];
  auto?: boolean;
  /** 개별 발송으로 이미 보낸 시·군·구 줄 (`채널|시·도|유형|줄 이름`, 2026-12-08) */
  sentUnits?: string[];
  /** 3단계에서 '개별 발송' 목록을 펼쳤는지 */
  each?: boolean;
};
export type SettingsTab = "tpl" | "rule";
export type RegionView = RegionMeta & { cells: Cell[]; warn: SnowWarn | null; info: RegionInfo; agg: RegionAgg };
export type PendingItem = QueueItem;

const POLL_MS = 20_000;
/** 채널별 승인 순서 · 채널마다 쓰는 연락처 */
const CH_ORDER: Channel[] = ["fax", "sms", "talk", "mail"];
/** 승인 완료를 따지는 채널 (알림톡은 연동 전이라 기다리지 않는다) */
const USE_CH: Channel[] = ["fax", "sms", "mail"];
const CH_NAME: Record<Channel, string> = { fax: "팩스", sms: "문자", talk: "알림톡", mail: "메일" };
export const contactOf = (r: Pick<Recipient, "fax" | "mobile" | "email">, ch: Channel) => (ch === "fax" ? r.fax : ch === "mail" ? r.email : r.mobile);

function useWeatherState(data: WeatherData) {
  const router = useRouter();
  const F = data.forecast;
  const sample = F.source === "sample";
  const day0 = F.day0;
  const settings: Settings = data.settings;
  const rules = settings.rules;
  const cal: Cal = useMemo(() => calendar(F.days), [F.days]);
  // 판단은 지금 시간대부터 (2026-12-12 A안): 지난 칸(오후면 오늘 오전)은 빼고, 끝은 모레 오후(win) 그대로
  const fromSlot = useMemo(() => {
    const k = new Date(new Date(data.now).getTime() + 9 * 3600e3);
    const di = cal.days.findIndex((d) => d[3] === k.toISOString().slice(0, 10).replace(/-/g, ""));
    return di < 0 ? 0 : Math.min(di * 2 + (k.getUTCHours() >= 12 ? 1 : 0), 5);
  }, [data.now, cal]);
  const agg = useMemo(() => aggregate(F), [F]);

  /* 서버에서 20초마다 바뀌는 부분 (서버가 다시 그리면 그 값으로 맞춘다) */
  const [live, setLive] = useState<WeatherState>({ issuedAt: F.issuedAt, wrnCheckedAt: F.wrnCheckedAt, alerts: data.alerts, jobs: data.jobs, filters: data.filters, recipientsAt: data.recipientsAt });
  const [recipients, setRecipients] = useState<Recipient[]>(data.recipients);
  const [prevData, setPrevData] = useState(data);
  if (prevData !== data) {
    setPrevData(data);
    setLive({ issuedAt: F.issuedAt, wrnCheckedAt: F.wrnCheckedAt, alerts: data.alerts, jobs: data.jobs, filters: data.filters, recipientsAt: data.recipientsAt });
    setRecipients(data.recipients);
  }

  /* 화면 상태 */
  const [win, setWin] = useState(6);
  // 판단 기간: 3일로 고정 (2026-12-12, 3일·7일 버튼 없앰). 3일 안의 눈 예보만 발송 준비로 본다
  // 강설 예보 지도가 보여 주는 시점(mapSlot): 처음은 지금 시간대, ‹ ›·띠·재생으로 옮긴다.
  // 지도·지역 창·수신처 보기의 '눈 강수확률'이 모두 이 시점 값을 쓴다 (2026-12-05: 지역 창 50% / 수신처 보기 90% 처럼 달랐다)
  const [mapSlot, setMapSlot] = useState(() => ((new Date(data.now).getUTCHours() + 9) % 24 >= 12 ? 1 : 0));
  // 2026-12-12: 처음부터 지금 시간대 값으로 칠한다 (3일 최고값 보기 없앰). 지도·지역별 강설 예보·지역 창·수신처 보기가 같은 시간대 값을 쓴다
  const [mapMoved, setMapMoved] = useState(true);
  const [sel, setSel] = useState<string>(() => {
    const first = REGION_META.find((m) => agg[m.k] && regionInfo(agg[m.k].cells, 6, rules, agg[m.k].warn).ev);
    return first?.k ?? "gyeonggi";
  });
  const [ch, setCh] = useState<Channel>("fax");
  const [kind, setKind] = useState<RecipientKind>("apt");
  const [stage, setStage] = useState<StageId>(1);
  const [pick, setPick] = useState<Set<BundleKey>>(() => new Set());
  const [bstage, setBstageRaw] = useState<StageId>(1);
  /** 묶음 발송 패널이 '오늘 승인 대기'로 채워졌으면 묶음마다 자기 단계로 승인한다 */
  const [todayMode, setTodayMode] = useState(false);
  const setBstage = (s: StageId) => {
    setBstageRaw(s);
    setTodayMode(false);
  };
  const [drawer, setDrawer] = useState<DrawerState>({ open: false, k: "gyeonggi", kind: "apt", q: "", f: "all", exp: new Set(), more: {} });
  const [modal, setModal] = useState<ModalState | null>(null);
  // 승인 창 묶음 목록과 지금 보는 위치 (C안 2026-12-05: 양옆 화살표로 앞뒤 묶음을 오간다)
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [qTitle, setQTitle] = useState<string | undefined>(undefined);
  /** 이 창들에서 승인한 묶음 (돌아가면 '승인 완료'로 보인다) */
  const [qDone, setQDone] = useState<Set<number>>(() => new Set());
  /** 묶음마다 고른 채널 등을 기억해, 앞뒤로 오가도 그대로 보이게 */
  const [qStates, setQStates] = useState<Record<number, ModalState>>({});
  const [settingsOpen, setSettingsOpen] = useState<SettingsTab | null>(null);
  const [toastMsg, setToastMsg] = useState<{ msg: string; n: number } | null>(null);
  const [localFilters, setLocalFilters] = useState<Record<BundleKey, FilterRow>>({});
  const [hiddenAlerts, setHiddenAlerts] = useState<Set<number>>(() => new Set());
  const [busy, setBusy] = useState(false);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toast = useCallback((msg: string) => {
    setToastMsg((t) => ({ msg, n: (t?.n ?? 0) + 1 }));
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 3200);
  }, []);

  /* ───────── 서버 상태 확인 (공동 확인 · 새 발표) ───────── */
  const refreshState = useCallback(async () => {
    if (!data.db) return;
    try {
      const r = await fetch("/api/weather/state", { cache: "no-store" });
      if (!r.ok) return;
      const s = (await r.json()) as WeatherState;
      // 새 예보 발표나 특보 확인, 다른 직원의 수신처 수정(번호·분류·지역)이 있으면 화면 전체를 서버에서 다시 그린다
      if (s.issuedAt !== F.issuedAt || s.wrnCheckedAt !== F.wrnCheckedAt || s.recipientsAt !== data.recipientsAt) router.refresh();
      setLive(s);
      setLocalFilters({});
    } catch {}
  }, [data.db, data.recipientsAt, F.issuedAt, F.wrnCheckedAt, router]);
  useEffect(() => {
    const t = setInterval(refreshState, POLL_MS);
    return () => clearInterval(t);
  }, [refreshState]);

  /* ───────── 시·도 판단 ───────── */
  const regions: RegionView[] = useMemo(
    () =>
      REGION_META.map((m) => {
        const a = agg[m.k];
        return { ...m, agg: a, cells: a.cells, warn: a.warn, info: regionInfo(a.cells, win, rules, a.warn, fromSlot) };
      }),
    [agg, win, rules, fromSlot],
  );
  const byKey = useMemo(() => Object.fromEntries(regions.map((r) => [r.k, r])), [regions]);
  const order = useMemo(() => Object.fromEntries(regions.map((r, i) => [r.k, i])), [regions]);

  /* ───────── 묶음(유형 × 시·도) ───────── */
  const filterOf = (k: string, kd: RecipientKind): FilterRow | undefined =>
    localFilters[bundleKey(kd, k)] ?? live.filters.find((f) => f.regionKey === k && f.kind === kd);
  /* 직접 선택 (2026-12-12 A안): 발송 준비(70% 이상 · 특보)가 아닌 지역도 ○로 담을 수 있다.
     그런 지역의 묶음은 '60% 이상인 시간대'를 강설 기간으로 쓴다 (안내문 기간 · 강수확률 · 켜지는 시·군·구).
     판단(알림 대상 수 · 오늘 승인 대기 · 빠른 선택)은 지금처럼 발송 준비 지역만 센다 (sendable) */
  const rules60 = useMemo(() => ({ ...rules, pop2: rules.pop1 }), [rules]);
  /** 발송 준비 지역인지 (3일 안에 70% 이상 또는 대설 특보) */
  const ready = (k: string) => !!byKey[k].info.ev;
  const rulesOf = (k: string) => (ready(k) ? rules : rules60);
  /** 묶음의 강설 구간: 발송 준비면 70% 기준, 아니면 60% 기준 */
  const ev60 = (k: string) => regionInfo(byKey[k].cells, win, rules60, byKey[k].warn, fromSlot).ev;
  /* 직접 선택 넓히기 (2026-12-12 '금지 표시 풀기'): 연락처가 있는 거래처가 있으면 모든 지역을 ○로 담을 수 있다.
     경우 1) 기준을 넘은 시·군·구에 거래처가 없으면 → 그 시·도의 시·군·구 전체 (wideOf)
     경우 2) 판단 기간에 60% 이상인 시간대가 없으면 → 지도에서 고른 시간대 한 칸을 강설 기간으로 (viaSlot)
     판단(알림 대상 수 · 오늘 승인 대기 · 빠른 선택)은 그대로: sendable 은 경우 1·2 묶음을 세지 않는다 */
  const viaSlot = (k: string) => !byKey[k].info.ev && !ev60(k);
  const slotEv = (k: string): SnowEvent => {
    const c = byKey[k].cells[mapSlot];
    return { start: mapSlot, end: mapSlot, peak: c?.p ?? 0, sno: c?.sno ?? null, mid: c?.src === "mid", warn: null };
  };
  /** 묶음의 강설 구간: 발송 준비면 70% 기준, 아니면 60% 기준, 그것도 없으면 고른 시간대 */
  const bev = (k: string) => byKey[k].info.ev ?? ev60(k) ?? slotEv(k);
  /** 기준을 넘은 시·군·구에 (연락처 있는) 거래처가 없는 묶음 → 시·도 전체 시·군·구로 보낸다 */
  const wideCache = new Map<string, boolean>();
  const wideOf = (k: string, kd: RecipientKind) => {
    const key = kd + k;
    if (!wideCache.has(key)) {
      const on = defaultSigOn(agg[k], rulesOf(k), win, fromSlot);
      wideCache.set(key, !recipients.some((r) => r.regionKey === k && inBundle(r, kd) && !r.optout && hasContact(r) && sigMatch(r.sigungu, on)));
    }
    return wideCache.get(key)!;
  };
  /** 직접 선택 묶음인지 (발송 준비가 아니거나, 시·도 전체로 넓힌 묶음) */
  const manualOf = (k: string, kd: RecipientKind) => !ready(k) || wideOf(k, kd);
  /** 켤 수 있는 시·군·구 (수신처 보기 스위치 · 기본으로 켜지는 곳) */
  const defSigOf = (k: string, kd: RecipientKind) => (wideOf(k, kd) ? new Set(agg[k].sigs.map((x) => x.name)) : defaultSigOn(agg[k], rulesOf(k), win, fromSlot));
  const sigOnOf = (k: string, kd: RecipientKind) => {
    const ok = defSigOf(k, kd),
      f = filterOf(k, kd),
      on = new Set(ok);
    f?.sigunguOff.forEach((n) => on.delete(n));
    f?.sigunguOn.forEach((n) => ok.has(n) && on.add(n));
    return on;
  };
  const unitOffOf = (k: string, kd: RecipientKind) => new Set(filterOf(k, kd)?.unitOff ?? []);
  const target = (k: string, kd: RecipientKind): Target => bundleTargets(recipients, k, kd, sigOnOf(k, kd), unitOffOf(k, kd));
  const hasKind = (k: string, kd: RecipientKind) => recipients.some((r) => r.regionKey === k && inBundle(r, kd));
  const jobsOf = (k: string, kd: RecipientKind) => live.jobs.filter((j) => j.regionKey === k && j.kind === kd && j.isSample === sample);
  /* 채널별 승인 완료 (2026-12-12): 채널마다 '보냄' 또는 '안 보냄'으로 끝난 시·군·구를 센다.
     받을 수 있는 채널(팩스·문자·메일, 알림톡은 연동 전이라 제외)이 모두 끝난 곳만 '끝난 곳'이고,
     묶음은 보낼 곳이 모두 끝나야 '승인 완료'가 된다 */
  /** 이 단계의 최근 발송 건 (보냄·실패·안 보냄. 취소·재발송 제외 — recentJobs) */
  const stageJobs = (k: string, kd: RecipientKind, s: StageId) => recentJobs(jobsOf(k, kd), day0).filter((j) => j.stage === s);
  /** 채널 하나로 끝난 시·군·구 (sigungu 가 빈 예전 건은 묶음 전체) */
  const coveredOf = (k: string, kd: RecipientKind, s: StageId, ch: Channel) => {
    const js = stageJobs(k, kd, s).filter((j) => j.channels.includes(ch));
    return { js, all: js.some((j) => !j.sigungu.length), on: new Set(js.flatMap((j) => j.sigungu)) };
  };
  const coveredBy = (r: Recipient, c: { all: boolean; on: Set<string> }) => c.all || sigMatch(r.sigungu, c.on);
  /** 아직 끝나지 않은 채널로 받을 곳 (알림 대상) */
  const remainList = (k: string, kd: RecipientKind, s: StageId) => {
    const cov = USE_CH.map((c) => [c, coveredOf(k, kd, s, c)] as const);
    return target(k, kd).list.filter((r) => cov.some(([c, x]) => contactOf(r, c) && !coveredBy(r, x)));
  };
  /** 묶음 칩용: 받을 곳이 있고 모두 끝난 채널들 (예: 문자만 끝났으면 ['sms']) */
  const chanDoneOf = (k: string, kd: RecipientKind, s: StageId) =>
    USE_CH.filter((c) => {
      const has = target(k, kd).list.filter((r) => contactOf(r, c));
      const x = coveredOf(k, kd, s, c);
      return has.length > 0 && has.every((r) => coveredBy(r, x));
    });
  // 단계가 '승인 완료'인 것은 보낼 곳이 모두 끝났을 때만 (예전: 한 채널만 보내도 완료) → 끝난 단계의 발송 건만 넘긴다
  const stagesFor = (k: string, kd: RecipientKind): Stage[] => {
    const js = jobsOf(k, kd);
    const full = new Set([...new Set(js.map((j) => j.stage))].filter((s) => remainList(k, kd, s).length === 0));
    return stagesOf(bev(k), { cal, rules, day0, jobs: js.filter((j) => full.has(j.stage)) });
  };
  const isDone = (k: string, kd: RecipientKind, s: StageId) => stagesFor(k, kd).find((x) => x.id === s)?.st === "done";
  /** 보낼 것이 있는 묶음인지 (강설 구간이 있음) */
  const active = (k: string, kd: RecipientKind) => hasKind(k, kd) && !!bev(k);
  /** 지도에 보이는 시점의 눈 강수확률 (시·도·시·군·구 모두 같은 규칙) */
  const pNow = (cells: Cell[]) => (mapMoved ? (cells[mapSlot]?.p ?? 0) : Math.max(0, ...cells.slice(0, win).map((c) => c.p)));

  // 묶음 발송에 담은 것 중 지금 보낼 수 없게 된 묶음(기간·예보·샘플 모드가 바뀌어 범위 밖)은 바로 뺀다.
  // 남겨 두면 나중에 다시 범위 안으로 들어올 때 고르지 않은 지역이 저절로 담겨 보인다 (2026-12-04 수정)
  /**
   * 묶음 발송에 담을 수 있는 묶음: 강설 구간이 있고, 실제로 보낼 곳이 1곳 이상.
   * (보낼 곳 0곳 묶음을 담으면 '2개 묶음 차례로 승인'을 눌러도 '보낼 대상이 없음'만 떴다 — 2026-12-04 수정)
   */
  const sendable = (k: string, kd: RecipientKind) => ready(k) && !wideOf(k, kd) && active(k, kd) && target(k, kd).list.length > 0;
  /** ○로 담을 수 있는 묶음 (발송 준비가 아닌 지역도 · 직접 선택) */
  const pickable = (k: string, kd: RecipientKind) => active(k, kd) && target(k, kd).list.length > 0;
  /** 알림 대상(아직 승인 안 한 보낼 곳) / 승인 완료된 곳 — 지도 말풍선·지역 창·위쪽 칩·묶음 발송이 모두 이 값을 쓴다 */
  // 채널별 (2026-12-12): 알림 대상 = 아직 끝나지 않은 채널로 받을 곳, 승인 완료 = 받을 채널이 모두 끝난 곳
  const remainOf = (k: string, kd?: RecipientKind) => (kd ? [kd] : KINDS).filter((x) => sendable(k, x)).reduce((n, x) => n + remainList(k, x, bstage).length, 0);
  const doneOf = (k: string) => KINDS.filter((x) => sendable(k, x)).reduce((n, x) => n + target(k, x).list.length - remainList(k, x, bstage).length, 0);
  // 고른 목록에서 빼는 기준은 '예보 범위 밖(강설 구간 없음)'. 수신처 보기에서 잠시 0곳이 된 묶음은 지우지 않고 숨기기만 해서,
  // 스위치를 다시 켜면 묶음 발송에 그대로 돌아온다 (보이는 칩·○는 sendable 기준이라 0곳 동안은 안 보인다)
  const activeAll = regions.flatMap((r) => KINDS.filter((kd) => active(r.k, kd)).map((kd) => bundleKey(kd, r.k)));
  const activeSig = activeAll.join("|");
  const [pickScope, setPickScope] = useState(activeSig);
  if (pickScope !== activeSig) {
    setPickScope(activeSig);
    const keep = new Set([...pick].filter((b) => activeAll.includes(b)));
    if (keep.size !== pick.size) setPick(keep);
  }

  /** 오늘 승인 대기: KPI와 묶음 발송 패널이 같은 함수를 쓴다 */
  const pendingToday = (): PendingItem[] => {
    const out: PendingItem[] = [];
    for (const r of regions)
      for (const kd of KINDS) {
        if (!sendable(r.k, kd)) continue;
        const nx = stagesFor(r.k, kd).find((s) => s.st === "next" && (s.day === null || s.day <= 0));
        if (nx) out.push({ k: r.k, kind: kd, stage: nx.id });
      }
    return out;
  };

  /** 지역의 승인과 연결할 알림 (측정용: 알림이 처음 뜬 시각 → 승인 시각) */
  const alertFor = (k: string): AlertRow | null =>
    live.alerts.find((a) => a.regionKey === k && a.source === "wrn" && a.level !== "off") ??
    live.alerts.find((a) => a.regionKey === k && a.source === "fcst" && a.level === "2") ??
    live.alerts.find((a) => a.regionKey === k) ??
    null;

  /** 알림 미리보기에 보여 줄 시·군·구 줄 (미리보기 고르기·승인 창 버튼이 함께 쓴다) */
  // k·kind: 어느 묶음의 줄인지 (승인 창에 여러 묶음이 담기면 다른 묶음의 줄도 누를 수 있다)
  const [previewSel, setPreviewSel] = useState<{ k: string; kind: RecipientKind; name: string } | null>(null);
  /** 묶음의 안내문 줄(시·군·구 또는 묶은 시): 켜진 시·군·구로 만든다 */
  const unitsOf = (k: string, kd: RecipientKind) => sigUnits(agg[k], sigOnOf(k, kd));
  /**
   * 승인 창 '포함한 시·군·구' 줄마다 들어갈 값 (수신처 보기와 같은 순서). unit=false 인 줄(시·군·구 미정)은 시·도 안내문을 받는다
   */
  const unitRows = (k: string, kd: RecipientKind) => {
    const us = unitsOf(k, kd);
    return includedRowNames(agg[k], target(k, kd).list, rulesOf(k), win, fromSlot).map((name) => {
      const u = us.get(name);
      const ev = u ? regionInfo(u.cells, win, rulesOf(k), u.warn, fromSlot).ev : null;
      return { name, unit: !!(u && ev), peak: ev?.peak ?? null, range: ev ? `${cal.halfShort(ev.start)} ~ ${cal.halfShort(ev.end)}` : null, warn: ev?.warn ?? null };
    });
  };
  /**
   * 안내문. unit 을 주면 그 시·군·구(줄)의 값으로 만든다 (2026-12-07: 고객에게는 고객이 있는 시·군·구의 값).
   * unit 이 없거나 그 줄의 강설 구간이 없으면 시·도 안내문.
   */
  const messageFor = (k: string, kd: RecipientKind, s: StageId, set: Settings = settings, unit?: string | null): Message | null => {
    const r = byKey[k];
    const u = unit ? unitsOf(k, kd).get(unit) : undefined;
    const uEv = u ? regionInfo(u.cells, win, rulesOf(k), u.warn, fromSlot).ev : null;
    const ev = uEv ?? bev(k);
    if (!ev || s !== 1) return null; // ①예비만 쓴다 (②강설 예정·③당일 아침·④정정은 없앤 단계)
    const one = !!(u && uEv);
    return message({
      regionName: one ? `${r.n} ${u!.name}` : r.n,
      basis: one ? u!.name : null,
      kind: kd,
      stage: s,
      set,
      period: cal.periodText(ev),
      startWord: ev.start % 2 ? "오후" : "아침",
      range: `${cal.halfShort(ev.start)} ~ ${cal.halfShort(ev.end)}`,
      peak: ev.peak ? ev.peak : null,
      sno: ev.sno ?? null,
      issuedAt: F.issuedAt,
      warn: one ? u!.warn : r.warn,
    });
  };

  /* ───────── 동작 ───────── */
  const select = (k: string) => {
    setSel(k);
    const nx = stagesFor(k, kind).find((s) => s.st === "next");
    if (nx) setStage(nx.id);
  };
  const selectBundle = (k: string, kd: RecipientKind, s?: StageId) => {
    setSel(k);
    setKind(kd);
    const nx = s ?? stagesFor(k, kd).find((x) => x.st === "next")?.id;
    if (nx) setStage(nx);
  };

  // 묶음 발송 창의 '대상 조정'으로 수신처 목록을 열면 그 창(backModal)을 기억했다가 '묶음 발송으로 돌아가기'로 다시 연다 (2026-12-06)
  const [backModal, setBackModal] = useState<ModalState | null>(null);
  const openDrawer = (k: string, kd: RecipientType = kind, back: ModalState | null = null) => {
    setDrawer({ open: true, k, kind: kd, q: "", f: "all", exp: new Set(), more: {} });
    setBackModal(back);
    if (sel !== k) setSel(k);
  };
  const closeDrawer = () => {
    setDrawer((d) => ({ ...d, open: false }));
    setBackModal(null);
  };
  /** 수신처 목록을 닫고 기억해 둔 묶음 발송 창을 다시 연다 (고른 채널 등은 그대로, 대상 수는 바뀐 값으로 다시 센다) */
  const backToModal = () => {
    const m = backModal;
    closeDrawer();
    if (m) setModal(m);
  };

  /* 대상 조정 저장 (화면에 먼저 반영하고 서버에 저장) */
  const updateFilter = (k: string, kd: RecipientKind, fn: (f: FilterRow) => FilterRow) => {
    const cur = filterOf(k, kd) ?? { regionKey: k, kind: kd, issuedAt: F.issuedAt, sigunguOn: [], sigunguOff: [], unitOff: [] };
    const next = fn({ ...cur, issuedAt: F.issuedAt });
    setLocalFilters((m) => ({ ...m, [bundleKey(kd, k)]: next }));
    if (!data.db) return;
    void saveFilterAction(next).then((r) => !r.ok && toast(r.msg));
  };
  const toggleSig = (k: string, kd: RecipientKind, name: string, on: boolean) =>
    updateFilter(k, kd, (f) => ({
      ...f,
      sigunguOn: on ? [...new Set([...f.sigunguOn, name])] : f.sigunguOn.filter((x) => x !== name),
      sigunguOff: on ? f.sigunguOff.filter((x) => x !== name) : [...new Set([...f.sigunguOff, name])],
    }));
  /** 여러 시·군·구를 한 번에 켜고 끈다 (경기 시 단위 줄: 그 시의 구 전부). 한 번에 저장해야 앞 변경이 지워지지 않는다 */
  const toggleSigs = (k: string, kd: RecipientKind, names: string[], on: boolean) =>
    updateFilter(k, kd, (f) => ({
      ...f,
      sigunguOn: on ? [...new Set([...f.sigunguOn, ...names])] : f.sigunguOn.filter((x) => !names.includes(x)),
      sigunguOff: on ? f.sigunguOff.filter((x) => !names.includes(x)) : [...new Set([...f.sigunguOff, ...names])],
    }));
  const toggleUnit = (k: string, kd: RecipientKind, id: string) =>
    updateFilter(k, kd, (f) => ({ ...f, unitOff: f.unitOff.includes(id) ? f.unitOff.filter((x) => x !== id) : [...f.unitOff, id] }));
  const resetFilter = (k: string, kd: RecipientKind) => updateFilter(k, kd, (f) => ({ ...f, sigunguOn: [], sigunguOff: [], unitOff: [] }));
  const setOptout = async (id: string, on: boolean) => {
    if (!data.db) return toast("저장소 연결 안 됨 · 읽기 전용");
    const r = await optoutAction(id, on);
    toast(r.msg);
    if (r.ok) setRecipients((R) => R.map((x) => (x.id === id ? { ...x, optout: on } : x)));
  };
  /**
   * 수신처 고치기 (거래처 목록 '수정' · 수신처 보기 '정보'). 저장되면 화면의 수신처를 바로 바꿔
   * 수신처 보기·묶음 발송·지도·승인 창이 그 자리에서 같은 값을 쓰고, 서버에서 다시 받아 지역까지 맞춘다.
   * 다른 직원 화면은 20초 안에(수신처 바뀐 시각 확인) 같아지고, 실제 발송은 승인할 때 DB를 다시 읽는다.
   */
  const editRecipient = async (id: string, patch: RecipientPatch) => {
    if (!data.db) return toast("저장소 연결 안 됨 · 읽기 전용");
    const r = await recipientEditAction(id, patch);
    toast(r.msg);
    if (r.ok) {
      setRecipients((R) => R.map((x) => (x.id === id ? applyRecipientPatch(x, patch) : x)));
      router.refresh();
    }
    return r.ok;
  };
  /** 수신처 삭제 (수신처 보기 '⋯' 메뉴): 저장되면 화면에서 바로 빼고, 묶음 발송·지도의 대상 수도 그 자리에서 다시 센다 */
  const deleteRecipient = async (id: string) => {
    if (!data.db) return toast("저장소 연결 안 됨 · 읽기 전용");
    const r = await recipientDeleteAction(id);
    toast(r.msg);
    if (r.ok) {
      setRecipients((R) => R.filter((x) => x.id !== id));
      router.refresh();
    }
  };
  const addRecipient = async (input: NewRecipient) => {
    if (!data.db) {
      toast("저장소 연결 안 됨 · 읽기 전용");
      return false;
    }
    const r = await recipientAddAction(input);
    toast(r.msg);
    if (r.ok) router.refresh();
    return r.ok;
  };

  /* ───────── 승인 창 (묶음마다 하나씩) ───────── */
  const modalFor = (it: QueueItem, left: number, title?: string): ModalState => {
    const st = stagesFor(it.k, it.kind).find((s) => s.id === it.stage);
    const now = new Date(data.now);
    const def = st?.def && st.def > now ? st.def : null;
    const d = def ?? new Date(now.getTime() + 3600e3);
    const t = target(it.k, it.kind);
    return {
      mode: "approve",
      ...it,
      job: null,
      send: "now", // 예약 발송은 없앴다: 승인 = 즉시 발송
      ch: new Set(defaultChannels(it.kind, t.list)),
      date: isoDate(d),
      time: hm(d),
      left,
      title,
      step: "home",
      sent: [],
      skipped: [],
    };
  };
  const openApprove = (items: QueueItem[], title?: string) => {
    const notDone = items.filter((it) => !isDone(it.k, it.kind, it.stage));
    // 보낼 대상이 0곳인 묶음(연락처 없음·시·군·구 모두 꺼짐 등)은 승인 창을 띄우지 않고 건너뛴다
    const list = notDone.filter((it) => target(it.k, it.kind).list.length > 0);
    const empty = notDone.length - list.length;
    if (!list.length) return toast(empty ? `보낼 대상이 있는 묶음이 없습니다 (대상 0곳 ${empty}개)` : "승인할 묶음이 없습니다");
    if (empty) toast(`대상이 0곳인 ${empty}개 묶음은 건너뜁니다`);
    if (!data.db) return toast("저장소 연결 안 됨 · 읽기 전용 — 승인할 수 없습니다");
    setQueue(list);
    setQIdx(0);
    setQTitle(title);
    setQDone(new Set());
    setQStates({});
    setModal(modalFor(list[0], list.length - 1, title));
  };
  /** 승인 창에서 i번째 묶음으로 이동 (양옆 화살표). 지금 창의 선택은 기억해 둔다 */
  const goQueue = (i: number) => {
    if (!modal || modal.mode !== "approve" || i < 0 || i >= queue.length || i === qIdx || modal.busy) return;
    setQStates((S) => ({ ...S, [qIdx]: modal }));
    setQIdx(i);
    setModal(qStates[i] ?? modalFor(queue[i], queue.length - 1 - i, qTitle));
  };
  /** 승인한 뒤: 뒤쪽에서 아직 승인 안 한 묶음 → 없으면 앞쪽 → 모두 승인했으면 창을 닫는다 */
  const afterApprove = (done: Set<number>) => {
    const n = queue.length;
    const next = [...Array(n).keys()].map((d) => (qIdx + 1 + d) % n).find((i) => !done.has(i));
    if (next === undefined) return closeModal();
    setQIdx(next);
    setModal(qStates[next] ?? modalFor(queue[next], n - 1 - next, qTitle));
  };
  const openEdit = (job: JobRow) => {
    const d = job.scheduledAt ? new Date(job.scheduledAt) : new Date(new Date(data.now).getTime() + 3600e3);
    setQueue([]);
    setQIdx(0);
    setModal({ mode: "edit", k: job.regionKey, kind: job.kind, stage: job.stage, job, send: "sched", ch: new Set(job.channels), date: isoDate(d), time: hm(d), left: 0 });
  };
  const modalWhen = (m: ModalState): Date | null => (m.send === "now" ? null : fromInputs(m.date, m.time));

  /** 묶음 하나를 고른 채널로 승인하고 바로 보낸다 (서버가 수신처를 다시 세고 승인한 건만 보낸다) */
  const approveBundle = async (it: QueueItem, chs: Channel[], when: Date | null = null, sigs?: string[]) => {
    const t = target(it.k, it.kind);
    const msg = messageFor(it.k, it.kind, it.stage);
    const mail = chs.includes("mail");
    // sms: 실제 문자 글 = 알림 미리보기의 문자 (2026-12-11). 관공서는 받는 곳 이름 자리표를 서버가 이름으로 바꾼다
    const sms = (x: Message) => (chs.includes("sms") ? smsText(x.kind === "gov" ? forRecipient(x, SMS_NAME_MARK) : x) : undefined);
    // 시·군·구(줄)마다 안내문 한 장. 서버는 수신처의 시·군·구로 골라 보낸다 (맞는 줄이 없으면 시·도 안내문)
    // sender: 관공서 문자 맨 끝 발신 서명용 (2026-12-10)
    const pack = (x: Message) => ({ subject: x.subject, title: x.title, lines: [...x.lines, x.source], html: mail ? mailHTML(x, "") : undefined, sender: x.set.sender, sms: sms(x) });
    const bySig: Record<string, ReturnType<typeof pack>> = {};
    for (const row of unitRows(it.k, it.kind)) {
      if (!row.unit) continue;
      const x = messageFor(it.k, it.kind, it.stage, settings, row.name);
      if (x) bySig[row.name] = pack(x);
    }
    return approveAction({
      regionKey: it.k,
      kind: it.kind,
      stage: it.stage,
      issuedAt: F.issuedAt,
      // sigs: 개별·남은 곳 발송이면 그 시·군·구만 (2026-12-08)
      sigungu: sigs ?? [...sigOnOf(it.k, it.kind)],
      excludedIds: [...unitOffOf(it.k, it.kind)].filter((id) => t.all.some((x) => x.id === id)),
      channels: chs,
      scheduledAt: when ? when.toISOString() : null,
      periodText: bev(it.k) ? cal.periodText(bev(it.k)!) : null,
      // html: 실제 메일 본문 (알림 미리보기의 메일과 같은 모양 · 로고 그림은 메일에서 깨지지 않게 뺌)
      message: { subject: msg?.subject ?? "", title: msg?.title ?? "", lines: msg ? [...msg.lines, msg.source] : [], html: msg && mail ? mailHTML(msg, "") : undefined, sender: msg?.set.sender, sms: msg ? sms(msg) : undefined, bySig },
      alertId: alertFor(it.k)?.id ?? null,
      isSample: sample,
    });
  };

  /* ───────── 채널별 승인 흐름 (2026-12-07) ───────── */
  /** 승인 창에 담은 묶음 전체 (채널 하나를 이 묶음들에 한 번에 보낸다) */
  const flowItems = (m: ModalState): QueueItem[] => (queue.length ? queue : [{ k: m.k, kind: m.kind, stage: m.stage }]);
  /** 채널별로 받을 수 있는 수신처 (팩스=팩스번호 · 문자=휴대폰 · 메일=메일 주소) */
  // 이미 이 채널로 보냈거나 '안 보냄'으로 정한 곳은 뺀다 (2026-12-12)
  const chanRecipients = (it: QueueItem, ch: Channel) => {
    const x = coveredOf(it.k, it.kind, it.stage, ch);
    return target(it.k, it.kind).list.filter((r) => contactOf(r, ch) && !coveredBy(r, x));
  };
  /**
   * 승인 창 채널 칸의 상태: 받을 곳 전체(total)·남은 곳(left), 모두 끝났으면 보냄(sent)/안 보냄(skipped)과 마지막 시각.
   * 저장된 발송 건으로 정하므로 창을 닫았다 다시 열어도 그대로 보인다
   */
  const chanState = (m: ModalState, ch: Channel) => {
    let total = 0;
    let left = 0;
    const js: JobRow[] = [];
    for (const it of flowItems(m)) {
      total += target(it.k, it.kind).list.filter((r) => contactOf(r, ch)).length;
      left += chanRecipients(it, ch).length;
      js.push(...coveredOf(it.k, it.kind, it.stage, ch).js);
    }
    const sentJ = js.filter((j) => j.status !== "skipped");
    const last = (a: JobRow[]) => a.map((j) => j.approvedAt).sort().at(-1) ?? null;
    const st: "none" | "open" | "sent" | "skipped" = !total ? "none" : left ? "open" : sentJ.length ? "sent" : "skipped";
    return { total, left, st, at: st === "sent" ? last(sentJ) : st === "skipped" ? last(js) : null };
  };
  /** '이 채널은 안 보냄' (2026-12-12): 담은 묶음마다 이 채널의 남은 시·군·구를 '안 보냄'으로 기록 */
  const skipChannel = async (ch: Channel) => {
    const m = modal;
    if (!m || m.busy) return;
    setModal({ ...m, busy: true });
    let ok = 0;
    const fails: string[] = [];
    for (const it of flowItems(m)) {
      if (!chanRecipients(it, ch).length) continue;
      const x = coveredOf(it.k, it.kind, it.stage, ch);
      const sigs = x.all ? [] : [...sigOnOf(it.k, it.kind)].filter((s) => !x.on.has(s));
      if (!sigs.length) continue;
      const res = await skipAction({ regionKey: it.k, kind: it.kind, stage: it.stage, issuedAt: F.issuedAt, sigungu: sigs, excludedIds: [...unitOffOf(it.k, it.kind)].filter((id) => target(it.k, it.kind).all.some((r) => r.id === id)), channel: ch, isSample: sample });
      if (res.ok) ok++;
      else fails.push(`${KIND_NAME[it.kind]} · ${byKey[it.k].n}: ${res.msg}`);
    }
    toast(fails.length ? `${CH_NAME[ch]} 안 보냄 ${ok}건 · 실패 ${fails.length}건 — ${fails[0]}` : `${CH_NAME[ch]}${ch === "mail" ? "은" : "는"} 이번 ${STAGE_NAMES[m.stage]}를 보내지 않습니다 (발송 이력에서 취소할 수 있음)`);
    await refreshState();
    setModal({ ...m, busy: false, step: "home", chan: undefined, auto: false, skipped: ok ? [...(m.skipped ?? []), ch] : (m.skipped ?? []) });
  };
  const chanCount = (m: ModalState, ch: Channel) => flowItems(m).reduce((a, it) => a + chanRecipients(it, ch).length, 0);
  /** 알림톡은 아직 연동 전이라 고를 수 없다 */
  const chanUsable = (m: ModalState, ch: Channel) => ch !== "talk" && chanCount(m, ch) > 0;
  const nextChan = (m: ModalState): Channel | null => CH_ORDER.find((c) => chanUsable(m, c) && !m.sent?.includes(c) && !m.skipped?.includes(c)) ?? null;
  /** 채널 버튼 · '승인 후 발송': 그 채널의 수신처·번호 확인으로 */
  const startChan = (ch: Channel | null, auto = false) => {
    if (!modal || !ch) return;
    setModal({ ...modal, step: "check", chan: ch, auto: auto || !!modal.auto });
  };
  /** 번호 확인 → 알림 미리보기 (2026-12-09 새 단계) */
  const toPreviewStep = () => {
    if (!modal?.chan) return;
    setCh(modal.chan);
    setModal({ ...modal, step: "preview" });
  };
  /** 알림 미리보기 → 최종 확인 및 발송 */
  const toApproveStep = () => {
    if (!modal?.chan) return;
    setCh(modal.chan);
    setModal({ ...modal, step: "approve" });
  };
  /** 이전: 최종 확인 → 알림 미리보기 → 번호 확인 → 채널 고르기 */
  const backStep = () => {
    if (!modal) return;
    const prev = modal.step === "approve" ? "preview" : modal.step === "preview" ? "check" : "home";
    setModal({ ...modal, step: prev, auto: prev === "home" ? false : modal.auto });
  };
  /** 한 채널을 마친 뒤: '승인 후 발송'으로 시작했으면 다음 채널 확인으로, 아니면 첫 화면으로 */
  const afterChan = (m: ModalState) => {
    const c = m.auto ? nextChan(m) : null;
    setModal(c ? { ...m, step: "check", chan: c } : { ...m, step: "home", chan: undefined, auto: false });
  };
  const skipChan = () => modal?.chan && afterChan({ ...modal, skipped: [...(modal.skipped ?? []), modal.chan] });
  /* 개별 발송 (2026-12-08): 줄(시·군·구 한 줄, 예: '수원시')마다 따로 승인·발송한다 */
  const unitKey = (ch: Channel, k: string, kind: RecipientKind, name: string) => `${ch}|${k}|${kind}|${name}`;
  /** 줄 하나에 들어가는 켜진 시·군·구 이름들 (구가 있는 시는 그 시의 구들) */
  const unitSigs = (it: QueueItem, name: string) => [...sigOnOf(it.k, it.kind)].filter((s) => (unitNameOf(it.k, s) ?? s) === name);
  /**
   * 미리보기 승인·발송.
   * - unit 없음 = 일괄 발송: 담은 묶음마다 이 채널로, 개별로 이미 보낸 시·군·구는 빼고 남은 곳 전부 (이 채널로 받을 곳이 없는 묶음은 건너뜀)
   * - unit 있음 = 개별 발송: 그 줄(시·군·구)만
   */
  const sendChan = async (unit?: { k: string; kind: RecipientKind; name: string }) => {
    const m = modal;
    if (!m || m.busy || !m.chan) return;
    const ch = m.chan;
    setModal({ ...m, busy: true });
    let ok = 0;
    const fails: string[] = [];
    let note = ""; // 문자 테스트 번호 발송 결과 (서버가 '승인하고 발송 처리 · …' 뒤에 붙여 줌)
    const sentUnits = [...(m.sentUnits ?? [])];
    const list = unit ? flowItems(m).filter((it) => it.k === unit.k && it.kind === unit.kind) : flowItems(m);
    for (const it of list) {
      if (!chanRecipients(it, ch).length) continue;
      const pre = `${ch}|${it.k}|${it.kind}|`;
      // 이 창에서 개별로 보낸 곳 + 전에 이 채널로 보냈거나 '안 보냄'으로 정한 시·군·구 (2026-12-12)
      const cov = coveredOf(it.k, it.kind, it.stage, ch);
      if (cov.all) continue;
      const done = new Set([...sentUnits.filter((x) => x.startsWith(pre)).flatMap((x) => unitSigs(it, x.slice(pre.length))), ...cov.on]);
      const sigs = unit ? unitSigs(it, unit.name) : [...sigOnOf(it.k, it.kind)].filter((s) => !done.has(s));
      if (!sigs.length) continue;
      const res = await approveBundle(it, [ch], null, unit || done.size ? sigs : undefined);
      if (res.ok) {
        ok++;
        note = res.msg.split(" · ").slice(1).join(" · ") || note;
        if (unit) sentUnits.push(unitKey(ch, it.k, it.kind, unit.name));
      } else fails.push(`${unit ? unit.name : `${KIND_NAME[it.kind]} · ${byKey[it.k].n}`}: ${res.msg}`);
    }
    const mode = note || (data.realSend && !sample ? "실제 발송" : "모의 발송");
    toast(
      fails.length
        ? `${CH_NAME[ch]} ${ok}건 발송 · 실패 ${fails.length}건 — ${fails[0]}`
        : unit
          ? `${unit.name} ${CH_NAME[ch]} 발송 처리 (${mode})`
          : `${CH_NAME[ch]} 일괄 발송 처리 (${mode})`,
    );
    await refreshState();
    // 개별 발송은 3단계에 그대로 남아 다음 줄을 보낸다. 일괄 발송은 이 채널을 마치고 첫 화면(또는 다음 채널)으로
    if (unit) setModal({ ...m, busy: false, each: true, sentUnits });
    else afterChan({ ...m, busy: false, each: false, sentUnits, sent: ok ? [...(m.sent ?? []), ch] : (m.sent ?? []) });
  };
  /** 개별 발송 목록의 '완료': 하나라도 보냈으면 이 채널을 보낸 것으로 하고 첫 화면으로 */
  const finishChan = () => {
    const m = modal;
    if (!m?.chan) return;
    const any = (m.sentUnits ?? []).some((x) => x.startsWith(`${m.chan}|`));
    afterChan({ ...m, each: false, sent: any ? [...(m.sent ?? []), m.chan] : (m.sent ?? []) });
  };

  const confirmModal = async () => {
    const m = modal;
    if (!m || m.busy) return;
    setModal({ ...m, busy: true });
    const when = modalWhen(m);
    if (m.mode === "edit" && m.job) {
      const r = await editAction(m.job.id, { scheduledAt: when ? when.toISOString() : null, channels: [...m.ch] });
      toast(r.ok ? `${byKey[m.k].n} ${KIND_NAME[m.kind]} ${STAGE_NAMES[m.stage]} 예약을 ${formatDateTime(when)}(으)로 변경했습니다` : r.msg);
      await refreshState();
      return setModal(null);
    }
    const r = byKey[m.k];
    const res = await approveBundle(m, [...m.ch], when);
    toast(res.ok ? `${r.n} · ${KIND_NAME[m.kind]} ${STAGE_NAMES[m.stage]} ${res.msg} (${data.realSend && !sample ? "실제 발송" : "모의 발송"})` : res.msg);
    await refreshState();
    if (res.ok && m.k === sel && m.kind === kind) {
      const nx = stagesFor(m.k, m.kind).find((s) => s.st === "next" && s.id !== m.stage);
      if (nx) setStage(nx.id);
    }
    // 실패하면 예전처럼 다음 묶음으로 (마지막이면 닫음)
    if (!res.ok) {
      if (qIdx + 1 >= queue.length) return closeModal();
      setQIdx(qIdx + 1);
      return setModal(qStates[qIdx + 1] ?? modalFor(queue[qIdx + 1], queue.length - 2 - qIdx, qTitle));
    }
    const done = new Set(qDone).add(qIdx);
    setQDone(done);
    afterApprove(done);
  };
  /** 승인 창 오른쪽 위 X·'취소': 남은 묶음까지 모두 멈추고 창을 닫는다 (앞뒤 이동은 양옆 화살표) */
  const closeModal = () => {
    setQueue([]);
    setQIdx(0);
    setQDone(new Set());
    setQStates({});
    setModal(null);
  };
  const cancelModal = closeModal;

  /* ───────── 이력 관리 ───────── */
  const cancelJobs = async (ids: number[]) => {
    const r = await cancelAction(ids);
    toast(r.ok ? `${r.msg} — 다시 승인 대기로 돌아갑니다` : r.msg);
    await refreshState();
  };
  /** 발송 이력의 '안 보냄' 취소: 그 채널이 다시 '다음 차례'가 된다 */
  const undoSkips = async (ids: number[]) => {
    const r = await undoSkipAction(ids);
    toast(r.msg);
    await refreshState();
  };
  const resendJobs = async (ids: number[]) => {
    const r = await resendAction(ids);
    toast(r.msg + (r.ok ? ` (${data.realSend ? "실제 발송" : "모의 발송"})` : ""));
    await refreshState();
  };

  /* ───────── 내부 알림 공동 확인 ───────── */
  const ack = async (ids: number[]) => {
    if (!data.db) {
      setHiddenAlerts((h) => new Set([...h, ...ids]));
      return toast("저장소 연결 안 됨 — 이 화면에서만 닫았습니다");
    }
    setLive((s) => ({ ...s, alerts: s.alerts.map((a) => (ids.includes(a.id) ? { ...a, ackedBy: data.user, ackedAt: new Date().toISOString() } : a)) }));
    const r = await ackAction(ids);
    if (!r.ok) toast(r.msg);
    await refreshState();
  };
  const hideAlerts = (ids: number[]) => setHiddenAlerts((h) => new Set([...h, ...ids]));

  const saveSettings = async (s: Settings) => {
    if (!data.db) return toast("저장소 연결 안 됨 · 읽기 전용 — 설정을 저장할 수 없습니다");
    const r = await saveSettingsAction(s);
    toast(r.ok ? r.msg + " — 미리보기·일정에 반영됨" : r.msg);
    if (r.ok) router.refresh();
  };
  const setSampleMode = async (on: boolean) => {
    setBusy(true);
    const r = await setSampleModeAction(on);
    toast(r.msg);
    router.refresh();
    setBusy(false);
  };

  return {
    data,
    F,
    sample,
    readOnly: !data.db,
    regions,
    byKey,
    order,
    cal,
    settings,
    rules,
    agg,
    recipients,
    live,
    win,
    mapSlot,
    setMapSlot,
    mapMoved,
    setMapMoved,
    pNow,
    sel,
    ch,
    kind,
    stage,
    pick,
    bstage,
    todayMode,
    setTodayMode,
    drawer,
    modal,
    queueLeft: Math.max(0, queue.length - 1 - qIdx),
    /** 승인 창 묶음 수 · 지금 위치 · 승인한 위치 (C안 화살표·점 표시용) */
    queueN: queue.length,
    /** 승인 창에 담긴 묶음들 (승인 창 '대상' 합계용) */
    queueItems: queue,
    queueIdx: qIdx,
    queueDone: qDone,
    goQueue,
    settingsOpen,
    toastMsg,
    hiddenAlerts,
    busy,
    setWin,
    setCh,
    setKind,
    setStage,
    setPick,
    setBstage,
    setDrawer,
    setModal,
    setSettingsOpen,
    select,
    selectBundle,
    filterOf,
    sigOnOf,
    unitOffOf,
    target,
    hasKind,
    jobsOf,
    stagesFor,
    isDone,
    active,
    sendable,
    pickable,
    manualOf,
    wideOf,
    viaSlot,
    defSigOf,
    fromSlot,
    ready,
    rulesOf,
    remainOf,
    doneOf,
    pendingToday,
    messageFor,
    unitRows,
    chanRecipients,
    chanState,
    skipChannel,
    chanDoneOf,
    remainList,
    stageJobs,
    undoSkips,
    chanCount,
    chanUsable,
    nextChan,
    startChan,
    toPreviewStep,
    toApproveStep,
    backStep,
    skipChan,
    sendChan,
    finishChan,
    flowItems,
    previewSel,
    setPreviewSel,
    openDrawer,
    closeDrawer,
    backModal,
    backToModal,
    toggleSig,
    toggleSigs,
    toggleUnit,
    resetFilter,
    setOptout,
    editRecipient,
    deleteRecipient,
    addRecipient,
    openApprove,
    openEdit,
    modalWhen,
    confirmModal,
    cancelModal,
    closeModal,
    cancelJobs,
    resendJobs,
    ack,
    hideAlerts,
    saveSettings,
    setSampleMode,
    refreshState,
    toast,
    fmt,
  };
}

export type WeatherStore = ReturnType<typeof useWeatherState>;
const Ctx = createContext<WeatherStore | null>(null);

export function WeatherProvider({ data, children }: { data: WeatherData; children: React.ReactNode }) {
  const store = useWeatherState(data);
  return <Ctx value={store}>{children}</Ctx>;
}

/**
 * 화면 상태(WeatherProvider)가 준비된 뒤에만 children을 그린다.
 * 즉시 표시 검사처럼 레이아웃 자료 없이 페이지만 먼저 그려 보는 경우 예외를 던지지 않고 빈 화면으로 둔다.
 */
export function WeatherReady({ children }: { children: React.ReactNode }) {
  return useContext(Ctx) ? <>{children}</> : null;
}

export function useWeather(): WeatherStore {
  const s = useContext(Ctx);
  if (!s) throw new Error("useWeather는 WeatherProvider 안에서만 쓸 수 있습니다");
  return s;
}
