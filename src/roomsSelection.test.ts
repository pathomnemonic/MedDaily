import { describe, expect, it } from "vitest";
import { selectRoomsProvider, reasonDescription, type RoomsProviderResult } from "./rooms";

describe("selectRoomsProvider", () => {
  it("selects supabase when all three values are correct", () => {
    const result: RoomsProviderResult = selectRoomsProvider(
      "supabase",
      "https://example.supabase.co",
      "sb_anon_key_value",
    );
    expect(result.provider).toBe("supabase");
    expect(result.reason).toBe("supabase_selected");
  });

  it("routes to firebase with reason when VITE_ROOMS_PROVIDER is undefined", () => {
    const result = selectRoomsProvider(undefined, "https://example.supabase.co", "sb_key");
    expect(result.provider).toBe("firebase");
    expect(result.reason).toBe("provider_variable_missing");
  });

  it("routes to firebase with reason when VITE_ROOMS_PROVIDER is empty string", () => {
    const result = selectRoomsProvider("", "https://example.supabase.co", "sb_key");
    expect(result.provider).toBe("firebase");
    expect(result.reason).toBe("provider_variable_missing");
  });

  it("routes to firebase with reason when VITE_ROOMS_PROVIDER is not 'supabase'", () => {
    const result = selectRoomsProvider("firebase", "https://example.supabase.co", "sb_key");
    expect(result.provider).toBe("firebase");
    expect(result.reason).toBe("provider_not_supabase");
  });

  it("routes to firebase with reason when VITE_ROOMS_PROVIDER is a misspelling", () => {
    const result = selectRoomsProvider("Supabase", "https://example.supabase.co", "sb_key");
    expect(result.provider).toBe("firebase");
    expect(result.reason).toBe("provider_not_supabase");
  });

  it("routes to firebase with reason when VITE_SUPABASE_URL is missing", () => {
    const result = selectRoomsProvider("supabase", undefined, "sb_key");
    expect(result.provider).toBe("firebase");
    expect(result.reason).toBe("supabase_url_missing");
  });

  it("routes to firebase with reason when VITE_SUPABASE_URL is empty string", () => {
    const result = selectRoomsProvider("supabase", "", "sb_key");
    expect(result.provider).toBe("firebase");
    expect(result.reason).toBe("supabase_url_missing");
  });

  it("routes to firebase with reason when VITE_SUPABASE_ANON_KEY is missing", () => {
    const result = selectRoomsProvider("supabase", "https://example.supabase.co", undefined);
    expect(result.provider).toBe("firebase");
    expect(result.reason).toBe("supabase_key_missing");
  });

  it("routes to firebase with reason when VITE_SUPABASE_ANON_KEY is empty string", () => {
    const result = selectRoomsProvider("supabase", "https://example.supabase.co", "");
    expect(result.provider).toBe("firebase");
    expect(result.reason).toBe("supabase_key_missing");
  });

  it("routes to firebase when all three values are missing", () => {
    const result = selectRoomsProvider(undefined, undefined, undefined);
    expect(result.provider).toBe("firebase");
    expect(result.reason).toBe("provider_variable_missing");
  });

  it("checks provider variable before URL and key (provider missing wins)", () => {
    const result = selectRoomsProvider(undefined, undefined, undefined);
    expect(result.reason).toBe("provider_variable_missing");
  });

  it("checks URL before key when provider is correct but both are missing", () => {
    const result = selectRoomsProvider("supabase", undefined, undefined);
    expect(result.reason).toBe("supabase_url_missing");
  });

  it("produces a visible state reason, not silence, for every non-supabase case", () => {
    const cases: [string | undefined, string | undefined, string | undefined][] = [
      [undefined, "https://x.supabase.co", "key"],
      ["", "https://x.supabase.co", "key"],
      ["firebase", "https://x.supabase.co", "key"],
      ["supabase", undefined, "key"],
      ["supabase", "", "key"],
      ["supabase", "https://x.supabase.co", undefined],
      ["supabase", "https://x.supabase.co", ""],
      [undefined, undefined, undefined],
    ];
    for (const [provider, url, key] of cases) {
      const result = selectRoomsProvider(provider, url, key);
      expect(result.provider).toBe("firebase");
      expect(result.reason).not.toBe("supabase_selected");
      expect(result.reason.length).toBeGreaterThan(0);
    }
  });
});

describe("reasonDescription", () => {
  it("returns a human readable description for every known reason", () => {
    const reasons = [
      "supabase_selected",
      "provider_variable_missing",
      "provider_not_supabase",
      "supabase_url_missing",
      "supabase_key_missing",
    ];
    for (const reason of reasons) {
      const desc = reasonDescription(reason);
      expect(desc).toContain("Rooms backend");
      expect(desc.length).toBeGreaterThan(10);
    }
  });

  it("returns a fallback description for an unknown reason", () => {
    const desc = reasonDescription("some_future_reason");
    expect(desc).toContain("unknown");
    expect(desc).toContain("some_future_reason");
  });
});
