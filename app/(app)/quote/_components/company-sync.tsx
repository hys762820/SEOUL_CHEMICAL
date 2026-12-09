"use client";

// 기업 공시 정보(DART) 받기. 받아 두면 접수에서 회사 대표 전화 · 팩스번호로 회사명과 본사 주소가 바로 나온다.
// 상장사(약 4천 곳)부터 받는다(약 1시간). 나머지(약 11만 곳)는 OpenDART 하루 한도(약 2만 번) 때문에 며칠에 나눠 받는다.
// 받는 방식은 public-data-sync.tsx.

import type { CompanyProgress } from "../_lib/companies";
import { PublicDataSync } from "./public-data-sync";

export function CompanySync({ initial }: { initial: CompanyProgress }) {
  return (
    <PublicDataSync
      initial={initial}
      endpoint="/quote/companies/sync"
      title="기업 공시 정보 (번호로 회사 찾기)"
      description="금융감독원 전자공시(DART)에 등록된 회사의 본사 대표 전화 · 팩스번호를 받아 둡니다."
      info={[
        "접수에서 이 번호를 입력하면 회사명과 본사 주소가 자동으로 채워집니다.",
        "상장사부터 받습니다. 일일 한도(약 2만 건) 때문에 전체는 며칠에 나눠 받습니다.",
        "오류가 나면 1분 뒤, 일일 한도를 넘으면 다음 날 0시 10분에 자동으로 이어 받습니다. 받는 동안 창을 열어 두세요.",
        "본사 번호만 있습니다. 지점 · 공장 번호는 없습니다.",
      ]}
      sampleNote="서버에 QUOTE_DART_KEY 가 없어 가짜 회사 2곳(가명)만 받습니다."
      unit="회사"
      firstLabel="기업 자료 받기"
      extra={(p) => (
        <div>
          <dt className="text-faint">상장사</dt>
          <dd className="font-bold tabular-nums">
            {p.listedFetched.toLocaleString()} / {p.listedTotal.toLocaleString()}곳
          </dd>
        </div>
      )}
    />
  );
}
