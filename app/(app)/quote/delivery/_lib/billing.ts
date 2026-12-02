// 결제·충전이 필요한 외부 서비스 목록과 경고 규칙.
// 서비스 점검 결과(자동)와 담당자가 적은 값(카드 만료월, 선불 잔액)을 보고 "충전 필요" 같은 경고를 만든다.
// 가격은 2026-12-01 각 회사 공식 요금 페이지 기준 (바뀔 수 있음).

export type ServiceId = "vercel" | "supabase" | "tmap" | "kakao-local" | "kakao-map" | "kakao-mobility" | "juso" | "fuel";

export type BillingKind = "구독" | "후불 종량제" | "선불 충전" | "무료 한도" | "무료";

export type Service = {
  id: ServiceId;
  name: string;
  /** 이 앱에서 하는 일 */
  role: string;
  scope: "공통" | "배차";
  billing: BillingKind;
  /** 요금 (짧게) */
  price: string;
  /** 지금 쓰는지 */
  stage: "사용 중" | "교체 예정" | "도입 예정";
  /** 결제·충전 화면 */
  payUrl: string;
  /** 필요한 환경 변수 이름 (값은 화면에 보이지 않는다) */
  envKeys: string[];
  /** 서버에서 자동 점검이 되는지 */
  checkable: boolean;
  /** 비즈월렛처럼 미리 충전해 두는 결제도 쓸 수 있음 (잔액을 적어 두면 알림) */
  prepaid?: boolean;
  note?: string;
};

export const SERVICES: Service[] = [
  {
    id: "vercel",
    name: "Vercel Pro",
    role: "프로그램을 인터넷에 올려 24시간 돌림. 기상·동향 예약 실행도 여기서",
    scope: "공통",
    billing: "구독",
    price: "월 $20 (약 2.9만 원, 가입 전 확인)",
    stage: "도입 예정",
    payUrl: "https://vercel.com/dashboard",
    envKeys: [],
    checkable: false,
    note: "무료 요금제는 개인·비상업용만 → 회사 운영은 Pro",
  },
  {
    id: "supabase",
    name: "Supabase Pro",
    role: "회사 데이터베이스. 배차 자료를 여러 직원이 같이 봄",
    scope: "공통",
    billing: "구독",
    price: "월 $25 (약 3.6만 원)",
    stage: "도입 예정",
    payUrl: "https://supabase.com/dashboard",
    envKeys: ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"],
    checkable: false,
  },
  {
    id: "tmap",
    name: "TMAP (SK open API)",
    role: "배송지 이동 시간표(승용차) + 노선 방문 순서·경로·도착 예정(화물차)",
    scope: "배차",
    billing: "후불 종량제",
    price: "경로 매트릭스 33원/건 · 경유지 순서 최적화(화물차) 44원/건 · 다중 경유지 22원/건",
    stage: "사용 중",
    payUrl: "https://openapi.sk.com/",
    envKeys: ["TMAP_APP_KEY"],
    checkable: false,
    note: "받은 경로는 24시간 넘게 쓰면 안 됨. 키는 하나만",
  },
  {
    id: "kakao-local",
    name: "카카오 주소·키워드 검색",
    role: "엑셀 주소를 지도 위치로, 틀린 주소는 업체 이름으로 찾음",
    scope: "배차",
    billing: "무료 한도",
    price: "하루 10만 건 무료, 넘으면 0.5~2원/건 (비즈월렛)",
    stage: "사용 중",
    prepaid: true,
    payUrl: "https://developers.kakao.com/console/app",
    envKeys: ["KAKAO_REST_KEY"],
    checkable: true,
    note: "검색 결과는 서버에 저장하면 안 됨",
  },
  {
    id: "kakao-map",
    name: "카카오 지도",
    role: "배차 결과를 노선별 색깔로 지도에 그림",
    scope: "배차",
    billing: "무료 한도",
    price: "하루 30만 건 무료, 넘으면 0.1원/건 (비즈월렛)",
    stage: "사용 중",
    prepaid: true,
    payUrl: "https://developers.kakao.com/console/app",
    envKeys: ["NEXT_PUBLIC_KAKAO_MAP_KEY"],
    checkable: false,
  },
  {
    id: "kakao-mobility",
    name: "카카오모빌리티 길찾기",
    role: "지금 쓰는 이동 시간·노선 경로 (승용차 기준)",
    scope: "배차",
    billing: "무료 한도",
    price: "하루 1천~1만 건 무료, 넘으면 8~20원/건",
    stage: "교체 예정",
    payUrl: "https://developers.kakaomobility.com/price/",
    envKeys: ["KAKAO_REST_KEY"],
    checkable: true,
    note: "회사 용도면 무료 한도 안이라도 제휴 계약 필요 → TMAP 으로 교체",
  },
  {
    id: "juso",
    name: "행정안전부 도로명주소",
    role: "주소 검색 팝업, DB에 저장할 공식 위치",
    scope: "배차",
    billing: "무료",
    price: "무료 (운영용 승인키 필요)",
    stage: "사용 중",
    payUrl: "https://business.juso.go.kr/",
    envKeys: ["JUSO_POPUP_KEY"],
    checkable: false,
  },
  {
    id: "fuel",
    name: "오피넷 유가 (한국석유공사)",
    role: "오늘 경유 전국 평균가 → 노선별 예상 연료비",
    scope: "배차",
    billing: "무료",
    price: "무료 (일반 API 하루 300회)",
    stage: "도입 예정",
    payUrl: "https://www.opinet.co.kr/user/custapi/custApiInfo.do",
    envKeys: ["OPINET_API_KEY"],
    checkable: true,
    note: "회사 업무(영리) 이용은 석유공사에 확인 중 (price@knoc.co.kr). 키가 없으면 샘플 값 또는 직접 입력",
  },
];

