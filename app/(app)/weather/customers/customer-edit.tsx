"use client";

import { useEffect, useState } from "react";
import { sigunguChoices } from "@/lib/weather/recipient-import";
import type { RecipientPatch } from "@/lib/weather/server/recipients";
import {
  KIND_NAME,
  KINDS,
  type Recipient,
  type RecipientKind,
} from "@/lib/weather/types";
import { useWeather } from "../store";

/**
 * 거래처 정보 고치기 창 (거래처 목록 '수정').
 * 바뀐 칸만 서버에 보낸다. 고친 이름·번호·주소는 엑셀을 다시 가져와도 그대로 남는다 (manual_fields).
 */
export function CustomerEdit({
  r,
  onClose,
}: {
  r: Recipient;
  onClose: () => void;
}) {
  const W = useWeather();
  const [f, setF] = useState({
    name: r.name,
    kind: r.kind as RecipientKind,
    fax: r.fax ?? "",
    office: r.office ?? "",
    mobile: r.mobile ?? "",
    regionKey: r.regionKey,
    sigungu: r.sigungu,
    detailAddress: r.detailAddress ?? "",
    email: r.email ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const patch: RecipientPatch = {};
  if (f.name.trim() !== r.name) patch.name = f.name;
  if (f.kind !== r.kind) patch.kind = f.kind;
  if (f.fax.trim() !== (r.fax ?? "")) patch.fax = f.fax;
  if (f.office.trim() !== (r.office ?? "")) patch.office = f.office;
  if (f.mobile.trim() !== (r.mobile ?? "")) patch.mobile = f.mobile;
  if (f.detailAddress.trim() !== (r.detailAddress ?? ""))
    patch.detailAddress = f.detailAddress;
  if (f.email.trim() !== (r.email ?? "")) patch.email = f.email;
  if (f.sigungu && (f.regionKey !== r.regionKey || f.sigungu !== r.sigungu))
    patch.region = { regionKey: f.regionKey, sigungu: f.sigungu };
  const changed = Object.keys(patch).length > 0;
  const regionMissing = f.regionKey !== r.regionKey && !f.sigungu;

  const save = async () => {
    setBusy(true);
    const ok = await W.editRecipient(r.id, patch);
    setBusy(false);
    if (ok) onClose();
  };

  const text = (
    label: string,
    key: "name" | "fax" | "office" | "mobile" | "detailAddress" | "email",
    ph = "",
  ) => (
    <label className="ce-f">
      <span>{label}</span>
      <input
        value={f[key]}
        placeholder={ph}
        disabled={W.readOnly}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </label>
  );

  return (
    <div
      className="scrim open"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="modal ce-modal"
        role="dialog"
        aria-modal="true"
        aria-label="거래처 정보 수정"
      >
        <button
          type="button"
          className="x modal-x"
          aria-label="닫기"
          title="닫기 (Esc)"
          onClick={onClose}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <h3>거래처 정보 수정</h3>
        <div className="ce-grid">
          {text("거래처 이름", "name")}
          <label className="ce-f">
            <span>분류</span>
            <select
              value={f.kind}
              disabled={W.readOnly}
              onChange={(e) => set({ kind: e.target.value as RecipientKind })}
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_NAME[k]}
                </option>
              ))}
            </select>
          </label>
          {text("팩스 번호", "fax", "없음")}
          {text("사무실 번호", "office", "없음")}
          {text("휴대전화 번호", "mobile", "없음")}
          <label className="ce-f">
            <span>지역</span>
            <span className="ce-row">
              <select
                value={f.regionKey}
                disabled={W.readOnly}
                onChange={(e) =>
                  set({ regionKey: e.target.value, sigungu: "" })
                }
              >
                {!f.regionKey && <option value="">시·도 고르기</option>}
                {W.regions.map((x) => (
                  <option key={x.k} value={x.k}>
                    {x.n}
                  </option>
                ))}
              </select>
              <select
                value={f.sigungu}
                disabled={W.readOnly || !f.regionKey}
                onChange={(e) => set({ sigungu: e.target.value })}
              >
                <option value="">시·군·구 고르기</option>
                {(f.regionKey === r.regionKey &&
                r.sigungu &&
                !sigunguChoices(f.regionKey).includes(r.sigungu)
                  ? [r.sigungu]
                  : []
                )
                  .concat(sigunguChoices(f.regionKey))
                  .map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
              </select>
            </span>
          </label>
          <div className="ce-wide">{text("주소", "detailAddress", "없음")}</div>
          <div className="ce-wide">{text("이메일", "email", "없음")}</div>
        </div>
        <div className="btns">
          <button className="btn btn-ghost" onClick={onClose}>
            취소
          </button>
          <button
            className="btn btn-primary"
            disabled={W.readOnly || busy || !changed || regionMissing}
            onClick={save}
          >
            {busy ? "저장 중…" : "저장"}
          </button>
        </div>
      </div>
    </div>
  );
}
