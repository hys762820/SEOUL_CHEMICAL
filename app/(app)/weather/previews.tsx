"use client";

import { Fragment, useLayoutEffect, useRef } from "react";
import { bytes, mailHTML, peakText, smsText, type Message } from "@/lib/weather/message";
import { plain } from "@/lib/weather/settings";
import { KIND_NAME } from "@/lib/weather/types";

export const LOGO_SRC = "/brand/seoul-chemical-color.svg";

export function Flake({ color = "currentColor", size = 14, style }: { color?: string; size?: number; style?: React.CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" style={style} aria-hidden="true">
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" />
    </svg>
  );
}

/** '*강조*' 표시를 밑줄 강조로 바꿔 그린다 */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/\*(.+?)\*/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <span key={i} className="em">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

export function FaxPreview({ m, dateStr }: { m: Message; dateStr: string }) {
  const { set } = m;
  return (
    <div className="fax">
      <div className="fax-head">
        <div className="fax-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO_SRC} alt="서울케미칼" className="fax-sym" style={{ width: 62 }} />
        </div>
        <div className="fax-meta">
          FAX · {dateStr}
          <br />
          발신 {set.sender}
        </div>
      </div>
      {/* 관공서는 제목 위에 [받는 곳 이름] (2026-12-10) */}
      {m.to ? (
        <h4>
          [{m.to}]
          <br />
          {m.title}
        </h4>
      ) : (
        <h4>[ {m.title} ]</h4>
      )}
      {m.lines.map((b, i) => (
        <p key={i}>
          <Rich text={b} />
        </p>
      ))}
      <div className="fax-box">
        <div>
          <span>예보 기간</span>
          <span>{m.range ?? "—"}</span>
        </div>
        <div>
          <span>강수확률</span>
          <span>{peakText(m)}</span>
        </div>
        <div>
          <span>예상 신적설</span>
          <span>기상청 예상 신적설: {m.sno ?? "—"}</span>
        </div>
      </div>
      {set.closing && (
        <p style={{ fontSize: 11 }}>
          <Rich text={set.closing} />
        </p>
      )}
      <p style={{ fontSize: 10, color: "#444", margin: "2px 0 6px" }}>{m.source}</p>
      <div className="fax-foot">
        <span>재고·주문 문의 {set.phone}</span>
        <span>{set.company}</span>
      </div>
    </div>
  );
}

export function SmsPreview({ m, head }: { m: Message; head?: string }) {
  const txt = smsText(m),
    b = bytes(txt);
  return (
    <div className="phone">
      {head !== undefined && <div className="ph">{head}</div>}
      <div className="bubble">{txt}</div>
      <div className="bytes">
        {b > 90 ? "LMS(장문)" : "SMS"} · {b} bytes
      </div>
    </div>
  );
}

export function TalkPreview({ m }: { m: Message }) {
  return (
    <div className="talk">
      {/* 맨 위 보낸 곳 = 알림 설정의 '발신 표기' (2026-12-08) */}
      <div className="from">{m.set.sender}</div>
      <div className="tcard">
        <div className="th">알림톡 도착</div>
        <div className="tb">
          <b>{m.to ? `[${m.to}] ${m.title}` : m.title}</b>
          {m.lines.map((l, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {plain(l)}
            </Fragment>
          ))}
          <div className="ti">
            <div>
              <span>지역</span>
              <span>{m.regionName}</span>
            </div>
            <div>
              <span>예보 기간</span>
              <span>{m.range ?? "—"}</span>
            </div>
            <div>
              <span>강수확률</span>
              <span>{peakText(m)}</span>
            </div>
          </div>
          {/* 마무리 문구: 항목 표 다음, 자료 줄 앞 (팩스·문자와 같은 자리, 2026-12-08) */}
          {m.set.closing && <div className="tclose">{plain(m.set.closing)}</div>}
          <div style={{ fontSize: 11, color: "#778", marginTop: 8 }}>{m.source}</div>
        </div>
        <div className="tbtn">재고·주문 문의하기</div>
      </div>
    </div>
  );
}

/**
 * fit: 본문을 상자 높이에 맞춰 줄여 스크롤 없이 한눈에 보이게 한다 (발송 화면의 미리보기 상자).
 * 알림 설정의 미리보기처럼 길이 제한이 없는 곳에서는 쓰지 않는다.
 */
export function MailPreview({ m, timeTxt, fit = false }: { m: Message; timeTxt: string; fit?: boolean }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const inner = body?.firstElementChild as HTMLElement | null;
    if (!fit || !body || !inner) return;
    const apply = () => {
      inner.style.zoom = "1";
      const h = inner.offsetHeight;
      const z = h > body.clientHeight ? Math.max(0.4, body.clientHeight / h) : 1;
      inner.style.zoom = String(Math.floor(z * 1000) / 1000);
    };
    apply();
    // 상자 크기가 바뀌거나(창 크기) 로고 그림이 늦게 그려져 높이가 바뀌면 다시 맞춘다
    const ro = new ResizeObserver(apply);
    ro.observe(body);
    inner.querySelectorAll("img").forEach((img) => img.addEventListener("load", apply, { once: true }));
    return () => ro.disconnect();
  }, [fit, m, timeTxt]);
  return (
    <div className={`mailwin ${fit ? "fit" : ""}`}>
      <div className="mw-bar">
        <i />
        <i />
        <i />
        <span>받은편지함</span>
      </div>
      <div className="mw-h">
        <div className="mw-subj">{m.subject}</div>
        <div className="mw-from">
          <span className="av">SC</span>
          <div>
            <b>{m.set.sender}</b>
            <small>
              받는 사람: {m.regionName} 지역 {KIND_NAME[m.kind]}
            </small>
          </div>
          <span className="mw-time">{timeTxt}</span>
        </div>
      </div>
      {/* 메일 본문은 우리가 만든 템플릿(값은 모두 이스케이프됨)이라 그대로 그린다 */}
      <div className="mw-body" ref={bodyRef} dangerouslySetInnerHTML={{ __html: mailHTML(m, LOGO_SRC) }} />
    </div>
  );
}
