"use client";

// 배차 화면 [확정 목록] 탭: 확정한 노선을 기사별로 보고, 카톡용 링크를 복사해 기사님께 보내고, 출고지시서를 출력한다.
// 카톡 자동 발송은 아직 안 켜서 '링크 복사'만 한다: 링크가 없으면 만들고(기록만, 발송 안 함) 안내 문구째 복사 → 카톡에 붙여 넣기.
// 기사 한 명에 링크 하나(하루 링크): 노선이 여러 개여도 한 번만 보낸다. 기사님 화면은 1노선이 끝나면 같은 링크에서 2노선으로 넘어간다.
// 보낸 뒤 노선이 바뀌어도 하루 링크는 그대로라 [기사님 화면 업데이트]만 누르면 되고 다시 보낼 필요가 없다.
// 다른 날짜는 위쪽 날짜 목록에서 고른다 (날짜마다 링크 복사 수가 보인다).
// [확정 풀기]는 배차 결과 탭에만 둔다.
// 출고지시서는 여기서만 뽑는다 (확정 노선만): 위 [출고지시서 출력](전부) · 기사 줄 [출력](그 기사 노선만). 노선마다 한 쪽.

import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { tripLabel } from "../_lib/trip-label";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { areaLabel } from "../_lib/address";
import { soloOfTrip } from "../_lib/dispatch";
import { KakaoMap } from "./kakao-map";
import { mapVehiclesOf } from "./map-vehicles";
import { driverLinkBase, driverPath, linkMessage, type OfficeLinkView } from "../_lib/driver-view";
import { formatDateWeekday } from "@/lib/shared/date-format";
import { sendStateOf, type LinkLite } from "../_lib/send-progress";
import { formatKg } from "../_lib/stops";
import type { RoutedVehicle, Stop } from "../_lib/types";
import { buttonClass } from "@/lib/shared/button-style";
import { badge, btn, sectionTitle, rowToggle } from "./ui";
import { parseWon, splitFreight, won } from "../_lib/freight";
import { loadFreight, saveFreight } from "../actions";

/** 펼치기 ▼ · ▲ (지도 보기 · 운행 줄 같은 모양 · 같은 자리) */
const chevron = "w-3 text-center text-tag font-normal text-faint";

const md = (d: string) => formatDateWeekday(d);

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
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

