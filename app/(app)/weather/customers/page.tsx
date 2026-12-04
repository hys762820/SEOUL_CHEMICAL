import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { WeatherReady } from "../store";
import { CustomersView } from "./customers-view";

// 기상알림 › 거래처 목록: 수신처(견적 접수 자료에서 가져온 거래처)의 이름·번호·지역·주소 한눈에 보기
export default function WeatherCustomersPage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  await requireAllowedUser();
  return (
    <WeatherReady>
      <CustomersView />
    </WeatherReady>
  );
}
