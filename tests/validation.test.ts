import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseChoice, parseHexColour, parseId, parseName, toFormError, UserError } from "@/lib/validation";

describe("parseId", () => {
  it("accepts a UUID and lower-cases it", () => {
    assert.equal(parseId(" 00000000-0000-4000-8000-00000000ABCD "), "00000000-0000-4000-8000-00000000abcd");
  });
  it("rejects anything else, including SQL", () => {
    for (const bad of ["", "1", "' or 1=1 --", "00000000-0000-4000-8000-00000000abc", "../etc/passwd"]) {
      assert.throws(() => parseId(bad), UserError);
    }
  });
});

describe("parseName", () => {
  it("collapses spaces and trims", () => assert.equal(parseName("  Harbour   Dental "), "Harbour Dental"));
  it("rejects too short, too long and control characters", () => {
    assert.throws(() => parseName("A"), UserError);
    assert.throws(() => parseName("x".repeat(121)), UserError);
    assert.throws(() => parseName("Bad\u0000Name"), UserError);
  });
  it("leaves markup as text (React escapes it on output)", () => {
    assert.equal(parseName("<script>alert(1)</script>"), "<script>alert(1)</script>");
  });
});

describe("parseHexColour", () => {
  it("accepts #rrggbb only", () => {
    assert.equal(parseHexColour("#0F766E"), "#0f766e");
    for (const bad of ["0f766e", "#fff", "red", "#0f766e;background:url(x)", "expression(alert(1))"]) {
      assert.throws(() => parseHexColour(bad), UserError);
    }
  });
});

describe("parseChoice", () => {
  it("only allows listed values", () => {
    assert.equal(parseChoice("paid", ["trial", "paid"] as const, "licence"), "paid");
    assert.throws(() => parseChoice("free", ["trial", "paid"] as const, "licence"), UserError);
  });
});

describe("toFormError", () => {
  it("shows user errors and hides internal ones", () => {
    assert.deepEqual(toFormError(new UserError("Choose a licence.")), { error: "Choose a licence." });
    const original = console.error;
    console.error = () => {};
    try {
      const shown = toFormError(new Error("relation \"users\" does not exist")).error ?? "";
      assert.ok(!shown.includes("relation"), "internal error leaked to the user");
    } finally {
      console.error = original;
    }
  });
});
