// 오늘 배차 카드에서 오늘 배차가 없을 때의 두 모습(2026-12-10 담당자 요청: 배차 상황마다 보여 줄 내용이 달라야 한다).
//   UpcomingDeliveries: 오늘은 없지만 이후 예정이 있을 때 → 맨 위 '다음 배차' 요약(날짜 · 며칠 뒤 · 회전 · 곳 · 미전달) + 예정 날짜 목록 + [배차 화면 열기]
//   NoDelivery: 오늘도 이후도 없을 때(또는 이후 일정을 아직 모를 때) → 가운데 빈 화면 안내 + [배차하러 가기]
// 예정 값(upcoming)은 배차 public.ts 에 아직 없어 예시 화면에서만 보인다(배차 담당에게 요청, home.md).

import Link from "next/link";
import { dateWithWeekday, daysAheadLabel, daysBetween } from "../_lib/format";
import type { DeliveryUpcoming } from "../_lib/preview";
import { GoButton } from "./card";
import { DELIVERY_TAG as TAG } from "./delivery-colors";

function CalendarIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
      <path d="M8 14h2M14 14h2M8 17h2" />
    </svg>
  );
}

function TruckIcon({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 6.5h11v9.5h-11zM13.5 9.5h4l3 3.2v3.3h-7" />
      <circle cx="6.5" cy="17.5" r="1.8" fill="white" />
      <circle cx="17" cy="17.5" r="1.8" fill="white" />
    </svg>
  );
}

/** 오늘은 없지만 이후 예정된 배차가 있을 때 */
export function UpcomingDeliveries({
  today,
  upcoming,
  href,
}: {
  today: string;
  upcoming: DeliveryUpcoming[];
  href: string;
}) {
  const [next, ...rest] = upcoming;
  const unsentRest = rest.reduce((n, u) => n + u.unsent, 0);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 맨 위: 오늘은 없음 → 다음 배차 요약(오늘 배차 요약 칸과 같은 하늘 바탕) */}
      <p className="flex items-center gap-1.5 text-[12px] font-semibold text-faint">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#c9d2e0]" />
        오늘은 배차가 없습니다
      </p>
      <div className="mt-2 flex items-center gap-4 rounded-2xl bg-brand-sky-pale px-4 py-3.5">
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-white text-brand-navy shadow-[0_1px_2px_rgba(16,24,64,0.06)]">
          <CalendarIcon />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-muted">
            다음 배차
            <span className="rounded-md bg-white px-1.5 py-px text-[11px] font-bold text-brand-sky tabular-nums">
              {daysAheadLabel(today, next.date)}
            </span>
          </p>
          <p className="mt-0.5 text-[22px] leading-tight font-extrabold tracking-[-0.02em] text-brand-navy tabular-nums">
            {dateWithWeekday(next.date)}
          </p>
          <p className="mt-1 text-[12.5px] text-muted tabular-nums">
            <b className="font-bold text-ink">{next.routes}</b>회전 ·{" "}
            <b className="font-bold text-ink">{next.stops}</b>곳
            {next.unsent > 0 ? (
              <span className="ml-1.5 font-semibold text-[#a86200]">
                · 미전달 {next.unsent}회전
              </span>
            ) : (
              <span className="ml-1.5 text-faint">· 모두 전달함</span>
            )}
          </p>
        </div>
      </div>

      {/* 그 뒤 예정 날짜 목록(다음 배차는 위 칸에만, 같은 값을 두 번 보이지 않게). 미전달이 있으면 주황 표시 */}
      {rest.length > 0 && (
        <>
          <div className="mt-4 flex items-center justify-between text-[12px] font-semibold text-faint">
            <span>그 뒤 예정</span>
            <span className="font-normal tabular-nums">
              {rest.length}일
              {unsentRest > 0 && (
                <span className="ml-1.5 font-semibold text-[#a86200]">
                  미전달 {unsentRest}회전
                </span>
              )}
            </span>
          </div>
          <ul className="mt-1.5 min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
            {rest.map((u) => (
              <li
                key={u.date}
                className="border-line-soft [&:not(:first-child)]:border-t"
              >
                <Link
                  href={href}
                  className="group flex items-center gap-3 rounded-lg px-1 py-2.5 transition-colors hover:bg-[#f6f8fb]"
                >
                  <span className="w-[74px] flex-none text-[13.5px] font-bold text-ink tabular-nums group-hover:text-brand-navy">
                    {dateWithWeekday(u.date)}
                  </span>
                  <span className="w-10 flex-none text-[11.5px] text-faint">
                    {daysBetween(today, u.date) <= 2
                      ? daysAheadLabel(today, u.date)
                      : `D-${daysBetween(today, u.date)}`}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted tabular-nums">
                    {u.routes}회전 · {u.stops}곳
                  </span>
                  <span
                    className={`flex-none rounded-md px-1.5 py-0.5 text-[11px] font-bold ${u.unsent > 0 ? TAG.unsent : TAG.done}`}
                  >
                    {u.unsent > 0 ? `미전달 ${u.unsent}` : "전달함"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-auto flex justify-end pt-3">
        <GoButton href={href}>배차 화면 열기</GoButton>
      </div>
    </div>
  );
}

/**
 * 오늘도 이후도 배차가 없을 때. known=false 면 이후 일정을 아직 모르는 것(배차 public.ts 에 예정 값이 없음)이라
 * '예정된 배차가 없다'고 말하지 않고 오늘 없음만 알린다.
 */
export function NoDelivery({ href, known }: { href: string; known: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f1f4f9] text-[#9aa4ba]">
        <TruckIcon />
      </span>
      <div>
        <p className="text-[15px] font-bold text-ink">
          {known ? "예정된 배차가 없습니다" : "오늘은 배차가 없습니다"}
        </p>
        <p className="mt-1 text-[12.5px] leading-relaxed break-keep text-faint">
          {known
            ? "접수한 건을 배차하면 이곳에서 오늘 배송 진행을 볼 수 있습니다."
            : "이후 예정된 배차는 배차 화면에서 확인할 수 있습니다."}
        </p>
      </div>
      <GoButton href={href}>
        {known ? "배차하러 가기" : "배차 화면 열기"}
      </GoButton>
    </div>
  );
}
