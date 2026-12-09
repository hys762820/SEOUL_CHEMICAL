// 베트남 정부 포털 법령 초안 의견수렴 시험(11단계). 사이트에 요청하지 않는다: 시험 화면은 실제 구조(2026-12-10 받은 화면)를 흉내 낸 작은 HTML.
import { describe, expect, it } from "vitest";
import { agencyOfIntro, agencyOfListItem, parseDraftDetail, parseDraftList, type DraftListItem } from "../_adapters/overseas/vn-chinhphu/parse";
import type { DraftAdapter } from "../_adapters/overseas/vn-chinhphu/types";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import {
  DRAFT_LABEL,
  collectDraftDetails,
  collectDraftList,
  draftAlertable,
  draftItemWord,
  draftKindOf,
  draftRelevance,
  oddCommentDates,
  planDrafts,
  type DraftRow,
} from "./vn-drafts";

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

describe("관련 초안만 저장(제목만 판단)", () => {
  it("a) 품목 이름 b) HS c) 화학·수출입·관세 단어 중 하나라도 걸리면 저장, 아니면 빠짐", () => {
    expect(draftRelevance("Dự thảo Quy chuẩn kỹ thuật quốc gia về natri hydroxit", ITEMS).itemNos).toContain(5);
    expect(draftRelevance("Dự thảo Thông tư quy định về quản lý hóa chất nguy hiểm", ITEMS)).toMatchObject({ relevant: true, reasons: { words: ["hóa chất"] } });
    expect(draftRelevance("Dự thảo Thông tư quy định về phụ gia thực phẩm", ITEMS).terms).toContain(DRAFT_LABEL.chem);
    expect(draftRelevance("Dự thảo Nghị định về biện pháp chống bán phá giá", ITEMS).terms).toContain(DRAFT_LABEL.trade);
    expect(draftRelevance("Dự thảo Nghị định quy định chi tiết Luật Trưng mua", ITEMS).relevant).toBe(false);
    // "Xuất bản"(출판)은 "xuất khẩu" 가 아님
    expect(draftRelevance("Dự thảo Nghị định thi hành Luật Xuất bản", ITEMS).relevant).toBe(false);
  });

  it("HS 분류표 전체를 바꾸는 초안(7958 AHTN 2028)은 단어로 걸리고 관련 품목 '확인 필요'", () => {
    const r = draftRelevance("Dự thảo Thông tư ban hành Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam theo phiên bản Danh mục AHTN 2028", ITEMS);
    expect(r).toMatchObject({ relevant: true, itemNos: [] });
    expect(r.terms).toEqual(expect.arrayContaining([DRAFT_LABEL.trade, DRAFT_LABEL.itemCheck, "danh mục hàng hóa"]));
    expect(draftItemWord(0, r.terms)).toBe("확인 필요");
    expect(draftItemWord(0, draftRelevance("Dự thảo về biểu thuế nhập khẩu ưu đãi", ITEMS).terms)).toBe("확인 필요");
    expect(draftItemWord(0, draftRelevance("Dự thảo về quản lý hóa chất", ITEMS).terms)).toBe("화학 전반");
    expect(draftItemWord(0, draftRelevance("Dự thảo về thuế xuất khẩu", ITEMS).terms)).toBe("수출입·관세");
  });

  it("2026-12-10 PM: 'thuế' 하나는 안 걸림(관세·무역구제 세금만), 농약은 '화학 전반', 약전은 '확인 필요'", () => {
    expect(draftRelevance("Dự thảo Nghị định hướng dẫn Luật Thuế thu nhập doanh nghiệp", ITEMS).relevant).toBe(false);
    expect(draftRelevance("Dự thảo về chính sách cho người nộp thuế", ITEMS).relevant).toBe(false);
    for (const w of ["thuế nhập khẩu", "thuế tự vệ", "thuế chống trợ cấp", "thuế chống bán phá giá"])
      expect(draftItemWord(0, draftRelevance(`Dự thảo quy định ${w} đối với hàng hóa`, ITEMS).terms)).toBe("수출입·관세");
    const pest = draftRelevance("Dự thảo Thông tư ban hành Danh mục thuốc bảo vệ thực vật được phép sử dụng tại Việt Nam", ITEMS);
    expect(pest.relevant).toBe(true);
    expect(draftItemWord(0, pest.terms)).toBe("화학 전반");
    const pharm = draftRelevance("Dự thảo Thông tư hướng dẫn xây dựng Bộ Tiêu chuẩn quốc gia về thuốc và ban hành, xuất bản Dược điển Việt Nam", ITEMS);
    expect(pharm.relevant).toBe(true);
    expect(draftItemWord(0, pharm.terms)).toBe("확인 필요");
  });

  it("상세 요청은 저장할 새 초안과 '상세 미확인' 옛 줄만", async () => {
    const asked: string[] = [];
    const adapter = {
      mode: "sample",
      calls: 0,
      firstPage: async () => null as never,
      nextClosedPage: async () => null as never,
      detail: async (id: string) => (asked.push(id), null),
    } as unknown as DraftAdapter;
    const p = parseDraftList(HTML)!;
    await collectDraftDetails(adapter, [...p.open, ...p.closed, { ...p.open[0], id: "8001", title: "Dự thảo về hóa chất" }], new Map(), ITEMS);
    expect(asked).toEqual(["8001"]);
  });
});

