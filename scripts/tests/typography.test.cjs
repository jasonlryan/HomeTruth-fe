const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("HomeTruth ships real regular and semibold faces for app, reports and extension", () => {
  const home = "src/components/homepage";
  const css = fs.readFileSync(home + "/styles/components.css", "utf8");
  const portable = require("../../src/documentType.json");
  for (const family of ["cabin", "inter"]) {
    for (const [cut, weight] of [["regular", 400], ["semibold", 600]]) {
      const name = family + "-" + cut + ".woff2";
      const bytes = fs.readFileSync(home + "/assets/fonts/" + name);
      assert.equal(bytes.toString("ascii", 0, 4), "wOF2");
      assert.match(css, new RegExp(name + "[^}]*font-weight:" + weight));
      assert.ok(portable.includes(bytes.toString("base64")));
      assert.deepEqual(fs.readFileSync("public/zoopla-extension/fonts/" + name), bytes);
    }
  }
  const {theme} = require("../../tailwind.config.js");
  assert.deepEqual([...new Set(Object.values(theme.fontWeight))], ["400", "600"]);
  assert.equal(theme.extend.fontFamily.sans[0], "Inter");
  assert.equal(theme.extend.fontFamily.heading[0], "Cabin");
});

test("prevent retired typography and heavy cuts in source and standalone templates", () => {
  for (const root of ["src", "public"]) {
    for (const file of fs.readdirSync(root, {recursive:true})) {
      if (!/\.(?:css|jsx?|html|html\.txt)$/.test(file)) continue;
      const source = fs.readFileSync(path.join(root, file), "utf8");
      assert.doesNotMatch(source, /gill[ -]?sans|font(?:Weight|-weight)\s*:\s*["']?(?:bold|[789]00)\b/i, file);
    }
  }
});

test("body, title and short heading retain distinct type roles", () => {
  const css = fs.readFileSync("src/index.css", "utf8");
  assert.match(css, /body\s*\{[^}]*font-family:\s*Inter[^}]*font-synthesis:\s*none/);
  assert.match(css, /h1,h2,h3[^{}]*\{[^}]*font-family:\s*Cabin/);
  assert.match(css, /h3,h4[^{}]*\{[^}]*font-weight:\s*600/);
  const tokens = fs.readFileSync("src/components/homepage/styles/tokens.css", "utf8");
  for (const [role, size] of Object.entries({section:24,subheading:18,body:14})) {
    assert.ok(tokens.includes("--font-size-" + role + ": " + size + "px;"));
  }
});
