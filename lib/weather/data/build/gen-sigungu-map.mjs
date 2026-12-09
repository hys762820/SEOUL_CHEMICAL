// 시·군·구 경계로 lib/weather/sigungu-map.ts 를 만든다. 지도를 2배 이상 확대하면 이 경계로 시·군·구별 색을 칠한다 (2026-12-09).
//
// 원본: admdongkor 행정동 경계 (https://github.com/vuski/admdongkor, 데이터 CC BY 4.0) ver20261001
// 다시 만들기 (저장소 맨 위에서, 내려받은 파일은 저장소 밖에 둔다):
//   1) ver20261001/HangJeongDong_ver20261001.geojson 을 내려받는다 (새 버전이 있으면 그 폴더의 파일)
//   2) 행정동을 시·군·구로 합치고 줄인다:
//      npx mapshaper@0.6 HangJeongDong_ver20261001.geojson -dissolve sgg copy-fields=sggnm,sidonm -simplify 1.5% keep-shapes -filter-slivers -o sgg.json format=geojson precision=0.0001
//   3) node lib/weather/data/build/gen-sigungu-map.mjs sgg.json
// 끝에 '앱 시·군·구 목록(areas.ts)과 맞지 않음'이 나오면 이름을 확인한다.
import { readFileSync, writeFileSync } from "node:fs";

const SRC = process.argv[2];
if (!SRC) throw new Error("사용: node lib/weather/data/build/gen-sigungu-map.mjs <시·군·구로 합친 geojson>");

const SIDO = {
  서울특별시: "seoul", 부산광역시: "busan", 대구광역시: "daegu", 인천광역시: "incheon", 대전광역시: "daejeon",
  울산광역시: "ulsan", 세종특별자치시: "sejong", 경기도: "gyeonggi", 강원특별자치도: "gangwon", 충청북도: "chungbuk",
  충청남도: "chungnam", 전북특별자치도: "jeonbuk", 경상북도: "gyeongbuk", 경상남도: "gyeongnam", 제주특별자치도: "jeju",
};
const GWANGJU_GU = new Set(["동구", "서구", "남구", "북구", "광산구"]);
const keyOf = (sido, name) => (sido === "전남광주통합특별시" ? (GWANGJU_GU.has(name) ? "gwangju" : "jeonnam") : SIDO[sido]);
// 앱(areas.ts)과 이름이 다른 곳
const RENAME = { "sejong|세종시": "세종특별자치시" };

// 시·도 지도(korea-map.ts)와 같은 투영: 메르카토르 후 같은 배율·자리 (시·도 경계 자료에 맞춰 구한 값)
const S = 79.14233067373911, X0 = -9811.787566253426, Y0 = 3387.355740027461;
const proj = ([lon, lat]) => [X0 + lon * S, Y0 - (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180 * S) / Math.PI];

const geo = JSON.parse(readFileSync(SRC, "utf8"));
const out = [];
for (const f of geo.features) {
  const { sidonm, sggnm } = f.properties;
  const k = keyOf(sidonm, sggnm);
  if (!k) throw new Error(`시·도 키 없음: ${sidonm}`);
  const n = RENAME[`${k}|${sggnm}`] ?? sggnm;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  let best = 0, cx = 0, cy = 0, area = 0;
  const d = polys
    .map((poly) =>
      poly
        .map((ring) => {
          const pts = ring.map(proj);
          let a = 0, x = 0, y = 0;
          for (let i = 0; i < pts.length - 1; i++) {
            const c = pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
            a += c; x += (pts[i][0] + pts[i + 1][0]) * c; y += (pts[i][1] + pts[i + 1][1]) * c;
          }
          // 이름 자리 = 가장 큰 고리의 무게중심
          if (Math.abs(a) > best) { best = Math.abs(a); cx = x / (3 * a); cy = y / (3 * a); }
          area += a / 2;
          const s = [];
          for (const p of pts) {
            const t = `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
            if (s[s.length - 1] !== t) s.push(t);
          }
          return "M" + s.slice(0, -1).join("L") + "Z";
        })
        .join(""),
    )
    .join("");
  out.push({ k, n, d, x: +cx.toFixed(1), y: +cy.toFixed(1), a: +Math.abs(area).toFixed(1) });
}
out.sort((a, b) => (a.k + a.n).localeCompare(b.k + b.n, "ko"));

writeFileSync(
  "lib/weather/sigungu-map.ts",
  `// 자동 생성 파일. 손으로 고치지 않는다. 다시 만들기: lib/weather/data/build/gen-sigungu-map.mjs 맨 위 설명
// 시·군·구 경계: admdongkor ver20261001 (https://github.com/vuski/admdongkor) · 데이터 CC BY 4.0 · 행정동을 시·군·구로 합치고 줄임
// 좌표는 시·도 지도(korea-map.ts)와 같은 투영. 제주·울릉도는 그릴 때 시·도 지도와 같은 만큼 옮긴다.

/** k: 앱 시·도 키, n: 시·군·구 이름(areas.ts와 같음), d: SVG 경로, x·y: 이름 자리, a: 넓이(지도 단위) */
export type SigunguShape = { k: string; n: string; d: string; x: number; y: number; a: number };

export const SIGUNGU: SigunguShape[] = ${JSON.stringify(out)};
`,
);

// 앱 시·군·구 목록과 맞추기
const areas = readFileSync("lib/weather/data/areas.ts", "utf8");
const app = new Set([...areas.matchAll(/"key":"(\w+)","name":"([^"]+)"/g)].map((m) => `${m[1]}|${m[2]}`));
const geoSet = new Set(out.map((o) => `${o.k}|${o.n}`));
console.log(`시·군·구 ${out.length}곳`);
const miss = [...app].filter((x) => !geoSet.has(x)), extra = [...geoSet].filter((x) => !app.has(x));
console.log("앱 시·군·구 목록(areas.ts)과 맞지 않음:", miss.length + extra.length ? { 경계없음: miss, 앱에없음: extra } : "없음");
