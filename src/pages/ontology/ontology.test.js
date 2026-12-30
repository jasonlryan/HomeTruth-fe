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


test('service visits map to item JSON history and sourced reminders without inventing a table or FK', () => {
  const data = diagram(ontologyHtml);
  const schema = diagram(databaseHtml);
  const visit = data.nodes.find(node => node.id === 'maintenance');
  expect(visit.planned).toBe(false);
  expect(visit.mapping).toEqual(['home_items.record.history']);
  expect(visit.description).toContain('append-only revisions');
  expect(visit.description).toContain('a quote is not completed work');
  expect(visit.description).toContain('Legacy history rows remain intact');
  expect(schema.nodes.find(node => node.id === 'home_items').columns).toContainEqual(expect.objectContaining({ name: 'record' }));
  expect(schema.nodes.some(node => node.id === 'maintenance_events')).toBe(false);
  expect(data.edges).toContainEqual(expect.objectContaining({ source: 'item', target: 'maintenance', planned: false }));
  expect(data.edges).toContainEqual(expect.objectContaining({ source: 'maintenance', target: 'itemevidence', label: expect.stringContaining('not FK') }));
  expect(data.edges).toContainEqual(expect.objectContaining({ source: 'maintenance', target: 'task', label: expect.stringContaining('sourced next date') }));
  expect(data.nodes.find(node => node.id === 'task').description).toContain('not a database foreign key');
});

test('quote workflow maps existing records without claiming completed work', () => {
  const data = diagram(ontologyHtml);
  for (const [id, table] of [['quoterequest', 'quote_requests'], ['quotedispatch', 'quote_dispatches'], ['quotation', 'contractor_quotations']]) {
    expect(data.nodes.find(node => node.id === id)).toEqual(expect.objectContaining({ mapping: [table], planned: false }));
  }
  expect(data.nodes.find(node => node.id === 'quoterequest').description).toContain('Legacy drafts are retained in place');
  expect(data.nodes.find(node => node.id === 'quotation').description).toContain('synthetic');
  expect(data.nodes.find(node => node.id === 'quotation').description).toContain('only proposed work');
  for (const [source, target] of [['quoterequest', 'property'], ['quoterequest', 'task'], ['quoterequest', 'evidence'], ['quotedispatch', 'quoterequest'], ['quotation', 'quoterequest'], ['quotation', 'quotedispatch']]) {
    expect(data.edges).toContainEqual(expect.objectContaining({ source, target, planned: false }));
  }
});

test('concern and reviewed association map implemented records with access and revision limits', () => {
  const data = diagram(ontologyHtml);
  for (const [id, mapping] of [['concern', ['property_concerns']], ['concernassociation', ['concern_associations', 'concern_association_revisions']]]) {
    expect(data.nodes.find(node => node.id === id)).toEqual(expect.objectContaining({ mapping, planned: false }));
    expect(data.edges.filter(edge => edge.source === id || edge.target === id).every(edge => edge.planned === false)).toBe(true);
  }
  const description = data.nodes.find(node => node.id === 'concernassociation').description;
  for (const boundary of ['exact versioned source passage', 'nonblank basis', 'expected revision', 'idempotency key', 'Disputes preserve uncertainty', 'Review history grants no source access', 'distinct from source date', 'tested scope', 'neither authorship nor independence']) expect(description).toContain(boundary);
  expect(data.nodes.find(node => node.id === 'concern').description).toContain('No automatic grouping');
});

test('partner lifecycle, participation, consent, staff access and audit have separate mappings', () => {
  const data = diagram(ontologyHtml);
  const mappings = {
    partner: 'partners', programme: 'partner_programmes', campaign: 'partner_campaigns',
    cohort: 'partner_cohorts', cohortmember: 'cohort_members', consent: 'consent_records',
    staffgrant: 'partner_programme_accesses', accessaudit: 'partner_access_audit_events',
    programmeaudit: 'partner_programme_audit_events',
  };
  for (const [id, table] of Object.entries(mappings)) {
    expect(data.nodes.find(node => node.id === id)).toEqual(expect.objectContaining({ mapping: [table], planned: false }));
  }
  expect(data.nodes.find(node => node.id === 'consent').description).toContain('not a staff access grant');
  expect(data.nodes.find(node => node.id === 'staffgrant').description).toContain('Auditor definitions-only');
  expect(data.nodes.find(node => node.id === 'cohortmember').description).toContain('not distinct homes');
  for (const [source, target] of [['person', 'partner'], ['cohortmember', 'partner'], ['partner', 'consent']]) {
    expect(data.edges.some(edge => edge.source === source && edge.target === target)).toBe(false);
  }
});

