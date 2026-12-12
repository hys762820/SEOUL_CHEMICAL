// 읽기 전용. 실제 키나 응답 본문은 출력하지 않는다. DB 및 발송 경로 없음.
import "./ts-hooks.mjs";
const { getLawmakingAdapter } = await import("../_adapters/lawmaking/index.ts");
const { getAssemblyAdapter } = await import("../_adapters/assembly/index.ts");
const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
const { getGazetteAdapter } = await import("../_adapters/gazette/index.ts");
const { readQuantity } = await import("./attachment-watch.ts");
const law = getLawAdapter();
const notices = getLawmakingAdapter();
const bills = getAssemblyAdapter();
const gazette = getGazetteAdapter();
async function check(name, adapter, read) {
  if (adapter.source !== "real") {
    console.log(name, "인증 설정 없음");
    process.exitCode = 1;
    return;
  }
  try {
    const result = await read();
    console.log(name, JSON.stringify(result));
  } catch (error) {
    console.log(name, "실패",error.name, error.cause?.code ?? String(error.message).match(/\b[45]\d\d\b/)?.[0] ?? "응답 확인 필요");
    process.exitCode = 1;
  }
}
const today = new Date(Date.now()+9*3600000).toISOString().slice(0,10);
const from = new Date(Date.parse(today)-30*86400000).toISOString().slice(0,10);
await Promise.all([
  check("입법센터", notices, async () => {
    const list = await notices.listAdministrative({ open: true });
    const legislation = await notices.listLegislative({ open: true });
    return [list.length, legislation.length, ...[...list, ...legislation].filter(x => /인체급성유해성물질|대외무역법 시행령/.test(x.title)).map(x=>[x.seq,x.endsOn])];
  }),
  check("국회", bills, async () => (await bills.listBillsByName(22, "화학물질관리법")).length),
  check("관보", gazette, async () => (await gazette.list({from,to:today,search:"인체급성유해성물질"}, 2)).items.map(x=>x.publishedOn)),
  check("규정수량", law, async () => {
    const versions = await law.searchCurrent("admrul","유해화학물질의 규정수량");
    const info = [];
    for (const v of versions.slice(0,3)) {
      const { codes } = await readQuantity(law, v);
      info.push([v.name, v.versionKey, codes.size, codes.has("7664-38-2")]);
    }
    return info;
  }),
  check("필수농자재",law,async ()=>(await law.searchCurrent("law","필수농자재")).map(v=>v.name)),
]);
