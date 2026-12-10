// 배차에서 쓰는 자료 모양.
// 무게는 모두 kg, 시간은 분, 거리는 m 로 다룬다.

import type { TimeWindow, WindowSource } from "./time-window";

export type LatLng = { lat: number; lng: number };

/** 접수내역 엑셀(또는 이력관리) 한 줄에서 배차에 필요한 칸만 뽑은 것. 배송지 담당자·휴대폰·사무실번호 말고 팩스·이메일·단가는 읽지 않는다. */
export type OrderRow = {
  /** 엑셀 행 번호 (확인용) */
  row: number;
  quoteNo: string;
  /** YYYY-MM-DD. 못 읽으면 빈 문자열 */
  receivedAt: string;
  /** 발주일 YYYY-MM-DD. 엑셀에 '발주일' 칸이 없으면 빈 문자열 (긴급 판단은 접수일로 대신) */
  orderedAt: string;
  /** 확정된 배송일 YYYY-MM-DD (엑셀 '납품요청일'·'배송일' 등 칸). 없으면 빈 문자열 */
  deliveryDate: string;
  /** 약속 시간 칸 원문 (엑셀 '배송시간'·'도착시간' 등). 없으면 빈 문자열 */
  timeText: string;
  item: string;
  /** 규격 칸 원문 (예: 20, 25, 톤백, 17리터) */
  unitRaw: string;
  /** 규격이 숫자면 kg, 아니면 null */
  unitKg: number | null;
  bags: number | null;
  apartment: string;
  /** 주소(도-시-구) 칸 */
  regionText: string;
  /** 상세주소 칸 */
  address: string;
  /** 수작업 / 지게차 / 택배 */
  unloadMethod: string;
  /** 지상 1곳 / 지하 등 */
  unloadPlace: string;
  /** 특이사항 */
  specialNote: string;
  /** 비고 */
  remark: string;
  /** 발주 칸이 체크돼 있으면 true (발주 칸이 없으면 발주일이 있으면 true) */
  ordered: boolean;
  /** 배송지 담당자 · 휴대폰 · 사무실번호 (없으면 비어 있음) */
  contactName?: string;
  contactMobile?: string;
  contactOffice?: string;
  /** 이력관리와 합쳐 볼 때 엑셀에서 더한 줄 (`merge-sheets.ts`) */
  fromExcel?: boolean;
  /** 확정 운행에 든 곳인데 지금 보기에 없어 다른 쪽에서 가져온 줄 (`lock-rows.ts`): excel = 엑셀에서 가져옴, history = 이력관리에서 가져옴 */
  borrowed?: "excel" | "history";
};

export type IssueCode =
  | "no-address" // 상세주소 없음
  | "unknown-weight" // 규격이 kg 숫자가 아님 (톤백, 17리터 등) 또는 수량 없음
  | "parcel" // 하차 방식이 택배
  | "geocode-failed"; // 주소로 좌표를 못 찾음

export const ISSUE_LABEL: Record<IssueCode, string> = {
  "no-address": "주소 없음",
  "unknown-weight": "무게 확인",
  parcel: "택배",
  "geocode-failed": "좌표 못 찾음",
};

/** 주소 확인 필요 표의 줄마다: 할 일(짧게)과 마우스를 올리면 보이는 설명 */
export const ISSUE_ACTION: Record<IssueCode, string> = {
  "no-address": "주소 넣기",
  "unknown-weight": "무게 넣기",
  parcel: "택배 · 하차 바꾸거나 ✕",
  "geocode-failed": "주소 고쳐서 검색",
};
export const ISSUE_HELP: Record<IssueCode, string> = {
  "no-address": "주소가 비어 있어요. 주소를 넣고 [검색]으로 확인한 뒤 [반영]을 누르세요.",
  "unknown-weight": "규격이 kg 숫자가 아니라 무게를 몰라요 (톤백·리터 등). 무게(kg)를 넣고 [반영]을 누르세요.",
  parcel: "하차 방식이 택배라 배차에서 뺐어요. 트럭으로 갈 거면 하차를 바꾸고 [반영], 아니면 [✕]로 빼세요.",
  "geocode-failed": "지도에서 이 주소의 위치를 못 찾았어요. 번지보다 도로명 주소가 잘 찾아져요. [검색]으로 고른 뒤 [반영]을 누르세요.",
};

