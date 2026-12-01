"use client";

// 바뀐 내역 목록 위 "품목" 선택 상자. 고르면 그 주소(?item=번호)로 간다. 목록과 주소는 서버(changes-tab.tsx)가 지금 품목 목록에서 만들어 넘긴다.

import { useRouter } from "next/navigation";

export function ItemSelect({ value, options }: { value: string; options: { value: string; label: string; href: string }[] }) {
  const router = useRouter();
  return (
    <label className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
      품목
      <select
        value={value}
        onChange={(e) => {
          const o = options.find((x) => x.value === e.target.value);
          if (o) router.push(o.href);
        }}
        className="max-w-[220px] rounded-md border border-line bg-white px-2 py-1 text-ink"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
