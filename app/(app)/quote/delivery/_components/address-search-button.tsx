"use client";

import { useEffect, useRef } from "react";
import { JUSO_MESSAGE_TYPE, JUSO_POPUP_PATH, toJusoAddress, type JusoAddress } from "../_adapters/juso/popup";

/**
 * [주소 검색] 버튼. 누르면 도로명주소 팝업을 열고, 고른 주소를 onSelect 로 넘긴다.
 * "확인 필요" 리스트에서 주소를 고칠 때 쓴다.
 */
export function AddressSearchButton({
  onSelect,
  onError,
  label = "주소 검색",
  className = "",
}: {
  onSelect: (address: JusoAddress) => void;
  onError?: (message: string) => void;
  label?: string;
  /** 추가 모양 (높이 맞추기 등) */
  className?: string;
}) {
  // 버튼이 여러 개 있어도 마지막으로 누른 버튼만 결과를 받게 한다.
  const waiting = useRef(false);
  const handlers = useRef({ onSelect, onError });
  useEffect(() => {
    handlers.current = { onSelect, onError };
  });

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; fields?: Record<string, string> } | null;
      if (data?.type !== JUSO_MESSAGE_TYPE || !data.fields || !waiting.current) return;
      waiting.current = false;
      const { errorCode, errorMessage } = data.fields;
      if (errorCode && errorCode !== "0") {
        handlers.current.onError?.(`도로명주소 오류 (${errorCode}): ${errorMessage ?? ""}`);
        return;
      }
      handlers.current.onSelect(toJusoAddress(data.fields));
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  function open() {
    waiting.current = true;
    const popup = window.open(JUSO_POPUP_PATH, "jusoPopup", "width=570,height=420,scrollbars=yes,resizable=yes");
    if (!popup) {
      waiting.current = false;
      handlers.current.onError?.("팝업이 차단됐습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.");
    }
  }

  return (
    <button
      type="button"
      onClick={open}
      className={`cursor-pointer rounded-md border border-line bg-white px-3 py-1 text-[12.5px] font-semibold text-brand-navy hover:bg-brand-sky-pale focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${className}`}
    >
      {label}
    </button>
  );
}
