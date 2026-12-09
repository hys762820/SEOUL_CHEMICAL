// 베트남 정부 포털 법령 초안 의견수렴 시험(11단계). 사이트에 요청하지 않는다: 시험 화면은 실제 구조(2026-12-10 받은 화면)를 흉내 낸 작은 HTML.
import { describe, expect, it } from "vitest";
import { agencyOfIntro, parseDraftDetail, parseDraftList, type DraftListItem } from "../_adapters/overseas/vn-chinhphu/parse";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { DRAFT_LABEL, draftAlertable, draftKindOf, oddCommentDates, planDrafts, type DraftRow } from "./vn-drafts";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = "2026-12-10T00:00:00.000Z";

const row = (id: string, title: string, from: string, to: string, files: string[] = []) => `
<tr><td>${title}</td><td>Ngày bắt đầu: <b>${from}</b></td><td>Ngày kết thúc: <b>${to}</b></td><td>Lượt xem: 1</td>
<td><a href="du-thao-vbqppl/x-${id}">Xem toàn văn</a></td>
${files.map((f) => `<a href='https://datafiles.chinhphu.vn/cpp/files/duthaovbpl/2026/${f}'>${f}</a>`).join("")}
<a href="du-thao-vbqppl/x-${id}">Xem các góp ý</a></tr>`;
const listHtml = (open: string, closed: string, page = 1) => `<form action="/du-thao-vbqppl"><input type="hidden" name="__VIEWSTATE" value="vs&amp;1"/>
CÁC DỰ THẢO VĂN BẢN ĐANG LẤY Ý KIẾN ĐÓNG GÓP ${open}
CÁC DỰ THẢO VĂN BẢN ĐÃ HẾT HẠN LẤY Ý KIẾN ĐÓNG GÓP ${closed}
<tr class="grid-pager"><td><span>${page}</span><a href="javascript:__doPostBack('ctrl_190849_102$grvDocsList2','Page$${page + 1}')">${page + 1}</a></td></tr></form>`;
const detailHtml = (title: string, posted: string, intro: string) =>
  `<div>Trang chủ | Lấy ý kiến nhân dân về dự thảo VBQPPL | ${title} | (${posted}) | <p>${intro}</p> | <a>Xem toàn văn</a> | Các file đính kèm</div>`;

const HTML = listHtml(
  row("7973", "Dự thảo Nghị định quy định chi tiết Luật Trưng mua", "07/12/2026", "17/12/2026", ["a.docx", "b.docx", "c.pdf"]) +
    row("7970", "Dự thảo Nghị định sửa đổi Nghị định 320/2025/NĐ-CP", "01/12/2026", "11/12/2027", ["1.doc"]),
  row("7969", "Bản tổng hợp ý kiến góp ý dự thảo Thông tư", "30/11/2026", "10/12/2026", ["du-thao-thong-tu.docx", "tong-hop.pdf"]) +
    row("7967", "Bản tổng hợp ý kiến, tiếp thu, giải trình", "16/11/2026", "26/11/2026", ["cv-8740.pdf"]) +
    row("205", "Dự thảo Quyết định cũ", "", "01/01/2011", []) +
    row("7954", "Hồ sơ dự án Nghị quyết của Quốc hội", "01/10/2026", "01/11/2026", ["hs.pdf"]),
);

