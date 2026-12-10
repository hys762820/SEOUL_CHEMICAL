"use client";

// 공동주택(아파트) 공공자료 받기. 받아 두면 접수에서 관리사무소 전화 · 팩스번호로 단지명과 주소가 바로 나온다.
// 처음 전국(약 2만 2천 곳)은 약 6시간. 수도권부터 받는다. 받는 방식은 public-data-sync.tsx.

import type { ApartmentProgress } from "../_lib/apartments";
import { PublicDataSync } from "./public-data-sync";

export function ApartmentSync({ initial }: { initial: ApartmentProgress }) {
  return (
    <PublicDataSync
      initial={initial}
      endpoint="/quote/apartments/sync"
      title="아파트 공공자료 (번호로 단지 찾기)"
      description="국토교통부 공동주택 자료(K-apt)의 관리사무소 전화 · 팩스번호를 받아 둡니다."
      info={[
        "접수에서 이 번호를 입력하면 단지명과 주소가 자동으로 채워집니다.",
        "월 1회 다시 받으면 신규 단지와 변경된 번호가 반영됩니다(30일 지난 자료만).",
        "오류가 나면 1분 뒤, 일일 한도를 넘으면 다음 날 0시 10분에 자동으로 이어 받습니다. 받는 동안 창을 열어 두세요.",
      ]}
      sampleNote="서버에 QUOTE_APT_KEY 가 없어 가짜 단지 2곳(가명)만 받습니다."
      unit="단지"
      firstLabel="아파트 자료 받기"
    />
  );
}