/** 배송지 하나. 같은 아파트의 여러 견적을 합친 것. */
export type Stop = {
  id: string;
  apartment: string;
  address: string;
  regionText: string;
  orders: OrderRow[];
  weightKg: number;
  unloadMethod: string;
  unloadPlace: string;
  /** 특이사항 + 비고 (중복 제거) */
  notes: string[];
  /** 하차 시간(분). 기본 30, 10분 단위 */
  unloadMin: number;
  /** 엑셀에 적힌 확정 배송일 (있으면 올릴 때 그 날짜 배차 목록에 바로 넣는다) */
  sheetDate?: string;
  /** 엑셀 시간 칸이나 메모에서 읽은 약속 시간대 */
  sheetWindow: TimeWindow | null;
  sheetWindowSource: "sheet" | "note" | null;
  /** 실제로 쓰는 약속 시간대 (담당자가 직접 정했으면 그 값). null 이면 시간 무관 */
  timeWindow: TimeWindow | null;
  windowSource: WindowSource | null;
  /** 엑셀·이력관리의 배송지 담당자 */
  sheetContactName: string;
  /** 실제로 쓰는 배송지 담당자 (배차에서 직접 적었으면 그 값) */
  contactName: string;
  contactSource: "sheet" | "manual" | null;
  /** 배송지 휴대폰 · 사무실번호 (엑셀·이력관리 값) */
  contactMobile: string;
  contactOffice: string;
  coord: LatLng | null;
  regionId: string | null;
  /** 사용자가 권역을 직접 고쳤으면 true (좌표로 다시 정하지 않음) */
  regionFixed: boolean;
  /** 사용자가 무게를 직접 고쳤으면 true */
  weightFixed: boolean;
  /** 좌표 변환이 끝났는지 */
  geocoded: boolean;
  issues: IssueCode[];
  /** 관공서 (담당자가 [🏛 관공서]로 표시. 자동으로 고르지 않음): 혼자 가는 운행, 큰 차(5톤 넘는 차)만 */
  gov?: boolean;
};

/** 차 톤수 표시 (예: "5톤", "4.7톤") */
export type VehicleType = string;

export type Leg = {
  distanceM: number;
  durationMin: number;
};

export type PlannedVehicle = {
  id: string;
  /** 대표 권역 (가장 많이 싣는 곳). 저장·호환용. 묶는 기준이 아니고, 화면에는 들어간 지역을 다 적는다 */
  regionId: string;
  /** 근교 거리로 이어진 덩어리 (planVehicles). 톤수 한도를 덩어리마다 고를 때 쓴다 */
  groupId?: string;
  /** 독차: 혼자 가는 노선 (지하 / 메모에 독차 / 관공서). 다른 곳을 넣지 못한다. 관공서는 큰 차(5톤 넘는 차)만 */
  solo?: "지하" | "독차" | "관공서";
  /** 실은 양 기준 필요한 차 (4.5톤 넘게 실으면 5톤) */
  type: VehicleType;
  /** 배정된 기사 id */
  truckId?: string;
  /** 배정된 기사 이름 */
  driverName?: string;
  /** 배정된 차 톤수(kg) */
  capacityKg?: number;
  /** 그 차의 몇 번째 노선인지 (1노선, 2노선 …) */
  tripNo?: number;
  loadKg: number;
  /** 방문 순서대로. 5톤을 넘는 아파트는 나뉜 조각(pieceKg)으로 들어온다. */
  stops: { stopId: string; pieceKg: number }[];
};

export type RoutedVehicle = PlannedVehicle & {
  /** 창고 → 1 → 2 … → 마지막 → 창고. 길이는 stops.length + 1 */
  legs: Leg[];
  /** 지도에 그릴 선 [lng, lat] */
  path: [number, number][];
  /** tmap: 화물차 경로(TMAP), car: 승용차 길 (TMAP 화물차 한도가 다 떨어짐), estimate: 직선 거리로 추정 (TMAP 키가 없거나 실패) */
  source: "tmap" | "car" | "estimate";
  error?: string;
  /** TMAP 하루 사용량이 떨어져 다른 길찾기로 받음 */
  quota?: boolean;
  /** 화물차 경로가 승용차 기준 예상보다 이만큼(%) 더 걸림 (30% 넘을 때만) */
  truckDetourPct?: number;
  /** 담당자가 확정한 노선 (다시 배차해도 그대로 둔다, `locks.ts`) */
  locked?: boolean;
  /** 담당자가 손으로 고친 노선 (순서 바꾸기·옮기기, `edit.ts`) */
  edited?: boolean;
  /** 출발지(싣는 창고). 운행 번호로 정해지고(배차 계획 1번째·2번째 출발지), 배차 결과에서 이 운행만 바꿀 수 있다 (`depots.ts` applyDepots) */
  depot?: { id: string; name: string; address: string };
  /** 이 운행 뒤 가는 곳: 다음 운행의 출발지, 마지막이면 복귀 장소 */
  end?: { id: string; name: string; address: string };
  /** 출발지에서 싣고 나서 더 들러 싣는 창고 (들르는 순서대로). 이 운행에 다른 창고 곳이 있을 때만 */
  pickups?: { id: string; name: string; address: string }[];
  /** 들르는 창고와 앞 곳에서 오는 운전 시간 (상차 시간 확인, depots.ts depotTimes) */
  depotVisits?: { id: string; driveMin: number }[];
  /** 배차 결과에서 담당자가 고른 이 운행의 출발지 (없으면 운행 번호대로) */
  depotPick?: string;
  /** 기준 출발지(1번째)로 받은 첫·마지막 구간 (출발지를 다시 기준으로 돌릴 때 쓴다). key = 첫 곳|마지막 곳 */
  depotBase?: { key: string; first: Leg; last: Leg };
};
