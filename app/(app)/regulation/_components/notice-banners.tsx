import Link from "next/link";
import type { Banner } from "./banner-rules";

// 화면 맨 위 안내 띠(요약 카드 위). 무엇을 띄울지는 banner-rules.ts가 정한다.
// globals.css의 기존 색만 쓴다(빨간색 없음).

export { buildBanners } from "./banner-rules";

export function NoticeBanners({ banners }: { banners: Banner[] }) {
  if (banners.length === 0) return null;
  return (
    <div className="mb-3 space-y-2">
      {banners.map((b) => {
        const cls = `block rounded-lg border px-4 py-2 text-[13px] ${
          b.strong ? "border-brand-navy bg-white font-semibold text-brand-navy" : "border-brand-sky bg-brand-sky-pale text-brand-navy"
        }`;
        return b.href ? (
          <Link key={b.key} href={b.href} className={`${cls} hover:underline`}>
            {b.text}
          </Link>
        ) : (
          <p key={b.key} className={cls}>
            {b.text}
          </p>
        );
      })}
    </div>
  );
}
