// 입법예고·행정예고(법제처 국민참여입법센터)를 감시 법령에 맞춰 regulation_law_notices 에 저장한다(2026-12-04, 27단계). 서버에서만 쓴다.
//
// 받기(하루 목록 4번 + 바뀐 것만 상세):
//   입법예고 진행 중(diff=0) + 종료 중 최근 30일 안에 수정된 것(diff=1, stYdFmt = 수정일로 거름)
//   행정예고 진행 중(closing=N) + 종료 중 최근 30일 안에 시작한 것(closing=Y, stYdFmt = 예고 시작일로 거름)
//   상세는 우리 법령에 걸린 예고 중 처음 본 것, 수정일이 바뀐 것, 아직 상세를 못 받은 것만.
// 맞추기(matchNoticeLaw):
//   입법예고: 예고명 앞에서 감시 법령 이름(law-watch.ts, 법률·시행령·시행규칙)을 가장 긴 것부터 찾고,
//     이름 바로 뒤가 "일부·전부·제정·폐지·개정·안" 같은 말일 때만 건다
//     (「관세법 제71조에 따른 할당관세의 적용에 관한 규정」이 "관세법"으로 걸리지 않게).
//   행정예고: 예고명 안에 감시 고시 이름(또는 검색어)이 있으면 건다.
//   둘 다 「」·따옴표·띄어쓰기·가운뎃점을 지우고 비교한다. 품목 이름만 들어 있는 예고는 넣지 않는다(2026-12-04 결정). 예외: 덤핑방지관세 예고는 품목 이름으로 맞춘다(28단계, planNotices extra).
// 상태: 사이트 status "수정"이면 같은 줄(kind + notice_seq)의 값을 고친다. "취소"면 줄을 남기고 status = '취소'(화면 "예고 취소", 기존 예고의 취소를 알림).
// 처음 본 날(first_seen_at) = 공고일 09:00(서울). 올해 이력을 넣어도 카드·최근 7일에 몰리지 않게.
// 우리가 요약하지 않는다: 예고명·기간·원문 링크, 예고 내용은 원문 글자 그대로(content_text).

import type { SupabaseClient } from "@supabase/supabase-js";
import { noticePageUrl } from "../_adapters/lawmaking";
import type { LawmakingAdapter, LawNotice, NoticeDetail, NoticeKind, NoticeStatus } from "../_adapters/lawmaking";
import { LAW_WATCH } from "./law-watch";
import type { LawWatch } from "./law-watch";

export const NOTICES_TABLE = "regulation_law_notices";
/** 매일: 종료된 예고는 최근 며칠 안에 수정(입법)·시작(행정)된 것까지 받는다. */
export const NOTICE_RECENT_DAYS = 30;

import { noticeEvent, trackedStatus } from "./notice-view";

// ---- 맞추기 ----

