"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { dateTxt, hm } from "@/lib/weather/forecast";
import { CH, KIND_NAME, KINDS, type Channel } from "@/lib/weather/types";
import { FaxPreview, Flake, MailPreview, SmsPreview, TalkPreview } from "./previews";
import { useWeather } from "./store";

/**
 * 알림 미리보기 — 시·도는 지도·타일에서 고른 지역. 승인·발송은 '묶음 발송'에서 한다.
 * 2안(2026-12-05): '일괄 승인'·'발송 승인' 버튼을 빼고, 채널 탭을 제목 줄로 올려 미리보기를 크게 보여 준다.
 */
export function Composer() {
  const W = useWeather();
  // 승인 창이 열려 있으면 그 묶음의 안내문을 보여 준다 (승인 창의 시·군·구 버튼과 연동, 2026-12-07)
  // 승인 창의 시·군·구 버튼으로 같은 승인 창에 담긴 다른 묶음의 줄을 골랐으면 그 묶음을 보여 준다
  const MA = W.modal?.mode === "approve" ? W.modal : null;
  const PS = W.previewSel;
  const MB = MA && PS && W.queueItems.some((q) => q.k === PS.k && q.kind === PS.kind) ? { k: PS.k, kind: PS.kind } : MA;
  const r = W.byKey[MB ? MB.k : W.sel];
  // 고른 유형(기본 아파트)에 보낼 곳이 없고 다른 유형(관공서·기타)에 있으면 그 유형의 안내문을 보여 준다 (2026-12-05)
  const kd = MB ? MB.kind : W.sendable(r.k, W.kind) ? W.kind : (KINDS.find((x) => W.sendable(r.k, x)) ?? W.kind);
  const SL = W.stagesFor(r.k, kd);
  const can = W.active(r.k, kd);
  // 미리보기를 작게 보여 주고(한 화면에 들어오게), '크게 보기'로 원래 크기 창을 연다. ✕·바깥 클릭·Esc로 닫힘
  // 크게 보기 창을 그릴 곳(화면 맨 위층 .wx). 비어 있으면 닫힌 상태. 카드 안에 그리면 아래 카드가 창을 덮는다
  const [bigHost, setBigHost] = useState<HTMLElement | null>(null);
  // 미리보기 시·군·구 (2026-12-07): 고객은 자기 시·군·구 값으로 안내문을 받으므로, 같은 묶음 안에서 줄을 골라 본다. 처음은 맨 위 줄(특보·높은 값 순).
  // 승인 창의 시·군·구 버튼도 같은 값을 바꾼다 (W.previewSel)
  const unitPick = PS && PS.k === r.k && PS.kind === kd ? PS.name : null;
  const setUnitPick = (name: string) => W.setPreviewSel({ k: r.k, kind: kd, name });
  const big = !!bigHost;
  // 팩스 미리보기 'PDF 저장' (2026-12-06): 팩스 한 장만 A4 크기로 숨은 틀(iframe)에 그려 브라우저 인쇄 창을 연다.
  // 인쇄 창에서 대상 'PDF로 저장'을 고르면 PDF 파일로 받는다 (추가 라이브러리·비용 없음). 파일 이름은 틀의 제목을 따른다
  const savePdf = (title: string) => {
    const fax = bigHost?.querySelector<HTMLElement>(".prev-big .fax");
    if (!fax) return;
    const styles = [...document.querySelectorAll("style, link[rel=stylesheet]")].map((e) => e.outerHTML).join("");
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    document.body.appendChild(frame);
    const doc = frame.contentDocument!;
    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/[<>&"]/g, "")}</title>${styles}<style>@page{size:A4;margin:12mm}html,body{margin:0;background:#fff}.wx .fax{zoom:1.95;max-width:360px;width:360px;box-shadow:none;margin:0 auto}</style></head><body><div class="wx">${fax.outerHTML}</div></body></html>`);
    doc.close();
    const go = () => {
      const w = frame.contentWindow!;
      w.focus();
      w.print();
      setTimeout(() => frame.remove(), 1000);
    };
    frame.onload = () => void (doc.fonts?.ready ?? Promise.resolve()).then(go);
  };
  const setBig = (open: false) => open || setBigHost(null);
  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [big]);

  // 문자·알림톡은 경기 기준 크기(문자 295px·알림톡 366px, 확대 전)로 고정하고,
  // 특보 문장이 붙어 길어지면 스크롤 대신 안쪽(말풍선·카드) 글을 줄여 상자 안에 다 보이게 한다 (2026-12-05)
  const pvRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = pvRef.current?.querySelector<HTMLElement>(":scope > .phone, :scope > .talk");
      if (!el) return;
      const isPhone = el.classList.contains("phone");
      const inner = el.querySelector<HTMLElement>(isPhone ? ".bubble" : ".tcard");
      if (!inner) return;
      inner.style.zoom = "";
      el.style.height = "auto";
      const base = parseFloat(getComputedStyle(el).zoom) || 1;
      const outerH = el.getBoundingClientRect().height,
        innerH = inner.getBoundingClientRect().height;
      el.style.height = "";
      const avail = base * (isPhone ? 295 : 366) - (outerH - innerH);
      if (avail > 0 && innerH > avail) inner.style.zoom = String(avail / innerH);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  });

  const chTabs = (
    <div className="chtabs" id="chtabs">
      {(Object.keys(CH) as Channel[]).map((c) => (
        <button key={c} className={W.ch === c ? "on" : ""} onClick={() => W.setCh(c)}>
          {CH[c]}
        </button>
      ))}
    </div>
  );
  // '수신처 유형(아파트/관공서)' 줄은 팀 요청으로 뺐다. 유형은 묶음 발송·알림에서 고른 대로(기본 아파트)

  let preview: React.ReactNode;
  // 수신처는 있어도 실제로 보낼 곳이 0곳이면(연락처 없음·발송 꺼짐) 안내문 대신 '보낼 곳이 없습니다'를 보여 준다 (2026-12-05)
  const units = can && W.sendable(r.k, kd) ? W.unitRows(r.k, kd).filter((u) => u.unit) : [];
  const unit = units.find((u) => u.name === unitPick)?.name ?? units[0]?.name ?? null;
  const m = can && W.sendable(r.k, kd) ? W.messageFor(r.k, kd, W.stage, undefined, unit) : null;
  if (!m) {
    // 이 지역에 이 유형 수신처가 없으면 빈 상자 (\'이 지역에는 … 수신처가 없습니다\' 문구는 팀 요청으로 뺐다)
    // 강설 예보가 없는 지역 → '보낼 안내가 없습니다', 70% 이상(또는 특보)인데 보낼 수신처가 없는 지역 → '보낼 곳이 없습니다' (2026-12-05)
    preview = (
      <div className="empty" style={{ textAlign: "center", maxWidth: 260 }}>
        <Flake color="var(--faint)" size={28} style={{ margin: "0 auto 10px" }} />
        {r.info.ev ? "선택한 지역에는 보낼 곳이 없습니다" : "선택한 지역에는 보낼 안내가 없습니다"}
      </div>
    );
  } else {
    const st = SL.find((s) => s.id === W.stage);
    // 예약 발송이 없으므로 미리보기의 보낸 시각은 지금(승인하면 바로 보냄)
    const nowD = new Date(W.data.now);
    const when = `${dateTxt(nowD)} ${hm(nowD)}`;
    if (W.ch === "fax") preview = <FaxPreview m={m} dateStr={W.cal.days[st?.day ?? 0][0]} />;
    else if (W.ch === "sms") preview = <SmsPreview m={m} head={when} />;
    else if (W.ch === "talk") preview = <TalkPreview m={m} />;
    else preview = <MailPreview m={m} timeTxt={when} fit />;
  }

  return (
    <div className="card composer">
      <div className="card-h comp-head">
        <div>
          {/* 부제('아파트 · 경기 · 예비 안내', '경북 · 보낼 안내 없음')는 팀 요청으로 뺐다 */}
          <h2 className="sec-title">알림 미리보기</h2>
          {m && units.length > 0 && (
            <label className="unit-pick" title="고객은 자기 시·군·구의 강수확률·기간으로 안내문을 받습니다">
              <select aria-label="미리볼 시·군·구" value={unit ?? ""} onChange={(e) => setUnitPick(e.target.value)}>
                {units.map((u) => (
                  <option key={u.name} value={u.name}>
                    {u.name} · {u.warn ? "대설 특보" : `${u.peak}%`}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {/* 2안: 채널 탭을 제목 오른쪽으로 올려 한 줄을 아낀다 */}
        {chTabs}
        <button className="gear" id="btnSet" title="알림 설정 (문구·발송 규칙·메일)" aria-label="알림 설정" onClick={() => W.setSettingsOpen("tpl")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
      <div className="card-b">
        {/* 알림 단계는 ① 예비 하나라 화면에 따로 보이지 않는다 (안내문은 항상 ① 예비 안내) */}
        <div ref={pvRef} className={`preview ${W.ch === "mail" && m ? "is-mail" : ""}`} id="preview">
          {preview}
          {m && (W.ch === "fax" || W.ch === "mail") && (
            <button
              type="button"
              className="prev-big-btn"
              onClick={(e) => setBigHost((e.currentTarget.closest(".wx") as HTMLElement | null) ?? document.body)}
              title="미리보기를 원래 크기로 크게 보기"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              </svg>
            </button>
          )}
        </div>
        {big &&
          m &&
          createPortal(
            <div className="scrim open" onClick={(e) => e.target === e.currentTarget && setBig(false)}>
              <div className="modal prev-big" role="dialog" aria-modal="true" aria-label={`${CH[W.ch]} 미리보기`}>
                {W.ch === "fax" && (
                  <button type="button" className="btn btn-ghost prev-pdf" title="팩스 한 장을 PDF로 저장 (인쇄 창에서 'PDF로 저장' 선택)" onClick={() => savePdf(`서울케미칼_팩스_${r.n}_${KIND_NAME[kd]}`)}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
                    </svg>
                    PDF 저장
                  </button>
                )}
                <button type="button" className="x modal-x" aria-label="닫기" title="닫기 (Esc)" onClick={() => setBig(false)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
                <h3 id="mTitle">
                  {CH[W.ch]} 미리보기 <small style={{ fontSize: 12, color: "var(--muted)", marginLeft: 8 }}>{`${KIND_NAME[kd]} · ${r.n}`}</small>
                </h3>
                <div className={`preview prev-big-box ${W.ch === "mail" ? "is-mail" : ""}`}>{preview}</div>
              </div>
            </div>,
            bigHost!,
          )}
        {/* '일괄 승인'·'발송 승인' 버튼은 뺐다 (2안): 승인·발송은 묶음 발송에서 한다 */}
      </div>
    </div>
  );
}
