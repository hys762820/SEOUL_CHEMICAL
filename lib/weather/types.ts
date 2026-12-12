// 서버가 화면에 넘기는 기상 알림 자료의 모양. 서버·화면이 함께 쓴다(비밀 값 없음).
import type { ForecastDay } from "@/lib/adapters/kma/types";
import type { Cell, SnowWarn } from "./engine";
import type { Recipient, RecipientKind, RecipientType, RegionStatus } from "./sample-recipients";
import type { Settings } from "./settings";

export type { Recipient, RecipientKind, RecipientType, RegionStatus };
export const CH = { fax: "팩스", sms: "문자", talk: "알림톡", mail: "메일" } as const;
export type Channel = keyof typeof CH;
export const KIND_NAME: Record<RecipientKind, string> = { apt: "아파트", gov: "관공서", etc: "기타" };
/** 발송 묶음 유형 순서 (아파트 → 관공서 → 기타) */
export const KINDS: readonly RecipientKind[] = ["apt", "gov", "etc"];
/** 수신처 분류 이름 */
export const TYPE_LABEL: Record<RecipientType, string> = { apt: "아파트", gov: "관공서·공공기관", etc: "기타" };
export type StageId = 1 | 2 | 3 | 4;

export type Forecast = {
  /** 'sample' 이면 화면에 '샘플 데이터 · 기상청 연결 안 됨'을 띄운다 */
  source: "sample" | "kma";
  /** 단기예보 발표 시각 YYYYMMDDHHMM */
  issuedAt: string;
  issuedLabel: string;
  day0: string;
  days: ForecastDay[];
  /** 격자 'nx,ny' → 반나절 14칸 */
  grids: Record<string, Cell[]>;
  /** 중기 육상예보 구역 → 반나절 14칸 (단기예보가 없는 날만) */
  mid: Record<string, Cell[]>;
  midTmFc: string | null;
  warnings: SnowWarn[];
  wrnCheckedAt: string | null;
  /** 기상청 호출이 마지막으로 성공한 시각(ISO) */
  lastSuccessAt: string | null;
  error: string | null;
};

export type AlertRow = {
  id: number;
  source: "fcst" | "wrn";
  regionKey: string;
  level: string;
  issuedAt: string;
  firstSeenAt: string;
  ackedBy: string | null;
  ackedAt: string | null;
};

export type JobStatus = "scheduled" | "sent" | "canceled" | "failed" | "skipped"; // skipped: 승인 창 '이 채널은 안 보냄' (2026-12-12)
export type JobRow = {
  id: number;
  regionKey: string;
  kind: RecipientKind;
  stage: StageId;
  issuedAt: string;
  sigungu: string[];
  excludedIds: string[];
  channels: Channel[];
  targetCount: number;
  optoutCount: number;
  periodText: string | null;
  scheduledAt: string | null;
  status: JobStatus;
  approvedBy: string;
  approvedAt: string;
  alertId: number | null;
  alertFirstSeenAt: string | null;
  retryOf: number | null;
  isSample: boolean;
  editedAt: string | null;
  ok: number;
  fail: number;
};

export type FilterRow = {
  regionKey: string;
  kind: RecipientKind;
  issuedAt: string;
  sigunguOn: string[];
  sigunguOff: string[];
  unitOff: string[];
};

export type WeatherData = {
  /** 서버가 그린 시각(ISO). 화면의 '지금' 기준 */
  now: string;
  user: string;
  /** 저장소(Supabase) 연결 여부. false면 읽기 전용 */
  db: boolean;
  dbError: string | null;
  /** 실제 발송이 켜져 있는지(REAL_SEND_ENABLED). false면 '모의 발송' */
  realSend: boolean;
  /** 기상청 키가 있는지 */
  kmaConfigured: boolean;
  forecast: Forecast;
  recipients: Recipient[];
  /** 수신처가 실제 가져온 자료인지 가명 샘플인지 ('샘플 모드'이거나 가져온 자료가 없으면 sample) */
  recipientSource: "real" | "sample";
  /** 수신처 표의 마지막 수정 시각 — 다른 직원이 번호·분류·지역을 바꾸면 달라진다 */
  recipientsAt: string | null;
  settings: Settings;
  alerts: AlertRow[];
  jobs: JobRow[];
  filters: FilterRow[];
};

/** 화면이 20초마다 받아 가는 바뀐 부분 */
export type WeatherState = { issuedAt: string; wrnCheckedAt: string | null; alerts: AlertRow[]; jobs: JobRow[]; filters: FilterRow[]; recipientsAt: string | null };
