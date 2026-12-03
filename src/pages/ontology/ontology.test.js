import ontologyHtml from './ontology.json';
import databaseHtml from './database.json';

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

test('conceptual pilot membership maps to the declared nullable physical FK', () => {
  const concepts = diagram(ontologyHtml);
  const schema = diagram(databaseHtml);
  const event = concepts.nodes.find(node => node.id === 'pilotevent');
  const member = concepts.nodes.find(node => node.id === 'cohortmember');
  expect(event.mapping).toEqual(['pilot_events']);
  expect(member.mapping).toEqual(['cohort_members']);
  expect(event.planned).toBe(false);
  expect(member.planned).toBe(false);
  const link = concepts.edges.filter(edge => edge.source === event.id && edge.target === member.id);
  expect(link).toHaveLength(1);
  expect(link[0].planned).toBe(false);
  expect(link[0].label).toContain('cohort_member_id → cohort_members.id');
  expect(link[0].label).toContain('optional');
  expect(schema.edges).toContainEqual(expect.objectContaining({ source: event.mapping[0], col: 'cohort_member_id', target: member.mapping[0], targetCol: 'id' }));
  expect(schema.nodes.find(node => node.id === event.mapping[0]).columns).toContainEqual(expect.objectContaining({ name: 'cohort_member_id', nullable: 'YES' }));
});

test('pilot activity preserves reporting limits and all conceptual edges resolve', () => {
  const data = diagram(ontologyHtml);
  const event = data.nodes.find(node => node.id === 'pilotevent');
  expect(event.description).toContain('does not prove completed maintenance');
  expect(event.description).toContain('aggregate-only');
  expect(event.description).toContain('ON DELETE SET NULL');
  const ids = data.nodes.map(node => node.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const edge of data.edges) {
    expect(ids).toContain(edge.source);
    expect(ids).toContain(edge.target);
  }
});
