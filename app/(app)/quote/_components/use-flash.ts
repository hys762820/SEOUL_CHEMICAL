"use client";

// 저장·삭제 뒤 잠깐 보여 주는 안내 문구. 이 앱은 다른 탭에 갔다 와도 화면 상태를 그대로 남겨 두므로
// (next.config 의 cacheComponents) 문구가 계속 남지 않게, 몇 초 뒤와 화면을 떠날 때 지운다.
// 오류처럼 읽고 고쳐야 하는 문구는 sticky 로 남긴다(화면을 떠나면 지운다).

import { useCallback, useEffect, useState } from "react";

const SHOW_MS = 5000;

export function useFlash(): [message: string, show: (message: string, sticky?: boolean) => void] {
  const [flash, setFlash] = useState({ message: "", sticky: false });

  useEffect(() => {
    if (!flash.message || flash.sticky) return;
    const timer = window.setTimeout(() => setFlash({ message: "", sticky: false }), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [flash]);

  // 화면을 떠나면(숨겨지거나 사라지면) 지운다.
  useEffect(() => () => setFlash({ message: "", sticky: false }), []);

  const show = useCallback((message: string, sticky = false) => setFlash({ message, sticky }), []);
  return [flash.message, show];
}