export const SERVICE_BY_ID = Object.fromEntries(SERVICES.map((s) => [s.id, s])) as Record<ServiceId, Service>;

/** 서버 자동 점검 결과 */
export type HealthStatus = "ok" | "no-key" | "pay" | "charge" | "auth" | "error" | "skip";

export type HealthResult = {
  id: ServiceId;
  status: HealthStatus;
  /** 사람이 읽는 설명 (키 값은 넣지 않는다) */
  detail: string;
};

export type HealthSnapshot = { at: string; results: HealthResult[] };

/** 담당자가 적는 값 */
export type BillingSetting = {
  /** 결제 카드 만료 (YYYY-MM) */
  cardExpires?: string;
  /** 충전해 둔 잔액 (원, 비즈월렛 등) */
  balance?: number;
  /** 이 금액보다 적으면 "충전 권장" */
  lowBalance?: number;
};

export type Maintainer = { name: string; org: string; phone: string; email: string; contractUntil: string; note: string };

export const EMPTY_MAINTAINER: Maintainer = { name: "", org: "", phone: "", email: "", contractUntil: "", note: "" };

export type AlertLevel = "red" | "amber";

export type OpsAlert = { level: AlertLevel; serviceId?: ServiceId; title: string; detail: string; action?: { label: string; url: string } };

const monthEnd = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const daysBetween = (from: string, to: string) => Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000);

/**
 * 경고 목록. 빨강 = 지금 막히거나 곧 막힘 (충전·결제 필요), 노랑 = 미리 챙길 것.
 * today: YYYY-MM-DD (서울)
 */
export function opsAlerts(input: {
  today: string;
  health: HealthSnapshot | null;
  settings: Partial<Record<ServiceId, BillingSetting>>;
  maintainer: Maintainer;
}): OpsAlert[] {
  const { today, health, settings, maintainer } = input;
  const out: OpsAlert[] = [];
  const pay = (s: Service, charge = false) => ({ label: charge || s.billing === "선불 충전" ? "충전하러 가기" : "결제 화면", url: s.payUrl });

  for (const r of health?.results ?? []) {
    const s = SERVICE_BY_ID[r.id];
    if (!s) continue;
    if (r.status === "charge") out.push({ level: "red", serviceId: s.id, title: `${s.name} 충전 필요`, detail: r.detail, action: pay(s) });
    else if (r.status === "pay") out.push({ level: "red", serviceId: s.id, title: `${s.name} 결제·사용 한도 확인 필요`, detail: r.detail, action: pay(s) });
    else if (r.status === "auth") out.push({ level: "amber", serviceId: s.id, title: `${s.name} 키 확인 필요`, detail: r.detail, action: pay(s) });
    else if (r.status === "no-key" && s.stage === "사용 중") out.push({ level: "amber", serviceId: s.id, title: `${s.name} 키 없음`, detail: r.detail });
    else if (r.status === "error") out.push({ level: "amber", serviceId: s.id, title: `${s.name} 점검 실패`, detail: r.detail });
  }

  for (const s of SERVICES) {
    const st = settings[s.id];
    if (!st) continue;
    // 충전해 둔 잔액 (담당자가 적은 값)
    if ((s.billing === "선불 충전" || s.prepaid) && typeof st.balance === "number") {
      const low = st.lowBalance ?? 0;
      if (st.balance <= 0) out.push({ level: "red", serviceId: s.id, title: `${s.name} 충전 필요`, detail: "적어 둔 잔액이 0원입니다", action: pay(s, true) });
      else if (st.balance < low) out.push({ level: "red", serviceId: s.id, title: `${s.name} 충전 권장`, detail: `적어 둔 잔액 ${st.balance.toLocaleString()}원 (기준 ${low.toLocaleString()}원 미만)`, action: pay(s, true) });
    }
    // 결제 카드 만료
    if (st.cardExpires && /^\d{4}-\d{2}$/.test(st.cardExpires)) {
      const left = daysBetween(today, monthEnd(st.cardExpires));
      if (left < 0) out.push({ level: "red", serviceId: s.id, title: `${s.name} 결제 카드 만료`, detail: `${st.cardExpires} 에 만료됨 → 결제가 끊기면 서비스가 멈춥니다`, action: pay(s) });
      else if (left <= 30) out.push({ level: "amber", serviceId: s.id, title: `${s.name} 결제 카드 곧 만료`, detail: `${st.cardExpires} 만료 (${left}일 남음)`, action: pay(s) });
    }
  }

  // 유지보수 담당
  if (!maintainer.name.trim() || !(maintainer.phone.trim() || maintainer.email.trim())) {
    out.push({ level: "amber", title: "유지보수 담당 미지정", detail: "오류가 나면 연락할 사람(이름·연락처)을 정해 두세요" });
  } else if (maintainer.contractUntil) {
    const left = daysBetween(today, maintainer.contractUntil);
    if (left < 0) out.push({ level: "red", title: "유지보수 계약 만료", detail: `${maintainer.contractUntil} 에 끝남 → 오류가 나도 고칠 사람이 없습니다` });
    else if (left <= 30) out.push({ level: "amber", title: "유지보수 계약 곧 만료", detail: `${maintainer.contractUntil} 까지 (${left}일 남음)` });
  }

  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "red" ? -1 : 1));
}

/** HTTP 상태로 점검 결과 나누기 (카카오 등) */
export function statusFromHttp(code: number): HealthStatus {
  if (code >= 200 && code < 300) return "ok";
  if (code === 402) return "charge";
  if (code === 429) return "pay";
  if (code === 401 || code === 403) return "auth";
  return "error";
}
