"use client";

// 관리자 모드 · 기사 링크: 노선마다 카드 (머리줄 = 한 줄 요약, 아래 = 링크 보내기 · 아파트 표 · 대신 입력. 머리줄을 누르면 접힘).
// 오른쪽은 알림 칸 (보낸 문자는 그 아래 접어 둠). 20초마다 새로 읽는다 (그때 30분 전 문자 · 늦음 경고도 서버에서 확인).

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { changeLinkDriver, loadOffice, makeDriverLink, officePress, sendDayBeforeMessages, sendLinkToDriver } from "../link-actions";
import { CANCEL_MARK, hhmm, isCancelled } from "../_lib/driver-core";
import { driverLinkBase, driverPath, linkMessage, MSG_KIND_LABEL, stopKeyOf, type NewLinkInput, type OfficeLinkView, type OfficeState } from "../_lib/driver-view";
import { boardLine, type Dot } from "../_lib/driver-board";
import { itemSummary, formatKg } from "../_lib/stops";
import type { RoutedVehicle, Stop } from "../_lib/types";
import { badge, btn, sectionTitle } from "./ui";

const POLL_MS = 20_000;
const t = (ms: number | null | undefined) => (ms == null ? "-" : hhmm(ms));
const ACK_KEY = "delivery-alert-ack";

const STATUS: Record<OfficeLinkView["stops"][number]["status"], { label: string; cls: string }> = {
  pending: { label: "대기", cls: badge.neutral },
  arrived: { label: "도착", cls: badge.info },
  done: { label: "완료", cls: badge.ok },
  failed: { label: "못 내림", cls: badge.blocked },
};

const noop = () => () => {};
const useCanShare = () => useSyncExternalStore(noop, () => typeof navigator.share === "function", () => false);

