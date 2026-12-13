"use client";

import { SettingsPanel } from "../settings-panel";
import { SampleToggle } from "../status-bar";
import type { SettingsTab } from "../store";

/** 알림 설정 화면: 발송 이력과 같은 틀(제목 줄 + 흰 카드) 안에 설정(탭 · 입력칸 · 미리보기 · 버튼)을 그린다 */
export function SettingsView({ initialTab }: { initialTab: SettingsTab }) {
  return (
    <section>
      <div className="pagehead">
        <div>
          <h1>알림 설정</h1>
        </div>
        <div className="head-actions">
          <SampleToggle />
        </div>
      </div>
      <div className="card set-page">
        <SettingsPanel initialTab={initialTab} />
      </div>
    </section>
  );
}