export function SendView({
  depots,
  date,
  today,
  company,
  routed,
  building,
  stopById,
  links,
  sending,
  onLink,
  onDayLink,
  onSendDay,
  realSend,
  confirmedDates,
  onPickDate,
  onCancel,
  onFinish,
  unlocked,
  blocked,
  onPrint,
  onGoResult,
  adminHref,
}: {
  /** 지도에 보일 창고 */
  depots: { name: string; coord: { lat: number; lng: number } }[];
  date: string;
  today: string;
  company: string;
  /** 지금 날짜 배차 결과 (없으면 null) */
  routed: RoutedVehicle[] | null;
  /** 확정 노선으로 배차 결과를 다시 만드는 중 */
  building: boolean;
  stopById: Record<string, Stop>;
  links: OfficeLinkView[];
  sending: boolean;
  /** 링크 토큰 (없거나 바뀌었으면 만든다). 못 만들면 null */
  onLink: (v: RoutedVehicle) => Promise<string | null>;
  /** 기사 하루 링크 (없으면 만든다). created: 이번에 새로 만듦 */
  onDayLink: (truckId: string) => Promise<{ token: string; created: boolean } | null>;
  /** 기사 한 명에게 하루 링크 카톡 보내기 (실제 발송이 꺼져 있으면 모의 발송) */
  onSendDay: (truckId: string) => Promise<{ ok: boolean; mock: boolean; message: string }>;
  /** REAL_SEND_ENABLED: 꺼져 있으면 '모의 발송' */
  realSend: boolean;
  /** 위 날짜 줄: 오늘부터 확정 노선이 있는 날짜 (노선 수 · 링크 보낸 수) */
  confirmedDates: { date: string; trips: number; sent: number; total: number; done: boolean }[];
  onPickDate: (date: string) => void;
  /** 확정 취소 (truckId null = 이 날짜 전부, fromTrip = 그 운행부터 · 같은 기사의 뒤 운행도) */
  onCancel: (truckId: string | null, label: string, fromTrip?: number) => void;
  /** [배송 끝]: 기사님이 마지막 버튼을 안 눌렀을 때 사무실에서 그 운행을 끝냄 */
  onFinish: (token: string, label: string) => void;
  /** 아직 확정 안 한 노선 수 (여기엔 안 보임) */
  unlocked: number;
  /** 일정이 바뀌어 빨간 표시가 남은 곳 수 */
  blocked: number;
  onPrint: (vs: RoutedVehicle[]) => void;
  onGoResult: () => void;
  adminHref: string;
}) {
  const [said, setSaid] = useState<Record<string, string>>({});
  // 노선 줄을 누르면 그 노선의 들르는 순서를 펼친다
  const [openTrip, setOpenTrip] = useState<Record<string, boolean>>({});
  const [bulk, setBulk] = useState(false);
  const lite: LinkLite[] = links.map((l) => ({ token: l.token, tripId: l.tripId, truckId: l.truckId, stopKey: l.stopKey, departed: l.departedAt != null }));
  const rows = (routed ?? []).filter((v) => v.locked).map((v) => ({ v, ...sendStateOf(v, lite, stopById) }));
  const sentN = rows.filter((r) => r.state === "sent").length;
  // 다 끝난 운행 (기사님 마지막 버튼 · 사무실 [배송 끝]): 흐리게, 확정 취소 없음
  const doneTok = new Set(links.filter((l) => l.allDone).map((l) => l.token));
  const isDone = (r: (typeof rows)[number]) => r.state === "sent" && !!r.link && doneTok.has(r.link.token);
  // 지도: 확정 운행 전부. 운행 줄을 펼치면 그 운행만 진하게. 색은 배차 결과와 같다
  const [showMap, setShowMap] = useState(false);
  // 지도를 펼치면 지도가 다 보이게 화면을 내린다 (이미 다 보이면 안 움직임)
  const mapBox = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!showMap) return;
    // 지도를 그린 뒤에 잰다. 페이지(창)가 스크롤되므로 'n일 확정 목록' 제목 줄이 고정된 맨 위 메뉴(4rem) 바로 밑에 오게 창을 내린다
    // (제목 · 지도 · 아래 운행 줄이 한 화면에). 이미 그보다 아래로 내려가 있으면 안 움직인다
    const id = window.setTimeout(() => {
      const el = titleRef.current;
      if (!el) return;
      const by = el.getBoundingClientRect().top - 64 - 12;
      if (by > 0) window.scrollBy({ top: by, behavior: "smooth" });
    }, 80);
    return () => window.clearTimeout(id);
  }, [showMap]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const lockedList = rows.map((r) => r.v);
  const lockedSig = lockedList.map((v) => v.id).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 운행 목록이 바뀔 때만 다시 그린다
  const mapVehicles = useMemo(() => mapVehiclesOf(routed ?? [], lockedList, stopById), [routed, lockedSig, stopById]);
  const colorOf = Object.fromEntries(mapVehicles.map((m) => [m.id, m.color]));
  // 기사별로 묶기 (1노선 · 2노선 …)
  const byDriver: { key: string; name: string; truckId: string | undefined; list: typeof rows }[] = [];
  for (const r of rows) {
    const key = r.v.truckId ?? r.v.driverName ?? r.v.id;
    const g = byDriver.find((x) => x.key === key);
    if (g) g.list.push(r);
    else byDriver.push({ key, name: r.v.driverName ?? tripLabel(r.v.id), truckId: r.v.truckId, list: [r] });
  }
  for (const g of byDriver) g.list.sort((a, b) => (a.v.tripNo ?? 0) - (b.v.tripNo ?? 0));

  // 운반비: 기사님 하루 총액 (운행이 몇 번이든 한 금액). 날짜를 바꾸면 그 날짜 것을 읽는다
  const [freightOf, setFreightOf] = useState<{ date: string; amounts: Record<string, number>; error?: string } | null>(null);
  useEffect(() => {
    let off = false;
    void loadFreight(date).then((r) => {
      if (!off) setFreightOf(r.ok ? { date, amounts: r.amounts } : { date, amounts: {}, error: r.error });
    });
    return () => {
      off = true;
    };
  }, [date]);
  const freight = freightOf?.date === date ? freightOf.amounts : null;
  const noFreight = freight ? byDriver.filter((g) => g.truckId && freight[g.truckId] == null).length : 0;
  async function putFreight(truckId: string, amount: number | null): Promise<string | null> {
    const r = await saveFreight(date, truckId, amount);
    if (!r.ok) return r.error;
    setFreightOf((f) => {
      if (!f || f.date !== date) return f;
      const amounts = { ...f.amounts };
      if (amount == null) delete amounts[truckId];
      else amounts[truckId] = amount;
      return { ...f, amounts };
    });
    return null;
  }
  // 몫 미리 보기: 그 기사님 확정 운행의 실은 무게 비율 (배송 못 한 곳은 배차 이력에서 빼고 다시 나눈다)
  const shareOf = (g: (typeof byDriver)[number]) => {
    const amount = g.truckId && freight ? freight[g.truckId] : undefined;
    if (amount == null) return null;
    return splitFreight(amount, g.list.flatMap((r) => r.v.stops.map((x, i) => ({ key: `${r.v.id}|${i}`, kg: x.pieceKg }))));
  };

  // 도로 거리·길을 못 받아 임시로 짠 운행: 보내기 전에 한 번 더 묻는다
  const tempOf = (list: typeof rows) => list.filter((r) => r.v.source === "estimate").length;
  const okTemp = (n: number) =>
    n === 0 ||
    window.confirm(`임시로 짠 운행이 ${n}개 있어요 (도로 거리·길을 못 받음).
배차 결과에서 [다시 받기]를 먼저 해 보세요.

그래도 보낼까요?`);

  // 기사 한 명: 안 만든 노선·바뀐 노선 링크를 만들고(출발한 노선은 그대로) 하루 링크를 복사한다
  async function copyDriver(g: (typeof byDriver)[number]) {
    if (!g.truckId) {
      setSaid((s) => ({ ...s, [g.key]: "기사가 없습니다 · 배차 결과에서 기사를 고르세요" }));
      return;
    }
    if (!okTemp(tempOf(g.list))) return;
    const todo = g.list.filter((r) => r.state !== "sent" && !(r.state === "changed" && r.link?.departed));
    for (const r of todo) if (!(await onLink(r.v))) return;
    const day = await onDayLink(g.truckId);
    if (!day) return;
    const url = `${driverLinkBase(window.location.origin)}${driverPath(day.token)}`;
    const ok = await copyText(linkMessage({ company, driver: g.name, url, deliveryDate: date, today }));
    const msg = !ok ? "복사 실패 · 다시 눌러 주세요" : !day.created && todo.length > 0 ? "업데이트함 · 카톡 다시 안 보내도 됩니다" : "복사됨 · 카톡에 붙여 넣기";
    setSaid((s) => ({ ...s, [g.key]: msg }));
  }

  // 아직 안 보냈거나 노선이 바뀐 기사 (출발한 노선만 바뀐 기사는 빼고)
  const needOf = (g: (typeof byDriver)[number]) => g.list.some((r) => r.state !== "sent" && !(r.state === "changed" && r.link?.departed));
  // [기사님께 문자 보내기]: 다 끝난 기사만 빼고 모두 (이미 복사·발송한 기사도 다시 보낼 수 있게)
  const toSend = byDriver.filter((g) => g.truckId && !g.list.every(isDone));

  // [모든 기사님께 카톡 보내기]: 기사마다 노선 링크를 만들고 하루 링크를 보낸다. 한 명이 막혀도 나머지는 보낸다.
  async function sendAll() {
    if (!toSend.length) return;
    if (!okTemp(tempOf(toSend.flatMap((g) => g.list)))) return;
    const how = realSend ? "기사님 휴대폰으로 문자가 실제로 나갑니다" : "모의 발송입니다 (실제 문자는 안 나가고 기록만 남습니다)";
    if (!window.confirm(`기사님 ${toSend.length}명(${toSend.map((g) => g.name).join(", ")})께 링크를 보낼까요?

${how}`)) return;
    setBulk(true);
    try {
      for (const g of toSend) await smsDriver(g);
    } finally {
      setBulk(false);
    }
  }

  // 기사 한 명: 노선 링크를 만들고(출발한 노선은 그대로) 하루 링크를 문자로 보낸다
  async function smsDriver(g: (typeof byDriver)[number]) {
    const todo = g.list.filter((r) => r.state !== "sent" && !(r.state === "changed" && r.link?.departed));
    let made = true;
    for (const r of todo) if (!(await onLink(r.v))) made = false;
    if (!made) {
      setSaid((s) => ({ ...s, [g.key]: "못 보냄 · 링크를 못 만든 운행이 있습니다" }));
      return;
    }
    const r = await onSendDay(g.truckId!);
    // 잘 보냈으면 '문자 보냄'. 모의 발송이면 '모의 발송'. 못 보냈을 때는 빨간 꼬리표
    setSaid((s) => ({ ...s, [g.key]: !r.ok ? `못 보냄 · ${r.message}` : r.mock ? "모의 발송" : "문자 보냄" }));
  }

  // 기사 줄 [문자 보내기]: 그 기사님 한 명에게만
  async function sendOne(g: (typeof byDriver)[number]) {
    if (!g.truckId) {
      setSaid((s) => ({ ...s, [g.key]: "기사가 없습니다 · 배차 결과에서 기사를 고르세요" }));
      return;
    }
    if (!okTemp(tempOf(g.list))) return;
    const how = realSend ? "휴대폰으로 문자가 실제로 나갑니다" : "모의 발송입니다 (실제 문자는 안 나가고 기록만 남습니다)";
    if (!window.confirm(`${g.name} 기사님께 링크를 문자로 보낼까요?

${how}`)) return;
    setBulk(true);
    try {
      await smsDriver(g);
    } finally {
      setBulk(false);
    }
  }

  return (
    <section className="rounded-card shadow-card border border-line bg-white px-5 py-[18px]">
      {/* 확정된 날짜 (요일별). 다 확정된 날짜는 위쪽 날짜 목록에 안 나오고 여기서 고른다 */}
      {confirmedDates.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 border-b border-line-soft pb-3 text-body">
          <span className="mr-1 text-muted">확정된 날짜</span>
          {confirmedDates.map((d) => {
            const on = d.date === date;
            const left = d.total - d.sent;
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => onPickDate(d.date)}
                aria-pressed={on}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 font-semibold ${on ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink hover:border-brand-sky"}`}
              >
                {md(d.date)}{d.date === today ? " 오늘" : ""}
                <span className={`font-normal ${on ? "text-white/80" : "text-muted"}`}>운행 {d.trips}</span>
                {d.done ? (
                  <span className={on ? "text-white/90" : "text-muted"}>✓ 끝</span>
                ) : (
                  d.total > 0 && (left > 0 ? <span className={on ? "text-white/90" : "text-[#8a5a00]"}>링크 {d.sent}/{d.total}</span> : <span className={on ? "text-white/90" : "text-[#1e7a3c]"}>✓ 보냄</span>)
                )}
              </button>
            );
          })}
        </div>
      )}
      <h2 ref={titleRef} className={sectionTitle}>
        {md(date)} 확정 목록
        {rows.length > 0 && (
          <span className="text-body font-semibold text-muted">
            링크 복사 {sentN}/{rows.length}
          </span>
        )}
        {rows.length > 0 && noFreight > 0 && <span className="text-body font-normal text-[#b45309]">운반비 미입력 {noFreight}명</span>}
        {freightOf?.error && <span className="text-body font-normal text-red-700">운반비를 못 읽었어요</span>}
        {rows.length > 0 && (
          <span className="ml-auto flex items-center gap-2">
            {toSend.length > 0 && (
              <button type="button" className={btn.primary} disabled={bulk || sending} onClick={() => void sendAll()}>
                {bulk ? "보내는 중…" : `기사님께 문자 보내기 (${toSend.length}명)${realSend ? "" : " · 모의"}`}
              </button>
            )}
            <button type="button" className={btn.secondary} onClick={() => onPrint(rows.map((r) => r.v))}>
              출고지시서 보내기 (운행 {rows.length}개)
            </button>
            <button type="button" className={buttonClass("md", "danger")} disabled={bulk || sending} onClick={() => onCancel(null, `${md(date)} 전체`)}>
              전체 확정 취소
            </button>
            {sentN === rows.length && date === today && (
              <Link href={adminHref} className={btn.secondary}>
                관리자 모드 열기 →
              </Link>
            )}
          </span>
        )}
      </h2>

      {blocked > 0 && (
        <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-body text-red-700">
          일정이 바뀐 곳 {blocked}곳이 있습니다.{" "}
          <button type="button" className="cursor-pointer font-semibold underline underline-offset-2" onClick={onGoResult}>
            배차 결과에서 정리하기
          </button>
        </p>
      )}
      {unlocked > 0 && (
        <p className="mb-3 text-sub text-muted">
          확정 안 한 운행 {unlocked}개는 여기 안 보입니다.{" "}
          <button type="button" className="cursor-pointer font-semibold text-brand-navy underline underline-offset-2" onClick={onGoResult}>
            배차 결과에서 확정 →
          </button>
        </p>
      )}

      {building && <p className="py-8 text-center text-body font-semibold text-brand-navy">확정 운행으로 배차 결과 만드는 중…</p>}
      {!building && rows.length === 0 && <p className="py-8 text-center text-body text-muted">이 날짜는 확정한 운행이 없습니다.</p>}

      {rows.length > 0 && (
        <div className="mb-3">
          {/* 처음엔 접어 둔다. 접힌 모양도 눌러서 지도를 여는 버튼으로 보이게 */}
          {!showMap ? (
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-line bg-canvas px-4 py-2.5 text-left text-body font-semibold text-brand-navy hover:border-brand-navy hover:bg-brand-sky-pale"
              onClick={() => setShowMap(true)}
            >
              지도 보기
              <span className={`ml-auto ${chevron}`} aria-hidden>
                ▼
              </span>
            </button>
          ) : (
            <div ref={mapBox} className="scroll-mt-4 scroll-mb-4 overflow-hidden rounded-card border border-line">
              {/* 펼친 머리 줄: 아무 데나 누르면 접힌다 (접힌 줄과 같은 모양 · ▲ 같은 자리) */}
              <div
                className="flex cursor-pointer items-center gap-2 border-b border-line bg-canvas px-4 py-2.5 text-sub text-muted hover:bg-brand-sky-pale"
                onClick={rowToggle(() => setShowMap(false))}
              >
                <button type="button" className="cursor-pointer text-body font-semibold text-brand-navy" aria-expanded data-row-toggle>
                  지도 보기
                </button>
                {focusId ? (
                  <button type="button" className="cursor-pointer underline underline-offset-2 hover:text-brand-navy" onClick={() => setFocusId(null)}>
                    전체 운행 보기
                  </button>
                ) : (
                  <span>아래 운행 줄을 누르면 그 운행만 보입니다</span>
                )}
                <span className={`ml-auto ${chevron}`} aria-hidden>
                  ▲
                </span>
              </div>
              <div className="h-[360px]">
                <KakaoMap depots={depots} vehicles={mapVehicles} focusId={focusId} onPickVehicle={(id) => setFocusId(id)} />
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {byDriver.map((g) => {
          const need = needOf(g);
          const anySent = g.list.some((r) => r.state !== "none");
          const allDone = g.list.every(isDone);
          return (
            <div key={g.key} className="rounded-card border border-line">
              <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-soft bg-canvas px-4 py-2">
                {/* 이름 · 동네 */}
                <span className="flex w-[200px] shrink-0 items-baseline gap-1 truncate">
                  <b className="text-body text-ink">{g.name}</b>
                  {/* 오늘 가는 동네 (주소의 구, 없으면 시·군. 많이 가는 순 2곳) */}
                  {(() => {
                    const area = areaLabel(g.list.flatMap((r) => r.v.stops.map((s) => stopById[s.stopId]?.address ?? "")));
                    return area ? <span className="truncate text-body text-muted">· {area}</span> : null;
                  })()}
                </span>
                {/* 보낸 결과 (카톡 보냄 · 못 보냄): 이름 옆에 (오른쪽 버튼 줄과 안 겹치게) */}
                {said[g.key] && (
                  <span className={`rounded px-1.5 py-0.5 text-body whitespace-nowrap ${said[g.key].startsWith("못") ? "bg-red-50 font-semibold text-red-700" : "bg-[#ecfdf3] text-[#1e7a3c]"}`}>{said[g.key]}</span>
                )}
                <span className="ml-auto flex items-center gap-2">
                  {/* 운반비: 오른쪽 버튼 줄, 출고지시서 바로 왼쪽 */}
                  {g.truckId && freight && (
                    <FreightInput key={`${date}|${g.truckId}|${freight[g.truckId] ?? ""}`} name={g.name} value={freight[g.truckId] ?? null} onSave={(n) => putFreight(g.truckId!, n)} />
                  )}
                  <button type="button" className={btn.secondary} onClick={() => onPrint(g.list.map((r) => r.v))} title={`${g.name} 운행만 출고지시서 인쇄·팩스·이메일 (운행마다 한 쪽)`}>
                    출고지시서
                  </button>
                  {/* 이 기사님 한 명에게만 문자 (다 끝난 기사는 안 보임) */}
                  {!allDone && g.truckId && (
                    <button
                      type="button"
                      className={btn.secondary}
                      disabled={sending || bulk}
                      onClick={() => void sendOne(g)}
                      title={realSend ? `${g.name} 기사님 휴대폰으로 링크 문자 보내기` : "모의 발송 (실제 문자는 안 나감)"}
                    >
                      {realSend ? "문자 보내기" : "문자 보내기 · 모의"}
                    </button>
                  )}
                  {/* 진한 버튼은 위 [모든 기사님께 카톡 보내기] 하나만. 복사가 끝난 기사는 ✓ 로 바꿔 아직 안 한 기사만 눈에 띄게 */}
                  {allDone ? (
                    <span className="flex h-9 w-[156px] items-center justify-center text-sub font-semibold text-muted">✓ 배송 끝</span>
                  ) : need ? (
                    <button
                      type="button"
                      className={`${buttonClass("md", "outline")} min-w-[156px] !h-9`}
                      disabled={sending || bulk}
                      onClick={() => void copyDriver(g)}
                    >
                      {anySent ? "기사님 화면 업데이트" : "카톡용 링크 복사"}
                    </button>
                  ) : (
                    <span className="flex h-9 w-[156px] items-center justify-center gap-2 text-body">
                      <b className="text-[#1e7a3c]">✓ 복사함</b>
                      <button
                        type="button"
                        className="cursor-pointer text-sub text-muted underline underline-offset-2 hover:text-brand-navy disabled:cursor-not-allowed disabled:opacity-40"
                        disabled={sending || bulk}
                        onClick={() => void copyDriver(g)}
                      >
                        다시 복사
                      </button>
                    </span>
                  )}
                </span>
              </div>
              {g.list.map((row, ri) => {
                const { v, state, link } = row;
                // 마지막 운행은 창고로 안 돌아오고 퇴근 (회사 답 2026-12-09)
                const lastTrip = ri === g.list.length - 1;
                const done = isDone(row);
                return (
                <div key={v.id} className={`border-t border-line-soft first:border-t-0 ${done ? "bg-canvas/40 text-muted" : ""}`}>
                <div className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-body hover:bg-canvas/60" onClick={rowToggle(() => {
                  setOpenTrip((o) => ({ ...o, [v.id]: !o[v.id] }));
                  setFocusId(openTrip[v.id] ? null : v.id);
                })}>
                  <button
                    type="button"
                    className="flex cursor-pointer items-center gap-4 rounded-md hover:text-brand-navy"
                    aria-expanded={!!openTrip[v.id]}
                    data-row-toggle
                    title="눌러서 들르는 순서 보기"
                  >
                    <b className={`flex w-[100px] shrink-0 items-center gap-1.5 whitespace-nowrap text-left ${done ? "text-muted" : "text-ink"}`}>
                      <span className={`size-2.5 shrink-0 rounded-full ${done ? "opacity-40" : ""}`} style={{ background: colorOf[v.id] }} aria-hidden />
                      {v.tripNo ?? "-"}번째 운행
                    </b>
                    {/* 운행마다 가는 동네 (운행이 하나여도 칸을 둬서 곳·무게 · 상태 글자가 모든 줄에서 같은 자리에) */}
                    <span className="flex w-[120px] items-center gap-1 truncate text-left text-muted">
                      <span className="truncate">{areaLabel(v.stops.map((s) => stopById[s.stopId]?.address ?? "")) || "-"}</span>
                      {soloOfTrip(v, stopById) === "관공서" ? <span className={`${badge.gov} shrink-0`}>관공서</span> : soloOfTrip(v, stopById) && <span className={`${badge.solo} shrink-0`}>독차</span>}
                    </span>
                    {/* 곳·무게 칸 너비를 고정해 상태 글자가 줄마다 같은 자리에 오게 */}
                    <span className="w-[104px] text-left text-muted tabular-nums">
                      {v.stops.length}곳 · {formatKg(v.loadKg)}
                    </span>
                  </button>
                  {done && <span className="whitespace-nowrap text-sub font-semibold text-muted">✓ 배송 끝</span>}
                  {state === "sent" && !done && <span className="rounded-full bg-[#ecfdf3] px-2 py-0.5 text-body font-semibold whitespace-nowrap text-[#1e7a3c]">기사님께 전달됨</span>}
                  {state === "changed" && <span className={badge.differ}>{link?.departed ? "바뀜 · 이미 출발" : "운행 바뀜 · 반영 필요"}</span>}
                  {/* ▼ 는 [지도 보기] 와 같이 줄 오른쪽 끝 */}
                  <span className="ml-auto flex items-center gap-3">
                    {state === "sent" && !done && link && date <= today && (
                      <button
                        type="button"
                        className="cursor-pointer px-1 text-sub text-muted underline underline-offset-2 hover:text-brand-navy disabled:cursor-not-allowed disabled:opacity-40"
                        disabled={bulk || sending}
                        title="기사님이 마지막 버튼을 안 눌렀을 때 사무실에서 끝냄"
                        onClick={() => onFinish(link.token, `${md(date)} ${g.name} ${v.tripNo ?? ""}번째 운행`)}
                      >
                        {/* 상태 표시 '✓ 배송 끝'과 헷갈리지 않게 버튼은 하는 일로 */}
                        배송 끝내기
                      </button>
                    )}
                    {!done && g.truckId && v.tripNo != null && (
                      <button
                        type="button"
                        className="cursor-pointer px-1 text-sub text-muted underline underline-offset-2 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                        disabled={bulk || sending}
                        onClick={() => onCancel(g.truckId!, `${md(date)} ${g.name} ${v.tripNo}번째 운행`, v.tripNo!)}
                      >
                        확정 취소
                      </button>
                    )}
                    {state === "changed" && link?.departed && (
                      <Link href={adminHref} className="text-body font-semibold text-brand-navy underline underline-offset-2">
                        관리자 모드에서 고치기 →
                      </Link>
                    )}
                    <span className={chevron} aria-hidden>
                      {openTrip[v.id] ? "▲" : "▼"}
                    </span>
                  </span>
                </div>
                {openTrip[v.id] && (
                  <ol className="mx-4 mb-3 space-y-1 rounded-lg bg-canvas px-4 py-2.5 text-body">
                    <li className="text-muted">창고 출발</li>
                    {v.stops.map((x, i) => {
                      const s = stopById[x.stopId];
                      const share = shareOf(g)?.get(`${v.id}|${i}`);
                      return (
                        <li key={`${x.stopId}-${i}`} className="flex flex-wrap items-baseline gap-x-2">
                          <b className="w-5 text-right text-brand-navy tabular-nums">{i + 1}</b>
                          <span className="font-semibold text-ink">{s?.apartment ?? "(지워진 곳)"}</span>
                          {s?.address && <span className="text-muted">{s.address}</span>}
                          <span className="ml-auto text-muted tabular-nums">{formatKg(x.pieceKg)}</span>
                          {share != null && <span className="w-[92px] text-right text-muted tabular-nums" title="운반비 몫 (실은 무게 비율 · 배송 못 한 곳은 배차 이력에서 빼고 다시 나눔)">{won(share)}</span>}
                        </li>
                      );
                    })}
                    <li className="text-muted">{lastTrip ? "배송 끝 · 퇴근" : "창고 도착"}</li>
                  </ol>
                )}
                </div>
                );
              })}
            </div>
          );
        })}
      </div>

    </section>
  );
}

