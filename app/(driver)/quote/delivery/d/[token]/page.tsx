import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getAllowedUser } from "@/lib/auth/session";
import { DriverScreen, DriverShell } from "@/app/(app)/quote/delivery/_components/driver-screen";
import { coordsOf } from "@/app/(app)/quote/delivery/_lib/driver-geo";
import { driverPlaceState } from "@/app/(app)/quote/delivery/_lib/place-check-db";
import { dayLinkTokens, dayTripTokens, resolveDayLink } from "@/app/(app)/quote/delivery/_lib/day-link-db";
import { driverInitial } from "@/app/(app)/quote/delivery/_lib/driver-link-db";
import { dayPlanTrip, TOKEN_RE } from "@/app/(app)/quote/delivery/_lib/driver-view";
import { DEPOT } from "@/app/(app)/quote/delivery/_lib/regions";

// 기사 화면 (카톡으로 받은 링크). 로그인 없이 토큰으로만 연다. 앱 설치 없음.
// 공개 경로라 proxy.ts 의 PUBLIC_PATHS 에 "/quote/delivery/d" 가 있어야 배포 환경에서 열린다 (들어 있음).
// 이 파일이 app/(app)/ 이 아니라 app/(driver)/ 아래에 있는 이유: app/(app)/layout.tsx 의 화면 틀은 지금 주소를 읽는데
// [token] 처럼 요청 때 정해지는 주소에서는 빌드가 실패한다. 기사에게 내부 메뉴를 내려보내지 않으려는 뜻도 있다.
// 괄호 폴더는 주소에 들어가지 않으므로 주소는 /quote/delivery/d/<토큰> 그대로다. 로직과 화면 조각은 app/(app)/quote/delivery/ 의 것을 쓴다.
// 위치는 수집하지 않는다. 아파트 좌표는 TMAP 버튼에만 쓰고 저장하지 않는다 (driver-geo.ts).

export const metadata: Metadata = {
  title: "오늘 배송 운행",
  description: "여기를 눌러 링크를 확인하세요.",
  openGraph: { title: "오늘 배송 운행", description: "여기를 눌러 링크를 확인하세요." },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function DriverPage({ params }: PageProps<"/quote/delivery/d/[token]">) {
  return (
    <Suspense fallback={<DriverShell message="불러오는 중…" />}>
      <Screen params={params} />
    </Suspense>
  );
}

async function Screen({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await connection();
  if (!TOKEN_RE.test(token)) return <DriverShell message="없는 링크입니다." />;
  // 하루 링크면 그 기사의 그날 노선 중 아직 안 끝난 첫 노선을 연다
  const day = await resolveDayLink(token).catch(() => null);
  if (day && "error" in day) return <DriverShell message={day.error} />;
  const tripToken = day ? day.tripToken : token;
  const r = await driverInitial(tripToken);
  if ("error" in r) return <DriverShell message={day ? "운행을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요." : r.error} />;
  // 사무실 사람(로그인)이 관리자 모드에서 볼 때는 휴대폰 뒷자리를 묻지 않는다 (🎲 샘플 시험 기사는 그대로 묻는다)
  if (r.view.pinRequired && r.truckId !== "preview-sample-driver" && (await getAllowedUser().catch(() => null))) r.view.pinRequired = false;
  // 주소 → 좌표: 열 때마다 다시 찾는다 (카카오 결과는 저장하지 않음)
  const coords = await coordsOf(r.addrs.map((s) => s.addr));
  // 싣는 창고 (출발지 여러 곳). 옛 링크거나 못 찾으면 기본 창고
  const depotCoord = r.depot ? (await coordsOf([r.depot.addr]))[0] : null;
  // 출발 창고 다음에 들러 싣는 창고 (품목 창고가 여러 곳). 못 찾은 곳은 이름으로 TMAP 검색
  const pickupCoords = r.pickups.length ? await coordsOf(r.pickups.map((p) => p.addr)) : [];
  // 도착 위치 확인 (기사 관리에서 기사님마다 켬 + 동의). 못 읽으면 꺼진 것으로
  const place = await driverPlaceState(r.truckId).catch(() => ({ check: false, ask: false }));
  // 오늘 일정: 하루 링크면 그날 운행 전부, 아니면 이 운행만. 못 읽은 운행은 뺀다
  const tokens = (day ? await dayLinkTokens(token).catch(() => null) : null) ?? [tripToken];
  const trips = await Promise.all(tokens.map((tk) => (tk === tripToken ? r : driverInitial(tk).catch(() => null))));
  // 그날 마지막 운행인지 (마지막 곳 하차 뒤 퇴근). 운행 링크로 열었으면 그 기사님의 그날 운행 목록에서 찾는다
  const lastTrip = day
    ? !day.hasNext
    : r.truckId
      ? await dayTripTokens(r.view.deliveryDate, r.truckId).then((t) => t.length === 0 || t[t.length - 1] === tripToken).catch(() => true)
      : true;
  const dayPlan = trips.flatMap((x, i) => (x && !("error" in x) ? [dayPlanTrip(i + 1, x.view, [...(x.depot ? [x.depot] : []), ...x.pickups])] : []));
  return (
    <DriverScreen
      token={tripToken}
      trip={day ? { day: token, n: day.n, total: day.total, hasNext: day.hasNext } : undefined}
      lastTrip={lastTrip}
      initial={r.view}
      checkPlace={place.check}
      askConsent={place.ask}
      coords={Object.fromEntries(r.addrs.map((s, i) => [s.seq, coords[i]]))}
      depot={r.depot && depotCoord ? { name: r.depot.name, ...depotCoord } : { name: DEPOT.name, ...DEPOT.coord }}
      loads={[
        ...(r.depot ? [{ name: r.depot.name, coord: depotCoord ?? null, seqs: r.depot.seqs ?? [], items: r.depot.items ?? [] }] : []),
        ...r.pickups.map((p, i) => ({ name: p.name, coord: pickupCoords[i] ?? null, seqs: p.seqs ?? [], items: p.items ?? [] })),
      ]}
      dayPlan={dayPlan}
    />
  );
}