/** 배차 결과 노선 → 링크에 넣을 내용 */
export function linkInput(v: RoutedVehicle, stopById: Record<string, Stop>, date: string, departMin: number, driverId: string): NewLinkInput {
  return {
    deliveryDate: date,
    tripId: v.id,
    driverId,
    plannedStartMin: departMin,
    backDriveMin: v.legs[v.stops.length]?.durationMin ?? 0,
    source: v.source,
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
      };
    }),
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 클립보드 권한이 없을 때 예전 방식
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export function LinkAdmin({
  date,
  dateLabel,
  vehicles,
  stopById,
  departOf,
  departMin,
  fill = false,
  dateSlot,
  blockedOf,
  unsentRows,
  changedOf,
}: {
  date: string;
  dateLabel: string;
  vehicles: RoutedVehicle[] | null;
  stopById: Record<string, Stop>;
  departOf: Record<string, number>;
  departMin: number;
  /** true 면 화면 높이에 맞추고 안쪽만 스크롤 (관리자 모드 화면) */
  fill?: boolean;
  /** 제목 자리에 넣을 날짜 고르기 */
  dateSlot?: React.ReactNode;
  /** 이 노선에 일정이 바뀐 곳이 남아 있으면 안내 글 (링크 만들기를 막음) */
  blockedOf?: (tripId: string) => string | null;
  /** 관리자 모드: 확정했지만 아직 안 보낸 노선 줄 (링크 목록을 받아 그린다) */
  unsentRows?: (links: OfficeLinkView[]) => React.ReactNode[];
  /** 관리자 모드: 보낸 뒤 배차에서 바뀐 링크면 true */
  changedOf?: (l: OfficeLinkView, links: OfficeLinkView[]) => boolean;
}) {
  const [state, setState] = useState<OfficeState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Record<string, string>>({});
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [acked, setAcked] = useState<number[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(window.localStorage.getItem(ACK_KEY) ?? "[]");
    } catch {
      return [];
    }
  });
  const [notiOn, setNotiOn] = useState(false);
  const lastSeen = useRef<number | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const canShare = useCanShare();

  const beep = (warn: boolean) => {
    const a = audio.current;
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.value = warn ? 880 : 660;
    g.gain.value = 0.08;
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + (warn ? 0.35 : 0.15));
  };

  const reload = useCallback(async () => {
    const r = await loadOffice(date).catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "읽지 못했습니다" }));
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError(null);
    setState(r.state);
    // 새 ⚠ 알림만 PC 알림창 + 소리 (처음 읽을 때는 안 울림)
    const maxId = r.state.alerts.reduce((m, a) => Math.max(m, a.id), 0);
    if (lastSeen.current == null || maxId < lastSeen.current) {
      lastSeen.current = maxId;
      return;
    }
    const fresh = r.state.alerts.filter((a) => a.id > lastSeen.current!).reverse();
    lastSeen.current = maxId;
    for (const a of fresh.filter((x) => x.level === "warn").slice(-3)) {
      beep(true);
      if ("Notification" in window && Notification.permission === "granted")
        new Notification("확인 필요", { body: `${t(a.at)}  ${a.text}`, tag: `a${a.id}`, requireInteraction: true });
    }
  }, [date]);

  useEffect(() => {
    lastSeen.current = null;
    const tickLoad = () => {
      if (document.visibilityState === "visible") void reload();
    };
    tickLoad();
    const id = setInterval(tickLoad, POLL_MS);
    document.addEventListener("visibilitychange", tickLoad);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tickLoad);
    };
  }, [reload]);

  async function enableNoti() {
    if ("Notification" in window) await Notification.requestPermission();
    audio.current ??= new AudioContext();
    await audio.current.resume();
    beep(false);
    setNotiOn("Notification" in window && Notification.permission === "granted");
  }

  const say = (key: string, msg: string) => setNotice((n) => ({ ...n, [key]: msg }));

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
      await reload();
    }
  }

  const urlOf = (token: string) => `${driverLinkBase(window.location.origin)}${driverPath(token)}`;
  const messageOf = (l: OfficeLinkView) =>
    linkMessage({ company: state?.company ?? "", driver: l.driver, url: urlOf(l.token), deliveryDate: date, today: state?.today ?? date });

  const drivers = state?.drivers ?? [];
  const links = state?.links ?? [];
  const tripIds = new Set((vehicles ?? []).map((v) => v.id));
  const orphanLinks = links.filter((l) => !tripIds.has(l.tripId));
  const warnOpen = (state?.alerts ?? []).filter((a) => a.level === "warn" && !acked.includes(a.id));
  /** 그 노선의 ⚠ 알림 모두 확인 */
  const ackLink = (token: string) => {
    const ids = warnOpen.filter((a) => a.token === token).map((a) => a.id);
    const next = [...acked, ...ids].slice(-300);
    setAcked(next);
    window.localStorage.setItem(ACK_KEY, JSON.stringify(next));
  };
  // 기본은 모두 펼침. 접은 노선만 적어 둔다
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const toggle = (key: string) => setCollapsed((x) => (x.includes(key) ? x.filter((k) => k !== key) : [...x, key]));
  const [msgsOpen, setMsgsOpen] = useState(false);
  const [warnOnly, setWarnOnly] = useState(false);
  const [logToken, setLogToken] = useState("");
  const [msgOpen, setMsgOpen] = useState<string[]>([]);

  function driverSelect(value: string, onChange: (id: string) => void, disabled: boolean) {
    const known = drivers.some((d) => d.id === value);
    return (
      <select
        className="rounded-md border border-line bg-white px-2 py-1 text-[13px]"
        value={known ? value : ""}
        disabled={disabled}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        aria-label="보낼 기사"
      >
        {!known && <option value="">보낼 기사 고르기</option>}
        {drivers.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name} · {d.phone ?? "휴대폰 없음"}
          </option>
        ))}
      </select>
    );
  }

  function linkButtons(l: OfficeLinkView) {
    const key = l.token;
    return (
      <>
        <button
          type="button"
          className={btn.secondary}
          onClick={async () => say(key, (await copyText(messageOf(l))) ? "복사됨 → 카톡에 붙여 넣기" : "복사 실패")}
        >
          카톡용 링크 복사
        </button>
        {canShare && (
          <button
            type="button"
            className={btn.secondary}
            onClick={() => void navigator.share({ text: messageOf(l) }).catch(() => undefined)}
          >
            휴대폰으로 공유
          </button>
        )}
        <button
          type="button"
          className={btn.secondary}
          disabled={busy === key}
          onClick={() =>
            void run(key, async () => {
              const r = await sendLinkToDriver(l.token);
              say(key, r.message);
            })
          }
        >
          기사에게 카톡 발송
        </button>
        <button
          type="button"
          className={btn.small}
          disabled={busy === key}
          onClick={() =>
            void run(key, async () => {
              const r = await sendDayBeforeMessages(l.token);
              say(key, r.ok ? "전날 안내 기록됨 (모의 발송)" : r.error);
            })
          }
        >
          전날 안내
        </button>
        <PhonePreview path={driverPath(l.token)} />
      </>
    );
  }

  /** [빼기]: 출발 뒤 일정이 바뀐 곳. 기사 화면에 '빠짐 · 안 가도 됩니다', 진행 기록은 그대로 */
  function cancelStop(l: OfficeLinkView, seq: number, apt: string) {
    if (!window.confirm(`${apt}을(를) 이 노선에서 뺄까요?

기사님 화면에 "빠짐 · 일정이 바뀌어 이 곳은 안 가도 됩니다"로 바로 보입니다.
지금까지 진행 기록은 그대로 남습니다.`)) return;
    void run(l.token, async () => {
      const r = await officePress(l.token, "fail", seq, `${CANCEL_MARK}일정 변경 (사무실)`);
      if (!r.ok) say(l.token, r.error);
    });
  }

  function press(l: OfficeLinkView, seq: number, type: "arrive" | "leave" | "fail", apt: string) {
    const label = { arrive: "도착", leave: "출발", fail: "못 내림" }[type];
    let reason: string | null = null;
    if (type === "fail") {
      reason = window.prompt(`${apt} 못 내린 이유`);
      if (reason === null) return;
    } else if (!window.confirm(`${apt}: 전화로 확인한 대로 [${label}] 처리할까요?`)) return;
    void run(l.token, async () => {
      const r = await officePress(l.token, type, seq, reason);
      if (!r.ok) say(l.token, r.error);
    });
  }

  function progressTable(l: OfficeLinkView) {
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr className="text-left text-[11.5px] text-muted">
              {["#", "아파트", "하차", "상태", "운전 (앞 지점부터)", "도착 예정", "하차 예상", "문자", "대신 입력"].map((h) => (
                <th key={h} className="border-b border-line px-1.5 py-1.5 font-semibold whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {l.stops.map((s) => {
              const open = s.status === "pending" || s.status === "arrived";
              const cancelled = s.status === "failed" && isCancelled(s.failReason);
              const st = cancelled ? { label: "빠짐", cls: badge.neutral } : STATUS[s.status];
              return (
                <tr key={s.seq} className={s.current ? "bg-[#f3f8ff]" : ""}>
                  <td className="border-b border-line-soft px-1.5 py-1.5 align-top">{s.seq}</td>
                  <td className="border-b border-line-soft px-1.5 py-1.5 align-top">
                    <b>{s.apt}</b>
                    <div className="text-[11.5px] text-muted">{s.items}</div>
                  </td>
                  <td className="border-b border-line-soft px-1.5 py-1.5 align-top whitespace-nowrap">
                    {s.place}
                    {s.tonbag ? "·톤백" : ""}
                  </td>
                  <td className="border-b border-line-soft px-1.5 py-1.5 align-top whitespace-nowrap">
                    <span className={st.cls}>
                      {st.label}
                      {s.status === "arrived" && ` ${t(s.arrivedAt)}`}
                      {s.status === "done" && ` ${t(s.doneAt)}${s.doneAuto ? " (자동)" : ""}`}
                    </span>
                    {s.failReason && <div className="text-[11.5px] text-muted">{cancelled ? "일정 변경으로 뺌" : s.failReason}</div>}
                    {s.late && <div className="text-[11.5px] font-bold text-[#b42318]">{s.late}</div>}
                  </td>
                  <td className="border-b border-line-soft px-1.5 py-1.5 align-top whitespace-nowrap">
                    {s.driveMin}분{s.driveKm != null ? ` · ${s.driveKm}km` : ""}
                    <div className={`text-[11.5px] ${s.driveSrc.startsWith("TMAP") ? "text-muted" : "text-[#8a5a00]"}`}>{s.driveSrc}</div>
                  </td>
                  <td className="border-b border-line-soft px-1.5 py-1.5 align-top whitespace-nowrap">
                    {open ? t(s.eta) : "-"}
                    {s.promise && <div className={`text-[11.5px] ${s.promiseLate && open ? "font-bold text-[#b42318]" : "text-muted"}`}>약속 {s.promise}{s.promiseLate && open ? " 넘김" : ""}</div>}
                  </td>
                  <td className="border-b border-line-soft px-1.5 py-1.5 align-top whitespace-nowrap">
                    {s.unload}분<div className="text-[11.5px] text-muted">{s.unloadSrc}</div>
                  </td>
                  <td className="border-b border-line-soft px-1.5 py-1.5 align-top text-[11.5px] text-muted">{s.sent.map((k) => MSG_KIND_LABEL[k]).join(" · ") || "-"}</td>
                  <td className="border-b border-line-soft px-1.5 py-1.5 align-top whitespace-nowrap">
                    {open && (
                      <span className="flex gap-1">
                        {s.status === "pending" && (
                          <button type="button" className={btn.small} onClick={() => press(l, s.seq, "arrive", s.apt)}>
                            도착
                          </button>
                        )}
                        <button type="button" className={btn.small} onClick={() => press(l, s.seq, "leave", s.apt)}>
                          출발
                        </button>
                        <button type="button" className={btn.small} onClick={() => press(l, s.seq, "fail", s.apt)}>
                          못 내림
                        </button>
                        <button type="button" className={btn.small} onClick={() => cancelStop(l, s.seq, s.apt)} title="일정이 바뀌어 이 곳은 안 감 (기사님 화면에 바로 표시)">
                          빼기
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  function linkMeta(l: OfficeLinkView) {
    return (
      <span className="text-[12.5px] font-normal text-muted">
        {l.ton}톤 · {l.departedAt ? `출발 ${t(l.departedAt)}` : `출발 예정 ${t(l.plannedStart)}`} · 복귀 예정 {t(l.returnAt)}
      </span>
    );
  }

  /** 상황판 한 줄 (링크가 없으면 기사 고르기 + [링크 만들기]) + 누르면 자세히 */
  function boardRow(v: RoutedVehicle | null, l: OfficeLinkView | undefined) {
    const key = l?.token ?? v!.id;
    const open = !collapsed.includes(key);
    const driverId = l ? (l.truckId ?? "") : (chosen[v!.id] ?? v!.truckId ?? "");
    const currentKey = v ? stopKeyOf(v.stops.map((s) => ({ quoteNos: (stopById[s.stopId]?.orders ?? []).map((o) => o.quoteNo).filter(Boolean) }))) : null;
    const changed = !!(l && currentKey != null && l.stopKey !== currentKey);
    const changedAfter = !!(l && changedOf?.(l, links));
    const warnN = l ? warnOpen.filter((a) => a.token === l.token).length : 0;
    const line = l && state ? boardLine(l, state.now) : null;
    const dots: { kind: Dot; apt: string }[] = line?.dots ?? (v ? v.stops.map((s) => ({ kind: "left" as Dot, apt: stopById[s.stopId]?.apartment ?? "" })) : []);
    const name = l?.driver ?? drivers.find((d) => d.id === driverId)?.name ?? v?.driverName ?? "기사 미정";
    const create = (replace: boolean) =>
      void run(key, async () => {
        if (!v) return;
        const blocked = blockedOf?.(v.id);
        if (blocked) {
          say(key, blocked);
          return;
        }
        if (!driverId) {
          say(key, "보낼 기사를 고르세요");
          return;
        }
        const r = await makeDriverLink(linkInput(v, stopById, date, departOf[v.id] ?? departMin, driverId), replace);
        say(key, r.ok ? "링크 만듦" : r.error);
      });
    const select = driverSelect(
      driverId,
      (id) => {
        if (l)
          void run(key, async () => {
            const r = await changeLinkDriver(l.token, id);
            say(key, r.ok ? "기사 바꿈" : r.error);
          });
        else if (v) setChosen((c) => ({ ...c, [v.id]: id }));
      },
      busy === key,
    );
    const stop = (e: React.SyntheticEvent) => e.stopPropagation();
    return (
      <div key={key} className={`rounded-lg border ${warnN || changedAfter ? "border-[#f3b4b4] bg-[#fdecec]" : "border-line bg-white"}`}>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => toggle(key)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggle(key);
            }
          }}
          className="grid min-h-11 cursor-pointer grid-cols-[minmax(110px,170px)_minmax(80px,auto)_48px_minmax(0,1fr)_auto] items-center gap-3 px-3 py-1 text-[13px] hover:bg-black/[.02] focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky"
        >
          <span className="min-w-0 truncate">
            <span className="mr-1 text-faint">{open ? "▾" : "▸"}</span>
            <b className="text-ink">{name}</b> <span className="text-[11.5px] text-muted">{v?.id ?? l?.tripId}</span>
          </span>
          <span className="flex flex-wrap items-center gap-1" aria-label="진행">
            {dots.map((d, i) => (
              <StopChip key={i} seq={i + 1} kind={d.kind} apt={d.apt} />
            ))}
          </span>
          <span className="text-right text-[12.5px] text-muted tabular-nums">
            {line?.done ?? 0}/{dots.length}곳
          </span>
          {l && line ? (
            <span className="min-w-0 truncate text-ink" title={line.where}>
              {line.where}
            </span>
          ) : (
            <span className="flex min-w-0 flex-wrap items-center gap-1.5" onClick={stop} onKeyDown={stop}>
              {select}
              <button type="button" className={btn.small} disabled={busy === key} onClick={() => create(false)}>
                링크 만들기
              </button>
            </span>
          )}
          <span className="flex items-center justify-end gap-2 whitespace-nowrap">
            {changedAfter && l && (
              <span
                className="text-[12px] font-bold text-[#b42318]"
                title={l.departedAt ? "기사님이 이미 출발해 다시 보낼 수 없습니다. 아래 표에서 바뀐 곳만 [빼기] 하세요." : "배차 화면 진행 줄에서 [바뀐 노선 다시 보내기]를 누르세요."}
              >
                ⚠ 보낸 뒤 바뀜 · {l.departedAt ? "바뀐 곳만 [빼기]" : "다시 보내기 필요"}
              </span>
            )}
            {line ? (
              line.status.kind === "ok" ? (
                <span className="flex items-center gap-1 text-[12px] font-semibold text-[#1e7a3c]">
                  <span className="size-2 rounded-full bg-[#2f9e44]" />
                  정상
                </span>
              ) : (
                <span className="text-[12.5px] font-bold text-[#b42318]">{line.status.text}</span>
              )
            ) : (
              <span className="text-[12px] text-muted">링크 없음</span>
            )}
            {warnN > 0 && l && (
              <button
                type="button"
                className={btn.small}
                onClick={(e) => {
                  e.stopPropagation();
                  ackLink(l.token);
                }}
              >
                확인
              </button>
            )}
          </span>
        </div>
        {notice[key] && !open && <p className="px-3 pb-1.5 text-[12px] font-semibold text-brand-navy">{notice[key]}</p>}
        {open && (
          <div className="border-t border-line-soft bg-white px-3 py-2.5">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {l && select}
              {l && linkMeta(l)}
              {l && !l.hasPhone && <span className={badge.differ}>휴대폰 없음 · 확인 없이 열림</span>}
              {changed && <span className={badge.issue}>노선이 바뀜</span>}
              <span className="ml-auto flex flex-wrap items-center gap-1.5">
                {l && linkButtons(l)}
                {l && v && (
                  <button
                    type="button"
                    className={btn.small}
                    disabled={busy === key}
                    onClick={() => window.confirm("링크를 다시 만들까요? 이전 링크와 진행 기록은 지워집니다.") && create(true)}
                  >
                    다시 만들기
                  </button>
                )}
              </span>
            </div>
            {notice[key] && <p className="mb-2 text-[12.5px] font-semibold text-brand-navy">{notice[key]}</p>}
            {l ? (
              progressTable(l)
            ) : v ? (
              <p className="text-[12.5px] text-muted">
                배송지 {v.stops.length}곳: {v.stops.map((s) => stopById[s.stopId]?.apartment).join(", ")}
              </p>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  /** 오른쪽 알림 칸 (+ 아래에 접어 둔 보낸 문자) */
  function alertPanel() {
    const alerts = (state?.alerts ?? []).filter((a) => (!warnOnly || a.level === "warn") && (!logToken || a.token === logToken));
    const groups = links
      .map((l) => ({ l, list: (state?.messages ?? []).filter((m) => m.token === l.token) }))
      .filter((g) => g.list.length);
    const msgCount = groups.reduce((n, g) => n + g.list.length, 0);
    const chip = (on: boolean, label: string, fn: () => void) => (
      <button
        type="button"
        onClick={fn}
        aria-pressed={on}
        className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${on ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink"}`}
      >
        {label}
      </button>
    );
    return (
      <div className={`flex min-w-0 flex-col gap-3 ${fill ? "min-h-0" : ""}`}>
        <div className={`flex flex-col rounded-lg border border-line p-3 ${fill ? "min-h-0 flex-1" : "max-h-[560px]"}`}>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <h3 className="mr-1 text-[13.5px] font-bold text-ink">알림</h3>
            {chip(!warnOnly, "전체", () => setWarnOnly(false))}
            {chip(warnOnly, "⚠만", () => setWarnOnly(true))}
            <select className="ml-auto max-w-[150px] rounded-md border border-line bg-white px-2 py-0.5 text-[12px]" value={logToken} onChange={(e) => setLogToken(e.target.value)} aria-label="기사별">
              <option value="">모든 기사</option>
              {links.map((l) => (
                <option key={l.token} value={l.token}>
                  {l.driver} · {l.tripId}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {alerts.map((a) => {
              const open = a.level === "warn" && !acked.includes(a.id);
              return (
                <div key={a.id} className={`border-b border-dashed border-line-soft py-1.5 text-[12.5px] ${open ? "font-semibold text-[#b42318]" : "text-ink"}`}>
                  <b className="mr-1.5 tabular-nums text-brand-navy">{t(a.at)}</b>
                  {a.text}
                </div>
              );
            })}
            {state && !alerts.length && <span className="text-[12.5px] text-muted">없음</span>}
          </div>
        </div>
        <div className={`flex flex-col rounded-lg border border-line px-3 py-2 ${msgsOpen ? (fill ? "max-h-[45%] min-h-0" : "max-h-[420px]") : ""}`}>
          <button type="button" className="flex w-full cursor-pointer items-center gap-2 text-left text-[13px] font-bold text-ink" onClick={() => setMsgsOpen(!msgsOpen)} aria-expanded={msgsOpen}>
            <span className="text-faint">{msgsOpen ? "▾" : "▸"}</span>
            보낸 문자
            <span className={badge.neutral}>{msgCount}건</span>
            {state && !state.realSend && <span className={badge.differ}>모의 발송</span>}
          </button>
          {msgsOpen && (
            <div className="mt-1.5 flex min-h-0 flex-1 flex-col overflow-y-auto">
              {groups.map(({ l, list }) => {
                const on = msgOpen.includes(l.token);
                return (
                  <div key={l.token} className="border-b border-line-soft">
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-center gap-2 py-1.5 text-left text-[12.5px]"
                      onClick={() => setMsgOpen((x) => (on ? x.filter((k) => k !== l.token) : [...x, l.token]))}
                      aria-expanded={on}
                    >
                      <span className="text-faint">{on ? "▾" : "▸"}</span>
                      <b>{l.driver}</b>
                      <span className="text-muted">{l.tripId}</span>
                      <span className={`${badge.neutral} ml-auto`}>{list.length}건</span>
                    </button>
                    {on &&
                      list.map((m) => (
                        <div key={m.id} className="border-t border-dashed border-line-soft py-1.5 pl-4 text-[12px]">
                          <span className="text-muted tabular-nums">{t(m.at)}</span> <span className={badge.neutral}>{MSG_KIND_LABEL[m.kind]}</span>{" "}
                          {m.channel === "mock" ? <span className={badge.differ}>모의</span> : m.ok ? <span className={badge.ok}>보냄</span> : <span className={badge.blocked}>실패</span>}{" "}
                          <span className="text-muted">→ {m.toLabel}</span>
                          <div className="mt-0.5 whitespace-pre-line text-ink">{m.text}</div>
                          {m.result && <div className="text-[11.5px] text-muted">{m.result}</div>}
                        </div>
                      ))}
                  </div>
                );
              })}
              {!groups.length && <span className="text-[12.5px] text-muted">없음</span>}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className={`rounded-xl border border-line bg-white px-5 py-[18px] ${fill ? "flex h-[calc(100dvh-112px)] min-h-[480px] flex-col overflow-hidden" : ""}`}>
      <h2 className={sectionTitle}>
        {dateSlot ?? `${dateLabel} 기사 링크`}
        {warnOpen.length > 0 && <span className={badge.blocked}>⚠ 확인 필요 {warnOpen.length}건</span>}
        {state && !state.realSend && <span className={badge.differ}>모의 발송</span>}
        {state && !state.tmapKey && <span className={badge.neutral}>TMAP 키 없음</span>}
        {state && <span className="text-[12px] font-normal text-muted">{t(state.now)} 기준</span>}
        <button type="button" className={`${btn.secondary} ml-auto`} onClick={() => void enableNoti()}>
          {notiOn ? "PC 알림 켜짐" : "PC 알림 켜기"}
        </button>
        <button type="button" className={btn.secondary} onClick={() => void reload()}>
          새로 고침
        </button>
      </h2>
      {error && <p className="mb-3 text-[13px] font-semibold text-[#b42318]">{error}</p>}

      <div className={`grid gap-4 ${fill ? "min-h-0 flex-1 xl:grid-cols-[minmax(0,1fr)_360px] xl:grid-rows-[minmax(0,1fr)]" : ""}`}>
        <div className={`flex min-w-0 flex-col gap-2 ${fill ? "min-h-0 overflow-y-auto pr-1" : ""}`}>
          {!state && !error && <p className="py-6 text-center text-[13px] text-muted">불러오는 중…</p>}
          {state && unsentRows?.(links)}
          {state && !vehicles?.length && !links.length && !unsentRows?.(links).length && <p className="py-6 text-center text-[13px] text-muted">이 날짜 배차 결과와 링크가 없습니다.</p>}
          {state && (vehicles ?? []).map((v) => boardRow(v, links.find((l) => l.tripId === v.id)))}
          {state && orphanLinks.map((l) => boardRow(null, l))}
        </div>
        {/* 알림·보낸 문자는 관리자 모드 화면에서만 (배차 화면 탭은 링크 만들기용) */}
        {fill && alertPanel()}
      </div>
    </section>
  );
}

/** 배송지 칩: [1 ✓] 완료 · [2 도착] · [3 이동] · [4] 남음 · [5 못 내림]. 마우스를 올리면 아파트 이름 */
function StopChip({ seq, kind, apt }: { seq: number; kind: Dot; apt: string }) {
  const { tag, cls } = {
    done: { tag: "✓", cls: "border-[#2f9e44] bg-[#e6f6ec] text-[#1e7a3c]" },
    here: { tag: "도착", cls: "border-[#1f7ae0] bg-[#1f7ae0] text-white" },
    moving: { tag: "이동", cls: "border-[#1f7ae0] bg-white text-[#1f7ae0]" },
    left: { tag: "", cls: "border-line bg-line-soft text-muted" },
    failed: { tag: "못 내림", cls: "border-[#e03131] bg-[#fde8e8] text-[#b42318]" },
    skipped: { tag: "빠짐", cls: "border-line bg-white text-faint line-through" },
  }[kind];
  return (
    <span title={apt} className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-px text-[11.5px] leading-[16px] font-bold whitespace-nowrap tabular-nums ${cls}`}>
      {seq}
      {tag && <span className="font-semibold">{tag}</span>}
    </span>
  );
}

/** [기사 화면]: 휴대폰 크기(390×844, 아이폰 14 기준) 틀 안에 기사 화면을 띄운다. [새 탭]으로 크게도 연다 */
function PhonePreview({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button type="button" className={btn.small} onClick={() => setOpen(true)}>
        기사 화면
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
          <div className="flex max-h-full flex-col items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex w-[390px] items-center justify-between text-[12.5px] text-white">
              <span>휴대폰 화면 (390 × 844)</span>
              <span className="flex gap-2">
                <a href={path} target="_blank" rel="noreferrer" className="underline">
                  새 탭
                </a>
                <button type="button" className="cursor-pointer underline" onClick={() => setOpen(false)}>
                  닫기
                </button>
              </span>
            </div>
            <div className="overflow-hidden rounded-[36px] border-[10px] border-[#1d1d1f] bg-white shadow-2xl">
              <iframe src={path} title="기사 화면 미리보기" className="block h-[844px] max-h-[calc(100vh-80px)] w-[390px]" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
