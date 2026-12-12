// 기본 실행은 집계만 출력한다. --review는 참고 후보의 공식 원제목을 짧게 출력한다.
import "./ts-hooks.mjs";
const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const { overseasDocClass } = await import("./overseas-new-doc.ts");
const { searchSources } = await import("./chemical-match.ts");
const { matchEvidence } = await import("./match-evidence.ts");
const db = createSupabaseAdminClient();
const ctx = { hiddenBis: new Set(), vanbanNos: new Set() };
const stats = {};
for (let start = 0; ; start += 500) {
  const {data,error}=await db.from("regulation_overseas_docs").select("id,source,title,item_nos,matched_terms")
    .in("source",[...searchSources]).eq("is_active",true).order("id").range(start,start+499);
  if (error) throw new Error("해외 문서 읽기 실패");
  for (const r of data) {
    if (!r.item_nos?.length || overseasDocClass({...r,title:null},ctx)!=="new") continue;
    const stat=stats[r.source]??={prior:0,confirmed:0,review:0,reference:0};
    stat.prior++;
    const e=matchEvidence({source:r.source,title:r.title,itemNos:r.item_nos,matchedTerms:r.matched_terms??[]});
    if (overseasDocClass(r,ctx)==="reference") {
      stat.reference++;
      if(process.argv.includes("--review")) console.log(r.source,r.title.slice(0,65));
    }
    else if (e.confirmed) stat.confirmed++;
    else stat.review++;
  }
  if(data.length<500)break;
}
console.table(stats);

if (process.argv.includes("--us")) {
  const { PoliteClient, SITES } = await import("../_adapters/overseas/common.ts");
  const { createUsFrReal } = await import("../_adapters/overseas/us-fr/real.ts");
  const { TITLE_RULE_WORDS, titleHas } = await import("./overseas-check.ts");
  const client = new PoliteClient(SITES.find(s => s.source === "us-fr"));
  for(const {word} of TITLE_RULE_WORDS["us-fr"]) {
    const docs = await createUsFrReal().search(client,{terms:[word],cas:"",hs6:""},"2026-01-01");
    console.log(word,docs.filter(d=>titleHas(d.title,word,"en")).map(d=>[d.docKey,Boolean(d.officialAbstract)]));
  }
}
