import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { makeSessionValue, readSessionValue } from "@/lib/learner-cookie";

const ID = "00000000-0000-4000-9000-0000000f1001";

describe("learner session cookie", () => {
  beforeEach(() => {
    process.env.BETTER_AUTH_SECRET = "test-secret-for-unit-tests-only-0123456789";
  });
  it("round-trips a link id", () => {
    assert.equal(readSessionValue(makeSessionValue(ID).value), ID);
  });
  it("rejects edited ids, expiry or signatures", () => {
    const [id, exp, sig] = makeSessionValue(ID).value.split(".") as [string, string, string];
    const other = "00000000-0000-4000-9000-0000000f1002";
    assert.equal(readSessionValue(`${other}.${exp}.${sig}`), null);
    assert.equal(readSessionValue(`${id}.${Number(exp) + 3600}.${sig}`), null);
    assert.equal(readSessionValue(`${id}.${exp}.${sig.slice(0, -2)}xx`), null);
    assert.equal(readSessionValue(`${id}.${exp}`), null);
    assert.equal(readSessionValue(undefined), null);
  });
  it("rejects a cookie signed with a different secret", () => {
    const value = makeSessionValue(ID).value;
    process.env.BETTER_AUTH_SECRET = "a-different-secret-entirely-9876543210";
    assert.equal(readSessionValue(value), null);
  });
  it("rejects an expired cookie even with a valid signature", () => {
    const realNow = Date.now;
    const value = makeSessionValue(ID).value;
    Date.now = () => realNow() + 13 * 3600 * 1000;
    try {
      assert.equal(readSessionValue(value), null);
    } finally {
      Date.now = realNow;
    }
  });
  it("lasts 12 hours", () => assert.equal(makeSessionValue(ID).maxAge, 12 * 3600));
});
