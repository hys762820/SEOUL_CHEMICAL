"use client";

import Link from "next/link";
import { useState } from "react";
import { Panel } from "@/app/(app)/page-frame";
import type { YearRow } from "../_lib/company";
import { formatDate, formatNumber, formatRate, formatWon } from "../_lib/format";
import { METHOD_GROUPS, type MethodGroupValue } from "../_lib/contract-method";
import { COMPANY_DEFAULT_PERIOD, COMPANY_PERIODS } from "../_lib/estimate";
import { CHART_GREEN, CompanyCompareChart, type BidPoint, type ChartShow, type MarketPoint } from "./company-compare-chart";
import { ChoicePicker } from "./choice-picker";
import { Segmented } from "./segmented";
import { CHART_BLUE, CHART_ORANGE } from "./trend-chart";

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
  /** 투찰 수(무효 포함), 유효 투찰, 낙찰, 단가를 계산한 유효 투찰 */
  bidCount: number;
  validCount: number;
  winCount: number;
  /** 아래 셋은 고른 기간 안의 값. 묶음 공고는 뺀다. */
  pricedCount: number;
  median: number | null;
  winMedian: number | null;
  years: YearRow[];
  points: BidPoint[];
  /** 최근 투찰. 많으면 앞의 일부만 */
  rows: BidRow[];
};

type Item = { id: number; name: string; count: number };

