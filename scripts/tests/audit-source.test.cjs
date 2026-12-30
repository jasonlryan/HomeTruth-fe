const test = require("node:test");
const assert = require("node:assert/strict");
const audit = require("../audit-source.cjs");

test("a copied block and a new export with no other reference are reported", () => {
  const block = Array.from({ length: 9 }, (_, i) => "const sample" + i + " = compute(" + i + ");").join("\n");
  const files = [["a.js", block], ["b.js", "export const orphan = 1;\n" + block]];
  assert.deepEqual(audit(files), {
    duplicates: [["a.js:1", "b.js:2"]],
    orphanCandidates: [{ file: "b.js", name: "orphan" }],
  });
  files.push(["tests/c.test.js", "import { orphan } from '../b';"]);
  assert.deepEqual(audit(files).orphanCandidates, []);
});

test("a forwarding module does not hide unused names and CommonJS shorthand is covered", () => {
  const files = [
    ["api.js", 'export { stale } from "./domain";'],
    ["domain.js", "export const stale = 1;"],
    ["helpers.js", "module.exports = { helper, used };"],
    ["caller.js", "used();"],
  ];
  assert.deepEqual(audit(files).orphanCandidates, [
    { file: "domain.js", name: "stale" },
    { file: "helpers.js", name: "helper" },
  ]);
});
