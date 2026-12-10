"use client";

// 비교견적용 견적서 디자인 5종(2026-12-08 회사 피드백, layout.design = c1~c5). 기본 견적서는 estimate-output.tsx 의 EstimateDocument.
// - 공급자 값은 '견적서' 메뉴 기본값 탭 값(기본 상호는 서울케미칼)이다. c4 의 로고 자리는 비워 두고 이미지를 얹는다(다른 자리에도 이미지를 얹을 수 있다).
// - 모양 두 갈래:
//   A(c1, 한자 제목): 큰 '見 積 書' 제목, 오른쪽에 회사명 · 주소 · 등록번호 · TEL · FAX(늘 같은 자리, 2026-12-08), '下記와 如히 見的드립니다.'(담당자가 정한 문구), 合計 金額 줄, 아래 조건 칸(왼쪽 절반).
//      받는 곳 귀하 줄은 제목 아래(왼쪽 칸 아래 끝).
//   B(c5 한글 제목 '견 적 서' · c4 제목 없이 로고 자리): 받는 곳 귀하, 오른쪽에 세로 '공급자' 표, 견적명 띠, 아래 조건 칸(전체 너비).
//   (처음 5종에서 3종으로 줄임, 2026-12-08 담당자 요청. 키 이름은 예전 것을 그대로 쓴다)
// - 테두리로 두르고, 화면 · PDF · 인쇄에서 같은 모양이다.

import {
  bankRows,
  ownConditionLines,
  templateConditionLines,
  estimateRows,
  estimateTotals,
  koreanDate,
  remarkLines,
  sealInline,
  supplierRows,
  type DesignKey,
  type Estimate,
  type EstimateLine,
  type EstimateTemplate,
} from "../_lib/estimate";
import { Inline, amountOf, won, type EstimateEdit } from "./estimate-output";

/** 품목 줄 + 빈 줄의 수. 회사 양식보다 6줄 줄였고, c1 은 머리를 넓힌 만큼 2줄 더 줄였다(2026-12-08 담당자 요청) */
const TABLE_ROWS: Record<Exclude<DesignKey, "standard">, number> = { c1: 9, c4: 9, c5: 8 };

/** 한자가 있는 글꼴(윈도우 기본 글꼴 우선). 본문 글꼴 프리텐다드에는 한자가 없다 */
const HANJA_SERIF = '"Batang", "바탕", "Noto Serif CJK KR", "Noto Serif KR", "Nanum Myeongjo", serif';
const HANJA_SANS = '"Malgun Gothic", "맑은 고딕", "Noto Sans CJK KR", "Noto Sans KR", sans-serif';

const line = "border border-[#3c3c3c]";
const cell = `${line} px-1.5 py-[5px]`;
const head = `${line} bg-[#ececec] px-1.5 py-[5px] text-center font-semibold`;

const cleanNote = (l: string) => l.replace(/^\s*(◈|※|-|\d+[).]|\(\d+\))\s*/, "").trim();
const numbered = (lines: string[]) => lines.map(cleanNote).filter(Boolean).map((l, i) => `${i + 1}) ${l}`);

/** 조건 칸의 줄: 앞의 기호(◈) · 번호를 떼고 '1) ' 처럼 다시 번호를 붙인다 */
export function compareNotes(estimate: Estimate, template: EstimateTemplate, withValidity: boolean): string[] {
  const g = compareNoteGroups(estimate, template, withValidity);
  return numbered([...g.conditions, ...g.remarks]);
}

/** 견적조건(유효기간 포함)과 비고를 나눈 줄(번호 없음) */
export function compareNoteGroups(estimate: Estimate, template: EstimateTemplate, withValidity: boolean): { conditions: string[]; remarks: string[] } {
  return {
    // 접수에서 들어온 견적조건이 먼저, 양식의 유효기간 · 고정문구는 그 아래(2026-12-08 담당자 요청)
    conditions: [
      ...ownConditionLines(estimate),
      ...(withValidity && template.validity.trim() ? [`유효기간 : ${template.validity.trim()}`] : []),
      // 양식 문구 번호는 위 견적조건 다음부터 이어 매긴다
      ...templateConditionLines(estimate, template),
    ],
    remarks: remarkLines(estimate, template),
  };
}

/**
 * hl: 접수에서 입력 중인 칸이 견적서 어디에 들어가는지 연노랑으로 칠하는 함수(EstimateDocument 의 것, 칸 이름도 같다).
 * 비교견적 양식에서도 받는 곳 · 견적명 · 품목 · 합계 · 견적조건 · 비고 자리를 칠한다(2026-12-08 담당자 요청).
 */
