// 일본 세관(customs.go.jp) 시험(88단계). 사이트에 요청하지 않는다: 시험 화면은 실제 구조(2026-12-10 받은 화면)를 흉내 낸 작은 글자.
import { describe, expect, it } from "vitest";
import { eraDate, hs6Of, originsOf, parseChosa, parseKazei, parseNews, parseRulingDetail, parseRulingList, type DutyEntry, type RulingRow } from "../_adapters/overseas/jp-customs/parse";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { CUSTOMS_LABEL, CUSTOMS_RUN_SOURCE, customsNameHits, dutyMatch, newsMatch, planCustoms, rulingKey, rulingMatch, rulingTargets, type MeasureRow } from "./jp-customs";
import { overseasTerms } from "./overseas-names";
import { customsIsReference } from "./jp-customs-view";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = "2026-12-10T21:30:00.000Z"; // 서울 2026-12-11 06:30

const news = (blocks: string) => `<div id="contents"><ul>${blocks}</ul></div>`;
const block = (md: string, items: [string, string, string][]) =>
  `<li><h3><span>${md}</span><br />${items.map(([alt, href, t]) => `<span><img src="/x.gif" alt="${alt}" width="60" /></span>&nbsp;<a href="${href}">${t}</a><br />`).join("")}</h3></li>`;
const kazei = `<div id="contents"><h2 class="decoH2"><span>不当廉売関税</span></h2>
<h3 class="decoH3"><span>大韓民国産及び中華人民共和国（香港地域及びマカオ地域を除く。）産水酸化ナトリウム</span></h3>
<table><tbody><tr><td width="113">対象品目</td><td><a href="/tariff/x.htm">関税率表第2815.12号に掲げる水酸化ナトリウム</a></td></tr>
<tr><td width="113">税率</td><td>49.5％</td></tr><tr><td width="113">課税期間</td><td>平成28年8月9日～令和13年12月1日</td></tr>
<tr><td width="113">根拠政令</td><td><a href="/kaisei/seirei/a.pdf">水酸化ナトリウムに対して課する不当廉売関税に関する政令</a></td></tr></tbody></table>
<h3 class="decoH3"><span>中華人民共和国産黒鉛電極</span></h3>
<table><tbody><tr><td>対象品目</td><td>関税率表第8545.11号に掲げる黒鉛電極</td></tr><tr><td>税率</td><td>95.2％</td></tr><tr><td>課税期間</td><td>令和７年７月３日～令和12年７月２日</td></tr></tbody></table>
<!--contents end-->`;
const chosa = `<div id="contents"><h2><span>不当廉売関税</span></h2><ul><li><a href="tio2.html">中華人民共和国産二酸化チタンルチル型をもととした顔料及び調製品【当初調査】</a></li></ul><h6>（不当廉売関税調査手続に関する問い合わせ先）</h6>`;
const rulingList = (rows: [string, string, string, string][]) =>
  `<b>${rows.length} 件中の 1&#xFF5E;${rows.length} を表示</b><table>${rows
    .map(([hs, name, no, d]) => `<tr><td class='col1'><a href="https://www.customs.go.jp/tetsuzuki_search/bunrui/J1/26/J${no}.htm">${hs}</a></td><td class='col2'>${name}</td><td class='col3'>概要</td><td class='col4'>${no}</td><td class='col5'>${d}</td></tr>`)
    .join("\n")}</table>`;

describe("일본 이름(88단계)", () => {
  it("STPP·CMC·포도당 일본어 이름과 다른 표기", () => {
    expect(overseasTerms(13, "ja")).toEqual(["トリポリリン酸ナトリウム", "トリポリりん酸ナトリウム", "三りん酸ナトリウム"]);
    expect(overseasTerms(26, "ja")).toEqual(["カルボキシメチルセルロースナトリウム", "カルボキシメチルセルロース"]);
    expect(overseasTerms(27, "ja")).toEqual(["ぶどう糖", "グルコース", "ブドウ糖"]);
  });
  it("일본 이름 규칙: 가타카나·酸·化 앞, 脂肪酸·エステル 뒤면 다른 물질", () => {
    expect(customsNameHits("含水結晶ぶどう糖", ITEMS).map((h) => h.no)).toEqual([27]);
    expect(customsNameHits("セスキ炭酸ナトリウムを不織布に", ITEMS)).toEqual([]);
    expect(customsNameHits("グリセリン脂肪酸エステル及び二酸化けい素の混合物", ITEMS)).toEqual([]);
  });
});

