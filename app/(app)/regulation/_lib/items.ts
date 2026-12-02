// 관리 품목 28종 설정 파일.
// 품목이 필요한 코드는 모두 이 파일의 REGULATION_ITEMS만 읽는다. 품목을 다른 곳에 직접 적지 않는다.
// 코드 숫자는 앞자리·끝자리 0이 사라지지 않게 모두 글자(string)로 적는다.
// 검사: node "app/(app)/regulation/_lib/check-items.mjs"

export type HskCandidate = {
  code: string; // HSK 10자리
  label: string; // 설명 (없으면 빈 글자)
};

export type RegulationItem = {
  no: number; // 번호 1~28
  nameKo: string; // 한글 품명
  cas: string; // CAS 번호
  hs6: string; // HS 6자리, 점 없이
  hsk10: HskCandidate[]; // HSK 10자리 후보
  sharedCode: "아니오" | "예" | "일부"; // 같은 10자리에 다른 물질도 묶이는지
  use: "미확인" | "공업" | "식품" | "의약" | "사료"; // 용도
  note: string; // 메모 (없으면 빈 글자)
};

export const REGULATION_ITEMS: readonly RegulationItem[] = [
  {
    no: 1, nameKo: "염화칼슘", cas: "10043-52-4", hs6: "282720",
    hsk10: [{ code: "2827200000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 2, nameKo: "요소", cas: "57-13-6", hs6: "310210",
    hsk10: [
      { code: "3102101000", label: "비료·비료제조용" },
      { code: "3102109000", label: "기타: 공업·차량용 등" },
    ],
    sharedCode: "아니오", use: "미확인", note: "용도에 따라 10자리가 다름",
  },
  {
    no: 3, nameKo: "제설용소금", cas: "7647-14-5", hs6: "250100",
    hsk10: [
      { code: "2501001010", label: "암염" },
      { code: "2501001020", label: "천일염" },
      { code: "2501009010", label: "식염" },
      { code: "2501009020", label: "순염화나트륨" },
      { code: "2501009090", label: "기타" },
    ],
    sharedCode: "아니오", use: "미확인", note: "제설용이 어느 10자리로 신고되는지 미확인",
  },
  {
    no: 4, nameKo: "인산", cas: "7664-38-2", hs6: "280920",
    hsk10: [
      { code: "2809201090", label: "기타" },
      { code: "2809201010", label: "반도체 제조용" },
    ],
    sharedCode: "아니오", use: "미확인", note: "공업·식품용은 기타",
  },
  {
    no: 5, nameKo: "가성소다", cas: "1310-73-2", hs6: "281511",
    hsk10: [{ code: "2815110000", label: "고체" }],
    sharedCode: "아니오", use: "미확인", note: "액상은 2815120000",
  },
  {
    no: 6, nameKo: "염화암모늄", cas: "12125-02-9", hs6: "282710",
    hsk10: [{ code: "2827100000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 7, nameKo: "황산암모늄", cas: "7783-20-2", hs6: "310221",
    hsk10: [{ code: "3102210000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 8, nameKo: "소다회", cas: "497-19-8", hs6: "283620",
    hsk10: [{ code: "2836200000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 9, nameKo: "초산칼륨", cas: "127-08-2", hs6: "291529",
    hsk10: [{ code: "2915299000", label: "기타" }],
    sharedCode: "예", use: "미확인", note: "",
  },
  {
    no: 10, nameKo: "염화마그네슘", cas: "7786-30-3", hs6: "282731",
    hsk10: [{ code: "2827310000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 11, nameKo: "중아황산소다", cas: "7631-90-5", hs6: "283210",
    hsk10: [{ code: "2832100000", label: "아황산나트륨" }],
    sharedCode: "예", use: "미확인", note: "",
  },
  {
    no: 12, nameKo: "과탄산소다", cas: "15630-89-4", hs6: "283699",
    hsk10: [{ code: "2836992000", label: "과산화탄산염" }],
    sharedCode: "일부", use: "미확인", note: "",
  },
  {
    no: 13, nameKo: "STPP", cas: "7758-29-4", hs6: "283531",
    hsk10: [{ code: "2835310000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 14, nameKo: "글루콘산소다", cas: "527-07-1", hs6: "291816",
    hsk10: [{ code: "2918162000", label: "글루콘산의 염" }],
    sharedCode: "예", use: "미확인", note: "",
  },
  {
    no: 15, nameKo: "과망간산칼륨", cas: "7722-64-7", hs6: "284161",
    hsk10: [{ code: "2841610000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 16, nameKo: "과망간산소다", cas: "10101-50-5", hs6: "284169",
    hsk10: [{ code: "2841693000", label: "과망간산염" }],
    sharedCode: "예", use: "미확인", note: "",
  },
  {
    no: 17, nameKo: "티오황산나트륨", cas: "7772-98-7", hs6: "283230",
    hsk10: [{ code: "2832302000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 18, nameKo: "질산칼륨", cas: "7757-79-1", hs6: "283421",
    hsk10: [{ code: "2834210000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 19, nameKo: "글리세린", cas: "56-81-5", hs6: "290545",
    hsk10: [
      { code: "2905450000", label: "정제" },
      { code: "1520000000", label: "조글리세린" },
    ],
    sharedCode: "아니오", use: "미확인", note: "조글리세린 코드는 HS 1520.00이라 hs6와 다름",
  },
  {
    no: 20, nameKo: "질산칼슘", cas: "10124-37-5", hs6: "283429",
    hsk10: [{ code: "2834299000", label: "기타" }],
    sharedCode: "예", use: "미확인", note: "",
  },
  {
    no: 21, nameKo: "탄산수소나트륨", cas: "144-55-8", hs6: "283630",
    hsk10: [{ code: "2836300000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 22, nameKo: "개미산나트륨", cas: "141-53-7", hs6: "291512",
    hsk10: [{ code: "2915129000", label: "기타" }],
    sharedCode: "예", use: "미확인", note: "",
  },
  {
    no: 23, nameKo: "MAP", cas: "7722-76-1", hs6: "310540",
    hsk10: [{ code: "3105400000", label: "" }],
    sharedCode: "예", use: "미확인", note: "",
  },
  {
    no: 24, nameKo: "DAP", cas: "7783-28-0", hs6: "310530",
    hsk10: [{ code: "3105300000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 25, nameKo: "MKP", cas: "7778-77-0", hs6: "283524",
    hsk10: [{ code: "2835240000", label: "인산칼륨" }],
    sharedCode: "예", use: "미확인", note: "",
  },
  {
    no: 26, nameKo: "CMC", cas: "9004-32-4", hs6: "391231",
    hsk10: [{ code: "3912311000", label: "" }],
    sharedCode: "아니오", use: "미확인", note: "",
  },
  {
    no: 27, nameKo: "포도당", cas: "50-99-7", hs6: "170230",
    hsk10: [{ code: "1702301000", label: "포도당" }],
    sharedCode: "아니오", use: "미확인", note: "포도당시럽은 1702302000",
  },
  {
    no: 28, nameKo: "HPMC", cas: "9004-65-3", hs6: "391239",
    hsk10: [{ code: "3912399000", label: "기타" }],
    sharedCode: "예", use: "미확인", note: "",
  },
];