describe("목록·상세 읽기", () => {
  const p = parseDraftList(HTML)!;
  it("의견수렴 중·마감 표, 여러 첨부, 시작일 없음, 이상한 마감일, 쪽 정보", () => {
    expect(p.open.map((x) => x.id)).toEqual(["7973", "7970"]);
    expect(p.closed.map((x) => x.id)).toEqual(["7969", "7967", "205", "7954"]);
    expect(p.open[0]).toMatchObject({ title: "Dự thảo Nghị định quy định chi tiết Luật Trưng mua", commentFrom: "2026-12-07", commentTo: "2026-12-17", status: "open" });
    expect(p.open[0].attachments.map((a) => a.name)).toEqual(["a.docx", "b.docx", "c.pdf"]);
    expect(p.closed[2]).toMatchObject({ commentFrom: null, commentTo: "2011-01-01", status: "closed" });
    expect(p.open[1].commentTo).toBe("2027-12-11"); // 원문 값 그대로
    expect(oddCommentDates(p.open[1].commentFrom, p.open[1].commentTo)).toContain("375일");
    expect(p.currentPage).toBe(1);
    expect(p.hasNextPage).toBe(true);
    expect(p.formFields.__VIEWSTATE).toBe("vs&1");
    expect(parseDraftList("<html>maintenance</html>")).toBeNull();
  });

  it("상세: 게시일·부처(문장 맨 앞), 라틴 이름 문자 풀기, 부처를 못 읽으면 null", () => {
    const d = parseDraftDetail(detailHtml("Dự thảo X", "07-12-2026", "B&ocirc;̣ T&agrave;i ch&iacute;nh đang dự thảo Nghị định X."), "7973")!;
    expect(d.postedOn).toBe("2026-12-07");
    expect(parseDraftDetail(detailHtml("Dự thảo X", "07-12-2026", "Bộ T&agrave;i ch&iacute;nh đang dự thảo Nghị định X."), "7973")!.agency).toBe("Bộ Tài chính");
    expect(agencyOfIntro("Bộ Nội vụ đang xin ý kiến đối với dự thảo Thông tư")).toBe("Bộ Nội vụ");
    expect(agencyOfIntro("Cục Thông tin và Truyền thông Chính phủ xin giới thiệu toàn văn")).toBeNull();
    expect(agencyOfIntro("Dự thảo được đăng tải để lấy ý kiến")).toBeNull();
  });

  it("초안 구분: 초안 / 의견 종합본(제외) / 종합본이지만 첨부에 초안 파일(확인 대상) / 그 밖(확인 대상)", () => {
    const by = Object.fromEntries([...p.open, ...p.closed].map((x) => [x.id, draftKindOf(x)]));
    expect(by).toMatchObject({ "7973": "draft", "7967": "summary", "7969": "review", "7954": "review" });
  });
});