describe("화면 읽기", () => {
  it("새 소식: 날짜 연도는 위에서부터(월이 커지면 전 해), 상대 주소·http → https", () => {
    const rows = parseNews(news(block("1月5日", [["法令", "../kaisei/a.htm", "A"]]) + block("12月26日", [["その他", "http://www.customs.go.jp/b.pdf", "B<img alt='PDF'/>"]])), "2027-01-10")!;
    expect(rows).toEqual([
      { date: "2027-01-05", category: "法令", title: "A", url: "https://www.customs.go.jp/kaisei/a.htm", pdf: false },
      { date: "2026-12-26", category: "その他", title: "B", url: "https://www.customs.go.jp/b.pdf", pdf: true },
    ]);
    expect(parseNews("<html>maintenance</html>", "2026-12-10")).toBeNull();
  });
  it("특수관세 부과 중·조사 중, 와력 날짜, 원산지, HS", () => {
    const k = parseKazei(kazei)!;
    expect(k[0]).toMatchObject({ status: "부과 중", kind: "不当廉売関税", origins: ["KR", "CN"], hs6: ["281512"], rate: "49.5％", startOn: "2016-08-09", endOn: "2031-12-01" });
    expect(k[0].basis.map((b) => b.url)).toEqual(["https://www.customs.go.jp/kaisei/seirei/a.pdf"]);
    expect(k[1]).toMatchObject({ hs6: ["854511"], startOn: "2025-07-03", endOn: "2030-07-02", origins: ["CN"] });
    expect(parseChosa(chosa)!).toEqual([expect.objectContaining({ status: "조사 중", kind: "不当廉売関税", url: "https://www.customs.go.jp/tokusyu/tio2.html" })]);
    expect(eraDate("令和元年5月1日")).toBe("2019-05-01");
    expect(eraDate("令和８年２月３０日")).toBeNull();
    expect(originsOf("大韓民国産並びに台湾、澎湖諸島、金門及び馬祖から成る独立の関税地域産ビスフェノールA")).toEqual(["KR", "TW"]);
    expect(hs6Of("関税率表第7210.49号、第7212.30号")).toEqual(["721049", "721230"]);
  });
  it("사전교시 결과·상세", () => {
    const r = parseRulingList(rulingList([["1702.30-221", "含水結晶ぶどう糖", "126000923", "20260507"]]))!;
    expect(r.total).toBe(1);
    expect(r.rows[0]).toMatchObject({ hsCode: "1702.30-221", regNo: "126000923", date: "2026-05-07" });
    expect(parseRulingList("キーワードに該当する情報は存在しません。")).toEqual({ total: 0, rows: [] });
    expect(parseRulingList("<html>x</html>")).toBeNull();
    const d = parseRulingDetail(`<table><tr><th scope="row">登録番号</th><td>126000923</td></tr><tr><th scope="row">税関</th><td>東京</td></tr><tr><th scope="row">処理年月日</th><td>20260507</td></tr>
      <tr><th scope="row">分類理由</th><td>本品は、ぶどう糖であり… －－－以下余白－－－</td></tr><tr><th scope="row">法令</th><td> 食品衛生 </td></tr></table>`)!;
    expect(d).toMatchObject({ regNo: "126000923", customs: "東京", date: "2026-05-07", reason: "本品は、ぶどう糖であり…", laws: "食品衛生" });
  });
});

