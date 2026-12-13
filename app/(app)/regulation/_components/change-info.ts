// 변경 내역 한 줄의 표시 글자(2026-12-05 왼쪽 목록 + 오른쪽 상세). 서버(changes-tab.tsx 목록 줄)와 상세(change-item.tsx)가 같이 쓴다.
// "use client" 가 없는 파일이라 서버에서도 함수로 부를 수 있다. 우리가 요약하지 않는다: 저장된 값과 공식 자료의 글자만 고른다.

import { GAZETTE_BROAD_FIELD, isBroadChangeField } from "../_lib/chem-broad";
import { adLawKind } from "../_lib/antidumping-view";
import { GAZETTE_AD_FIELD, GAZETTE_SUPPLY_FIELD, isGazetteField } from "../_lib/gazette-view";
import { SUPPLY_NEW_FIELD, isSupplyField } from "../_lib/supply-view";
import { isImpfoodField, isMfdsField, mfdsSourceName } from "../_lib/mfds-view";
import { isFeedImportField } from "../_lib/feed-view";
import { isStrategicField } from "../_lib/strategic-view";
import { LAW_WATCH } from "../_lib/law-watch";
import { versionStatus } from "../_lib/law-groups";
import { HISTORY_PREFIX, LAW_EFFECTIVE_FIELD, LAW_ENDED_FIELD, SOURCE_INFO, lawWhatText, parseLawVersionText, regulationWhatText } from "../_lib/change-words";
import type { ChangeRow } from "../_lib/screen-data";
import { dotDate, prettyDates } from "./view";
import { hazmatTitle } from "../_lib/hazmat-view";
import { HS_CODE_FIELD } from "../_lib/hs-check";
import { designationShort, isDesignationField } from "../_lib/designation-view";

/** 법령 이름 → 어느 것(고시·시행령·시행규칙·규칙·법률). 감시 목록(law-watch.ts)·덤핑방지관세 규칙(28단계)과 같은 규칙 */
export function lawRole(name: string): string {
  const kind = LAW_WATCH.find((w) => w.name === name)?.kind ?? adLawKind(name);
  if (kind === "admrul") return "고시";
  if (name.endsWith(" 시행령")) return "시행령";
  if (name.endsWith(" 시행규칙")) return "시행규칙";
  return /부과에 관한 규칙$/.test(name) ? "규칙" : "법률";
}

export type ChangeInfo = {
  isLaw: boolean;
  isBill: boolean; // 국회 본회의 가결 줄(30단계)
  isGazette: boolean; // 관보 공고 줄(37단계)
  name: string; // 이름: 법령 이름 / 규제는 "세관장확인 수입요건", "MSDS · 유해성·위험성 분류"
  kind: string; // 구분: 법령 / 규제
  role: string; // 세부: 시행령·시행규칙·법률·고시 / 관보 / 국회 법률안 / 규제는 출처 이름
  what: string; // 무엇이 바뀌었나(예: "일부개정 공포", "신설")
  promulgatedOn: string | null;
  versionWord: string; // 공포 / 발령
  status: ReturnType<typeof versionStatus>["status"] | null; // 법령 시행 상태
  showStatus: boolean; // 시행 중이 아닐 때만 배지
  lawDates: { effectiveOn: string | null; promulgatedOn: string | null; word: string } | null; // 시행일·공포일 두 줄로 보일 법령 줄(국회 법률안·관보·식약처 글·규제 줄은 null → dateMain)
  dateMain: string; // 목록 날짜 칸 한 줄: 시행 YYYY.MM.DD / 의결 / 발행 / 적용
};

