// Advisory scan. A public name used outside its file counts as a possible consumer.
// Dynamic callers, entry points, aliases and same-name collisions need manual review.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

function audit(files, onDuplicate) {
  const windows = new Map();
  const mentions = new Map();
  const candidates = [];
  const duplicates = [];
  for (const [file, source] of files) {
    // A compatibility barrel only forwards names. It is not evidence of a caller.
    const consumers = source.replace(/export\s*\{[^}]*\}\s*from\s*["'][^"']+["']/g, "");
    for (const name of new Set(consumers.match(/[A-Za-z_$][\w$]*/g))) {
      mentions.set(name, (mentions.get(name) || 0) + 1);
    }
    if (/(^|\/)(__tests__|tests|scripts|migrations)\/|\.(test|spec)\./.test(file)) continue;
    const declarations = /^(?:export (?:async )?(?:function|class|const|let|var) |(?:module\.)?exports\.)([\w$]+)/gm;
    for (const match of source.matchAll(declarations)) candidates.push({ file, name: match[1] });
    // Limit object exports to simple shorthand lists. Nested values need a parser.
    const shorthand = /^module\.exports\s*=\s*\{([\w$,\s]+)\}/gm;
    for (const match of source.matchAll(shorthand)) {
      for (const name of match[1].split(",").map(key => key.trim()).filter(Boolean)) {
        candidates.push({ file, name });
      }
    }
    const lines = source.split("\n").map((text, i) => ({ text: text.trim(), line: i + 1 }))
      .filter(row => row.text && !row.text.startsWith("//"));
    for (let i = 0; i + 9 <= lines.length; i++) {
      const block = lines.slice(i, i + 9).map(row => row.text).join("\n");
      if (block.length < 160) continue;
      const location = file + ":" + lines[i].line;
      if (windows.has(block)) {
        duplicates.push([windows.get(block), location]);
        onDuplicate?.(block, [windows.get(block), location]);
      }
      else windows.set(block, location);
    }
  }
  return { duplicates, orphanCandidates: candidates.filter(({ name }) => mentions.get(name) === 1) };
}

if (require.main === module) {
  const cwd = path.resolve(process.argv[2] || ".");
  const files = execFileSync("git", ["ls-files", "-z"], { cwd, encoding: "utf8" })
    .split("\0").filter(file => /\.[cm]?jsx?$/.test(file));
  const result = audit(files.map(file => [file, fs.readFileSync(path.join(cwd, file), "utf8")]));
  console.log(JSON.stringify(process.argv.includes("--details") ? result : {
    files: files.length, repeatedWindows: result.duplicates.length, orphanCandidates: result.orphanCandidates.length,
  }, null, 2));
}
module.exports = audit;