export function ComparisonBody({
  estimate,
  template,
  edit,
  blank,
  hl = () => "",
}: {
  estimate: Estimate;
  template: EstimateTemplate;
  edit?: EstimateEdit;
  blank: boolean;
  hl?: (...keys: string[]) => string;
}) {
  const design = template.layout.design as Exclude<DesignKey, "standard">;
  const familyA = design === "c1";
  const layout = template.layout;
  const rows = estimateRows(estimate);
  const totals = estimateTotals(estimate);
  const to = estimate.recipient;
  const setTo = (key: keyof Estimate["recipient"], value: string) => edit?.set("recipient", { ...to, [key]: value });
  const money = (value: number) => (value ? won(value) : "");
  const supplier = template.supplier;
  const hidden = (key: keyof typeof supplier) => layout.hiddenSupplier.includes(key);

  type Column = { key: string; name: React.ReactNode; width: string };
  const columns: Column[] = [
    { key: "product", name: "품명", width: "w-[17%]" },
    ...(layout.columns.spec ? [{ key: "spec", name: design === "c5" ? "규격(kg)" : "규격", width: "w-[10%]" }] : []),
    ...(layout.columns.qty ? [{ key: "qty", name: "수량(bag)", width: "w-[10%]" }] : []),
    ...(layout.columns.unitPrice ? [{ key: "unitPrice", name: "단가", width: "w-[11%]" }] : []),
    { key: "supply", name: "공급가액", width: "w-[13%]" },
    ...(layout.columns.vat ? [{ key: "vat", name: "세액", width: "w-[10%]" }] : []),
    { key: "total", name: "합계", width: "w-[11%]" },
    ...(layout.columns.note ? [{ key: "note", name: "비고", width: "" }] : []),
  ];
  const span = columns.length;
  // 아래 칸 가운데 선 자리: '공급가액' 앞 열들의 너비 합(%)
  const leftPct = columns.slice(0, columns.findIndex((c) => c.key === "supply")).reduce((sum, c) => sum + (Number(c.width.match(/(\d+)%/)?.[1]) || 0), 0);
  const sumAt = columns.findIndex((c) => c.key === "supply");
  const withEmptyNote = design === "c4";
  const fill = Math.max(layout.blankRows, TABLE_ROWS[design] - rows.length - (withEmptyNote ? 1 : 0));

  const itemRow = (row: (typeof rows)[number], index: number) => {
    const lineAt = estimate.lines[index];
    const editable = Boolean(edit && lineAt && !row.fee);
    const setLine = (patch: Partial<EstimateLine>) => edit?.set("lines", estimate.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)));
    const input = (name: string, value: string, onChange: (v: string) => void, align = "text-center") => (
      <Inline label={`${row.product || `${index + 1}번`} ${name}`} className={align} value={value} onChange={onChange} />
    );
    // 배송료 · 지하독차 줄은 회사 양식처럼 규격 '없음', 수량 0, 금액 0 으로 적는다
    const fee = Boolean(row.fee);
    const values: Record<string, [string, React.ReactNode]> = {
      product: ["text-center", editable ? input("품명", lineAt.product, (v) => setLine({ product: v })) : row.product],
      spec: ["text-center", editable ? input("규격", lineAt.spec.replace(/kg$/, ""), (v) => setLine({ spec: /^\d+(\.\d+)?$/.test(v.trim()) ? `${v.trim()}kg` : v })) : fee ? "없음" : row.spec.replace(/kg$/, "")],
      qty: ["text-center", editable ? input("수량", lineAt.qty ? won(lineAt.qty) : "", (v) => setLine({ qty: amountOf(v) })) : fee ? won(row.qty) : money(row.qty)],
      unitPrice: [
        "text-center",
        edit && (editable || fee)
          ? input(row.fee ? "금액" : "단가", row.unitPrice ? won(row.unitPrice) : "", (v) => (row.fee ? edit.set(row.fee, amountOf(v)) : setLine({ unitPrice: amountOf(v), isTemp: false })))
          : fee
            ? ""
            : money(row.unitPrice),
      ],
      supply: ["text-center", fee ? won(row.supply) : money(row.supply)],
      vat: ["text-center", fee ? won(row.vat) : money(row.vat)],
      total: ["text-center", fee ? won(row.total) : money(row.total)],
      note: ["text-center text-[0.92em]", editable ? input("비고", lineAt.note ?? "", (v) => setLine({ note: v })) : row.note ?? (row.isTemp ? <span className="font-bold text-red-700">임의단가</span> : "")],
    };
    const prefix = row.fee ? `fee:${row.fee}` : `row:${index}`;
    const isMoney = (key: string) => key === "supply" || key === "vat" || key === "total";
    return (
      <tr key={index} className="h-[29px]">
        {columns.map((c) => (
          <td key={c.key} className={`${cell} ${values[c.key][0]} ${hl(prefix, `${prefix}:${c.key}`, isMoney(c.key) ? "money" : "")}`}>
            {values[c.key][1]}
          </td>
        ))}
      </tr>
    );
  };

  const recipientLine = (withHonorific: boolean) =>
    edit ? (
      <div className="flex items-end gap-1.5 border-b border-ink pb-0.5">
        <span className="min-w-0 flex-1">
          <Inline label="받는 곳" className="text-center" value={to.name} onChange={(v) => setTo("name", v)} />
        </span>
        {withHonorific && <span className="flex-none">귀하</span>}
      </div>
    ) : (
      <p className="flex items-end gap-3">
        <span className="min-w-0 flex-1 border-b border-ink pb-0.5 text-center break-words">
          <span className={`rounded-sm ${hl("to.name")}`}>{to.name || " "}</span>
        </span>
        {withHonorific && <span className="flex-none pb-0.5">귀하</span>}
      </p>
    );

  // 공급자 표(B): 사업자번호 · 상호(글자 없음, 이미지 자리) · 대표자(직인) · 소재지 · 대표전화 · 업태/종목. 팩스는 회사 양식에 없어 뺀다.
  const supplierTable = () => {
    const base = supplierRows(template).filter((r) => r.key !== "fax");
    const list = base.some((r) => r.label.includes("업태")) ? base : [...base, { key: "biz", label: "업태/종목", value: "", owner: false }];
    return (
      <table className="w-full table-fixed border-collapse text-[0.92em]">
        <colgroup>
          <col className="w-[30px]" />
          <col className="w-[84px]" />
          <col />
        </colgroup>
        <tbody>
          {list.map((r, i) => (
            <tr key={r.key} className="h-[27px]">
              {i === 0 && (
                <th scope="rowgroup" rowSpan={list.length} className={`${line} px-1 text-center text-[1.15em] font-semibold [writing-mode:vertical-rl]`}>
                  공 급 자
                </th>
              )}
              <th scope="row" className={`${line} px-1 text-center font-normal`}>
                {r.label}
              </th>
              <td className={`${cell} text-center break-words`}>
                {r.key === "name" ? (
                  // 상호: 기본값 탭의 상호(2026-12-08 담당자 요청). 로고 등 이미지는 위에 얹을 수 있다
                  <span className="font-bold">{r.value}</span>
                ) : r.owner && sealInline(template) ? (
                  <span className="relative mx-auto block w-fit whitespace-nowrap" style={{ paddingRight: r.value ? template.sealSize + 4 : template.sealSize }}>
                    {r.value || "​"}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={template.seal}
                      alt="직인"
                      className="pointer-events-none absolute top-1/2 right-0 max-w-none -translate-y-1/2 object-contain mix-blend-multiply"
                      style={{ width: template.sealSize, height: template.sealSize }}
                    />
                  </span>
                ) : (
                  r.value
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  // 아래 칸 글: 비교견적 1 에서 '비고는 오른쪽'을 켜면 견적조건(왼쪽) · 비고(오른쪽)로 나눈다
  const base = compareNoteGroups({ ...estimate, conditions: edit ? "" : estimate.conditions }, template, true);
  // 비교견적 양식에 따로 자리가 없는 접수 항목(견적일 · 연락처 · 팩스 · 견적 담당자 · 더한 칸)은 비고 쪽에 적는다(2026-12-08 담당자 요청)
  const infoLines = [
    estimate.date && `견적일 : ${koreanDate(estimate.date)}`,
    !layout.hiddenInfo.includes("phone") && to.phone && `연락처 : ${to.phone}`,
    !layout.hiddenInfo.includes("fax") && to.fax && `팩스 : ${to.fax}`,
    to.contact && `견적 담당자 : ${to.contact}`,
    ...layout.extraInfo.map((c) => c.label.trim() && c.value.trim() && `${c.label.trim()} : ${c.value.trim()}`),
  ].filter((l): l is string => Boolean(l));
  const groups = { conditions: base.conditions, remarks: [...infoLines, ...base.remarks] };
  const remarkKeys = ["remarks", "info.date", "info.phone", "info.fax", "manager", ...layout.extraInfo.map((_, i) => `info.extra-${i}`)];
  const split = familyA && layout.remarksRight;
  const leftNotes = split ? numbered(groups.conditions) : numbered([...groups.conditions, ...groups.remarks]);
  const rightNotes = split ? numbered(groups.remarks) : [];
  const noteLines = (lines: string[]) =>
    lines.map((l, i) => (
      <p key={i} className={`text-[0.92em] ${edit ? "text-muted" : ""}`}>
        {l}
      </p>
    ));
  // 입금계좌: 공급자 표 양식(2 · 3)은 아래 칸 맨 아래에 적는다(2026-12-08 담당자 요청)
  const bank = bankRows(template);
  const bankLine = !familyA && bank.length > 0 && (
    <p className="mt-auto pt-3 text-[0.92em]">
      {bank.map(([name, value], i) => (
        <span key={name} className={i > 0 ? "ml-4" : ""}>
          {i === 0 ? "◈ " : ""}
          {name} : {value}
        </span>
      ))}
    </p>
  );
  const notesBox = (
    <div className={`flex w-full flex-1 flex-col px-3 py-3 leading-[1.9] ${split ? hl("conditions") : hl("conditions", ...remarkKeys)}`}>
      {edit && <Inline label="견적조건" multiline value={estimate.conditions} onChange={(v) => edit.set("conditions", v)} />}
      {noteLines(leftNotes)}
      {bankLine}
    </div>
  );

  return (
    <div className="flex flex-col border-2 border-[#222] px-[22px] pt-10 pb-[22px]">
      {familyA ? (
        <>
          {/* 머리(2026-12-08 담당자 요청으로 정리): 두 칸을 같은 높이로 맞춘다.
              왼쪽: 제목(칸 가운데) — 아래 끝에 받는 곳 귀하 줄. 오른쪽: 회사명 — 주소 · 등록번호 · TEL · FAX(회사명과 왼쪽 끝을 맞춤).
              제목과 회사명은 위 끝을, 귀하 줄과 TEL · FAX 줄은 아래 끝을 맞춘다. */}
          {/* 머리 영역은 위 여백 · 높이 · '下記와…' 위아래를 넉넉히 둔다(2026-12-08 담당자 요청, 대신 품목 표 빈 줄 2줄을 뺐다) */}
          <div className="mt-8 grid min-h-[128px] grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-stretch gap-8 px-3">
            <div className="flex flex-col justify-between gap-8">
              <h2
                // 바탕체는 굵은 글꼴이 없어 얇은 테두리(0.6px)를 더해 조금 굵게 보이게 한다(2026-12-08 담당자 요청: 조금 크고 굵게)
                // 한자가 있는 명조 글꼴로. 글자 테두리로 굵게 하던 것은 획이 뭉개져(깨져 보임) 뺐다(2026-12-08 담당자 요청)
                className="pl-[0.9em] text-center leading-none font-bold tracking-[0.9em] whitespace-nowrap"
                style={{ fontSize: `${Math.round(layout.titleSize * 1.36)}px`, fontFamily: HANJA_SERIF }}
              >
                見積書
              </h2>
              <div className="px-4 pb-[3px]">{recipientLine(true)}</div>
            </div>
            {/* 공급자: 값은 기본값 탭. 직인 · 로고 이미지는 위에 얹는다 */}
            <div className="flex flex-col justify-between pl-6 text-[1.02em]">
              {/* 회사명은 조금 아래로(2026-12-08 담당자 요청). 대표자 직인은 원하는 자리로 옮기지 않았으면 회사명 오른쪽에 찍는다 */}
              <p className="mt-[18px] min-h-[1.5em] text-[1.45em] leading-[1.2] font-extrabold break-words">
                {supplier.name}
                {sealInline(template) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={template.seal}
                    alt="직인"
                    className="pointer-events-none -my-4 ml-2 inline-block max-w-none object-contain align-middle mix-blend-multiply"
                    style={{ width: Math.round(template.sealSize * 1.6), height: Math.round(template.sealSize * 1.6) }}
                  />
                )}
              </p>
              <div className="mt-3 leading-[2] [&>p:last-child]:leading-[1.5]">
                {!hidden("address") && <p className="break-words">주소 : {supplier.address}</p>}
                {!hidden("regNo") && <p>등록번호 : {supplier.regNo}</p>}
                <p className="flex flex-wrap gap-x-8">
                  {!hidden("phone") && <span>TEL : {supplier.phone}</span>}
                  {!hidden("fax") && <span>FAX : {supplier.fax}</span>}
                </p>
                {layout.extraSupplier.map((c, i) => (
                  <p key={i}>
                    {c.label} : {c.value}
                  </p>
                ))}
              </div>
            </div>
          </div>
          {/* 본문 글꼴(프리텐다드)에는 한자가 없어 한자만 다른 글꼴로 섞여 보였다. 한자가 있는 글꼴로 한 줄을 통째로 쓴다 */}
          <p className="mt-[52px] mb-6 text-center font-semibold" style={{ fontFamily: HANJA_SANS }}>
            下記와 如히 見的드립니다.
          </p>
        </>
      ) : (
        <div className="mb-7 grid grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] items-stretch gap-6">
          <div className="flex flex-col justify-between gap-6 pt-4 pl-2">
            {design === "c4" ? (
              // 로고 자리(글자 없음). 이미지를 얹는다
              <div className="h-[64px]" aria-hidden />
            ) : (
              // 제목은 왼쪽 칸 가운데(2026-12-08 담당자 요청). 자간 뒤 빈 자리만큼 왼쪽을 채워 글자가 정확히 가운데에 온다
              <h2 className="pl-[0.4em] text-center font-extrabold tracking-[0.4em] whitespace-nowrap" style={{ fontSize: `${Math.round(layout.titleSize * 1.15)}px` }}>
                견 적 서
              </h2>
            )}
            <div className="pb-1">{recipientLine(true)}</div>
          </div>
          {supplierTable()}
        </div>
      )}

      <table className="w-full table-fixed border-collapse">
        <colgroup>
          {columns.map((c) => (
            <col key={c.key} className={c.width} />
          ))}
        </colgroup>
        <thead>
          {familyA ? (
            <tr className="h-[32px]">
              <th scope="row" className={head} style={{ fontFamily: HANJA_SANS }}>
                合計 金額
              </th>
              <td colSpan={span - 1} className={`${cell} bg-[#ececec] text-center font-bold ${hl("grand", "money")}`}>
                {!blank && `₩${won(totals.total)}`}
              </td>
            </tr>
          ) : (
            <tr className="h-[32px]">
              <td colSpan={span} className={`${cell} bg-[#ececec] text-center font-semibold ${hl("title")}`}>
                {edit ? <Inline label="견적명" className="text-center" value={estimate.title} onChange={(v) => edit.set("title", v)} /> : estimate.title || " "}
              </td>
            </tr>
          )}
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`${head} leading-tight`}>
                {c.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(itemRow)}
          {withEmptyNote && (
            <tr className="h-[29px]">
              <td className={`${cell} text-center`}>이하여백</td>
              {columns.slice(1).map((c) => (
                <td key={c.key} className={cell} />
              ))}
            </tr>
          )}
          {Array.from({ length: fill }, (_, i) => (
            <tr key={`blank-${i}`} className="h-[29px]">
              {columns.map((c) => (
                <td key={c.key} className={cell} />
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="h-[34px] font-bold">
            <th scope="row" colSpan={sumAt} className={head}>
              합계
            </th>
            {columns.slice(sumAt).map((c) => (
              <td key={c.key} className={`${cell} bg-[#ececec] text-center ${c.key === "note" ? "" : hl("totals", "money")}`}>
                {blank
                  ? ""
                  : c.key === "supply"
                    ? won(totals.supply)
                    : c.key === "vat"
                      ? won(totals.vat)
                      : c.key === "total"
                        ? won(totals.total)
                        : ""}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>

      {/* 조건 칸: 기본 높이 218px(예전 종이 끝까지 채우던 높이의 절반, 2026-12-08 담당자 요청). 글이 많으면 아래로 늘어난다.
          A 는 두 칸으로 나누고, 가운데 선을 위 품목 표의 '공급가액' 열 왼쪽 선에 맞춘다(2026-12-08 담당자 요청). */}
      <div className={`-mt-px flex min-h-[218px] ${line}`}>
        {familyA ? (
          <>
            <div className="flex flex-none flex-col border-r border-[#3c3c3c]" style={{ width: `${leftPct}%` }}>
              {notesBox}
            </div>
            <div className={`min-w-0 flex-1 px-3 py-3 leading-[1.9] ${split ? hl(...remarkKeys) : ""}`}>{noteLines(rightNotes)}</div>
          </>
        ) : (
          notesBox
        )}
      </div>
      {edit && <p className="mt-2 text-[12px] text-muted">공급자 값은 &lsquo;견적서&rsquo; 메뉴 &lsquo;기본값&rsquo; 탭에서 고칩니다. 상호 · 로고 자리에는 서울케미칼의 이미지만 얹습니다.</p>}
    </div>
  );
}
