// 지도 서비스 주소를 접수 칸(도/광역시 · 시/군/구 · 상세주소)으로 나눈다.

/** 긴 이름 → 접수에 쓰는 짧은 이름(카카오와 같은 꼴) */
const SIDO_SHORT: Record<string, string> = {
  서울특별시: "서울",
  부산광역시: "부산",
  대구광역시: "대구",
  인천광역시: "인천",
  광주광역시: "광주",
  대전광역시: "대전",
  울산광역시: "울산",
  세종특별자치시: "세종",
  경기도: "경기",
  강원도: "강원",
  강원특별자치도: "강원",
  충청북도: "충북",
  충청남도: "충남",
  전라북도: "전북",
  전북특별자치도: "전북",
  전라남도: "전남",
  경상북도: "경북",
  경상남도: "경남",
  제주특별자치도: "제주",
};

export function shortSido(name: string): string {
  return SIDO_SHORT[name] ?? name;
}

/**
 * "서울 강남구 테헤란로 152" · "대한민국 경기도 용인시 기흥구 ○○로 12" → { sido, sigungu, rest }.
 * 시 아래 구가 있으면 시/군/구 칸에 "용인시 기흥구"로 함께 넣는다.
 */
export function splitAddress(address: string): { sido: string; sigungu: string; rest: string } {
  const words = address.replace(/^대한민국\s*/, "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { sido: "", sigungu: "", rest: "" };
  const sido = shortSido(words[0]);
  let i = 1;
  let sigungu = words[1] ?? "";
  if (/시$/.test(sigungu) && /구$/.test(words[2] ?? "")) {
    sigungu = `${sigungu} ${words[2]}`;
    i = 3;
  } else if (sigungu) {
    i = 2;
  }
  // 세종은 시/군/구가 없다
  if (sido === "세종" && !/[시군구]$/.test(words[1] ?? "")) return { sido, sigungu: "", rest: words.slice(1).join(" ") };
  return { sido, sigungu, rest: words.slice(i).join(" ") };
}

/** 지역번호 → 도/광역시(후보 순서를 정할 때 쓴다). 휴대폰 · 대표번호는 null */
export function sidoOfAreaCode(digits: string): string | null {
  const table: [string, string][] = [
    ["02", "서울"], ["031", "경기"], ["032", "인천"], ["033", "강원"], ["041", "충남"], ["042", "대전"], ["043", "충북"], ["044", "세종"],
    ["051", "부산"], ["052", "울산"], ["053", "대구"], ["054", "경북"], ["055", "경남"], ["061", "전남"], ["062", "광주"], ["063", "전북"], ["064", "제주"],
  ];
  return table.find(([code]) => digits.startsWith(code))?.[1] ?? null;
}
