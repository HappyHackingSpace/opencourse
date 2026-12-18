import { describe, expect, it } from "vitest";
import { hashPassword, passwordProblem, verifyPassword } from "./password";

describe("passwordProblem", () => {
  it("accepts a long, varied password that matches its repeat", () => {
    expect(passwordProblem("bahar-geldi-2027", "bahar-geldi-2027", "ali.veli")).toBeNull();
  });
  it("rejects short, mismatched, monotonous and username-based passwords", () => {
    expect(passwordProblem("kisa", "kisa")).toMatch(/en az/);
    expect(passwordProblem("bahar-geldi-2027", "bahar-geldi-2028")).toMatch(/eşleşmiyor/);
    expect(passwordProblem("aaaaaaaaaaaa", "aaaaaaaaaaaa")).toMatch(/tekdüze/);
    expect(passwordProblem("Ali.Veli-2027!", "Ali.Veli-2027!", "ali.veli")).toMatch(/kullanıcı adını/);
  });
});

describe("hashPassword", () => {
  it("verifies the right password only", async () => {
    const h = await hashPassword("bahar-geldi-2027");
    expect(await verifyPassword("bahar-geldi-2027", h)).toBe(true);
    expect(await verifyPassword("bahar-geldi-2028", h)).toBe(false);
  });
});