function norm(s: string): string {
  // 83단계: 관보 제목의 반각 꺾쇠 ｢｣(U+FF62·FF63)도 지운다(2026 관보 감시 법령 예고 6건이 이것 때문에 안 걸렸음)
  return s.replace(/^\[[^\]]*\]\s*/, "").replace(/[「」『』｢｣"'“”‘’\s·ㆍ]/g, "");
}

const LAW_NAMES = LAW_WATCH.filter((w) => w.kind === "law")
  .map((w) => ({ w, n: norm(w.name) }))
  .sort((a, b) => b.n.length - a.n.length);
// 지정 고시 확정본은 별도 수집한다. 예고 단계에서도 정식명과 축약명을 인식한다.
const designationNotices: LawWatch[] = [
  ["인체급성유해성물질, 인체만성유해성물질 및 생태유해성물질의 지정고시", "인체등유해성물질의 지정고시"],
  ["제한물질·금지물질의 지정", "제한물질·금지물질의 지정"],
  ["사고대비물질의 지정", "사고대비물질의 지정"],
].map(([name, query]) => ({ kind: "admrul", name, query, applies: "확인 필요", appliesNote: null, why: "화학물질 지정 변경 예고" }));
const supplyNotice: LawWatch = { kind: "admrul", name: "공급망 안정화 업무 위탁기관 지정고시", query: "공급망 안정화 업무 위탁기관 지정", applies: "확인 필요", appliesNote: null, why: "공급망 안정화 업무 위탁기관 변경 예고" };
const RULE_NAMES = [...LAW_WATCH, ...designationNotices, supplyNotice].filter((w) => w.kind === "admrul").map((w) => ({ w, ns: [...new Set([norm(w.name), norm(w.query)])] }));
/** 법령 이름 바로 뒤에 와야 하는 말(이름이 더 이어지는 다른 규정을 거르려고) */
const AFTER_LAW_NAME = /^(일부|전부|제정|폐지|개정|안|령안|규칙안|및|등|\()/;

/** 예고명 → 감시 법령. 안 걸리면 null. */
export function matchNoticeLaw(n: Pick<LawNotice, "kind" | "title">): LawWatch | null {
  const t = norm(n.title.normalize("NFKC")).replace(/^(?:\((?:철회|취소|정정|재예고|기간연장)\)|(?:재입법예고|입법예고|정정공고)[:：-]?)+/, "");
  if (n.kind === "입법") {
    for (const { w, n: name } of LAW_NAMES) {
      if (!t.startsWith(name)) continue;
      return AFTER_LAW_NAME.test(t.slice(name.length)) ? w : null; // 가장 긴 이름에서만 판단한다
    }
    return null;
  }
  return RULE_NAMES.find(({ ns }) => ns.some((x) => t.replaceAll(",", "").includes(x.replaceAll(",", ""))))?.w ?? null;
}

// ---- 줄 ----

export type NoticeRow = {
  kind: NoticeKind;
  notice_seq: string;
  mapping_id: string;
  announce_type: string;
  title: string;
  law_name: string;
  law_class: string;
  ministry: string;
  department: string | null;
  notice_no: string;
  noticed_on: string | null;
  starts_on: string | null;
  ends_on: string | null;
  modified_on: string | null;
  status: NoticeStatus;
  url: string;
  content_text: string | null;
  content_at: string | null;
  first_seen_at: string;
  last_seen_at: string;
};

/** 공고일 09:00(서울). 공고일이 없으면 지금. */
export function noticeFirstSeenAt(noticedOn: string | null, now: Date): string {
  return noticedOn ? new Date(`${noticedOn}T09:00:00+09:00`).toISOString() : now.toISOString();
}

/** 목록에서 고칠 수 있는 칸(이 값이 바뀌면 줄을 고친다). */
const LIST_FIELDS = ["mapping_id", "announce_type", "title", "law_name", "law_class", "ministry", "notice_no", "noticed_on", "starts_on", "ends_on", "modified_on", "status"] as const;
type ListField = (typeof LIST_FIELDS)[number];

function listValues(n: LawNotice, law: LawWatch): Pick<NoticeRow, ListField> {
  return {
    mapping_id: n.mappingId,
    announce_type: n.announceType,
    title: n.title,
    law_name: law.name,
    law_class: n.lawClass,
    ministry: n.ministry,
    notice_no: n.noticeNo,
    noticed_on: n.noticedOn,
    starts_on: n.startsOn,
    ends_on: n.endsOn,
    modified_on: n.modifiedOn,
    status: n.status,
  };
}

const FIELD_WORDS: Record<ListField, string> = {
  mapping_id: "매핑 번호",
  announce_type: "공고 종류",
  title: "예고명",
  law_name: "법령",
  law_class: "법령 종류",
  ministry: "소관부처",
  notice_no: "공고번호",
  noticed_on: "공고일",
  starts_on: "시작일",
  ends_on: "마감일",
  modified_on: "수정일",
  status: "상태",
};

// ---- 계획(dry-run) ----

type Existing = Pick<NoticeRow, "kind" | "notice_seq" | ListField | "content_at"> & { id: number };

export type NoticePlanLine = {
  notice: LawNotice;
  law: LawWatch;
  action: "새로" | "고침" | "그대로";
  changed: string[]; // 고친 칸 이름(쉬운 말)
  needDetail: boolean;
  id: number | null; // 있는 줄 id
  /** 83단계: 관보로 먼저 받은 줄(notice_seq "관보:…")을 이 예고 값으로 채운다(새 예고가 아니라 메일 없음) */
  fillGazette?: boolean;
  /** 2026-12-12: 이미 있던 예고의 마감일이 바뀌었거나 취소됨. 메일·기록에 쓰는 말(없으면 알릴 정정이 아님) */
  correction?: string;
};

export type NoticePlan = {
  received: number; // 받은 예고 수(같은 예고 하나로)
  lines: NoticePlanLine[]; // 우리 법령에 걸린 것
};

/** 같은 예고가 진행·종료 목록에 다 오면 취소와 최신 수정을 우선한다. */
function dedupe(notices: LawNotice[]): LawNotice[] {
  const m = new Map<string, LawNotice>();
  for (const n of notices) {
    const k = `${n.kind}:${n.seq}`;
    const had = m.get(k);
    if (!had) {
      m.set(k, n);
      continue;
    }
    // 진행/종료 목록이 겹치는 날에는 취소가 우선이다. 이후 수정일, 진행 목록 순.
    const canceled = (x: LawNotice) => Number(trackedStatus(x.title, x.status) === "취소");
    const order = canceled(n) - canceled(had) || (n.modifiedOn ?? "").localeCompare(had.modifiedOn ?? "") || Number(n.open) - Number(had.open);
    const [winner, other] = order > 0 ? [n, had] : [had, n];
    m.set(k, { ...winner, endsOn: winner.endsOn ?? other.endsOn });
  }
  return [...m.values()];
}

/**
 * extra: 감시 법령 이름으로 안 걸린 예고를 한 번 더 맞춘다(2026-12-04 28단계: 덤핑방지관세 예고를 품목 이름으로, antidumping.ts adNoticeMatcher).
 * 걸리면 그 LawWatch 이름(예: "덤핑방지관세 부과 규칙")이 law_name 이 된다.
 */
export async function planNotices(
  db: SupabaseClient,
  notices: LawNotice[],
  extra?: (n: LawNotice) => LawWatch | null,
): Promise<NoticePlan> {
  const all = dedupe(notices);
  const hits = all.flatMap((notice) => {
    const law = matchNoticeLaw(notice) ?? extra?.(notice) ?? null;
    return law ? [{ notice, law }] : [];
  });
  const existing = new Map<string, Existing>();
  for (const kind of ["입법", "행정"] as const) {
    const seqs = hits.filter((h) => h.notice.kind === kind).map((h) => h.notice.seq);
    for (let i = 0; i < seqs.length; i += 200) {
      const { data, error } = await db
        .from(NOTICES_TABLE)
        .select(["id", "kind", "notice_seq", "content_at", ...LIST_FIELDS].join(", "))
        .eq("kind", kind)
        .in("notice_seq", seqs.slice(i, i + 200));
      if (error) throw new Error(`예고 표 읽기 실패: ${error.message}`);
      for (const r of (data ?? []) as unknown as Existing[]) existing.set(`${r.kind}:${r.notice_seq}`, r);
    }
  }
  // 83단계: 관보로 먼저 받은 같은 예고(부처 + 공고번호, 같은 법령, 부처 충돌 제외)
  const gz: Existing[] = [];
  const ministryKey = (name: string | null) => (name ?? "").replace(/\s+/g, "");
  const numberKey = (no: string) => no.trim().replace(/^제\s*(\d{4})\s*-\s*(\d+)\s*호$/, "$1-$2");
  const newNos = [...new Set(hits.filter((h) => !existing.has(`${h.notice.kind}:${h.notice.seq}`) && h.notice.noticeNo).map((h) => numberKey(h.notice.noticeNo)))];
  for (let i = 0; i < newNos.length; i += 200) {
    const { data, error } = await db
      .from(NOTICES_TABLE)
      .select(["id", "kind", "notice_seq", "content_at", ...LIST_FIELDS].join(", "))
      .like("notice_seq", "관보:%")
      .in("notice_no", newNos.slice(i, i + 200));
    if (error) throw new Error(`예고 표 읽기 실패: ${error.message}`);
    gz.push(...((data ?? []) as unknown as Existing[]));
  }
  // 같은 이름의 다른 회차나 타 부처의 공고에 마감일을 붙이지 않는다.
  const gazetteRow = (n: LawNotice, law: LawWatch) => {
    if (!n.noticeNo) return null;
    const candidates = gz.filter(r => r.kind === n.kind && r.notice_no === numberKey(n.noticeNo)
      && r.law_name === law.name && (!r.ministry || !n.ministry || ministryKey(r.ministry) === ministryKey(n.ministry)));
    const exact = candidates.filter(r => n.ministry && ministryKey(r.ministry) === ministryKey(n.ministry));
    const matches = exact.length ? exact : candidates;
    return matches.length === 1 ? matches[0] : null;
  };

  const lines = hits.map(({ notice: raw, law }): NoticePlanLine => {
    const notice = { ...raw };
    const had = existing.get(`${notice.kind}:${notice.seq}`);
    const prior = had ?? gazetteRow(notice, law);
    notice.status = trackedStatus(notice.title, notice.status, prior?.status);
    if (prior) {
      notice.noticedOn ??= prior.noticed_on;
      notice.startsOn ??= prior.starts_on;
      notice.endsOn ??= prior.ends_on;
    }
    if (!had) {
      const g = prior;
      if (g) return { notice, law, action: "고침", changed: ["관보로 받은 예고에 마감일·상태 채움"], needDetail: true, id: g.id, fillGazette: true, correction: noticeCorrection(g, listValues(notice, law)) ?? (notice.endsOn && notice.status !== "취소" ? "마감일 확인(" + notice.endsOn + ")" : undefined) };
      return { notice, law, action: "새로", changed: [], needDetail: true, id: null, correction: noticeEvent(notice.title) === "취소" ? "취소됨" : undefined };
    }
    const now = listValues(notice, law);
    const changed = LIST_FIELDS.filter((f) => (had[f] ?? null) !== (now[f] ?? null)).map((f) => FIELD_WORDS[f]);
    const needDetail = had.content_at == null || had.title !== notice.title || had.ends_on !== notice.endsOn || (had.modified_on ?? null) !== (notice.modifiedOn ?? null);
    return { notice, law, action: changed.length ? "고침" : "그대로", changed, needDetail, id: had.id, correction: noticeCorrection(had, now) };
  });
  lines.sort((a, b) => (b.notice.noticedOn ?? "").localeCompare(a.notice.noticedOn ?? ""));
  return { received: all.length, lines };
}

/**
 * 이미 알린 예고에서 사람이 알아야 할 정정만: 취소(철회), 의견 마감일 바뀜. 제목·수정일·상태 "수정"만 바뀐 것은 null(거짓 알림이 되지 않게).
 * 앞 마감일을 몰랐다가 채운 것은 정정이 아니다.
 */
export function noticeCorrection(had: { title?: string; ends_on: string | null; status: string | null }, now: { title?: string; ends_on: string | null; status: string | null }): string | undefined {
  if (now.status === "취소") return had.status === "취소" ? undefined : "취소됨";
  if (had.ends_on && now.ends_on && had.ends_on !== now.ends_on) return `마감일 바뀜(${had.ends_on} → ${now.ends_on})`;
  const event = noticeEvent(now.title ?? "");
  if (event && event !== noticeEvent(had.title ?? "")) return event;
  return undefined;
}

// ---- 저장 ----

export type NoticeSaveResult = { inserted: number; updated: number; touched: number; details: number; detailFailures: string[] };

/**
 * 계획대로 저장한다. 상세가 필요한 줄은 상세를 받아(한 번에 하나씩) 담당 부서·예고 내용을 같이 넣는다.
 * 상세를 못 받으면 목록 값만 저장하고 content_at 을 비워 둔다(다음 날 다시 받는다).
 */
export async function saveNotices(db: SupabaseClient, adapter: LawmakingAdapter, plan: NoticePlan, now: Date): Promise<NoticeSaveResult> {
  const res: NoticeSaveResult = { inserted: 0, updated: 0, touched: 0, details: 0, detailFailures: [] };
  const nowIso = now.toISOString();
  for (const line of plan.lines) {
    const n = line.notice;
    let detail: NoticeDetail | null = null;
    if (line.needDetail) {
      try {
        detail = await adapter.getDetail(n);
        res.details++;
      } catch (e) {
        if (e instanceof Error && e.name === "LawmakingAccessError") throw e; // 403·401 이면 바로 멈춘다
        res.detailFailures.push(`${n.kind} ${n.seq}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // 예고 내용이 비어 오면 받은 것으로 치지 않는다(content_at 을 비워 두어 다음에 다시 받는다).
    if (detail && !detail.contentText) {
      res.detailFailures.push(`${n.kind} ${n.seq}: 예고 내용이 비어 있음`);
      detail = null;
    }
    const detailCols = detail ? { department: detail.department, content_text: detail.contentText, content_at: nowIso } : {};
    if (line.id == null) {
      const row: NoticeRow = {
        kind: n.kind,
        notice_seq: n.seq,
        ...listValues(n, line.law),
        department: null,
        url: noticePageUrl(n.kind, n.seq),
        content_text: null,
        content_at: null,
        ...detailCols,
        first_seen_at: noticeFirstSeenAt(n.noticedOn, now),
        last_seen_at: nowIso,
      };
      const { error } = await db.from(NOTICES_TABLE).insert(row);
      if (error) throw new Error(`예고 저장 실패(${n.kind} ${n.seq}): ${error.message}`);
      res.inserted++;
    } else {
      // 83단계: 관보 줄 채우기는 법제처 일련번호·원문 주소로 바꾸고(같은 예고 한 줄), 처음 본 날은 그대로 둔다
      const patch = {
        ...(line.action === "고침" ? listValues(n, line.law) : {}),
        ...(line.fillGazette ? { notice_seq: n.seq, url: noticePageUrl(n.kind, n.seq) } : {}),
        ...(line.needDetail && !detail ? { content_at: null } : detailCols),
        last_seen_at: nowIso,
      };
      const { error } = await db.from(NOTICES_TABLE).update(patch).eq("id", line.id);
      if (error) throw new Error(`예고 고치기 실패(${n.kind} ${n.seq}): ${error.message}`);
      if (line.action === "고침") res.updated++;
      else res.touched++;
    }
  }
  return res;
}

// ---- 받기 ----

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 매일 받을 목록 4번: 진행 중 전부 + 최근 30일(입법 수정일·행정 시작일) 종료. */
export async function fetchDailyNotices(adapter: LawmakingAdapter, today: string): Promise<LawNotice[]> {
  const since = addDays(today, -NOTICE_RECENT_DAYS);
  return [
    ...(await adapter.listLegislative({ open: true })),
    ...(await adapter.listLegislative({ open: false, since })),
    ...(await adapter.listAdministrative({ open: true })),
    ...(await adapter.listAdministrative({ open: false, since })),
  ];
}

/**
 * 이력(since 이후 공고된 예고). 입법 종료 목록은 수정일로 걸러 오므로 공고일로 한 번 더 거른다.
 * 행정 종료 목록은 시작일로 걸러 와서, 공고일이 그보다 이른 예고도 시작일이 since 이후면 온다(공고일로 거름).
 */
export async function fetchNoticesSince(adapter: LawmakingAdapter, since: string): Promise<LawNotice[]> {
  const all = [
    ...(await adapter.listLegislative({ open: true })),
    ...(await adapter.listLegislative({ open: false, since })),
    ...(await adapter.listAdministrative({ open: true })),
    ...(await adapter.listAdministrative({ open: false, since })),
  ];
  return all.filter((n) => (n.noticedOn ?? "") >= since);
}
