"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { Panel } from "@/app/(app)/page-frame";
import type { YearRow } from "../_lib/company";
import { formatDate, formatNumber, formatRate, formatWon } from "../_lib/format";
import { METHOD_GROUPS, type MethodGroupValue } from "../_lib/contract-method";
import { COMPANY_DEFAULT_PERIOD, COMPANY_PERIODS } from "../_lib/estimate";
import { HelpTip } from "./help-tip";
import { lastPageOf, PAGE_SIZE, Pager } from "./pager";
import { CHART_US, CompanyCompareChart, type BidPoint, type ChartShow } from "./company-compare-chart";
import { ChoicePicker } from "./choice-picker";
import { Segmented } from "./segmented";
import { CHART_BLUE } from "./trend-chart";

export type BidRow = {
  resultId: number;
  openedAt: string | null;
  noticeName: string;
  instName: string | null;
  rank: number | null;
  bidderCount: number | null;
  bidRate: number | null;
  tonPrice: number | null;
  winnerTonPrice: number | null;
  won: boolean;
  remark: string | null;
  /** 묶음 공고(여러 물건을 한 금액으로 산 공고)면 그 이유. 톤당 값이 이 품목의 단가가 아니다. */
  bundle: string | null;
};

/** 한 업체의 한 품목 자료. 화면(page.tsx)이 계산해서 넘긴다. */
export type CompanySide = {
  name: string;
  /** 고른 기간 안의 투찰 수(무효 포함), 유효 투찰, 낙찰. 카드에 쓴다 */
  bidCount: number;
  validCount: number;
  winCount: number;
  /** 기간과 상관없는 전체 투찰 수. 투찰 내역이 잘렸는지 알릴 때 쓴다 */
  years: YearRow[];
  points: BidPoint[];
  /** 최근 투찰. 많으면 앞의 일부만 */
  rows: BidRow[];
};

type Item = { id: number; name: string; count: number };

