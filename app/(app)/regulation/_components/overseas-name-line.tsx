"use client";

// 추가 품목의 "해외 검색 이름"(2026-12-04, 23단계). 추가 품목 상세(item-detail.tsx)가 쓴다(110단계 3번에 규제 탭 품목 추가 미리보기는 없앴다).
// - 찾음: 언어마다 이름(영어 다른 이름·베트남어 다른 표기는 " · "로).
// - 항목 여러 개·못 찾음: "해외 이름을 찾지 못해 미국·영국만 번호로 검색합니다".
// - 조회 실패·조회 전: "해외 이름을 다시 찾는 중입니다(매일 확인 때 자동)".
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

const LANGS: { key: Lang; ko: string; lang: string }[] = [
  { key: "en", ko: "영어", lang: "en" },
  { key: "zh", ko: "중국어", lang: "zh" },
  { key: "ja", ko: "일본어", lang: "ja" },
  { key: "vi", ko: "베트남어", lang: "vi" },
  { key: "de", ko: "독일어", lang: "de" },
  { key: "sv", ko: "스웨덴어", lang: "sv" },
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
