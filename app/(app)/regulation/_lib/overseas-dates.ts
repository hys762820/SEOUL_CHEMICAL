// 해외 문서의 날짜가 무슨 날인지, 법적 효력이 있는 문서인지(2026-12-12, 정확성 1단계). DB·요청 없음.
// 표의 published_on 칸은 출처마다 뜻이 다르다(공포일·관보 게재일·게시일·마지막 수정일·찾은 날). 예전에는 거의 모두 "공포"로 보였다.
// 저장된 값은 그대로 두고, 출처·문서 종류·date_basis 로 이름만 바르게 붙인다. 뜻을 모르면 "날짜 유형 미확인"이라고 한다.
// 근거는 각 출처 어댑터가 읽는 칸이다(_adapters/overseas/<출처>/real.ts, _lib/<출처>.ts).

import { docKindInfo } from "./overseas-doc-kinds";
import { gazetteDateOf } from "../_adapters/overseas/in-dcpc/real";
import { isKotraSource } from "../_adapters/overseas/kotra/types";

/** 법령 = 법적 효력이 있는 문서 / 초안·의견수렴 = 아직 효력 없음 / 참고 자료 = 안내·동향·조사 진행 / 효력 확인 필요 = 공고 등 문서만으로 모름 */
export type DocNature = "법령" | "초안·의견수렴" | "참고 자료" | "효력 확인 필요";

export const NATURE_NOTE: Record<DocNature, string> = {
  법령: "법적 효력이 있는 문서입니다(시행일은 따로 확인).",
  "초안·의견수렴": "아직 확정되지 않은 문서입니다. 법적 효력이 없습니다.",
  "참고 자료": "정부 안내문·동향·조사 진행 상황 같은 참고 자료입니다. 이 문서 자체가 규제는 아닙니다.",
  "효력 확인 필요": "공고·고시처럼 문서 종류만으로는 법적 효력을 알 수 없습니다. 원문을 확인해 주세요.",
};

export type OverseasDateInfo = {
  /** 목록·칸에 붙는 짧은 이름 */
  short: string;
  /** (i) 제목 */
  name: string;
  note: string;
  nature: DocNature;
};

export const UNKNOWN_DATE = "날짜 유형 미확인";
/** 우리가 변경을 찾은 날. 새로 저장하는 줄은 date_basis 에 이 글자를 적는다 */
export const FOUND_DATE = "확인일";

type Input = { source: string; docType: string; title: string; dateBasis?: string | null };

const d = (short: string, name: string, note: string): Omit<OverseasDateInfo, "nature"> => ({ short, name, note });
const FOUND = d("확인", FOUND_DATE, "원문에 날짜가 없어, 우리가 바뀐 것을 찾은 날입니다.");
const UNKNOWN = d("날짜", UNKNOWN_DATE, "원문의 어떤 날짜인지 저장돼 있지 않습니다. 원문에서 확인해 주세요.");
const GAZETTE = d("게재", "관보 게재일", "관보에 실린 날입니다.");
const POSTED = d("게시", "게시일", "공식 누리집에 올라온 날입니다. 공포일이 아닙니다.");

/** 출처가 직접 적어 둔 날짜 종류(date_basis)가 있으면 그것이 먼저 */
function fromBasis(basis: string | null | undefined): Omit<OverseasDateInfo, "nature"> | null {
  switch (basis) {
    case FOUND_DATE:
      return FOUND;
    case "관보 게재일":
      return GAZETTE;
    case "문서일":
      return d("문서일", "문서일", "문서에 적힌 날입니다(관보 게재일 정보가 없음).");
    case "게시일":
      return POSTED;
    case "화면 수정일":
      return d("수정", "화면 수정일", "공식 누리집 화면에 적힌 마지막 수정일입니다.");
    case "조사 시작일":
      return d("시작", "조사 시작일", "조사가 시작된 날입니다.");
    case "조치 시작일":
      return d("시작", "조치 시작일", "수입 조치가 시작된 날입니다.");
    case "조치 종료일":
      return d("종료", "조치 종료일", "수입 조치가 끝난 날입니다.");
    case "공고일":
      return d("공고", "공고일", "기관이 공고한 날입니다.");
    case "발표일":
      return d("발표", "발표일", "기관이 발표한 날입니다.");
    default:
      return null;
  }
}

