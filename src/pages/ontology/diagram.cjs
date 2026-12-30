function diagram(html) {
  const start = html.match(/const DATA\s*=\s*/);
  // The exported diagram stores one JSON object before its JavaScript renderer.
  const tail = html.slice(start.index + start[0].length);
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = 0; index < tail.length; index += 1) {
    const char = tail[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '{') depth += 1;
    else if (char === '}' && --depth === 0) return JSON.parse(tail.slice(0, index + 1));
  }
  throw new Error('Diagram data missing');
}

module.exports = diagram;