const signed = (value: number, digits = 1) => `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;
/** 좁은 자리에 쓰는 업체 이름. "주식회사", "(주)" 같은 말을 뗀다. */
const shortName = (name: string) => name.replace(/주식회사|\(주\)|㈜|유한회사|\(유\)/g, "").trim() || name;
const showText = (show: ChartShow) => (["them", "us", "mkt"] as const).filter((key) => show[key]).join(",");

function Dot({ color }: { color: string }) {
  return <span aria-hidden className="mr-1.5 inline-block h-[9px] w-[9px] rounded-full" style={{ background: color }} />;
}

/** 카드. 오른쪽 칸은 우리 회사 값이고, 꺼져 있을 때도 자리를 비워 두어 켜고 꺼도 카드 크기가 같다. */
function Stat({ label, value, sub, other }: { label: string; value: string; sub?: string; other?: { name: string; value: string; sub?: string; shown: boolean } }) {
  return (
    <div className="flex items-stretch justify-between gap-2.5 rounded-lg border border-line-soft bg-canvas px-4 py-3">
      <div>
        <div className="text-[12.5px] text-faint">{label}</div>
        <div className="mt-0.5 text-[17px] font-extrabold text-ink">{value}</div>
        <div className="mt-0.5 text-[12px] text-muted">{sub || " "}</div>
      </div>
      {other && (
        <div aria-hidden={!other.shown} className={`flex flex-none flex-col justify-center border-l border-dashed border-line pl-3 text-right text-[12px] text-muted ${other.shown ? "" : "invisible"}`}>
          <div>
            <Dot color={CHART_GREEN} />
            {other.name}
          </div>
          <div className="text-[15px] leading-snug font-extrabold text-[#136b53]">{other.value}</div>
          {other.sub && <div className="text-faint">{other.sub}</div>}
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
        <table className="w-full min-w-[760px] border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-line text-left text-[12.5px] text-faint">
              <th className="px-2 py-2 font-semibold">연도</th>
              <th className={head}>유효 투찰</th>
              <th className={head}>낙찰</th>
              <th className={head}>투찰 단가 중앙값</th>
              <th className={head}>같은 개찰의 낙찰 단가</th>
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
                <td className={`${cell} font-semibold text-ink`}>
                  {row.median !== null ? formatWon(row.median) : "-"}
                  {row.priced < row.valid && <span className="ml-1 text-[12px] font-normal text-faint">({row.priced}건)</span>}
                </td>
                <td className={`${cell} text-muted`}>{row.winnerMedian !== null ? formatWon(row.winnerMedian) : "-"}</td>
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
  const columns = ["유효 투찰", "낙찰", "투찰 단가 중앙값", "낙찰 단가 대비", "투찰률 중앙값"];
  const half = (row: YearRow | undefined, other: YearRow | undefined, tint: string) => {
    const edge = `border-l-2 border-line ${tint}`;
    if (!row) return columns.map((column, index) => <td key={column} className={`${cell} text-faint ${index === 0 ? edge : tint}`}>-</td>);
    const lower = row.median !== null && other?.median != null && row.median < other.median;
    return (
      <>
        <td className={`${cell} text-ink ${edge}`}>{formatNumber(row.valid)}</td>
        <td className={`${cell} text-ink ${tint}`}>{formatNumber(row.wins)}</td>
        <td className={`${cell} text-ink ${tint} ${lower ? "font-extrabold" : "font-medium"}`}>{row.median !== null ? formatWon(row.median) : "-"}</td>
        <td className={`${cell} text-muted ${tint}`}>{row.gapPercent !== null ? signed(row.gapPercent) : "-"}</td>
        <td className={`${cell} text-muted ${tint}`}>{formatRate(row.rate)}</td>
      </>
    );
  };
  const US_TINT = "bg-[#f6fbf9]";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[980px] border-collapse text-[13.5px]">
        <thead>
          <tr className="text-[13px] text-ink">
            <th />
            <th colSpan={5} className="border-l-2 border-line px-2 pt-2 pb-0.5 text-center font-extrabold">
              <Dot color={CHART_BLUE} />
              {them.name}
            </th>
            <th colSpan={5} className={`border-l-2 border-line px-2 pt-2 pb-0.5 text-center font-extrabold ${US_TINT}`}>
              <Dot color={CHART_GREEN} />
              {us.name}
            </th>
          </tr>
          <tr className="border-b border-line text-left text-[12.5px] text-faint">
            <th className="px-2 py-2 font-semibold">연도</th>
            {columns.map((column, index) => (
              <th key={`them-${column}`} className={`${head} ${index === 0 ? "border-l-2 border-line" : ""}`}>
                {column}
              </th>
            ))}
            {columns.map((column, index) => (
              <th key={`us-${column}`} className={`${head} ${US_TINT} ${index === 0 ? "border-l-2 border-line" : ""}`}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {years.map((year) => {
            const mine = them.years.find((row) => row.year === year);
            const ours = us.years.find((row) => row.year === year);
            return (
              <tr key={year} className="border-b border-line-soft">
                <td className="px-2 py-2 font-bold text-ink">{year}</td>
                {half(mine, ours, "")}
                {half(ours, mine, US_TINT)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** 투찰 내역. full 이면 지금까지의 넓은 표, 아니면 좌우로 나눌 때 쓰는 좁은 표다. */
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
 * 업체 상세의 본문. 품목 하나를 골라 보고, 그래프 단추 세 개(이 업체의 투찰 단가, 우리 회사의 투찰 단가, 품목 낙찰 단가)를 따로 켜고 끈다.
 * 우리 회사 단추를 켜면 카드에 우리 회사 값이 나오고 연도별 표와 투찰 내역이 좌우로 나뉜다.
 * us 가 null 이면(우리 회사를 지정하지 않았거나 우리 회사 자신의 화면) 그 단추가 없다.
 * 켠 단추는 주소(?show=them,us,mkt)에 남겨 품목을 바꿔도 유지한다.
 * 계약방법(전체·수의계약·경쟁입찰)은 점, 카드, 연도별 표, 투찰 내역, 주황 선에 모두 걸린다. 기간은 카드와 그래프에만 걸린다.
 */
export function CompanyDetailView({
  bizNo,
  items,
  item,
  them: themFull,
  us: usFull,
  market,
  initialShow,
  rowLimit,
  periodValue,
  methodValue,
  methodCounts,
}: {
  bizNo: string;
  items: Item[];
  item: Item;
  them: CompanySide;
  us: CompanySide | null;
  market: MarketPoint[];
  initialShow: ChartShow;
  rowLimit: number;
  /** 카드와 그래프의 기간(COMPANY_PERIODS 의 value) */
  periodValue: string;
  /** 계약방법 구분(METHOD_GROUPS 의 value) */
  methodValue: MethodGroupValue;
  /** 이 업체가 이 품목에 쓴 투찰 수. 계약방법 단추 옆에 적는다 */
  methodCounts: Record<MethodGroupValue, number>;
}) {
  const them = { ...themFull, name: shortName(themFull.name) };
  const us = usFull ? { ...usFull, name: shortName(usFull.name) } : null;
  const [show, setShow] = useState<ChartShow>(initialShow);
  const withUs = us !== null && show.us;
  const period = COMPANY_PERIODS.find((one) => one.value === periodValue) ?? COMPANY_DEFAULT_PERIOD;
  const method = METHOD_GROUPS.find((one) => one.value === methodValue) ?? METHOD_GROUPS[0];
  const periodText = `${period.months ? `최근 ${period.label}` : "전체 기간"}${method.value === "all" ? "" : ` · ${method.label}`}`;
  const href = (itemId: number, next: ChartShow, nextPeriod: string = period.value, nextMethod: string = method.value) =>
    `/bid/company/detail?biz=${bizNo}&item=${itemId}&show=${showText(next) || "none"}&period=${nextPeriod}&method=${nextMethod}`;
  const flip = (key: keyof ChartShow) => {
    const next = { ...show, [key]: !show[key] };
    setShow(next);
    // 화면을 다시 받지 않고 주소만 바꾼다.
    window.history.replaceState(null, "", href(item.id, next));
  };

  const chips = [
    { key: "them" as const, color: CHART_BLUE, label: `${them.name} 투찰 단가` },
    ...(us ? [{ key: "us" as const, color: CHART_GREEN, label: `${us.name} 투찰 단가` }] : []),
    { key: "mkt" as const, color: CHART_ORANGE, label: `${item.name} 낙찰 단가` },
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
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="투찰"
            value={`${formatNumber(them.bidCount)}건`}
            sub={`유효 ${formatNumber(them.validCount)}건 · 무효 ${formatNumber(them.bidCount - them.validCount)}건`}
            other={us ? other(`${formatNumber(us.bidCount)}건`, `유효 ${formatNumber(us.validCount)}건`) : undefined}
          />
          <Stat label="낙찰" value={`${formatNumber(them.winCount)}건`} sub={winRate(them)} other={us ? other(`${formatNumber(us.winCount)}건`, winRate(us)) : undefined} />
          <Stat
            label="투찰 단가 중앙값(톤당)"
            value={them.median !== null ? formatWon(them.median) : "-"}
            sub={`${periodText} 유효 투찰 ${formatNumber(them.pricedCount)}건`}
            other={us ? other(us.median !== null ? formatWon(us.median) : "-") : undefined}
          />
          <Stat label="낙찰받은 단가 중앙값(톤당)" value={them.winMedian !== null ? formatWon(them.winMedian) : "-"} sub={periodText} other={us ? other(us.winMedian !== null ? formatWon(us.winMedian) : "-") : undefined} />
        </div>

        <CompanyCompareChart them={them} us={us} market={market} marketName={item.name} show={show} />
        <p className="mt-3 text-[12.5px] text-muted">
          점 하나가 투찰 하나입니다(톤당, 부가세 제외). 계약방법은 점, 카드, 연도별 표, 투찰 내역에 모두 걸리고, 기간은 카드와 그래프에만 걸립니다. 주황 선은 {item.name}의 {method.value === "all" ? "모든" : method.label} 개찰에서 나온 낙찰 단가의 월별 중앙값(공고 3건 미만인 달은 흐린 점선으로 건너뜀)으로, 단가 추세 화면에서 같은 계약방법을 고른 선과 같습니다. 점을 누르면 그 개찰 결과로 갑니다. 점이 주황 선보다 위에 있으면 시장 수준보다 높게 쓴 것이고, 같은 개찰의 낙찰가와 견준 값은 아래 연도별 표의 &lsquo;낙찰 단가 대비&rsquo;에 있습니다. 무효 투찰(낙찰하한선 미달 등), 톤수를 알 수 없는 공고, 묶음 공고는 그래프와 카드의 단가에서 뺐습니다(투찰 내역에는 &lsquo;묶음&rsquo;으로 남깁니다).
        </p>
      </Panel>

      {(them.years.length > 0 || (withUs && us.years.length > 0)) && (
        <Panel>
          <h2 className="mb-2 text-[15px] font-extrabold text-ink">연도별</h2>
          <YearTable them={them} us={withUs ? us : null} />
          <p className="mt-2 text-[12.5px] text-muted">
            &lsquo;낙찰 단가 대비&rsquo;는 같은 개찰의 낙찰 단가보다 몇 % 높게 썼는지의 중앙값입니다. 낙찰받은 건은 0%입니다. 투찰률은 예정가격 대비입니다.
            {withUs && " 투찰 단가 중앙값은 두 업체 가운데 낮은 쪽을 굵게 표시했습니다."}
          </p>
        </Panel>
      )}

      <Panel>
        <h2 className="mb-2 text-[15px] font-extrabold text-ink">투찰 내역</h2>
        {withUs ? (
          <>
            <div className="grid gap-y-5 lg:grid-cols-2">
              <div className="min-w-0 lg:pr-3.5">
                <p className="mb-1 text-[13.5px] font-extrabold text-ink">
                  <Dot color={CHART_BLUE} />
                  {them.name}
                </p>
                <BidTable rows={them.rows} full={false} shared={shared} />
              </div>
              <div className="min-w-0 border-line max-lg:border-t-2 max-lg:pt-4 lg:border-l-2 lg:pl-3.5">
                <p className="mb-1 text-[13.5px] font-extrabold text-ink">
                  <Dot color={CHART_GREEN} />
                  {us.name}
                </p>
                <BidTable rows={us.rows} full={false} shared={shared} />
              </div>
            </div>
            <p className="mt-2 text-[12.5px] text-muted">각자 최근 순입니다. &lsquo;함께&rsquo;는 두 업체가 같은 개찰에 투찰한 줄입니다. 수요기관, 투찰률, 낙찰 단가는 공고명을 누르면 개찰 결과에서 볼 수 있습니다.</p>
          </>
        ) : (
          <BidTable rows={them.rows} full />
        )}
        {(them.bidCount > rowLimit || (withUs && us.bidCount > rowLimit)) && <p className="mt-2 text-[12.5px] text-faint">최근 {rowLimit}건만 보여 줍니다. 통계와 그래프에는 전체가 들어 있습니다.</p>}
      </Panel>
    </>
  );
}