test('partner relationships preserve every relevant atlas FK without inventing direct consent programme links', () => {
  const concepts = diagram(ontologyHtml);
  const schema = diagram(databaseHtml);
  const ids = { partners: 'partner', partner_programmes: 'programme', partner_campaigns: 'campaign', partner_cohorts: 'cohort', cohort_members: 'cohortmember', consent_records: 'consent', partner_programme_accesses: 'staffgrant', partner_access_audit_events: 'accessaudit', partner_programme_audit_events: 'programmeaudit', pilot_events: 'pilotevent', users: 'person', properties: 'property' };
  for (const edge of schema.edges.filter(edge => ids[edge.source] && !['users', 'properties'].includes(edge.source) && ids[edge.target])) {
    expect(concepts.edges).toContainEqual(expect.objectContaining({ source: ids[edge.source], target: ids[edge.target], label: expect.stringContaining(`${edge.col} → ${edge.target}.${edge.targetCol}`), planned: false }));
  }
  expect(concepts.edges.some(edge => edge.source === 'consent' && ['programme', 'campaign', 'staffgrant'].includes(edge.target))).toBe(false);
  expect(ontologyHtml).toContain(`${concepts.nodes.length} concepts · ${concepts.edges.length} relationships`);
});

test('KAN-62 maps every maintenance table precisely and distinguishes workflow readiness', () => {
  const model = diagram(ontologyHtml);
  const atlas = diagram(databaseHtml);
  const tables = new Map(atlas.nodes.map(n => [n.id, n.columns.map(c => c.name)]));
  expect(tables.size).toBe(81);
  expect(atlas.edges).toHaveLength(183);
  expect(atlas.edges.reduce((n, edge) => n + edge.col.split(', ').length, 0)).toBe(267);
  for (const edge of atlas.edges) {
    const source = edge.col.split(', ');
    const target = edge.targetCol.split(', ');
    expect(source.length).toBe(target.length);
    expect(tables.get(edge.source)).toEqual(expect.arrayContaining(source));
    expect(tables.get(edge.target)).toEqual(expect.arrayContaining(target));
  }
  for (const node of model.nodes.filter(n => !n.planned)) {
    for (const mapping of node.mapping) expect(tables.has(mapping.split('.')[0])).toBe(true);
  }
  const migrated = model.nodes.filter(n => n.badge === 'MIGRATED STORAGE');
  expect(migrated.flatMap(n => n.mapping).sort()).toEqual([
    'concern_task_links', 'provider_contacts', 'quote_request_revisions', 'quotation_versions',
    'quote_decisions', 'work_orders', 'work_order_events', 'work_visits', 'work_visit_events',
    'work_evidence_links', 'work_invoices', 'payment_records', 'payment_allocations', 'handover_field_links'
  ].sort());
  expect(atlas.edges).toContainEqual(expect.objectContaining({
    source: 'work_orders', col: 'property_id, decision_id, decision',
    target: 'quote_decisions', targetCol: 'property_id, id, decision'
  }));
  expect(atlas.edges).toContainEqual(expect.objectContaining({
    source: 'payment_allocations', col: 'property_id, work_order_id, currency, invoice_id',
    target: 'work_invoices', targetCol: 'property_id, work_order_id, currency, id'
  }));
});

test('KAN-64 links review storage and preserves the original interactive graph', () => {
  const model = diagram(ontologyHtml);
  const atlas = diagram(databaseHtml);
  for (const [id,table] of [['recommendation','recommendations'],['reviewdecision','recommendation_events'],['action','approved_actions']]) {
    expect(model.nodes.find(n=>n.id===id)).toMatchObject({planned:false,mapping:[table]});
    expect(atlas.nodes.find(n=>n.id===table)).toBeTruthy();
  }
  expect(atlas.edges).toContainEqual(expect.objectContaining({source:'approved_actions',col:'task_id',target:'property_tasks'}));
  expect(model.nodes.find(n=>n.id==='intent').mapping).toEqual([]);
});

test('customer profile answers belong to people and map to the existing question and option keys', () => {
  const { nodes, edges } = diagram(ontologyHtml);
  const schema = diagram(databaseHtml);
  expect(ontologyHtml).toContain(`${nodes.length} concepts · ${edges.length} relationships`);
  const concept = id => nodes.find(node => node.id === id);
  expect(concept('profile').title).toBe('Customer profile');
  expect(concept('profile').description).toContain('does not grant consent');
  expect(concept('profileanswer').description).toContain('Partners receive no individual answers');
  expect(edges).toContainEqual(expect.objectContaining({ source: 'profile', target: 'profileanswer' }));
  for (const [source, col, target, nullable] of [
    ['profileanswer', 'user_id', 'person', 'NO'],
    ['profileanswer', 'question_id', 'profilequestion', 'NO'],
    ['profileanswer', 'option_id', 'profileoption', 'YES'],
    ['profileoption', 'question_id', 'profilequestion', 'NO'],
  ]) {
    const table = concept(source).mapping[0];
    const parent = concept(target).mapping[0];
    expect(edges).toContainEqual(expect.objectContaining({ source, target, planned: false }));
    expect(schema.edges).toContainEqual(expect.objectContaining({ source: table, col, target: parent, targetCol: 'id' }));
    expect(schema.nodes.find(node => node.id === table).columns).toContainEqual(expect.objectContaining({ name: col, nullable }));
  }
});
