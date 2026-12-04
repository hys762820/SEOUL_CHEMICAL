"use client";

// 추가 품목의 "해외 검색 이름"(2026-12-04, 23단계). 품목 추가 미리보기(add-item-form.tsx)와 추가 품목 상세(items-tab.tsx)가 같이 쓴다.
// - 찾음: 언어마다 이름(영어 다른 이름·베트남어 다른 표기는 " · "로). 이름이 없는 언어는 "없음 → 그 나라는 이름 검색에서 빠짐"(미리보기만).
// - 항목 여러 개·못 찾음: "해외 이름을 찾지 못해 미국·영국만 번호로 검색합니다".
// - 조회 실패·조회 전: 상세는 "해외 이름을 다시 찾는 중입니다(매일 확인 때 자동)", 미리보기는 "저장해도 됩니다" 안내.
// 출처는 (i) 안에만 쉬운 말로("외국어 이름 출처: Wikidata, 2026-12-04 자동 조회"). 항목 번호 같은 개발자용 글자는 보이지 않는다.

import { InfoTip } from "./info-tip";

type Lang = "en" | "zh" | "ja" | "vi" | "de" | "sv";
export type NameLineData = {
  en: string;
  zh: string;
  ja: string;
  vi: string;
  de: string;
  sv: string;
  enAlt: string[];
  viAlt: string[];
  status: "조회 전" | "찾음" | "항목 여러 개" | "못 찾음" | "조회 실패";
  checkedAt: string | null;
};

const LANGS: { key: Lang; ko: string; where: string; lang: string }[] = [
  { key: "en", ko: "영어", where: "호주", lang: "en" },
  { key: "zh", ko: "중국어", where: "중국", lang: "zh" },
  { key: "ja", ko: "일본어", where: "일본", lang: "ja" },
  { key: "vi", ko: "베트남어", where: "베트남", lang: "vi" },
  { key: "de", ko: "독일어", where: "오스트리아", lang: "de" },
  { key: "sv", ko: "스웨덴어", where: "스웨덴", lang: "sv" },
];

const NOT_FOUND = "해외 이름을 찾지 못해 미국·영국만 번호로 검색합니다";

function sourceText(checkedAt: string | null): string {
  const day = checkedAt ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(checkedAt)) : "";
  return `외국어 이름 출처: Wikidata${day ? `, ${day}` : ""} 자동 조회. 같은 물질 번호(CAS)로 찾은 이름만 씁니다. 미국·영국은 이름이 없어도 번호로 찾습니다.`;
}

const namesOf = (d: NameLineData, k: Lang) => [d[k], ...(k === "en" ? d.enAlt : k === "vi" ? d.viAlt : [])].filter(Boolean);

/** 품목 상세 한 줄 */
export function OverseasNameLine({ d }: { d: NameLineData }) {
  const found = LANGS.filter((l) => d[l.key]);
  let body: React.ReactNode;
  if (d.status === "조회 실패" || d.status === "조회 전") body = <span>해외 이름을 다시 찾는 중입니다(매일 확인 때 자동)</span>;
  else if (found.length === 0) body = <span>{NOT_FOUND}</span>;
  else
    body = (
      <span>
        {found.map((l, i) => (
          <span key={l.key}>
            {i > 0 && <span aria-hidden> · </span>}
            <b className="font-semibold">{l.ko}</b>{" "}
            <span lang={l.lang}>{namesOf(d, l.key).join(", ")}</span>
          </span>
        ))}
      </span>
    );
  return (
    <p className="flex flex-wrap items-center gap-x-1 text-[13px] text-ink">
      <span className="font-semibold">해외 검색 이름</span>
      {d.status !== "조회 실패" && d.status !== "조회 전" && <InfoTip label="해외 검색 이름" text={sourceText(d.checkedAt)} />}
      <span className="mx-1" aria-hidden>
        :
      </span>
      {body}
    </p>
  );
}

/** 품목 추가 미리보기: 언어마다 한 줄(없으면 그 나라가 이름 검색에서 빠진다고) */
export function OverseasNamePreview({ d, kept }: { d: NameLineData; kept: boolean }) {
  const failed = d.status === "조회 실패" || d.status === "조회 전";
  return (
    <div>
      <p className="flex items-center font-semibold text-ink">
        해외 검색에 쓸 이름
        {!failed && <InfoTip label="해외 검색 이름" text={sourceText(d.checkedAt)} />}
      </p>
      {kept && <p className="text-ink">예전에 찾은 이름을 그대로 씁니다.</p>}
      {failed ? (
        <p className="text-ink">해외 이름을 찾지 못했습니다(조회 실패). 저장해도 되고, 해외 매일 확인 때 자동으로 다시 찾습니다.</p>
      ) : d.status === "찾음" ? (
        <ul className="mt-0.5 space-y-0.5">
          {LANGS.map((l) => (
            <li key={l.key}>
              <b className="mr-1">{l.ko}</b>
              {d[l.key] ? <span lang={l.lang}>{namesOf(d, l.key).join(", ")}</span> : <span>없음 → {l.where}는 이름 검색에서 빠짐</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink">
          {d.status === "항목 여러 개" ? "같은 번호(CAS)에 해당하는 물질 정보가 여러 개라 이름을 쓰지 않습니다. " : ""}
          {NOT_FOUND}.
        </p>
      )}
    </div>
  );
}