describe("수출입 단어는 같이 나오는 말과 함께만(2026-12-10 PM)", () => {
  it("'xuất khẩu'·'nhập khẩu' 혼자는 안 걸리고, 세금·금지·제한·허가 등과 같이 나오면 걸림(성조 그대로)", () => {
    expect(draftRelevance("Dự thảo Nghị định quy định thực hiện thủ tục hành chính đối với hàng hóa xuất khẩu, nhập khẩu", ITEMS).relevant).toBe(false);
    expect(draftRelevance("Dự thảo Thông tư quy định về kiểm tra, giám sát hải quan đối với hàng hóa xuất khẩu", ITEMS).relevant).toBe(false);
    const tax = draftRelevance("Dự thảo Thông tư quy định về quản lý thuế đối với hàng hóa xuất khẩu, nhập khẩu", ITEMS);
    expect(tax.reasons.words).toEqual(["xuất khẩu + thuế", "nhập khẩu + thuế"]);
    for (const w of ["cấm", "hạn chế", "hạn ngạch", "tạm ngừng", "giấy phép", "kiểm tra chuyên ngành"])
      expect(draftRelevance(`Dự thảo quy định ${w} nhập khẩu hàng hóa`, ITEMS).relevant).toBe(true);
    // 성조가 다른 말은 아님: "cam kết"(약속)·"cho thuê"(임대)
    expect(draftRelevance("Dự thảo về cam kết quốc tế đối với hàng hóa xuất khẩu", ITEMS).relevant).toBe(false);
    expect(draftRelevance("Dự thảo về cho thuê kho hàng nhập khẩu", ITEMS).relevant).toBe(false);
    // 품목·화학 단어로 걸린 것은 그대로
    expect(draftRelevance("Dự thảo về xuất khẩu hóa chất", ITEMS).relevant).toBe(true);
  });
});

describe("이력 범위", () => {
  it("마지막 쪽에 섞인 since 앞 마감 줄은 뺀다(의견수렴 중 줄은 그대로)", async () => {
    const p1 = parseDraftList(listHtml(row("9001", "Dự thảo A", "05/01/2026", "15/01/2026"), row("9002", "Dự thảo B", "18/12/2025", "28/12/2025"), 1))!;
    const p2 = { ...p1, closed: [], hasNextPage: false };
    const adapter = { mode: "sample", calls: 0, firstPage: async () => p1, nextClosedPage: async () => p2, detail: async () => null } as unknown as DraftAdapter;
    const r = await collectDraftList(adapter, { history: true, since: "2026-01-01" });
    expect(r.list.map((x) => x.id)).toEqual(["9001"]);
  });
});

describe("담당 부처", () => {
  it("소개 문장: 정해진 동사 말고 '<부처> đã có …'(7969)도", () => {
    expect(agencyOfIntro("Bộ Y tế đã có Bản tổng hợp ý kiến của các đơn vị góp ý dự thảo hồ sơ Thông tư")).toBe("Bộ Y tế");
    expect(agencyOfIntro("Cục Thông tin và Truyền thông Chính phủ xin giới thiệu toàn văn")).toBeNull();
  });

  it("상세를 못 읽으면 제목의 부처 이름·통지 약칭, 첨부 이름의 통지 약칭(원문 글자만, 옛 부처 약칭은 쓰지 않음)", () => {
    expect(agencyOfListItem("Dự thảo Thông tư của Bộ trưởng Bộ Nội vụ quy định Hệ thống chỉ tiêu")).toBe("Bộ Nội vụ");
    expect(agencyOfListItem("Dự thảo Thông tư sửa đổi Thông tư số 13/2025/TT-BYT")).toBe("Bộ Y tế");
    expect(agencyOfListItem("Dự thảo Thông tư sửa đổi Thông tư số 01/2024/TT-BGDĐT")).toBe("Bộ Giáo dục và Đào tạo");
    expect(agencyOfListItem("Dự thảo Thông tư X", [{ name: "du-thao-sua-doi-tt-btc-2026.docx", url: "u" }])).toBe("Bộ Tài chính");
    expect(agencyOfListItem("Dự thảo Thông tư sửa đổi Thông tư số 10/2023/TT-BTNMT")).toBeNull();
    expect(agencyOfListItem("Dự thảo Nghị định của Chính phủ", [{ name: "du-thao-tt-ban-hanh.docx", url: "u" }])).toBeNull();
  });
});