export function changeInfo(c: ChangeRow, today: string): ChangeInfo {
  const isLaw = c.source === "law";
  const isBill = isLaw && c.field === "국회 본회의 가결";
  const isGazette = isLaw && isGazetteField(c.field);
  // 식약처 공지·공고(77단계)·수입식품정보마루(78단계): 이름 = 글 제목(부적합은 제품명), 세부 = 출처 이름,
  // 무엇 = 저장한 한 줄(78단계는 제조국·제조회사·위반내역까지 보임), 날짜 = 게시·등록일
  const isMfds = isLaw && isMfdsField(c.field);
  // 사료검사기준 별표 5 비교 줄(80단계): 이름 "사료 수입신고 대상 추가/제외", 무엇 = 저장한 한 줄(품목·HS·고시 판)
  const isFeed = isLaw && isFeedImportField(c.field);
  // 전략물자 별표 비교 줄(82단계): 이름 "전략물자 해당 추가/해제/조건 변경(별표 3 ML8)", 무엇 = 통제번호·해당/조건부가 든 저장 줄
  const isStrat = isLaw && isStrategicField(c.field);
  // 매점매석·긴급수급조정 고시(84단계): 새 고시 = "새 고시: 이름", 별표 비교 = "매점매석 대상 추가/해제(이름)"
  const isSupply = isLaw && isSupplyField(c.field);
  const supplyNew = isSupply && c.field.replace(/^\[과거 이력\] /, "") === SUPPLY_NEW_FIELD;
  const version = parseLawVersionText(c.afterValue);
  const promulgatedOn = c.revisedOn ?? version?.promulgatedOn ?? null;
  const status = isLaw ? versionStatus(c.effectiveOn, c.effectiveDates, today).status : null;
  // 식품첨가물 기준(F, 60단계)은 field 가 "식품첨가물 기준 > 납 > 값" 이라 둘째 칸(시험 항목)을 이름으로
  const fieldParts = c.field.replace(HISTORY_PREFIX, "").split(" > ");
  const fieldHead = c.source === "F" ? (fieldParts[1] ?? fieldParts[0]) : fieldParts[0];
  // 위험물 지정·해제(49단계): 이름 "위험물 지정(국내)", 무엇 = 지금 값(예 "위험물: 제1류 산화성고체 질산염류")
  const hz = isLaw ? null : hazmatTitle(c.field, c.beforeValue, c.afterValue);
  // 유해화학물질 지정 고시(50단계 3): 이름 "유해화학물질 지정(인체등유해성물질)", 무엇 = "4. 인산 — 인체급성유해성 25% … · 제2026-16호, …"
  const desig = isLaw && isDesignationField(c.field);
  // HS 코드 변경(53단계): 이름 "HS 코드 변경(2841610000)", 무엇 = "나뉨 → … (HS부호 파일 …)"
  const hsc = c.field === HS_CODE_FIELD;
  // 화학 전반(58단계): 관보 화학 원료 공고 / 지정 고시 새 판 요약
  const gzBroad = c.field === GAZETTE_BROAD_FIELD;
  const dzBroad = isBroadChangeField(c.field) && !gzBroad;
  const name = supplyNew
    ? `새 고시: ${c.nameKo ?? ""}`
    : isSupply
    ? `매점매석 대상 ${c.changeType === "삭제" ? "해제" : "추가"}(${c.nameKo ?? ""})`
    : isStrat
    ? `전략물자 ${c.changeType === "삭제" ? "해제" : c.changeType === "값 변경" ? "조건 변경" : "해당 추가"}(${c.key})`
    : isFeed
    ? `사료 수입신고 대상 ${c.changeType === "삭제" ? "제외" : "추가"}(사료검사기준 별표 5)`
    : hsc
    ? `HS 코드 변경(${c.beforeValue ?? c.key})`
    : desig
    ? `유해화학물질 ${c.changeType === "삭제" ? "지정 해제" : c.changeType === "값 변경" ? "기준 변경" : "지정"}(${designationShort(c.nameKo)})`
    : hz
    ? hz
    : isLaw ? (c.nameKo ?? c.key) : c.source === "customs" ? `${fieldHead} 수입요건` : `${SOURCE_INFO[c.source].short} · ${fieldHead || "값"}`;
  const role = hsc ? "HS부호 파일" : isBill ? "국회 법률안" : isGazette ? "관보" : isMfds ? mfdsSourceName(c.field) : isFeed || isStrat || isSupply ? "고시" : desig || dzBroad ? "고시" : isLaw ? lawRole(c.nameKo ?? "") : SOURCE_INFO[c.source].short;
  const what = prettyDates(
    isFeed || isStrat || isSupply
      ? (c.changeType === "추가" ? (c.afterValue ?? "") : `${c.beforeValue ?? ""} → ${c.afterValue ?? ""}`)
      : hsc || dzBroad || isMfds
      ? (c.afterValue ?? "")
      : isGazette
      ? `${c.field === GAZETTE_AD_FIELD || gzBroad ? "무역위원회·덤핑 공고(관보)" : c.field === GAZETTE_SUPPLY_FIELD ? "매점매석·긴급수급조정 공고(관보)" : "정정 공고(관보)"} · ${c.afterValue ?? ""}`
      : desig
        ? (c.afterValue ?? c.beforeValue ?? "")
      : c.field === LAW_ENDED_FIELD
        ? "현행 목록에서 빠짐(폐지 또는 이름 변경, 원문 확인)"
      : c.field === LAW_EFFECTIVE_FIELD
        ? `시행일 바뀜(${parseLawVersionText(c.beforeValue)?.effectiveOn ?? "-"} → ${c.effectiveOn ?? "-"})`
      : isLaw && c.changeType === "삭제"
        ? "부과 종료(현행 목록에서 빠짐)"
        : isBill
          ? "국회 본회의 가결"
          : isLaw
            ? lawWhatText(c.afterValue, c.effectiveOn, today)
            : hz
              ? (c.afterValue ?? "")
              : regulationWhatText(c.field, c.changeType),
  );
  // 고시는 공포가 아니라 발령(지정 고시·사료·전략물자·매점매석·HS 고시 줄에는 판 글자가 없어 이름으로 정한다)
  const versionWord = version?.word ?? (role === "고시" ? "발령" : "공포");
  const dateMain = isBill
    ? `의결 ${dotDate(c.revisedOn)}`
    : isGazette
      ? `발행 ${dotDate(c.revisedOn)}`
      : isMfds
      ? `${isImpfoodField(c.field) ? "등록" : "게시"} ${dotDate(c.revisedOn)}`
      : isLaw
        ? c.effectiveOn ? `시행 ${dotDate(c.effectiveOn)}` : "시행일 미확인"
        : `적용 ${dotDate(c.revisedOn)}`;
  return {
    isLaw,
    isBill,
    isGazette,
    name,
    kind: isLaw ? "법령" : "규제",
    role,
    what,
    promulgatedOn,
    versionWord,
    status,
    showStatus: status != null && status.kind !== "inForce" && status.kind !== "unknown",
    lawDates: isLaw && !isBill && !isGazette && !isMfds ? { effectiveOn: c.effectiveOn, promulgatedOn, word: versionWord } : null,
    dateMain,
  };
}