/** 기사님 줄 운반비 칸: 그날 준 총액. 칸을 벗어나거나 Enter 를 누르면 저장, 비우면 지움 */
function FreightInput({ name, value, onSave }: { name: string; value: number | null; onSave: (n: number | null) => Promise<string | null> }) {
  const [text, setText] = useState(value == null ? "" : value.toLocaleString("ko-KR"));
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function commit() {
    const n = parseWon(text);
    if (n === undefined) {
      setMsg("숫자만");
      return;
    }
    if (n === value) {
      setText(n == null ? "" : n.toLocaleString("ko-KR"));
      setMsg(null);
      return;
    }
    setBusy(true);
    const err = await onSave(n);
    setBusy(false);
    setMsg(err ? "저장 못 함" : null);
    if (err) setText(value == null ? "" : value.toLocaleString("ko-KR"));
  }
  return (
    <label className="flex shrink-0 items-center gap-1.5 text-sub whitespace-nowrap text-muted" title={`${name} 기사님께 이날 준 운반비 (운행 합). 실은 무게 비율로 나눠 배차 이력에 보여요`}>
      운반비
      <input
        className={`h-9 w-[112px] rounded-md border px-2.5 text-right text-body tabular-nums text-ink outline-none focus:border-brand-navy ${value == null ? "border-[#f5b400] bg-[#fffbeb]" : "border-line bg-white"}`}
        inputMode="numeric"
        placeholder="금액"
        value={text}
        disabled={busy}
        aria-label={`${name} 운반비`}
        onChange={(e) => {
          setText(e.target.value);
          setMsg(null);
        }}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
      원
      {msg && (
        <span className={NOTICE_ERROR}>
          <WarnIcon />
          <span>{msg}</span>
        </span>
      )}
    </label>
  );
}