const signed = (value: number, digits = 1) => `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;
/** 좁은 자리에 쓰는 업체 이름. "주식회사", "(주)" 같은 말을 뗀다. */
const shortName = (name: string) => name.replace(/주식회사|\(주\)|㈜|유한회사|\(유\)/g, "").trim() || name;
const showText = (show: ChartShow) => (["them", "us", "both"] as const).filter((key) => show[key]).join(",");
/** 같이 투찰한 공고 단추 색 */
const CHART_BOTH = "#6b7280";

/** 그래프 범례 끝 (i)에 뜨는 설명. 문장 하나가 한 줄이 되게 짧게 쓴다 */
const GRAPH_NOTE = ["무효 투찰, 톤수를 모르는 공고, 묶음 공고는 그래프에서 뺐습니다.", "묶음 공고는 아래 투찰 내역에 ‘묶음’으로 남습니다."];
/** 연도별 소제목 옆 (i)에 뜨는 설명. 문장 하나가 한 줄이다 */
/** 투찰 내역 소제목 옆 (i)에 뜨는 설명(두 업체를 나란히 볼 때만). 문장 하나가 한 줄이다 */
const LIST_NOTE = ["각자 최근 순입니다.", "‘함께’는 두 업체가 같은 개찰에 투찰한 줄입니다.", "수요기관, 투찰률, 낙찰 단가는 공고명을 누르면 개찰 결과에서 볼 수 있습니다."];
const YEAR_NOTE = ["‘낙찰 단가 대비’는 같은 개찰의 낙찰 단가보다 몇 % 높게 썼는지의 중앙값입니다.", "낙찰받은 건은 0%입니다.", "투찰률은 예정가격 대비입니다."];

function Dot({ color }: { color: string }) {
  return <span aria-hidden className="mr-1.5 inline-block h-[9px] w-[9px] rounded-full" style={{ background: color }} />;
}

/** 카드. 왼쪽 절반은 비교 업체, 오른쪽 절반은 우리 회사 값이고, 꺼져 있을 때도 자리를 비워 두어 켜고 꺼도 카드 크기가 같다. */
function Stat({ label, value, sub, other }: { label: string; value: string; sub?: string; other?: { name: string; value: string; sub?: string; shown: boolean } }) {
  return (
    <div className={`grid gap-4 rounded-lg border border-line-soft bg-canvas px-4 py-3 ${other ? "grid-cols-2" : ""}`}>
      <div className="min-w-0">
        <div className="text-[12.5px] text-faint">{label}</div>
        <div className="mt-0.5 text-[17px] font-extrabold text-ink">{value}</div>
        <div className="mt-0.5 text-[12px] text-muted">{sub || " "}</div>
      </div>
      {other && (
        <div aria-hidden={!other.shown} className={`min-w-0 border-l border-dashed border-line pl-4 ${other.shown ? "" : "invisible"}`}>
          <div className="truncate text-[12.5px] text-faint">
            <Dot color={CHART_US} />
            {other.name}
          </div>
          <div className="mt-0.5 text-[17px] font-extrabold text-[#b4530f]">{other.value}</div>
          {other.sub && <div className="mt-0.5 text-[12px] text-muted">{other.sub}</div>}
        </div>
      )}
    </div>
  );
}

const winRate = (side: CompanySide) => (side.validCount > 0 ? `유효 투찰의 ${((side.winCount / side.validCount) * 100).toFixed(1)}%` : undefined);

function YearTable({ them, us }: { them: CompanySide; us: CompanySide | null }) {
  const head = "px-2 py-2 text-right font-semibold";
  const cell = "px-2 py-2 text-right whitespace-nowrap";
  if (!us) {
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-line text-left text-[12.5px] text-faint">
              <th className="px-2 py-2 font-semibold">연도</th>
              <th className={head}>유효 투찰</th>
              <th className={head}>낙찰</th>
              <th className={head}>낙찰 단가 대비</th>
              <th className={head}>투찰률 중앙값</th>
            </tr>
          </thead>
          <tbody>
            {them.years.map((row) => (
              <tr key={row.year} className="border-b border-line-soft">
                <td className="px-2 py-2 text-ink">{row.year}</td>
                <td className={`${cell} text-ink`}>{formatNumber(row.valid)}</td>
                <td className={`${cell} text-ink`}>{formatNumber(row.wins)}</td>
                <td className={`${cell} text-muted`}>{row.gapPercent !== null ? signed(row.gapPercent) : "-"}</td>
                <td className={`${cell} text-muted`}>{formatRate(row.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const years = [...new Set([...them.years, ...us.years].map((row) => row.year))].sort((a, b) => (a < b ? 1 : -1));
  const columns = ["유효 투찰", "낙찰", "낙찰 단가 대비", "투찰률 중앙값"];
  const US_TINT = "bg-[#f6fbf9]";
  // 좌우 절반마다 맨 앞에 연도 칸을 두어 오른쪽만 봐도 어느 해인지 보이게 한다. 오른쪽 절반의 연도 칸에 가운데 선을 긋는다.
  // 절반의 마지막 칸(투찰률 중앙값)은 가운데 선이나 표 끝에 붙지 않게 오른쪽을 더 띄운다.
  const yearCell = (year: string, right: boolean) => <td className={`px-2 py-2 font-bold text-ink ${right ? `border-l-2 border-line pl-3 ${US_TINT}` : ""}`}>{year}</td>;
  const half = (row: YearRow | undefined, tint: string) => {
    const last = (index: number) => (index === columns.length - 1 ? "pr-5" : "");
    if (!row) return columns.map((column, index) => <td key={column} className={`${cell} text-faint ${tint} ${last(index)}`}>-</td>);
    return (
      <>
        <td className={`${cell} text-ink ${tint}`}>{formatNumber(row.valid)}</td>
        <td className={`${cell} text-ink ${tint}`}>{formatNumber(row.wins)}</td>
        <td className={`${cell} text-muted ${tint}`}>{row.gapPercent !== null ? signed(row.gapPercent) : "-"}</td>
        <td className={`${cell} text-muted ${tint} pr-5`}>{formatRate(row.rate)}</td>
      </>
    );
  };
  const headRow = (right: boolean) => (
    <>
      <th className={`px-2 py-2 text-left font-semibold ${right ? `border-l-2 border-line pl-3 ${US_TINT}` : ""}`}>연도</th>
      {columns.map((column, index) => (
        <th key={column} className={`${head} ${right ? US_TINT : ""} ${index === columns.length - 1 ? "pr-5" : ""}`}>
          {column}
        </th>
      ))}
    </>
  );
  return (
    <div className="overflow-x-auto">
      {/* 가운데 선을 아래 투찰 내역(좌우 반씩)과 같은 자리에 두려고 칸 너비를 고정한다.
          좌우 절반의 칸 너비를 똑같이 잡고, 너비를 적지 않은 % 칸 4개가 나머지를 똑같이 나눠 좌우 절반이 정확히 같다. */}
      <table className="w-full min-w-[900px] table-fixed border-collapse text-[13.5px]">
        <colgroup>
          {[false, true].map((right) => (
            <Fragment key={String(right)}>
              {/* 연도·유효 투찰·낙찰은 짧은 숫자라 좁게 고정해 연도 바로 옆에 붙이고, 남는 폭은 뒤의 % 두 칸이 나눈다 */}
              <col className="w-[72px]" />
              <col className="w-[88px]" />
              <col className="w-[64px]" />
              <col />
              <col />
            </Fragment>
          ))}
        </colgroup>
        <thead>
          <tr className="text-[13px] text-ink">
            <th colSpan={5} className="px-2 pt-2 pb-0.5 text-center font-extrabold">
              <Dot color={CHART_BLUE} />
              {them.name}
            </th>
            <th colSpan={5} className={`border-l-2 border-line px-2 pt-2 pb-0.5 text-center font-extrabold ${US_TINT}`}>
              <Dot color={CHART_US} />
              {us.name}
            </th>
          </tr>
          <tr className="border-b border-line text-[12.5px] text-faint">
            {headRow(false)}
            {headRow(true)}
          </tr>
        </thead>
        <tbody>
          {years.map((year) => {
            const mine = them.years.find((row) => row.year === year);
            const ours = us.years.find((row) => row.year === year);
            return (
              <tr key={year} className="border-b border-line-soft">
                {yearCell(year, false)}
                {half(mine, "")}
                {yearCell(year, true)}
                {half(ours, US_TINT)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** 투찰 내역. full 이면 지금까지의 넓은 표, 아니면 좌우로 나눌 때 쓰는 좁은 표다. */
/** 투찰 내역 한 쪽(PAGE_SIZE 줄)과 그 아래 쪽 넘기기 */
function PagedBids({ rows, page, onPick, full, shared, label }: { rows: BidRow[]; page: number; onPick: (page: number) => void; full: boolean; shared?: Set<number>; label: string }) {
  const current = Math.min(page, lastPageOf(rows.length));
  const pageRows = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  return (
    <>
      <BidTable rows={pageRows} full={full} shared={shared} />
      <Pager page={current} total={rows.length} shown={pageRows.length} onPick={onPick} label={label} />
    </>
  );
}

function BidTable({ rows, full, shared }: { rows: BidRow[]; full: boolean; shared?: Set<number> }) {
  if (rows.length === 0) return <p className="py-8 text-center text-muted">이 품목에 투찰한 내역이 없습니다.</p>;
  return (
    <div className="overflow-x-auto">
      <table className={`w-full border-collapse text-[13.5px] ${full ? "min-w-[940px]" : "min-w-[500px]"}`}>
        <thead>
          <tr className="border-b border-line text-left text-[12.5px] text-faint">
            <th className="px-2 py-2 font-semibold">개찰일</th>
            <th className="px-2 py-2 font-semibold">공고명</th>
            {full && <th className="px-2 py-2 font-semibold">수요기관</th>}
            <th className="px-2 py-2 text-right font-semibold">순위 / 참여</th>
            {full && <th className="px-2 py-2 text-right font-semibold">투찰률</th>}
            <th className="px-2 py-2 text-right font-semibold whitespace-nowrap">톤당 투찰 단가</th>
            {full && <th className="px-2 py-2 text-right font-semibold">낙찰 단가</th>}
            <th className="px-2 py-2 font-semibold">결과</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((bid) => (
            <tr key={bid.resultId} className={`border-b border-line-soft align-top ${bid.won ? "bg-brand-sky-pale" : ""} ${bid.rank === null ? "text-faint" : "text-ink"}`}>
              <td className="px-2 py-2 whitespace-nowrap">{formatDate(bid.openedAt)}</td>
              <td className="px-2 py-2">
                <Link href={`/bid/result/detail?id=${bid.resultId}`} className="font-semibold text-brand-navy hover:underline">
                  {bid.noticeName}
                </Link>
                {shared?.has(bid.resultId) && <span className="ml-1.5 rounded bg-line-soft px-1 py-px text-[11px] font-bold whitespace-nowrap text-muted">함께</span>}
                {bid.bundle && (
                  <span title={bid.bundle} className="ml-1.5 rounded border border-amber-300 bg-amber-50 px-1 py-px text-[11px] font-bold whitespace-nowrap text-amber-800">
                    묶음
                  </span>
                )}
              </td>
              {full && <td className="px-2 py-2 text-muted">{bid.instName ?? "-"}</td>}
              <td className="px-2 py-2 text-right whitespace-nowrap">
                {bid.rank ?? "-"} / {formatNumber(bid.bidderCount)}
              </td>
              {full && <td className="px-2 py-2 text-right whitespace-nowrap">{formatRate(bid.bidRate)}</td>}
              <td className="px-2 py-2 text-right font-semibold whitespace-nowrap">{bid.tonPrice !== null ? formatWon(bid.tonPrice) : "-"}</td>
              {full && <td className="px-2 py-2 text-right whitespace-nowrap text-muted">{bid.winnerTonPrice !== null ? formatWon(bid.winnerTonPrice) : "-"}</td>}
              <td className="px-2 py-2 whitespace-nowrap">
                {bid.won ? <span className="rounded bg-brand-navy px-1.5 py-0.5 text-[11.5px] font-bold text-white whitespace-nowrap">낙찰</span> : bid.rank === null ? (bid.remark ?? "무효") : "-"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * 업체 상세의 본문. 품목 하나를 골라 보고, 그래프 단추 세 개(이 업체의 투찰 단가, 우리 회사의 투찰 단가, 같이 투찰한 공고만)를 따로 켜고 끈다.
 * 우리 회사 단추를 켜면 카드에 우리 회사 값이 나오고 연도별 표와 투찰 내역이 좌우로 나뉜다.
 * us 가 null 이면(우리 회사를 지정하지 않았거나 우리 회사 자신의 화면) 그 단추가 없다.
 * 켠 단추는 주소(?show=them,us)에 남겨 품목을 바꿔도 유지한다.
 * 계약방법(전체·수의계약·경쟁입찰)은 점, 카드, 연도별 표, 투찰 내역에 모두 걸린다. 기간은 카드 건수와 그래프에만 걸리고, 카드 이름에 기간을 적는다.
 */
export function CompanyDetailView({
  bizNo,
  items,
  item,
  them: themFull,
  us: usFull,
  initialShow,
  periodValue,
  methodValue,
  methodCounts,
}: {
  bizNo: string;
  items: Item[];
  item: Item;
  them: CompanySide;
  us: CompanySide | null;
  initialShow: ChartShow;
  /** 그래프의 기간(COMPANY_PERIODS 의 value) */
  periodValue: string;
  /** 계약방법 구분(METHOD_GROUPS 의 value) */
  methodValue: MethodGroupValue;
  /** 이 업체가 이 품목에 쓴 투찰 수. 계약방법 단추 옆에 적는다 */
  methodCounts: Record<MethodGroupValue, number>;
}) {
  const them = { ...themFull, name: shortName(themFull.name) };
  const us = usFull ? { ...usFull, name: shortName(usFull.name) } : null;
  const [show, setShow] = useState<ChartShow>(initialShow);
  // 투찰 내역의 쪽. 두 업체의 건수가 달라 좌우를 따로 넘긴다.
  const [themPage, setThemPage] = useState(1);
  const [usPage, setUsPage] = useState(1);
  const withUs = us !== null && show.us;
  const period = COMPANY_PERIODS.find((one) => one.value === periodValue) ?? COMPANY_DEFAULT_PERIOD;
  const periodText = `최근 ${period.label}`;
  const method = METHOD_GROUPS.find((one) => one.value === methodValue) ?? METHOD_GROUPS[0];
  const href = (itemId: number, next: ChartShow, nextPeriod: string = period.value, nextMethod: string = method.value) =>
    `/bid/company/detail?biz=${bizNo}&item=${itemId}&show=${showText(next) || "none"}&period=${nextPeriod}&method=${nextMethod}`;
  const flip = (key: keyof ChartShow) => {
    // '같이 투찰한 공고'는 두 업체 점이 다 있어야 하므로 켜면 두 업체를 함께 켜고, 두 업체 중 하나를 끄면 함께 꺼진다.
    const next = key === "both" ? (show.both ? { ...show, both: false } : { them: true, us: true, both: true }) : { ...show, [key]: !show[key], both: show[key] ? false : show.both };
    setShow(next);
    // 화면을 다시 받지 않고 주소만 바꾼다.
    window.history.replaceState(null, "", href(item.id, next));
  };

  const chips = [
    { key: "them" as const, color: CHART_BLUE, label: `${them.name} 투찰 단가` },
    ...(us
      ? [
          { key: "us" as const, color: CHART_US, label: `${us.name} 투찰 단가` },
          { key: "both" as const, color: CHART_BOTH, label: "같이 투찰한 공고만" },
        ]
      : []),
  ];
  const shared = us ? new Set(them.rows.filter((row) => us.rows.some((other) => other.resultId === row.resultId)).map((row) => row.resultId)) : undefined;
  const other = (value: string, sub?: string) => (us ? { name: us.name, value, sub, shown: withUs } : undefined);

  return (
    <>
      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ChoicePicker
            path="/bid/company/detail"
            baseQuery={new URLSearchParams({ biz: bizNo, show: showText(show) || "none", period: period.value }).toString()}
            groups={[
              { key: "item", title: "품목", options: items.map((one) => ({ value: String(one.id), label: one.name, count: one.count })), selected: String(item.id) },
              { key: "method", title: "계약방법", options: METHOD_GROUPS.map((one) => ({ value: one.value, label: one.label, count: methodCounts[one.value] })), selected: method.value, hideInLabel: "all" },
            ]}
          />
          <div role="group" aria-label="그래프" className="ml-auto flex flex-wrap items-center gap-1.5">
            <span className="text-[12.5px] font-semibold text-faint">그래프</span>
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                aria-pressed={show[chip.key]}
                onClick={() => flip(chip.key)}
                className={`flex h-8 items-center gap-1.5 rounded-md border bg-white px-2.5 text-[13px] whitespace-nowrap ${show[chip.key] ? "font-bold text-ink" : "border-line font-semibold text-faint"}`}
                style={show[chip.key] ? { borderColor: chip.color, boxShadow: `inset 0 0 0 1px ${chip.color}` } : undefined}
              >
                <span aria-hidden className="h-1 w-4 flex-none rounded-sm" style={{ background: show[chip.key] ? chip.color : "#c3c9d6" }} />
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-2 flex flex-wrap justify-end gap-x-4 gap-y-2">
          <Segmented label="기간" options={COMPANY_PERIODS.map((one) => ({ label: one.label, href: href(item.id, show, one.value), active: one.value === period.value }))} />
        </div>
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <Stat
            label={`투찰 · ${periodText}`}
            value={`${formatNumber(them.bidCount)}건`}
            sub={`유효 ${formatNumber(them.validCount)}건 · 무효 ${formatNumber(them.bidCount - them.validCount)}건`}
            other={us ? other(`${formatNumber(us.bidCount)}건`, `유효 ${formatNumber(us.validCount)}건`) : undefined}
          />
          <Stat label={`낙찰 · ${periodText}`} value={`${formatNumber(them.winCount)}건`} sub={winRate(them)} other={us ? other(`${formatNumber(us.winCount)}건`, winRate(us)) : undefined} />
        </div>

        <CompanyCompareChart them={them} us={us} show={show} note={GRAPH_NOTE} />
      </Panel>

      {(them.years.length > 0 || (withUs && us.years.length > 0)) && (
        <Panel>
          <h2 className="mb-2 flex items-center gap-0.5 text-[15px] font-extrabold text-ink">
            연도별
            <HelpTip label="연도별 표">
              {YEAR_NOTE.map((sentence) => (
                <span key={sentence} className="block">
                  {sentence}
                </span>
              ))}
            </HelpTip>
          </h2>
          <YearTable them={them} us={withUs ? us : null} />
        </Panel>
      )}

      <Panel>
        <h2 className="mb-2 flex items-center gap-0.5 text-[15px] font-extrabold text-ink">
          투찰 내역
          {withUs && (
            <HelpTip label="투찰 내역">
              {LIST_NOTE.map((sentence) => (
                <span key={sentence} className="block">
                  {sentence}
                </span>
              ))}
            </HelpTip>
          )}
        </h2>
        {withUs ? (
          <>
            <div className="grid gap-y-5 lg:grid-cols-2">
              <div className="min-w-0 lg:pr-3.5">
                <p className="mb-1 text-[13.5px] font-extrabold text-ink">
                  <Dot color={CHART_BLUE} />
                  {them.name}
                </p>
                <PagedBids rows={them.rows} page={themPage} onPick={setThemPage} full={false} shared={shared} label={`${them.name} 투찰 내역 쪽 넘기기`} />
              </div>
              <div className="min-w-0 border-line max-lg:border-t-2 max-lg:pt-4 lg:border-l-2 lg:pl-3.5">
                <p className="mb-1 text-[13.5px] font-extrabold text-ink">
                  <Dot color={CHART_US} />
                  {us.name}
                </p>
                <PagedBids rows={us.rows} page={usPage} onPick={setUsPage} full={false} shared={shared} label={`${us.name} 투찰 내역 쪽 넘기기`} />
              </div>
            </div>
          </>
        ) : (
          <PagedBids rows={them.rows} page={themPage} onPick={setThemPage} full label="투찰 내역 쪽 넘기기" />
        )}
      </Panel>
    </>
  );
}
