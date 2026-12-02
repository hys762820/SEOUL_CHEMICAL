import { opinetFuel } from "./opinet";
import { sampleFuel } from "./sample";
import type { FuelProvider } from "./types";

// 키(OPINET_API_KEY)가 있으면 오피넷, 없으면 샘플 값.
export function getFuelProvider(): FuelProvider {
  const key = process.env.OPINET_API_KEY?.trim();
  if (key) return opinetFuel(key);
  return sampleFuel;
}

export type { FuelPrice, FuelProvider } from "./types";
