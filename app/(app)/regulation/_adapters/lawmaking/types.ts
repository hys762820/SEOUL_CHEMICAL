// 법제처 국민참여입법센터 정보공개 API(입법예고·행정예고) 어댑터의 인터페이스(2026-12-04, 27단계).

/** 입법예고(법률·대통령령·총리령·부령) / 행정예고(고시·훈령·예규 등) */
export type NoticeKind = "입법" | "행정";

/** 사이트 상태 값. 빈 값 = 보통. 입법예고에만 온다(행정예고는 늘 빈 값). */
export type NoticeStatus = "" | "수정" | "취소";

/** 목록 한 줄. 날짜는 YYYY-MM-DD(응답은 "2026. 12. 3." 모양). */
export type LawNotice = {
  kind: NoticeKind;
  seq: string; // ogLmPpSeq / ogAdmPpSeq
  mappingId: string; // mappingLbicId / mappingAdmRulSeq (상세 조회에 씀)
  announceType: string; // announceType (상세 조회에 씀)
  title: string; // 예고명. 앞의 "[진행]" 표시는 뺐다
  lawClass: string; // lsClsNm (법률·대통령령·총리령·부령 / 고시·훈령·예규 …)
  ministry: string; // asndOfiNm 소관부처
  noticeNo: string; // pntcNo 공고번호
  noticedOn: string | null; // pntcDt 공고일
  startsOn: string | null; // stYd 예고 시작일
  endsOn: string | null; // edYd 예고(의견 제출) 마감일
  modifiedOn: string | null; // modDt 수정일(입법예고만)
  status: NoticeStatus;
  open: boolean; // 진행 중 목록(diff=0 / closing=N)에서 왔는지
};

/** 상세. 예고 내용은 원문 글자 그대로(HTML 태그만 빼고 줄바꿈은 살림). 담당자 전화·팩스·메일은 읽지 않는다. */
export type NoticeDetail = {
  department: string | null; // asndDptNm 담당 부서(입법예고 상세에만 있음)
  contentText: string; // lmPpCts / admPpCts
  files: { name: string; url: string }[]; // 법령안·첨부 파일(www.lawmaking.go.kr/file/download/…, 키 없음)
};

export type NoticeListQuery = {
  open: boolean; // true = 진행 중, false = 종료
  /**
   * YYYY-MM-DD. 이 날 이후만(stYdFmt).
   * 입법예고(수정일 기준 목록)는 "수정일"로, 행정예고는 "예고 시작일"로 거른다(2026-12-04 응답으로 확인).
   */
  since?: string;
};

export interface LawmakingAdapter {
  readonly source: "sample" | "real";
  /** 입법예고 목록(수정일 기준 ogLmPpMod). 쪽마다 500줄, 끝까지 받는다. */
  listLegislative(q: NoticeListQuery): Promise<LawNotice[]>;
  /** 행정예고 목록(ptcpAdmPp). 쪽마다 500줄, 끝까지 받는다. */
  listAdministrative(q: NoticeListQuery): Promise<LawNotice[]>;
  getDetail(n: Pick<LawNotice, "kind" | "seq" | "mappingId" | "announceType">): Promise<NoticeDetail>;
  /** 지금까지 보낸 요청 수(dry-run 에서 하루 요청 수를 셀 때). */
  readonly calls: () => number;
}

/**
 * 받을 수 없는 까닭이 정해진 실패(다시 시도해도 같음).
 *   unapproved: 정보공개 신청이 아직 승인되지 않음(HTTP 401) / 키 없음(400)
 *   ip:         신청할 때 등록한 IP 가 아닌 곳에서 부름(HTTP 403). 운영 서버(Vercel)는 IP 가 고정되지 않아 이렇게 된다.
 */
export class LawmakingAccessError extends Error {
  readonly reason: "unapproved" | "ip";
  constructor(reason: "unapproved" | "ip", message: string) {
    super(message);
    this.reason = reason;
    this.name = "LawmakingAccessError";
  }
}
