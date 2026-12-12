// HS 목록 파일을 올릴 수 있는 사람(관리자만). 주소는 지어낸 것
import { afterEach, describe, expect, it, vi } from "vitest";

const bypass = vi.hoisted(() => ({ dev: false, deploy: false }));
vi.mock("@/lib/auth/dev-bypass", () => ({ isDevBypassed: () => bypass.dev, isDeployBypassed: () => bypass.deploy }));

import { hsUploadGate } from "./hs-admin";

afterEach(() => {
  bypass.dev = false;
  bypass.deploy = false;
  vi.unstubAllEnvs();
});

describe("HS 목록 파일 올리기 권한", () => {
  it("관리자 주소만 올릴 수 있다(대소문자·빈칸 무시)", () => {
    vi.stubEnv("REGULATION_ADMIN_EMAILS", "admin@example.com, Second@Example.com");
    expect(hsUploadGate(" ADMIN@example.com ")).toEqual({ allowed: true });
    expect(hsUploadGate("second@example.com")).toEqual({ allowed: true });
  });

  it("관리자가 아니거나 관리자 목록이 비어 있으면 아무 말 없이 막는다", () => {
    vi.stubEnv("REGULATION_ADMIN_EMAILS", "admin@example.com");
    expect(hsUploadGate("user@example.com")).toEqual({ allowed: false, reason: null });
    expect(hsUploadGate(null)).toEqual({ allowed: false, reason: null });
    vi.stubEnv("REGULATION_ADMIN_EMAILS", "");
    expect(hsUploadGate("admin@example.com")).toEqual({ allowed: false, reason: null });
  });

  it("배포 사이트 로그인이 꺼져 있으면 관리자 주소여도 막는다", () => {
    vi.stubEnv("REGULATION_ADMIN_EMAILS", "admin@example.com");
    bypass.deploy = true;
    expect(hsUploadGate("admin@example.com").allowed).toBe(false);
  });
});
