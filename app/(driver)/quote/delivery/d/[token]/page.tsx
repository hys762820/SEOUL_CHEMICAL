import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { DriverScreen, DriverShell } from "@/app/(app)/quote/delivery/_components/driver-screen";
import { coordsOf } from "@/app/(app)/quote/delivery/_lib/driver-geo";
import { driverInitial } from "@/app/(app)/quote/delivery/_lib/driver-link-db";
import { TOKEN_RE } from "@/app/(app)/quote/delivery/_lib/driver-view";
import { DEPOT } from "@/app/(app)/quote/delivery/_lib/regions";

// 기사 화면 (카톡으로 받은 링크). 로그인 없이 토큰으로만 연다. 앱 설치 없음.
// 공개 경로라 proxy.ts 의 PUBLIC_PATHS 에 "/quote/delivery/d" 가 있어야 배포 환경에서 열린다 (들어 있음).
// 이 파일이 app/(app)/ 이 아니라 app/(driver)/ 아래에 있는 이유: app/(app)/layout.tsx 의 화면 틀은 지금 주소를 읽는데
// [token] 처럼 요청 때 정해지는 주소에서는 빌드가 실패한다. 기사에게 내부 메뉴를 내려보내지 않으려는 뜻도 있다.
// 괄호 폴더는 주소에 들어가지 않으므로 주소는 /quote/delivery/d/<토큰> 그대로다. 로직과 화면 조각은 app/(app)/quote/delivery/ 의 것을 쓴다.
// 위치는 수집하지 않는다. 아파트 좌표는 TMAP 버튼에만 쓰고 저장하지 않는다 (driver-geo.ts).

export const metadata: Metadata = {
  title: "오늘 배송 노선",
  description: "여기를 눌러 링크를 확인하세요.",
  openGraph: { title: "오늘 배송 노선", description: "여기를 눌러 링크를 확인하세요." },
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
  const r = await driverInitial(token);
  if ("error" in r) return <DriverShell message={r.error} />;
  // 주소 → 좌표: 열 때마다 다시 찾는다 (카카오 결과는 저장하지 않음)
  const coords = await coordsOf(r.addrs.map((s) => s.addr));
  return (
    <DriverScreen
      token={token}
      initial={r.view}
      coords={Object.fromEntries(r.addrs.map((s, i) => [s.seq, coords[i]]))}
      depot={{ name: DEPOT.name, ...DEPOT.coord }}
    />
  );
}