describe("고르기·계획", () => {
  const ruling = (hs: string, name: string, no = "126000923", date = "2026-05-07"): RulingRow => ({ regNo: no, hsCode: hs, name, summary: "", date, url: `https://www.customs.go.jp/x/J${no}.htm` });
  const base = { news: [], duties: [], rulings: [], details: new Map(), knownDocs: new Set<string>(), measures: [] as MeasureRow[], egovTitles: new Map<string, string>(), items: ITEMS, now: NOW };

  it("새 소식: 우리 품목 이름·HS, 또는 분류 개정(확인 필요)만. 특수관세 공지도 우리 품목일 때만", () => {
    expect(newsMatch({ date: "2026-12-02", category: "法令", title: "水酸化カリウムに対して課する不当廉売関税に関する政令", url: "u", pdf: false }, ITEMS)).toBeNull();
    expect(newsMatch({ date: "2026-12-02", category: "法令", title: "水酸化ナトリウムに対して課する不当廉売関税", url: "u", pdf: false }, ITEMS)!.hits.map((h) => h.no)).toEqual([5]);
    const p = planCustoms({ ...base, baseline: false, news: [{ date: "2026-12-02", category: "法令", title: "輸出統計品目表及び輸入統計品目表を定める等の件の一部を改正する件", url: "u", pdf: false }] });
    expect(p.docs[0]).toMatchObject({ doc_type: "품목 분류 개정", item_nos: [] });
    expect(p.docs[0].matched_terms).toContain(CUSTOMS_LABEL.itemCheck);
    expect(p.counts.alerts).toBe(1);
  });

  it("특수관세: 우리 품목 줄만 기억, 처음은 기준(변경 줄 없음), 세율·기간·끝남은 변경 줄", () => {
    const duties = parseKazei(kazei)!;
    expect(dutyMatch(duties[1], ITEMS)).toEqual([]);
    const first = planCustoms({ ...base, duties, baseline: true });
    expect(first.measureInserts).toHaveLength(1);
    expect(first.measureInserts[0]).toMatchObject({ hs6: "281511", measure_type: "부과 중:不当廉売関税", origin: "KR,CN" });
    expect(first.docs).toEqual([]);
    const stored = { ...first.measureInserts[0], id: 9 };
    const same = planCustoms({ ...base, duties, measures: [stored], baseline: false });
    expect(same.docs).toEqual([]);
    const changed: DutyEntry[] = [{ ...duties[0], rate: "60.0％", endOn: "2036-12-01" }, duties[1]];
    const ch = planCustoms({ ...base, duties: changed, measures: [stored], baseline: false });
    expect(ch.docs.map((d) => d.doc_type)).toEqual(["반덤핑 세율 바뀜·기간 연장"]);
    expect(ch.docs[0].item_nos).toEqual([5]);
    const ended = planCustoms({ ...base, duties: [duties[1]], measures: [stored], baseline: false });
    expect(ended.docs.map((d) => d.doc_type)).toEqual(["반덤핑 끝남"]);
    expect(ended.measureUpdates).toEqual([{ id: 9, cols: { is_active: false, last_seen_at: NOW } }]);
  });

  it("e-Gov 에 같은 정령이 최근에 잡혔으면 '같음'(카드·메일 한 번만)", () => {
    const duties = parseKazei(kazei)!;
    const p = planCustoms({ ...base, duties, baseline: false, egovTitles: new Map([["水酸化ナトリウムに対して課する不当廉売関税に関する政令", "https://laws.e-gov.go.jp/x"]]) });
    expect(p.docs[0].matched_terms).toContain(CUSTOMS_LABEL.sameEgov);
    expect(p.docs[0].summary).toContain("같은 정령(e-Gov): https://laws.e-gov.go.jp/x");
    expect(p.counts.alerts).toBe(0);
    expect(customsIsReference(p.docs[0].matched_terms)).toBe(true);
  });

  it("사전교시: 세번 앞 6자리 또는 품명, 키 = 등록번호 + 세번, 이미 저장한 키는 상세를 열지 않음", () => {
    const g = ruling("1702.30-221", "含水結晶ぶどう糖");
    expect(rulingMatch(g, ITEMS).map((h) => h.no)).toEqual([27]);
    expect(rulingMatch(ruling("3824.99-999", "グリセリン脂肪酸エステル"), ITEMS)).toEqual([]);
    expect(rulingKey(g)).toBe("ruling:126000923:1702.30-221");
    expect(rulingTargets([g, g], ITEMS, new Set())).toHaveLength(1);
    expect(rulingTargets([g], ITEMS, new Set([rulingKey(g)]))).toHaveLength(0);
    const p = planCustoms({ ...base, rulings: [g, ruling("1702.30-221", "含水結晶ぶどう糖", "126000924")], baseline: true });
    expect(p.docs.map((d) => d.doc_key)).toEqual(["ruling:126000923:1702.30-221", "ruling:126000924:1702.30-221"]);
    expect(p.docs[0]).toMatchObject({ doc_type: "품목 분류 회답", published_on: "2026-05-07", first_seen_at: "2026-05-07T00:00:00.000Z" });
    expect(customsIsReference(p.docs[0].matched_terms)).toBe(true); // 기준 등록
    expect(p.counts.alerts).toBe(0);
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: CUSTOMS_RUN_SOURCE, startedAt: NOW, success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 일본 세관(customs.go.jp)", key: "" }]);
  });
});