describe("저장 계획", () => {
  const p = parseDraftList(HTML)!;
  const list = [...p.open, ...p.closed];
  const details = new Map([["7973", parseDraftDetail(detailHtml("Dự thảo X", "07-12-2026", "Bộ Tài chính đang dự thảo X."), "7973")]]);

  it("처음 기준 등록: 알림 0, 의견 종합본만 빼고 저장, 시행일 비움, 시작일 없으면 비움(게시일로 채우지 않음)", () => {
    const plan = planDrafts({ list, details, existing: new Map(), items: ITEMS, now: NOW, baseline: true });
    expect(plan.alerts).toEqual([]);
    expect(plan.excluded.map((x) => x.id)).toEqual(["7967"]);
    expect(plan.inserts.map((x) => x.doc_key)).toEqual(["7973", "7970", "7969", "205", "7954"]);
    const a = plan.inserts[0];
    expect(a).toMatchObject({ issuer: "Bộ Tài chính", published_on: "2026-12-07", effective_on: null, comment_from: "2026-12-07", comment_to: "2026-12-17", doc_type: "의견수렴 초안" });
    expect(a.matched_terms).toContain(DRAFT_LABEL.baseline);
    const old = plan.inserts.find((x) => x.doc_key === "205")!;
    expect(old).toMatchObject({ comment_from: null, issuer: "", published_on: null });
    expect(old.matched_terms).toContain(DRAFT_LABEL.detailMissing);
    expect(plan.review.map((x) => x.id).sort()).toEqual(["7954", "7969", "7970"]);
  });

  it("매일: 우리 품목·화학 관련 새 초안만 알림, 관련 없는 초안은 저장하되 '알림 대상 아님'", () => {
    const chem = { ...p.open[0], id: "8001", title: "Dự thảo Thông tư quy định về quản lý hóa chất nguy hiểm" };
    const naoh = { ...p.open[0], id: "8002", title: "Dự thảo Quy chuẩn kỹ thuật quốc gia về natri hydroxit" };
    const plan = planDrafts({ list: [chem, naoh, p.open[0]], details: new Map(), existing: new Map([["x", {} as DraftRow]]), items: ITEMS, now: NOW, baseline: false });
    expect(plan.alerts.map((a) => [a.docKey, a.why])).toEqual([["8001", "새 초안"], ["8002", "새 초안"]]);
    expect(plan.inserts.find((x) => x.doc_key === "8001")!.matched_terms).toContain(DRAFT_LABEL.chem);
    expect(plan.inserts.find((x) => x.doc_key === "8002")!.item_nos).toContain(5);
    const other = plan.inserts.find((x) => x.doc_key === "7973")!;
    expect(other.matched_terms).toContain(DRAFT_LABEL.notRelevant);
    expect(other.first_seen_at).toBe(NOW);
    expect(draftAlertable(other.item_nos.length, other.matched_terms)).toBe(false);
  });

  const stored = (over: Partial<DraftRow> = {}): DraftRow => ({
    id: 1,
    doc_key: "8001",
    title: "Dự thảo Thông tư quy định về quản lý hóa chất nguy hiểm",
    issuer: "Bộ Công Thương",
    published_on: "2026-12-07",
    item_nos: [],
    matched_terms: [DRAFT_LABEL.chem, "hóa chất"],
    first_seen_at: "2026-12-07T00:00:00.000Z",
    is_active: true,
    comment_from: "2026-12-07",
    comment_to: "2026-12-17",
    comment_status: "open",
    attachments: [{ name: "a.docx", url: "https://datafiles.chinhphu.vn/cpp/files/duthaovbpl/2026/a.docx" }],
    ...over,
  });
  const item = (over: Partial<DraftListItem> = {}): DraftListItem => ({
    id: "8001",
    url: "https://chinhphu.vn/du-thao-vbqppl/x-8001",
    title: "Dự thảo Thông tư quy định về quản lý hóa chất nguy hiểm",
    commentFrom: "2026-12-07",
    commentTo: "2026-12-17",
    commentFromRaw: "07/12/2026",
    commentToRaw: "17/12/2026",
    status: "open",
    attachments: [{ name: "a.docx", url: "https://datafiles.chinhphu.vn/cpp/files/duthaovbpl/2026/a.docx" }],
    ...over,
  });

  it("같은 ID: 마감일 변경(관련 초안)만 알림 1건, 첨부만·마감(구분)만 바뀌면 값만 고침, 같은 값이면 0", () => {
    const run = (it: DraftListItem, r = stored()) => planDrafts({ list: [it], details: new Map(), existing: new Map([["8001", r]]), items: ITEMS, now: NOW, baseline: false });
    const d = run(item({ commentTo: "2026-12-27" }));
    expect(d.alerts.map((a) => a.why)).toEqual(["마감일 변경"]);
    expect(d.updates[0].patch).toMatchObject({ comment_to: "2026-12-27", first_seen_at: NOW });
    expect(d.updates[0].patch.matched_terms).toContain(DRAFT_LABEL.deadline);
    const f = run(item({ attachments: [...item().attachments, { name: "b.pdf", url: "https://datafiles.chinhphu.vn/cpp/files/duthaovbpl/2026/b.pdf" }] }));
    expect(f.alerts).toEqual([]);
    expect(f.updates[0].why).toEqual(["첨부 1 → 2개"]);
    const c = run(item({ status: "closed" }));
    expect(c.alerts).toEqual([]);
    expect(c.updates[0].patch).toMatchObject({ comment_status: "closed" });
    expect(run(item())).toMatchObject({ updates: [], alerts: [], inserts: [] });
    // 관련 없는 초안의 마감일 변경은 알림 없음
    const n = run(item({ commentTo: "2026-12-27" }), stored({ matched_terms: [DRAFT_LABEL.notRelevant] }));
    expect(n.alerts).toEqual([]);
  });

  it("상세 실패 → 목록 값으로 저장하고 '상세 미확인', 다음 실행에서 상세를 읽으면 부처·게시일만 채움", () => {
    const first = planDrafts({ list: [item()], details: new Map([["8001", new Error("HTTP 500")]]), existing: new Map(), items: ITEMS, now: NOW, baseline: false });
    expect(first.inserts[0]).toMatchObject({ issuer: "", published_on: null });
    expect(first.inserts[0].matched_terms).toContain(DRAFT_LABEL.detailMissing);
    const det = parseDraftDetail(detailHtml("Dự thảo X", "07-12-2026", "Bộ Công Thương đang dự thảo X."), "8001");
    const next = planDrafts({
      list: [item()],
      details: new Map([["8001", det]]),
      existing: new Map([["8001", stored({ issuer: "", published_on: null, matched_terms: [DRAFT_LABEL.chem, DRAFT_LABEL.detailMissing] })]]),
      items: ITEMS,
      now: NOW,
      baseline: false,
    });
    expect(next.alerts).toEqual([]);
    expect(next.updates[0].patch).toMatchObject({ issuer: "Bộ Công Thương", published_on: "2026-12-07" });
    expect(next.updates[0].patch.matched_terms).not.toContain(DRAFT_LABEL.detailMissing);
  });

  it("제목이 같아도 ID 가 다르면 별도 줄(재게시로 정하지 않음), 같은 ID 가 두 번 나오면 한 줄", () => {
    const plan = planDrafts({ list: [item(), item({ id: "8100", url: "https://chinhphu.vn/du-thao-vbqppl/x-8100" }), item()], details: new Map(), existing: new Map(), items: ITEMS, now: NOW, baseline: true });
    expect(plan.inserts.map((x) => x.doc_key)).toEqual(["8001", "8100"]);
  });
});
