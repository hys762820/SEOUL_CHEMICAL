"use client";

// 서버가 보내는 파일(엑셀 등)을 내려받는다. 2026-12-09: <a download> 로 받으면 일부 크롬에서 파일 이름이
// 'd448bf9f-…'처럼 임의 글자로, 확장자 없이 저장되는 문제가 있어 직접 받아 이름을 붙여 저장한다.
// 이름은 서버의 Content-Disposition(filename* 한글 이름 우선, 없으면 filename)에서 읽고, 없으면 fallback.

import { useState } from "react";

function nameFrom(disposition: string | null): string | null {
  if (!disposition) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  if (star) {
    try {
      return decodeURIComponent(star.trim());
    } catch {
      /* 아래 filename 으로 */
    }
  }
  return /filename="?([^";]+)"?/i.exec(disposition)?.[1]?.trim() ?? null;
}

/** url 의 파일을 받아 이름을 붙여 저장한다. 실패하면 false */
export async function downloadFile(url: string, fallbackName: string): Promise<boolean> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return false;
    const name = nameFrom(res.headers.get("content-disposition")) ?? fallbackName;
    const href = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = href;
    link.download = name;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    return true;
  } catch {
    return false;
  }
}

/** 눌러서 파일을 내려받는 버튼(받는 동안 '받는 중') */
export function DownloadButton({ href, fallbackName, className, children }: { href: string; fallbackName: string; className: string; children: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      title={failed ? "내려받지 못했습니다. 다시 눌러 보세요." : undefined}
      onClick={async () => {
        setBusy(true);
        setFailed(!(await downloadFile(href, fallbackName)));
        setBusy(false);
      }}
    >
      {busy ? "받는 중…" : children}
    </button>
  );
}
