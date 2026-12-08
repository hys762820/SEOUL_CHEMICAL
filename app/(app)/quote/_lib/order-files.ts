// 발주서 파일과 배차 연동 값의 공통 정의. 서버와 화면이 함께 쓴다(비밀 값 없음).

/** 거래처가 보낸 발주서 파일 한 개 */
export type OrderFile = {
  id: number;
  file_name: string;
  content_type: string | null;
  size_bytes: number | null;
  uploaded_by: string | null;
  created_at: string;
};

/** 배차 탭에서 정해 이력관리에 보여 주는 값. 견적서에는 쓰지 않는다. */
export type DeliveryInfo = {
  /** 납품요청일(배차의 배송일, quote_delivery_dates) */
  deliveryDate: string | null;
  /** 배송 희망 시간(배차의 약속 시간대, quote_delivery_windows). 분 단위 */
  timeFromMin: number | null;
  timeToMin: number | null;
  /** 배송지 담당자(quote_delivery_contacts) */
  siteContact: string | null;
};

/** 배차에 보낸 변경 알림 중 가장 최근 것(quote_delivery_changes). 발주 확정 건만 생긴다. */
export type DeliveryAlert = {
  kind: "ordered" | "unordered" | "updated" | "deleted";
  updated_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
};

export const EMPTY_DELIVERY: DeliveryInfo = { deliveryDate: null, timeFromMin: null, timeToMin: null, siteContact: null };

/** 올릴 수 있는 파일: PDF, JPG, PNG. 10MB 까지(Storage 보관함 설정과 같다) */
export const ORDER_FILE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};
export const ORDER_FILE_MAX = 10 * 1024 * 1024;

/** 확장자로 형식을 짐작한다(Windows 에서 형식이 비어 오는 경우) */
export function orderFileType(name: string, type: string): string | null {
  if (ORDER_FILE_TYPES[type]) return type;
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (ext === "pdf") return "application/pdf";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  return null;
}

/** 분 → "10:00" */
const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** 배송 희망 시간을 읽는 글로. 예: "10:00~12:00", "14:00부터", "12:00까지" */
export function timeWindowText(info: DeliveryInfo): string {
  const { timeFromMin: from, timeToMin: to } = info;
  if (from !== null && to !== null) return `${clock(from)}~${clock(to)}`;
  if (from !== null) return `${clock(from)}부터`;
  if (to !== null) return `${clock(to)}까지`;
  return "";
}

/** 1234567 → "1.2MB" */
export function fileSizeText(bytes: number | null): string {
  if (bytes === null) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
