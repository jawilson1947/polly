import { describe, expect, it, beforeAll } from "vitest";
import { base32Decode, base32Encode, hotp, otpauthUri, timeStep, verifyTotp } from "../lib/auth/totp";
import { generateRecoveryCodes, useRecoveryCode } from "../lib/auth/recovery";
import { open, seal } from "../lib/auth/secret-box";

// RFC 6238 Appendix B test secret (ASCII "12345678901234567890").
const RFC_SECRET = Buffer.from("12345678901234567890");

describe("TOTP", () => {
  it("matches the RFC 6238 test vectors (SHA-1)", () => {
    // 8-digit vectors from the RFC; times in seconds.
    const vectors: Array<[number, string]> = [
      [59, "94287082"],
      [1111111109, "07081804"],
      [1234567890, "89005924"],
      [2000000000, "69279037"],
    ];
    for (const [t, code] of vectors) expect(hotp(RFC_SECRET, Math.floor(t / 30), 8)).toBe(code);
  });
  it("round-trips base32", () => {
    expect(base32Encode(RFC_SECRET)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode("GEZD GNBV-GY3TQOJQGEZDGNBVGY3TQOJQ").equals(RFC_SECRET)).toBe(true);
  });
  it("accepts current and adjacent codes once, rejects others", () => {
    const secret = base32Encode(RFC_SECRET);
    const now = 1_700_000_000_000;
    const step = timeStep(now);
    const code = hotp(RFC_SECRET, step);
    expect(verifyTotp(secret, code, null, now)).toBe(step);
    expect(verifyTotp(secret, code, step, now)).toBeNull(); // replay
    expect(verifyTotp(secret, hotp(RFC_SECRET, step - 1), null, now)).toBe(step - 1); // drift
    expect(verifyTotp(secret, hotp(RFC_SECRET, step - 3), null, now)).toBeNull();
    expect(verifyTotp(secret, "12345", null, now)).toBeNull();
  });
  it("builds an otpauth link", () => {
    expect(otpauthUri("ABC", "ouc-it@oucsda.org")).toBe(
      "otpauth://totp/Polly%3Aouc-it%40oucsda.org?secret=ABC&issuer=Polly&algorithm=SHA1&digits=6&period=30",
    );
  });
});

describe("recovery codes", () => {
  it("each code works exactly once, ignoring case and dashes", () => {
    const { codes, hashes } = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(codes[0]).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    const left = useRecoveryCode(hashes, codes[3].toUpperCase().replace(/-/g, " "));
    expect(left).toHaveLength(9);
    expect(useRecoveryCode(left, codes[3])).toBeNull();
    expect(useRecoveryCode(hashes, "nope-nope-nope")).toBeNull();
  });
});

describe("secret box", () => {
  beforeAll(() => {
    process.env.APP_SECRET = "test-secret-test-secret-test-secret-123";
  });
  it("encrypts and decrypts, and detects tampering", () => {
    const sealed = seal("JBSWY3DPEHPK3PXP");
    expect(sealed).not.toContain("JBSWY3DPEHPK3PXP");
    expect(open(sealed)).toBe("JBSWY3DPEHPK3PXP");
    const parts = sealed.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => open(parts.join("."))).toThrow();
  });
});
