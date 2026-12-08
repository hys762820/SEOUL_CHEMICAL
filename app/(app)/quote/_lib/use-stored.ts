"use client";

// 이 브라우저에만 남기는 값(localStorage). 임시저장과 공급자 정보에 쓴다.

import { useSyncExternalStore } from "react";

const EVENT = "quote-storage";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

export function readStored(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

/** 저장하지 못하면(저장 공간 차단 등) false */
export function writeStored(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch {
    return false;
  }
}

export function removeStored(key: string): void {
  try {
    window.localStorage.removeItem(key);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // 지우지 못해도 화면은 그대로 쓴다.
  }
}

/** 서버에서 그릴 때는 빈 문자열이고, 브라우저에서는 저장된 글자 그대로다. */
export function useStored(key: string): string {
  return useSyncExternalStore(
    subscribe,
    () => readStored(key),
    () => "",
  );
}
