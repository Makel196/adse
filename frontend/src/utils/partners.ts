import type { CoupleAppState } from "@shared/types";
import { PARTNERS } from "../../../shared/constants/defaults";

/** Names remain Unicode text; only control characters and excessive length are rejected. */
export function normalizePartnerName(value: string): string {
  if (/[\p{Cc}\u2028\u2029]/u.test(value)) {
    throw new Error("İsim tek satır olmalı ve kontrol karakteri içermemeli.");
  }
  const name = value.normalize("NFC").trim();
  if (!name || Array.from(name).length > 40) {
    throw new Error("İsim 1–40 karakter olmalı.");
  }
  return name;
}

export function getPartners(state: Pick<CoupleAppState, "partnerProfiles">): typeof PARTNERS {
  const result = { ...PARTNERS };
  for (const id of ["adil", "sevgi"] as const) {
    const saved = state.partnerProfiles?.[id]?.name;
    let name = PARTNERS[id].name;
    let initial = PARTNERS[id].initial;
    if (saved) {
      try {
        name = normalizePartnerName(saved);
        initial = (Array.from(name)[0] ?? "").toLocaleUpperCase("tr-TR");
      } catch { /* Invalid legacy metadata uses a neutral label. */ }
    }
    result[id] = { ...PARTNERS[id], name, initial };
  }
  return result;
}

export function getCoupleName(state: Pick<CoupleAppState, "partnerProfiles">): string {
  const first = state.partnerProfiles?.adil?.name;
  const second = state.partnerProfiles?.sevgi?.name;
  if (typeof first !== "string" || !first.trim() || typeof second !== "string" || !second.trim()) {
    return "İkimizin dünyası";
  }
  const partners = getPartners(state);
  return `${partners.adil.name} & ${partners.sevgi.name}`;
}
