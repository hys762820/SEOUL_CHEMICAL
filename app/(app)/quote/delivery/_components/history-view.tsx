"use client";

// 관리자 모드 [배차 이력] 탭 (피드백 6-5): 끝난 배송을 한 곳에 한 줄로 (표 quote_delivery_history).
// 견적 이력관리처럼: 납품일 · 견적번호 · 아파트 · 기사 · 운행 · 품목·수량 · 상태 · 도착 · 완료 · 사진 · 메모.
// 기간 · 기사 · 상태 · 검색으로 거르고, 칸 머리를 누르면 정렬, [엑셀 내려받기]는 거른 줄 그대로.
// 회사 이력 양식이 오면 칸만 맞춘다. 기록 보관 기한은 여기서 고른다 (기본 1년, 지난 기록 · 사진은 열 때 지움).

import { useCallback, useEffect, useMemo, useState } from "react";
import { dispatchStatusExcel, historyExcel, loadDeliveryHistory, saveHistoryKeep } from "../link-actions";
import { won } from "../_lib/freight";
import { historyReportHtml } from "../_lib/history-report";
import { mailHistoryReport } from "../actions";
import { ReleaseDialog } from "./release-dialog";
import { hhmm } from "../_lib/driver-core";
import type { HistoryRoute, HistoryStop } from "../_lib/driver-view";
import { weekdayName } from "../_lib/notes";
import { PhotoButton } from "./photo-viewer";
import { btn, input, sectionTitle } from "./ui";

const KEEP_OPTIONS: { months: number; label: string }[] = [
  { months: 3, label: "3개월" },
  { months: 6, label: "6개월" },
  { months: 12, label: "1년" },
  { months: 36, label: "3년" },
];

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const t = (ms: number | null) => (ms == null ? "-" : hhmm(ms));
const kst = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => kst(Date.parse(`${d}T00:00:00Z`) - 9 * 3600_000 + n * 86_400_000);

/** 상태: 둥근 상자 (색 점 + 글자) */
const RESULT: Record<HistoryStop["result"], { label: string; cls: string; dot: string }> = {
  done: { label: "완료", cls: "bg-[#e6f4ea] text-[#1e7a3c]", dot: "bg-[#2f9e44]" },
  auto: { label: "자동 완료", cls: "bg-[#fff4d6] text-[#8a5a00]", dot: "bg-[#e0a100]" },
  failed: { label: "못 내림", cls: "bg-[#fdecea] font-bold text-[#b42318]", dot: "bg-[#e03131]" },
  skipped: { label: "빠짐", cls: "bg-[#f1f3f5] text-muted", dot: "bg-[#adb5bd]" },
};

/** 표 한 줄 = 배송지 한 곳 */
type Row = {
  key: string;
  token: string;
  date: string;
  quoteNo: string;
  apt: string;
  driver: string;
  tripNo: number;
  /** 이 운행 짐을 실은 창고 · 창고 출발 · 운행 끝 시각 */
  depot: string;
  tripStart: number | null;
  tripEnd: number;
  items: string;
  result: HistoryStop["result"];
  arrivedAt: number | null;
  endAt: number | null;
  photos: number;
  note: string;
  seq: number;
  /** 운반비 몫 · 그날 이 기사님 총액 (원). 확정 목록에서 안 넣었으면 null */
  freight: number | null;
  dayFreight: number | null;
};

type Period = "today" | "week" | "month" | "all" | "custom";
const PERIODS: { id: Period; label: string }[] = [
  { id: "week", label: "최근 7일" },
  { id: "month", label: "최근 30일" },
  { id: "all", label: "전체" },
  { id: "custom", label: "직접" },
];

const tripNoOf = (tripId: string) => Number(/(\d+)(?:노선|회전|번째 운행)/.exec(tripId)?.[1] ?? 1);

