# Local feature review

Run from the frontend ticket checkout with an adjacent backend ticket checkout, current origin/main refs, Node 20 and root `npm ci` in each repository. The backend workspace install includes agent-runtime. Pass test database credentials privately in the shell. Use a dedicated loopback MySQL database ending in _test, or the kan62_upgrade migration fixture. Run migrations against that database before review. Keep demo databases and credentials out of this process.

```sh
npm run audit:source -- ../backend origin/main origin/main
# Requires APP_ENV=test, DB_HOST=127.0.0.1, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD
npm run review
node scripts/audit-source.cjs . --details
node scripts/audit-source.cjs ../backend --details
```

The usual `npm run lint` also runs the frontend grounding check against origin/main. Fetch that ref first. It verifies that every implemented concept is connected and every domain table has an ontology mapping. SequelizeMeta is migration bookkeeping. The action type vocabulary is code attached to actions, never a data source. A JSON path requires its real storage column. For changes to the diagram viewer, verify its source mappings and interactive selection in the ontology tests.

The optional arguments to audit:source are the backend path and the frontend and backend base refs, in that order. Run the paired review before marking either PR ready. It runs the static checks, reads schema metadata from the migrated database and runs script tests. Also run the full application suites, production build and journey tests specified by the ticket. The local check does not change GitHub branch protection.

## Adding a feature

1. Identify the concept, related concept and relationship in the Admin ontology. Record the actor and access boundary. Update the domain model, ontology and atlas for any change in meaning or storage. Proposed concepts cannot supply UI data.
2. Verify the migration and scoped service. Reuse existing tables. A derived value needs the underlying rows, permission checks and a tested derivation. Check missing inputs, denied access and reload.
3. Add an entry to contracts.json. Use the budget and saved note entries as examples. Each entry names a source table, required columns, outgoing FK column or ordered list, connected concept, scope, UI files, regression file and API client. Each endpoint tuple contains the named client helper, method and normalized route, then the required JSON response paths. Use :id for dynamic segments. Add an explicit adapter and regression test for a new API style. Preserve the underlying data contract in every alias.
4. Implement the interface. Show the real source or a truthful empty state. During review, trace the actual user action from every supported entry point. Check the mapping is relevant, the handler authorises the requested record, and every success branch is covered.

## Interpreting results

**BLOCK** means an unregistered changed UI module, undeclared new static request or failed binding. The gate checks implemented relationships and atlas columns, resolves mounted Express handlers and checks declared success fields. Read-only MySQL comparison covers every table column, type, nullability and ordered foreign key in the atlas. The contract list starts with the workflows touched by this cleanup. Older screens need bindings as they change. The ontology viewer and diagram parser present the schema itself and are tested separately. Tests, static content and styling still require semantic review when behaviour changes.

**Advisory** results require caller review. No automatic deletions. The original scan counts overlapping nine-line windows of at least 160 characters. New copies compare exact normalized blocks and multiplicities against the merge base, so moving lines or removing a different block cannot mask a copy. Use --details to inspect export candidates. References by name can include unrelated names, tests and comments. See the HT-374 inventory for the verified baseline.

The parser follows literal imports, require, re-exports and dynamic imports. Tests, scripts, migrations, Sequelize configuration, the appliance workspace, supported relationship lifecycle, prototype scripts, homepage export, visual harness and extension are roots. The package check treats nodemon and sequelize-cli as CLI tools, tailwindcss as build configuration and @testing-library/dom as a required peer. Check their actual resolution separately. Computed import paths, external scripts and deployment consumers require human review. Remaining investigations include env-cmd, backend config/config.js and models/listings.js. No removal without evidence about external callers.

Static HTTP discovery covers literal api/axios method calls, common templates, dashboard chart names and Express router mounts. Flags, middleware execution, runtime URL builders, fetch and alternative response forms need integration tests. A route match alone cannot prove authorisation or response semantics. File coverage cannot prove a new operation inside an existing file is mapped correctly. Review every changed behaviour against the PR checklist.