function bySource({ source, title }: Input, kind: string): Omit<OverseasDateInfo, "nature"> {
  if (isKotraSource(source)) return d("공개", "공개일", "KOTRA가 글을 공개한 날입니다.");
  switch (source) {
    case "jp-egov":
      return d("공포", "공포일", "가장 최근 개정이 공포된 날입니다(처음 만들어진 날이 아닙니다).");
    case "us-fr":
    case "in-egazette":
    case "at-ris":
      return GAZETTE;
    case "in-bis":
      return d("게재", "관보 게재일", "인도 표준국 표에 적힌 관보(S.O.) 날짜입니다. 시행 예정 줄은 같은 IS 번호의 품질관리명령 날짜입니다.");
    case "in-dcpc":
      return gazetteDateOf(title) != null
        ? d("게재", "관보 게재일", "제목에 적힌 인도 관보 게재일입니다.")
        : d("게시", "게시일", "인도 화학부 누리집에 올라온 날입니다. 공포일이 아닙니다.");
    case "uk-govuk":
      return d("수정", "최종 수정일", "영국 정부가 이 문서를 마지막으로 고친 날입니다. 처음 게시한 날이나 공포일이 아닙니다.");
    case "uk-leg":
      return d("게시", "게시일", "영국 법령 사이트(legislation.gov.uk)에 올라온 날입니다.");
    case "au-frl":
      return d("제정", "제정일", "권한 있는 사람이 이 하위 법령을 만든(서명한) 날입니다.");
    case "ca-justice":
      return d("개정", "개정일", "캐나다 법령의 마지막 개정일입니다(법무부 법령 사이트 기준).");
    case "tw-moj":
      return d("개정", "개정일", "대만 법령 화면의 修正日期입니다(민국 연도를 서기로 바꿈).");
    case "vn-vanban":
    case "vn-congbao":
      return d("발행", "발행일", "베트남 문서에 적힌 발행일(ngày ban hành)입니다.");
    case "vn-chinhphu-draft":
      return d("게시", "게시일", "포털 상세 화면에 적힌 게시일입니다. 확정 법령의 공포일이 아닙니다. 의견수렴 기간은 따로 보입니다.");
    case "cn-gov":
    case "cn-mem":
      return POSTED;
    case "se-riksdag":
      return d("공포", "공포일", "스웨덴 의회 자료는 개정 공포일을 주지 않아 비워 둡니다.");
    case "us-itc":
      // 새 조사는 시작일일 수 있어 모름. 상태·일정 변경은 우리가 찾은 날
      return /변경/.test(kind) ? d("확인", "변경 확인일", "미국 무역위원회 자료에서 일정·상태가 바뀐 것을 찾은 날입니다. 바뀐 날짜 자체는 자료에 없습니다.") : UNKNOWN;
    case "eu-food-additives":
      return FOUND;
    case "jp-customs":
      if (/회답/.test(kind)) return d("회답", "회답일", "세관이 사전교시에 회답한 날입니다.");
      return /공지|품목 분류 개정/.test(kind) ? POSTED : FOUND;
    case "jp-nite":
      return d("갱신", "갱신일", "NITE-CHRIP 업데이트 이력에 적힌 날입니다.");
    case "tw-trade":
      return d("공고", "공고일", "대만 국제무역서가 공고한 날입니다.");
    case "tw-cha":
      return /목록 변경/.test(kind) ? FOUND : d("공고", "공고·발표일", "대만 화학물질관리서 공고 또는 발표 날짜입니다.");
    default:
      // jp-maff·jp-mhlw·uk-hse·vn-vbpl·tw-customs·eu-a2m 등: 원문 날짜이거나 찾은 날인데 예전 줄에는 어느 쪽인지 적혀 있지 않다
      return UNKNOWN;
  }
}

const VN_REFERENCE = /^(공지|공문|지침|통합 문서|긴급 지시)$/;

function natureOf({ source }: Input, kind: string): DocNature {
  if (isKotraSource(source)) return "참고 자료";
  if (/초안|의견수렴(\(마감\))?$|의견 모집|규칙안|개정안|의견 수렴/.test(kind)) return "초안·의견수렴";
  switch (source) {
    case "jp-egov":
    case "eu-cellar":
    case "uk-leg":
    case "au-frl":
    case "ca-justice":
    case "tw-moj":
    case "se-riksdag":
    case "in-bis":
    case "vn-vanban":
      return "법령";
    case "at-ris":
    case "us-fr":
    case "in-dcpc":
      return /공고/.test(kind) ? "효력 확인 필요" : "법령";
    case "in-egazette":
      return "효력 확인 필요";
    case "vn-congbao":
      return VN_REFERENCE.test(kind) ? "참고 자료" : "법령";
    case "uk-govuk":
      return kind === "규정" ? "효력 확인 필요" : "참고 자료";
    case "us-itc":
      return "참고 자료";
    case "jp-customs":
      return /회답/.test(kind) ? "참고 자료" : "효력 확인 필요";
    case "jp-mhlw":
      return /지침/.test(kind) ? "참고 자료" : "효력 확인 필요";
    default:
      return "효력 확인 필요";
  }
}

export function overseasDateInfo(r: Input): OverseasDateInfo {
  const kind = docKindInfo(r.source, r.docType, r.title).ko ?? "";
  return { ...(fromBasis(r.dateBasis) ?? bySource(r, kind)), nature: natureOf(r, kind) };
}
