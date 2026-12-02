import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { csvCell, parseCsv, toCsv } from "@/lib/csv";

describe("parseCsv", () => {
  it("reads quoted fields, escaped quotes and mixed line endings", () => {
    const rows = parseCsv('email,name\r\n"a@x.com","Smith, Jo"\nb@x.com,"Say ""hi"""\n');
    assert.deepEqual(rows, [
      ["email", "name"],
      ["a@x.com", "Smith, Jo"],
      ["b@x.com", 'Say "hi"'],
    ]);
  });
  it("accepts semicolons and tabs (European Excel exports) and drops blank lines", () => {
    assert.deepEqual(parseCsv("email;name\n\n\na@x.com\tJo\n"), [["email", "name"], ["a@x.com", "Jo"]]);
  });
  it("strips a byte-order mark", () => {
    assert.deepEqual(parseCsv("﻿email\na@x.com"), [["email"], ["a@x.com"]]);
  });
  it("keeps newlines inside quoted fields", () => {
    assert.deepEqual(parseCsv('a,"line1\nline2"\n'), [["a", "line1\nline2"]]);
  });
});

describe("CSV export", () => {
  it("neutralises spreadsheet formulas (CSV injection)", () => {
    for (const bad of ["=1+1", "+cmd", "-2+3", "@SUM(A1)", "\t=x", "\r=x"]) {
      assert.ok(csvCell(bad).replace(/^"/, "").startsWith("'"), `not neutralised: ${JSON.stringify(bad)}`);
    }
  });
  it("quotes commas, quotes and newlines", () => {
    assert.equal(csvCell('a,"b"'), '"a,""b"""');
    assert.equal(csvCell("x\ny"), '"x\ny"');
  });
  it("writes empty cells for null and undefined", () => {
    assert.equal(toCsv([[null, undefined, 0]]), ",,0\r\n");
  });
  it("round-trips through the reader", () => {
    const data = [["Name", "Note"], ["Jo, Bloggs", 'said "hi"']];
    assert.deepEqual(parseCsv(toCsv(data)), data);
  });
});
