import { describe, expect, it } from "vitest";
import type { PhoneCandidate } from "../../_adapters/phone-lookup/types";
import { sidoOfAreaCode, splitAddress } from "../../_adapters/place-phone/address";
import { toInternational } from "../../_adapters/place-phone/google";
import { rankCandidates } from "../rank-candidates";

const c = (name: string, sido: string, sigungu: string, source: PhoneCandidate["source"], addressDetail = "가나로 1"): PhoneCandidate => ({
  name,
  sido,
  sigungu,
  addressDetail,
  sourceUrl: "",
  source,
});

describe("splitAddress", () => {
  it("카카오 도로명 주소를 칸으로 나눈다", () => {
    expect(splitAddress("서울 강남구 테헤란로 152")).toEqual({ sido: "서울", sigungu: "강남구", rest: "테헤란로 152" });
  });
  it("구글 주소의 '대한민국'과 긴 시도 이름을 정리한다", () => {
    expect(splitAddress("대한민국 서울특별시 중구 세종대로 110")).toEqual({ sido: "서울", sigungu: "중구", rest: "세종대로 110" });
  });
  it("시 아래 구는 시/군/구 칸에 함께 넣는다", () => {
    expect(splitAddress("경기도 용인시 기흥구 중부대로 1")).toEqual({ sido: "경기", sigungu: "용인시 기흥구", rest: "중부대로 1" });
  });
  it("세종은 시/군/구가 없다", () => {
    expect(splitAddress("세종특별자치시 한누리대로 2130")).toEqual({ sido: "세종", sigungu: "", rest: "한누리대로 2130" });
  });
});

describe("번호 정리", () => {
  it("지역번호로 도/광역시를 안다", () => {
    expect(sidoOfAreaCode("0212345678")).toBe("서울");
    expect(sidoOfAreaCode("0311234567")).toBe("경기");
    expect(sidoOfAreaCode("01012345678")).toBeNull();
  });
  it("구글에 보낼 국제 형식", () => {
    expect(toInternational("0212345678")).toBe("+82212345678");
  });
});

describe("rankCandidates", () => {
  it("지도 후보가 AI 후보보다 앞, 지역번호와 맞는 곳이 앞", () => {
    const ranked = rankCandidates("0311234567", [c("AI 회사", "경기", "수원시", "ai"), c("구글 회사", "서울", "중구", "google"), c("카카오 회사", "경기", "화성시", "kakao")]);
    expect(ranked.map((r) => r.name)).toEqual(["카카오 회사", "구글 회사", "AI 회사"]);
  });
  it("두 서비스에 나온 같은 곳은 하나로 합친다", () => {
    const ranked = rankCandidates("0212345678", [c("(주)가나화학", "서울", "중구", "kakao", ""), c("가나화학", "서울", "중구", "google", "세종대로 1")]);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].addressDetail).toBe("세종대로 1");
    expect(ranked[0].source).toBe("kakao");
  });
});
