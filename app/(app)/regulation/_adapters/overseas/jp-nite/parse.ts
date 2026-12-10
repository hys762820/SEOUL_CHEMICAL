// 일본 NITE-CHRIP 업데이트 이력·별지 엑셀 읽기(2026-12-10, 92단계). 요청 없음(글자·파일 내용만 다룬다).
//
// 이용조건(/chem/chrip/chrip_search/html/condUse.html): "本システムで公開している情報は、どなたでも以下に従って、複製、公衆送信、翻訳・変形等の翻案等、
//   自由に利用できます。商用利用も可能です。" 출처 기재, 가공하면 가공 표시. "CASの事前許可なくCAS登録番号を再配布することは禁じられています。"
//   제3자 권리 자료는 각자 허락. "一定時間内に大量又は多数の通信があったと当機構が認めた場合、その回線からの通信の利用を中止する処置をとることがあります。"
// 주소: www.chem-info.nite.go.jp(www 없는 이름은 DNS 에 없음). robots.txt 는 503 "Access denied."(2026-12-09·10 같음, 읽지 못함).
//
// 업데이트 이력 /chem/chrip/chrip_search/html/update.html(한 화면, 약 0.5MB): 회차마다 <span class="T-cell-2"><strong>2026年11月24日</strong></span>
//   → "更新別紙[Excelファイル]"(../dt/excel/oshirase/CHRIPverYYYYMMDDsub.xlsx, 2024-09 이후 회차) → <li>법(정보원) 이름<br>추가·삭제 글.
// 별지 엑셀: 정보원마다 시트(이름 = 정보원 ID, 예 "RJ_01_020"), 1행 ID·2행 일본어 이름·3행 영어 이름·머리 행(CAS RN·更新内容) 아래 줄마다 CAS RN·追加/削除/修正.
//   법 시트에 물질 이름 칸은 없다. CAS 는 우리 품목과 맞추는 데만 쓰고 어디에도 남기지 않는다(이 파일 밖으로는 맞춘 결과만).

export const NITE_HOME = "https://www.chem-info.nite.go.jp";
export const NITE_UPDATE = `${NITE_HOME}/chem/chrip/chrip_search/html/update.html`;
export const NITE_TERMS = `${NITE_HOME}/chem/chrip/chrip_search/html/condUse.html`;
/** 별지 주소가 이 아래일 때만 받는다 */
export const NITE_SUB_DIR = "/chem/chrip/chrip_search/dt/excel/oshirase/";

export type NiteRound = { date: string; subUrl: string | null; items: { law: string; text: string }[] };
/** 별지 시트 하나: 정보원 ID(시트 이름이 ID 모양일 때), 일본어 이름, 줄(CAS·변경) */
export type NiteSheet = { sheet: string; id: string | null; nameJa: string; rows: { cas: string; change: "追加" | "削除" | "修正" | "" }[] };

const plain = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t\r]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .trim();

/** 업데이트 이력 화면 → 회차(최신 먼저). 날짜 모양이 "YYYY年M月D日"인 회차만. 하나도 없으면 null(화면 모양이 바뀜) */
export function parseUpdateHistory(html: string): NiteRound[] | null {
  const out: NiteRound[] = [];
  const parts = html.split(/<span class="T-cell-2">\s*<strong>/).slice(1);
  for (const p of parts) {
    const d = p.match(/^\s*(\d{4})年(\d{1,2})月(\d{1,2})日/);
    if (!d) continue;
    const body = p.split(/<span class="T-cell-2">/)[0];
    const sub = body.match(/href="([^"]+\.xlsx)"/)?.[1] ?? null;
    out.push({
      date: `${d[1]}-${d[2].padStart(2, "0")}-${d[3].padStart(2, "0")}`,
      subUrl: sub ? new URL(sub, NITE_UPDATE).toString() : null,
      items: [...body.matchAll(/<li>([\s\S]*?)(?=<\/li>|<li>|<\/ol>)/g)]
        .map((m) => plain(m[1]))
        .filter(Boolean)
        .map((t) => ({ law: t.split("\n")[0].trim(), text: t })),
    });
  }
  return out.length ? out : null;
}

const ID_RE = /^[A-Z]{2}_\d{2}_\d{3}$/;
/** 별지 엑셀(내용) → 시트들. exceljs(저장소에 있는 패키지)로 읽는다 */
export async function parseSubXlsx(data: ArrayBuffer | Uint8Array): Promise<NiteSheet[]> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((data instanceof Uint8Array ? data : new Uint8Array(data)).buffer as ArrayBuffer);
  const text = (v: unknown): string => {
    if (v == null) return "";
    if (typeof v === "object") {
      const o = v as { richText?: { text: string }[]; text?: unknown; result?: unknown };
      return o.richText ? o.richText.map((t) => t.text).join("") : String(o.text ?? o.result ?? "");
    }
    return String(v);
  };
  const out: NiteSheet[] = [];
  for (const ws of wb.worksheets) {
    const name = ws.name.trim();
    const rows: string[][] = [];
    ws.eachRow((row) => rows.push(Array.from({ length: row.cellCount }, (_, i) => text(row.getCell(i + 1).value).trim())));
    const head = rows.findIndex((r) => r.some((c) => /^CAS RN/i.test(c)) && r.some((c) => /更新内容/.test(c)));
    const casCol = head >= 0 ? rows[head].findIndex((c) => /^CAS RN/i.test(c)) : -1;
    const chCol = head >= 0 ? rows[head].findIndex((c) => /更新内容/.test(c)) : -1;
    const data2 = head >= 0 ? rows.slice(head + 1) : [];
    out.push({
      sheet: name,
      id: ID_RE.test(name) ? name : null,
      nameJa: rows[1]?.[0] ?? "",
      rows: data2
        .map((r) => {
          const ch = r[chCol] ?? "";
          return { cas: (r[casCol] ?? "").trim(), change: (/追加/.test(ch) ? "追加" : /削除/.test(ch) ? "削除" : /修正/.test(ch) ? "修正" : "") as NiteSheet["rows"][number]["change"] };
        })
        .filter((r) => r.cas),
    });
  }
  return out;
}
