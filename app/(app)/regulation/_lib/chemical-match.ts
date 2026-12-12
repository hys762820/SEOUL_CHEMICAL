// 원문에서 실제로 본 말과 검색 요청의 후보를 구분한다. 함량·거래 적용 여부는 판정하지 않는다.
export const searchSources = new Set(["jp-egov", "us-fr", "uk-leg", "at-ris", "se-riksdag", "uk-govuk"]);
const fold = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[‐‑–−]/g,"-").replace(/\s+/g," ").trim();
const casPattern = /^\d{2,7}-\d{2}-\d$/;
const derivative = /^(?:\s*[,;:]?\s*)(?:(?:(?:mono|di|tri)?(?:methyl|ethyl|phenyl|butyl|isopropyl|alkyl)|iron|lithium|sodium|potassium|ammonium|calcium|zinc|bis|tris)\s+){0,4}(?:esters?|salts?|derivatives?|ethers?|chlorides?|adducts?)\b/i;
const acidTail = /^(?:二|一|三|水素|氫|氢|塩|盐|エステル|コデイン|ヒドロコデイン|チルミコシン|タイロシン|カルシウム|ナトリウム|カリウム|アンモニウム|マグネシウム|鉄|钾|钠|铵|钙|酯)/;
export function chemicalIn(value: string, term: string): boolean {
  const text = fold(value);
  const name = fold(term);
  if (!name) return false;
  const cas = casPattern.test(name);
  const eastAsian = /[一-龥ァ-ヶ]/.test(name);
  for (let i=text.indexOf(name); i>=0; i=text.indexOf(name,i+1)) {
    const left=text.slice(0,i), right=text.slice(i+name.length);
    if (cas) {
      if (!/[\d-]$/.test(left) && !/^[\d-]/.test(right)) return true;
      continue;
    }
    if (!eastAsian && (/[\p{L}\p{N}-]$/u.test(left) || /^[\p{L}\p{N}-]/u.test(right))) continue;
    if (/^(リン酸|りん酸|燐酸|磷酸)$/.test(name) && (acidTail.test(right.trimStart()) || /(?:[ァ-ヺー]|チオ|亜|焦|多聚|亚|三聚|次|二|三|过)$/.test(left))) continue;
    // 혼합 문서에서 이후에 나오는 독립된 물질명은 계속 검사한다.
    if (/^(リン酸|りん酸|燐酸)$/.test(name) && /^の[^。、;]{0,45}エステル/.test(right)) continue;
    if (name === "硫酸アンモニウム" && /過$/.test(left)) continue;
    if (name === "炭酸ナトリウム" && /^過酸化水素付加物/.test(right)) continue;
    if (name === "グリセリン" && (/(?:ニトロ|酸|エチレン)$/.test(left) || /^脂肪酸/.test(right))) continue;
    if (/^(甘油|丙三醇)$/.test(name) && (/(?:硝化|聚|二|三)$/.test(left) || /^(?:酯|醚|三酯|二酯|单酯|脂肪酸酯)/.test(right))) continue;
    if (name === "尿素" && (/[ァ-ヺー]$/.test(left) || /^ホルムアルデヒド/.test(right))) continue;
    if (/^(glycerol|glycerin|glycerine)$/.test(name) && /(?:esters?|ethers?) (?:with|of) $/.test(left)) continue;
    if (/^(尿素|グリセリン)$/.test(name) && /^(?:樹脂|誘導体|エステル|树脂)/.test(right)) continue;
    if (derivative.test(right) || /(?:\b(?:bis|tris)\([^)]*\)|\b(?:mono|di|tri)?(?:ethyl|butyl|methyl|phenyl)|[)\]])\s*$/.test(left)) continue;
    if (/^urea$/i.test(name) && /^\s+(?:formaldehyde|resin|nitrate)\b/.test(right)) continue;
    return true;
  }
  return false;
}

// 검토 우선 신호는 품목 일치 근거로 사용하지 않는다.
const prioritySignals = [
  /five[- ]year (?:\(sunset\) )?reviews?|sunset review|climate change levy|salt substitutes|esters? with glycerol in pesticide formulations/i,
  /klimatrapportering|utsläpp av växthusgaser|地球温暖化対策|脱炭素成長/i,
  /miljöfarlig verksamhet|avfallsförordning|arzneitaxe|bäderhygiene|医薬品.*(?:品質|安全性)/i,
  /anti[- ]?dumping|countervailing|import (?:ban|restriction|prohibition|permit|licen)|export (?:ban|control|restrict|prohibition|licen)|sanctions?|prohibited|prohibition|tariff|quota|importation of|exportation of|customs duties|carbon border adjustment/i,
  /new chemicals?; receipt|pesticide registration|hazardous (?:materials|substances|air pollutants)|toxic substances?|significant new use|substances? subject to|chemical (?:risk|safety|regulation|control|substance)|regulation of chemicals|precursors?|food additives?|approved additives|fertili[sz]ers?|phosphate salts?|\bREACH\b|poisons?|reporting deadline/i,
  /輸出|輸入|禁止|規制|化学物質|毒物|劇物|危険物|農薬|肥料|食品添加物|関税|制限|危険品|労働安全衛生|消防法|化審法|環境汚染|海洋汚染|麻薬|食品表示|飼料|保安規則/,
  /einfuhr|ausfuhr|verbot|beschränkung|verordnung.*(?:chemikalien|gefahrstoff)|kemiska produkter|förbud|kemikalier|tull/i,
];
export const abstractPrefix = "공식 초록 일치: ";
export function reviewSignal(title: string) {
  const text = title.normalize("NFKC");
  return prioritySignals.some(pattern => pattern.test(text));
}