describe("저장 계획", () => {
  const p = parseDraftList(HTML)!;
  // 저장 판단용 제목: 7973 화학·205 수출입 관세·7954 세금(확인 대상), 나머지(7970·7969)는 관련 없음
  const titled: Record<string, string> = {
    "7973": "Dự thảo Nghị định về quản lý hóa chất",
    "205": "Dự thảo Quyết định cũ về thuế xuất khẩu",
    "7954": "Hồ sơ dự án Nghị quyết về thuế nhập khẩu",
  };
  const list = [...p.open, ...p.closed].map((x) => (titled[x.id] ? { ...x, title: titled[x.id] } : x));
  const details = new Map([["7973", parseDraftDetail(detailHtml("Dự thảo X", "07-12-2026", "Bộ Tài chính đang dự thảo X."), "7973")]]);

  it("처음 기준 등록: 알림 0, 의견 종합본 제외, 관련 없는 초안은 저장 안 함, 시행일 비움, 시작일 없으면 비움", () => {
    const plan = planDrafts({ list, details, existing: new Map(), items: ITEMS, now: NOW, baseline: true });
    expect(plan.alerts).toEqual([]);
    expect(plan.excluded.map((x) => x.id)).toEqual(["7967"]);
    expect(plan.inserts.map((x) => x.doc_key)).toEqual(["7973", "205", "7954"]);
    expect(plan.skipped.map((x) => x.id)).toEqual(["7970", "7969"]);
    expect(plan.saved.find((x) => x.id === "205")!.reasons.words).toEqual(["thuế xuất khẩu", "xuất khẩu + thuế"]);
    const a = plan.inserts[0];
    expect(a).toMatchObject({ issuer: "Bộ Tài chính", published_on: "2026-12-07", effective_on: null, comment_from: "2026-12-07", comment_to: "2026-12-17", doc_type: "의견수렴 초안" });
    expect(a.matched_terms).toContain(DRAFT_LABEL.baseline);
    const old = plan.inserts.find((x) => x.doc_key === "205")!;
    expect(old).toMatchObject({ comment_from: null, issuer: "", published_on: null });
    expect(old.matched_terms).toContain(DRAFT_LABEL.detailMissing);
    // 저장하지 않는 7970 의 이상한 날짜는 확인 대상에 넣지 않는다
    expect(plan.review.map((x) => x.id)).toEqual(["7954"]);
  });

  it("매일: 저장한 관련 새 초안만 알림, 관련 없는 초안은 저장·알림 없음", () => {
    const chem = { ...p.open[0], id: "8001", title: "Dự thảo Thông tư quy định về quản lý hóa chất nguy hiểm" };
    const naoh = { ...p.open[0], id: "8002", title: "Dự thảo Quy chuẩn kỹ thuật quốc gia về natri hydroxit" };
    const plan = planDrafts({ list: [chem, naoh, p.open[0]], details: new Map(), existing: new Map([["x", {} as DraftRow]]), items: ITEMS, now: NOW, baseline: false });
    expect(plan.alerts.map((a) => [a.docKey, a.why])).toEqual([["8001", "새 초안"], ["8002", "새 초안"]]);
    expect(plan.inserts.find((x) => x.doc_key === "8001")!.matched_terms).toContain(DRAFT_LABEL.chem);
    expect(plan.inserts.find((x) => x.doc_key === "8002")!.item_nos).toContain(5);
    expect(plan.inserts.find((x) => x.doc_key === "7973")).toBeUndefined();
    expect(plan.skipped.map((x) => x.id)).toEqual(["7973"]);
    expect(plan.inserts.every((x) => draftAlertable(x.item_nos.length, x.matched_terms))).toBe(true);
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