export function HistoryView({ tabs, sample = false, realSend = false, mailFrom = null }: { tabs: React.ReactNode; sample?: boolean; realSend?: boolean; mailFrom?: string | null }) {
  const [routes, setRoutes] = useState<HistoryRoute[] | null>(null);
  const [keep, setKeep] = useState(12);
  const [error, setError] = useState<string | null>(null);
  const today = kst(Date.now());
  const [period, setPeriod] = useState<Period>("week");
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [driver, setDriver] = useState("");
  const [status, setStatus] = useState<"" | "done" | "failed" | "skipped">("");
  const [q, setQ] = useState("");
  // 보기는 하나: 날짜(최근부터) → 기사(이름 순) → 운행 · 시간 순. 날짜 · 기사 줄을 누르면 접힘
  const [closed, setClosed] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  // [인쇄 · 보내기] 창
  const [sendOpen, setSendOpen] = useState(false);
  const closeSend = useCallback(() => setSendOpen(false), []);

  useEffect(() => {
    let alive = true;
    loadDeliveryHistory(sample)
      .then((r) => {
        if (!alive) return;
        if (!r.ok) return setError(r.error);
        setRoutes(r.routes);
        setKeep(r.keepMonths);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [sample]);

  async function changeKeep(months: number) {
    const before = keep;
    if (months < before && !window.confirm(`보관 기한을 줄이면 ${KEEP_OPTIONS.find((o) => o.months === months)?.label}보다 오래된 기록과 사진은 다음에 열 때 지워집니다. 바꿀까요?`))
      return;
    setKeep(months);
    const r = await saveHistoryKeep(months);
    if (!r.ok) {
      setKeep(before);
      setError(r.error);
    }
  }

  // 기간 버튼 → 시작 · 끝 날짜
  function pickPeriod(p: Period) {
    setPeriod(p);
    const range: Partial<Record<Period, [string, string]>> = {
      today: [today, today],
      week: [addDays(today, -6), today],
      month: [addDays(today, -29), today],
      all: ["2000-01-01", "2999-12-31"],
    };
    const r = range[p];
    if (!r) return;
    setFrom(r[0]);
    setTo(r[1]);
  }

  // 한 곳에 한 줄
  const all = useMemo<Row[]>(
    () =>
      (routes ?? []).flatMap((r) =>
        r.stops.map((s) => ({
          key: `${r.token}|${s.seq}`,
          token: r.token,
          date: r.date,
          quoteNo: s.quoteNo ?? "",
          apt: s.apt,
          driver: r.driver,
          tripNo: tripNoOf(r.tripId),
          depot: r.depotName || "창고",
          tripStart: r.departedAt,
          tripEnd: r.finishedAt,
          items: s.items ?? "",
          result: s.result,
          arrivedAt: s.arrivedAt,
          endAt: s.doneAt ?? s.failedAt,
          photos: r.photos?.[s.seq] ?? 0,
          note: s.note ?? "",
          seq: s.seq,
          freight: r.freightTotal != null ? (s.freight ?? 0) : null,
          dayFreight: r.freightTotal ?? null,
        })),
      ),
    [routes],
  );
  const drivers = useMemo(() => [...new Set(all.map((r) => r.driver))].sort(), [all]);
  // 기간 · 기사 · 검색까지 거른 줄 (아래 칩의 수는 이것으로 센다)
  const base = useMemo(() => {
    const word = q.trim();
    return all.filter((r) => r.date >= from && r.date <= to && (!driver || r.driver === driver) && (!word || r.apt.includes(word) || r.quoteNo.includes(word)));
  }, [all, from, to, driver, q]);
  // + 아래 칩으로 고른 상태. 날짜는 최근부터, 같은 날 안에서는 시간 빠른 곳이 위 (도착, 없으면 출발 시각)
  const rows = useMemo(() => {
    const at = (r: Row) => r.arrivedAt ?? r.endAt ?? 0;
    return base
      .filter((r) => !status || (status === "done" ? r.result === "done" || r.result === "auto" : r.result === status))
      .sort((a, b) => b.date.localeCompare(a.date) || at(a) - at(b));
  }, [base, status]);
  const count = (f: (r: Row) => boolean) => base.filter(f).length;
  const cols = 7;

  // 날짜 · 기사 한 쌍이 한 묶음 (날짜 최근부터, 같은 날은 기사 이름 순)
  const groups = useMemo(() => {
    const map = new Map<string, Row[]>();
    for (const r of rows) {
      const k = `${r.date}|${r.driver}`;
      map.set(k, [...(map.get(k) ?? []), r]);
    }
    return [...map.keys()]
      .sort((x, y) => y.slice(0, 10).localeCompare(x.slice(0, 10)) || x.localeCompare(y))
      .map((k) => ({ key: k, date: k.slice(0, 10), driver: map.get(k)![0].driver, rows: map.get(k)! }));
  }, [rows]);

  const cell = "truncate px-3 py-3 whitespace-nowrap";
  const rowView = (r: Row) => (
    <tr key={r.key} className="border-b border-line-soft bg-white hover:bg-[#eef4fb]">
      <td className={`${cell} pl-10 text-[14.5px] text-muted tabular-nums`} title={r.quoteNo}>
        {r.quoteNo || "-"}
      </td>
      <td className={`${cell} text-[16px] font-bold text-ink`} title={r.apt}>
        {r.apt}
      </td>
      <td className={`${cell} text-[14.5px] text-ink`} title={r.items}>
        {r.items || <span className="text-faint">-</span>}
      </td>
      {/* 그 아파트 도착 → 하차 끝내고 출발. 도착 버튼을 안 누르고 끝낸 곳(관리자 대신 처리 등)은 도착이 '기록 없음' */}
      <td className={`${cell} tabular-nums`} title={r.arrivedAt != null ? undefined : "도착 버튼 기록이 없습니다 (도착을 안 누르고 끝냈거나 사무실에서 대신 끝냄)"}>
        {r.arrivedAt != null ? t(r.arrivedAt) : <span className="text-[13px] text-faint">기록 없음</span>}
        <span className="mx-1 text-faint">→</span>
        {t(r.endAt)}
      </td>
      {/* 상태 · 메모 한 칸: 상태 상자 뒤에 메모(못 내린 이유 등) */}
      <td className={`${cell} text-[14px] text-muted`} title={r.note || undefined}>
        <span className={`mr-2 inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 font-semibold ${RESULT[r.result].cls}`}>
          <span className={`size-2 rounded-full ${RESULT[r.result].dot}`} aria-hidden />
          {RESULT[r.result].label}
        </span>
        {r.note}
      </td>
      {/* 운반비 몫: 그날 기사님 총액을 내려 준 곳끼리 실은 무게 비율로 (못 내림·빠짐은 0) */}
      <td className={`${cell} text-right text-[14.5px] tabular-nums ${r.freight ? "text-ink" : "text-faint"}`}>
        {r.freight == null ? "-" : won(r.freight)}
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        {r.result === "skipped" ? <span className="text-faint">-</span> : <PhotoButton token={r.token} seq={r.seq} apt={r.apt} count={r.photos} quiet />}
      </td>
    </tr>
  );
  // 운행이 바뀔 때마다 칸 제목 줄을 한 번 (견적번호 · 주소 · 품목 · 도착 → 출발 · 상태·메모 · 사진): 제목 줄이 곧 운행 나눔
  const withTrips = (list: Row[]) => list.flatMap((r, i) => (i === 0 || list[i - 1].token !== r.token ? [headRow(`${r.token}|head`), rowView(r)] : [rowView(r)]));
  const th = (label: string, cls = "") => <th className={`border-b border-line bg-[#f7f8fa] px-3 py-2 text-left text-[13px] font-bold whitespace-nowrap text-muted ${cls}`}>{label}</th>;
  const sel = `${input} py-1.5 text-[14px]`;
  /** 칸 제목 한 줄 */
  const headRow = (key: string) => (
    <tr key={key}>
      {th("견적번호", "pl-10")}
      {th("주소")}
      {th("품목 · 수량")}
      {th("도착 → 출발")}
      {th("상태 · 메모")}
      {th("운반비", "text-right")}
      {th("사진")}
    </tr>
  );

  const toggle = (key: string) => setClosed((c) => (c.includes(key) ? c.filter((x) => x !== key) : [...c, key]));
  // 날짜 → 기사: 날짜는 남색 한 줄(한 번만), 그 아래 기사마다 흰 줄. 날짜 사이는 빈 칸
  function dateDriverView() {
    const out: React.ReactNode[] = [];
    const dates = [...new Set(groups.map((g) => g.date))];
    dates.forEach((date, di) => {
      const mine = groups.filter((g) => g.date === date);
      const dayKey = `d:${date}`;
      const dayClosed = closed.includes(dayKey);
      if (di > 0) out.push(<tr key={`${dayKey}|gap`} aria-hidden><td colSpan={cols} className="h-3 bg-white" /></tr>);
      out.push(
        <tr key={dayKey} className="border-b-2 border-[#1f3a5f] bg-white">
          <td colSpan={cols} className="px-3 py-0">
            <button type="button" onClick={() => toggle(dayKey)} className="flex w-full cursor-pointer items-end gap-x-3 pt-4 pb-2 text-left text-[14.5px] whitespace-nowrap text-muted" aria-expanded={!dayClosed}>
              <span className="pb-0.5 text-[12px]">{dayClosed ? "▸" : "▾"}</span>
              <b className="text-[19px] leading-none text-ink">
                {md(date)} ({weekdayName(date)})
              </b>
              <span>
                기사 {mine.length}명 · {mine.reduce((s, g) => s + g.rows.length, 0)}곳
              </span>
            </button>
          </td>
        </tr>,
      );
      if (dayClosed) return;
      for (const g of mine) {
        const isClosed = closed.includes(g.key);
        const n = (f: (r: Row) => boolean) => g.rows.filter(f).length;
        out.push(
          <tr key={g.key} className="border-b border-line-soft bg-[#f3f6fa]">
            <td colSpan={cols} className="py-0 pr-3 pl-3">
              <button type="button" onClick={() => toggle(g.key)} className="flex w-full cursor-pointer items-center gap-x-3 py-2.5 pl-3 text-left text-[14.5px] whitespace-nowrap" aria-expanded={!isClosed}>
                <span className="text-muted">{isClosed ? "▸" : "▾"}</span>
                {/* 이름 · 곳 수 칸 너비를 고정해 기사 줄마다 같은 자리에 */}
                <b className="w-[96px] truncate text-[16.5px] text-ink" title={g.driver}>
                  {g.driver}
                </b>
                <span className="w-[104px] text-muted tabular-nums">
                  {g.rows.length}곳 · {new Set(g.rows.map((r) => r.token)).size}운행
                </span>
                <span className="font-semibold text-[#1e7a3c]">완료 {n((r) => r.result === "done" || r.result === "auto")}</span>
                {n((r) => r.result === "failed") > 0 && <span className="font-semibold text-[#b42318]">못 내림 {n((r) => r.result === "failed")}</span>}
                {n((r) => r.result === "skipped") > 0 && <span className="text-muted">빠짐 {n((r) => r.result === "skipped")}</span>}
                {/* 그날 이 기사님 운반비 총액 (확정 목록에서 넣음) */}
                <span className="ml-auto pr-3 text-[14px] tabular-nums">
                  {g.rows[0].dayFreight != null ? (
                    <span className="text-ink">운반비 <b>{won(g.rows[0].dayFreight)}</b></span>
                  ) : (
                    <span className="text-[#b45309]" title="확정 목록 기사님 줄에서 넣으면 여기서 나눠 보여요">운반비 미입력</span>
                  )}
                </span>
              </button>
            </td>
          </tr>,
        );
        if (!isClosed) out.push(...withTrips(g.rows));
      }
    });
    return out;
  }

  const view = dateDriverView();

  const header = ["납품일", "견적번호", "주소", "기사", "운행", "출발 창고", "품목·수량", "상태", "도착", "출발", "메모", "기사 하루 운반비", "운반비"];
  // 인쇄 · 팩스 · 이메일: 지금 보이는 줄(기간 · 기사 · 상태 · 검색) 그대로
  const periodText = from === "2000-01-01" ? "전체 기간" : from === to ? `${md(from)} (${weekdayName(from)})` : `${md(from)} ~ ${md(to)}`;
  const filterText = [driver && `기사 ${driver}`, status && `${status === "done" ? "완료" : RESULT[status].label}만`, q.trim() && `검색 '${q.trim()}'`].filter(Boolean).join(" · ");
  function reportHtml(mail: boolean) {
    return historyReportHtml({
      period: periodText,
      filter: filterText,
      mail,
      rows: rows.map((x) => ({ date: x.date, quoteNo: x.quoteNo, apt: x.apt, driver: x.driver, tripNo: x.tripNo, depot: x.depot, items: x.items, status: RESULT[x.result].label, arrive: t(x.arrivedAt), leave: t(x.endAt), note: x.note, freight: x.freight })),
    });
  }
  function printReport() {
    const w = window.open("", "_blank");
    if (!w) return setError("팝업이 차단됐습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.");
    w.document.write(reportHtml(false));
    w.document.close();
  }

  function saveXlsx(base64: string, name: string) {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /** 회사 배차 현황 양식 칸 (견적번호 · 발주일 · … · 배송료 · 납품요청일 · 납품희망). 지금 보이는 줄만 */
  async function downloadStatus() {
    setSaving(true);
    const r = await dispatchStatusExcel(rows.map((x) => x.key), sample).catch(() => ({ ok: false as const, error: "엑셀을 만들지 못했습니다" }));
    setSaving(false);
    if (!r.ok) return setError(r.error);
    saveXlsx(r.base64, `배차현황_${from === "2000-01-01" ? "전체" : `${from}_${to}`}.xlsx`);
  }

  async function download() {
    setSaving(true);
    const r = await historyExcel(
      rows.map((x) => [x.date, x.quoteNo, x.apt, x.driver, x.tripNo, x.depot, x.items, RESULT[x.result].label, t(x.arrivedAt), t(x.endAt), x.note, x.dayFreight ?? "", x.freight ?? ""]),
      header,
    ).catch(() => ({ ok: false as const, error: "엑셀을 만들지 못했습니다" }));
    setSaving(false);
    if (!r.ok) return setError(r.error);
    saveXlsx(r.base64, `배차이력_${from === "2000-01-01" ? "전체" : `${from}_${to}`}.xlsx`);
  }

  return (
    <section className="flex h-[calc(100dvh-112px)] min-h-[480px] flex-col overflow-hidden rounded-xl border border-line bg-white px-5 py-[18px]">
      <h2 className={sectionTitle}>
        {tabs}
        <label className="ml-auto flex items-center gap-2 text-[12.5px] font-semibold text-muted">
          기록 보관
          <select className={input} value={keep} onChange={(e) => void changeKeep(Number(e.target.value))} aria-label="기록 보관 기한">
            {KEEP_OPTIONS.map((o) => (
              <option key={o.months} value={o.months}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </h2>

      {/* 거르기 */}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[14px]">
        <select className={`${sel} font-semibold`} value={period} onChange={(e) => pickPeriod(e.target.value as Period)} aria-label="기간">
          {PERIODS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id === "custom" ? "직접 날짜" : p.label}
            </option>
          ))}
        </select>
        {period === "custom" && (
          <span className="flex items-center gap-1">
            <input type="date" className={sel} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="시작 날짜" />~
            <input type="date" className={sel} value={to} onChange={(e) => setTo(e.target.value)} aria-label="끝 날짜" />
          </span>
        )}
        <select className={sel} value={driver} onChange={(e) => setDriver(e.target.value)} aria-label="기사">
          <option value="">기사 전체</option>
          {drivers.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <input className={`${sel} w-[200px]`} placeholder="🔍 주소 · 견적번호" value={q} onChange={(e) => setQ(e.target.value)} aria-label="검색" />
        <button type="button" className={`${btn.secondary} ml-auto`} disabled={!rows.length} onClick={() => setSendOpen(true)} title="지금 보이는 기록을 인쇄 · 팩스 · 이메일로">
          인쇄 · 보내기
        </button>
        <button type="button" className={btn.secondary} disabled={saving || !rows.length} onClick={() => void download()}>
          {saving ? "만드는 중…" : "엑셀 내려받기"}
        </button>
        <button
          type="button"
          className={btn.primary}
          disabled={saving || !rows.length}
          onClick={() => void downloadStatus()}
          title="회사 배차 현황 양식 칸으로 (견적번호 · 발주일 · 아파트명 · … · 배송료 · 납품요청일). 배송료 = 그날 운반비를 무게 비율로 나눈 몫"
        >
          배차 현황 엑셀
        </button>
      </div>

      {error && <p className="mb-3 text-[13px] font-semibold text-[#b42318]">{error}</p>}
      {sendOpen && (
        <ReleaseDialog
          title="배차 이력 보내기"
          summary={`${periodText}${filterText ? ` · ${filterText}` : ""} · ${rows.length}곳`}
          realSend={realSend}
          mailFrom={mailFrom}
          onPrint={printReport}
          onMail={(to) => mailHistoryReport(to, `[배차 이력] ${periodText}${filterText ? ` · ${filterText}` : ""}`, reportHtml(true))}
          onClose={closeSend}
        />
      )}
      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-line">
        {!routes && !error ? (
          <p className="py-6 text-center text-[13px] text-muted">불러오는 중…</p>
        ) : !rows.length ? (
          <p className="py-10 text-center text-[14px] text-muted">{all.length ? "이 조건에 맞는 배송이 없습니다." : "아직 끝난 배송이 없습니다. 운행이 다 끝나면 여기에 한 곳씩 남습니다."}</p>
        ) : (
          <table className="w-full min-w-[1200px] table-fixed border-collapse text-[15.5px]">
            {/* 칸 너비 고정 · 모든 칸 한 줄 (길면 '…', 마우스를 올리면 전체) */}
            <colgroup>
              <col className="w-[150px]" />
              <col />
              <col className="w-[340px]" />
              <col className="w-[164px]" />
              <col className="w-[230px]" />
              <col className="w-[120px]" />
              <col className="w-[90px]" />
            </colgroup>
            <tbody>
              {view}
            </tbody>
          </table>
        )}
      </div>
      {/* 합계 */}
      {base.length > 0 && (
        // 칩을 누르면 그 상태만 (다시 누르거나 [합계]를 누르면 전체)
        <p className="mt-2.5 flex flex-wrap gap-2 text-[14px]">
          {(
            [
              { id: "", label: "합계", n: base.length, on: "bg-[#1f3a5f] text-white", off: "bg-canvas text-ink" },
              { id: "done", label: "완료", n: count((r) => r.result === "done" || r.result === "auto"), on: "bg-[#2f9e44] text-white", off: "bg-[#e6f6ec] text-[#1e7a3c]" },
              { id: "failed", label: "못 내림", n: count((r) => r.result === "failed"), on: "bg-[#e03131] text-white", off: "bg-[#fdecec] text-[#b42318]" },
              { id: "skipped", label: "빠짐", n: count((r) => r.result === "skipped"), on: "bg-[#495057] text-white", off: "bg-canvas text-muted" },
            ] as const
          ).map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => setStatus((st) => (c.id === "" || st === c.id ? "" : c.id))}
              aria-pressed={status === c.id}
              className={`cursor-pointer rounded-full px-3 py-1 hover:opacity-90 ${status === c.id ? c.on : c.off}`}
              title={c.id ? `${c.label}만 보기` : "전체 보기"}
            >
              {c.label} <b>{c.n}{c.id === "" ? "곳" : ""}</b>
            </button>
          ))}
          <span className="rounded-full px-3 py-1 text-muted">사진 없음 {count((r) => r.result !== "skipped" && r.photos === 0)}</span>
          {/* 운반비 합계: 기간 · 기사를 고르면 그 기사님 정산 합계 */}
          {base.some((r) => r.freight != null) && (
            <span className="ml-auto rounded-full px-3 py-1 text-ink tabular-nums" title="보이는 기간 · 기사의 운반비 몫 합계 (운반비를 안 넣은 날은 빠짐)">
              운반비 합계 <b>{won(base.reduce((s, r) => s + (r.freight ?? 0), 0))}</b>
              {base.some((r) => r.freight == null) && <span className="ml-1 text-[12.5px] text-[#b45309]">· 미입력 {new Set(base.filter((r) => r.freight == null).map((r) => `${r.date}|${r.driver}`)).size}일</span>}
            </span>
          )}
        </p>
      )}
    </section>
  );
}
