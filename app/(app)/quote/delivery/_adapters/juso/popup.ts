// 도로명주소 팝업 API(business.juso.go.kr)에서 돌려받는 주소.
// 팝업이 돌려주는 값 중 배차에 쓰는 것만 골랐다. 나머지는 raw 에 그대로 둔다.
// admCd, rnMgtSn, udrtYn, buldMnnm, buldSlno 는 나중에 좌표제공 API 로 좌표를 받을 때 그대로 넣는 값이다.

export type JusoAddress = {
  /** 도로명주소 전체 (상세주소 포함) */
  roadFullAddr: string;
  /** 도로명주소 (상세주소 제외) */
  roadAddr: string;
  /** 사용자가 입력한 상세주소 (동·호 등) */
  addrDetail: string;
  jibunAddr: string;
  zipNo: string;
  /** 시·도 */
  siNm: string;
  /** 시·군·구 */
  sggNm: string;
  /** 읍·면·동 */
  emdNm: string;
  /** 좌표제공 API 입력값 */
  admCd: string;
  rnMgtSn: string;
  udrtYn: string;
  buldMnnm: string;
  buldSlno: string;
  /** 팝업이 보낸 값 전체 */
  raw: Record<string, string>;
};

/** 팝업 창이 부모 창으로 보내는 메시지의 type */
export const JUSO_MESSAGE_TYPE = "seoul-chemical:juso-address";

/** 팝업을 여는 주소 (이 앱 안의 경로) */
export const JUSO_POPUP_PATH = "/quote/delivery/juso-popup";

export function toJusoAddress(raw: Record<string, string>): JusoAddress {
  const v = (k: string) => (raw[k] ?? "").trim();
  return {
    roadFullAddr: v("roadFullAddr"),
    roadAddr: v("roadAddrPart1") || v("roadFullAddr"),
    addrDetail: v("addrDetail"),
    jibunAddr: v("jibunAddr"),
    zipNo: v("zipNo"),
    siNm: v("siNm"),
    sggNm: v("sggNm"),
    emdNm: v("emdNm"),
    admCd: v("admCd"),
    rnMgtSn: v("rnMgtSn"),
    udrtYn: v("udrtYn"),
    buldMnnm: v("buldMnnm"),
    buldSlno: v("buldSlno"),
    raw,
  };
}
