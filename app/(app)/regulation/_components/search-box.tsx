"use client";

// 규제 화면 검색창(2026-12-08, 61단계). 목록이 있는 탭마다 목록 바로 위 같은 자리·같은 모양(search-row.tsx).
// - 글자를 칠 때마다 서버에 묻지 않는다: 엔터를 누르거나, 입력을 멈추고 0.3초 뒤에 주소(?q=)를 바꾼다.
// - 한글을 조합하는 중에도 멈추면 0.3초 뒤에 적용한다(2026-12-13 PR 검토: 마지막 글자가 조합 중으로 남아 찾지 않던 문제).
// - 주소는 서버가 만든 "검색어만 뺀 주소"(baseHref, view.ts viewHref: 쪽·고른 줄은 처음으로)에 q 만 붙인다.
// - 오른쪽 ✕ 는 글자를 지우고 바로 검색을 푼다.
// 2026-12-13 검색칸 통일: 이 동작을 팀 공용 검색칸(lib/shared/ui/search-field.tsx ServerSearchField)으로 옮겼다. 왼쪽 돋보기가 생긴 것 말고는 같다.

import { ServerSearchField } from "@/lib/shared/ui/search-field";

const MAX_LEN = 50; // view.ts parseView 와 같은 길이

export function SearchBox({ value, baseHref }: { value: string; baseHref: string }) {
  return <ServerSearchField value={value} baseHref={baseHref} placeholder="품목, 법령, 나라, 단어로 찾기" maxLength={MAX_LEN} />;
}
