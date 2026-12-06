# Relay

AI WhatsApp Marketing & Customer Engagement Automation · WF-16

## Start on Windows

Extract the whole ZIP. Install Node.js 24 or newer if needed. Double-click Start-Relay.cmd and keep the terminal open. Or run these commands from the extracted Relay folder in PowerShell.

```powershell
node --version
npm start
```

Open http://127.0.0.1:4386 in a browser. Use Ctrl+C to stop. The frontend bundle is included. Startup and backend tests require no package downloads. If the port is busy, set $env:PORT = "4390" before starting and open that port instead.

## Workspace update

This version includes an interactive dashboard, customer activity timeline, searchable contacts, sortable tables and a guided campaign editor. Use Ctrl+K to find a customer, message, action or page. Use the arrow keys and Enter to open a result. On Overview, click Sent or Received to isolate a series. Select a lead category to filter the pipeline.

If you already use the original Engage folder on this computer, refresh the browser after restarting the server there. A newly extracted copy uses a separate data directory. Do not replace an existing data directory with an empty one.

## First five minutes

1. First visit opens a separate DEMO organization. Click DEMO or Settings → Sign in or create account → Create account to start with empty tables. Each new demo creates an isolated database. No sample contacts are copied into accounts.
2. Choose WhatsApp Inbox → Simulate reply. Enter a pricing question. Select Suggest to run the local demo classifier. Select the proposed reply to populate the composer, then Dry run to record DRY_RUN_NOT_SENT. Select Escalate to pause AI and create a support ticket.
3. Try STOP ALL as an inbound demo message and inspect Compliance. Renew only with explicit evidence. CSV import never grants consent. Use display_name and phone_identifier with international digits as headers, plus optional company, customer_type, interests, language, assigned_agent, crm_id and notes. Up to 1,000 rows per atomic import.
4. Drag a lead to another column or use its stage dropdown. Open it and edit the scoring evidence. The server recalculates all seven flags.
5. Choose New campaign. Set the audience, continue to Message and select product_update in the demo. Enter a personalized offer and continue to Review. Save, open it on Campaigns, approve the audience, then reopen and launch a dry run. Check the inbox or Analytics. The scheduler works while the server runs, enforcing the per-minute and weekly limits. Demo history is marked separately and is never dispatched.
6. In Reports choose a period, choose a report, then export CSV or use Print / PDF → Save as PDF. The first three overview counts show current totals. Their trend compares newly created records in the selected period with the preceding period. Sends exclude simulations.

## Deployment boundary

This is a local pilot with a single Node process, React, TypeScript, SQLite and server-sent updates. Do not expose it directly to the internet. The API listens on loopback. Each organization uses a separate SQLite database with foreign keys, and the sessions and encrypted provider values use accounts.sqlite. Shut the process down before copying the entire data directory for an offline backup. Protect the backup and master key separately. Do not commit customer data or put it in public/. An archive suppresses marketing and retains history for review. It does not permanently erase personal information.

Run npm test for the Node tests. To rebuild the checked-in bundle with network access, install the pinned development dependencies with npm install, then run npm run build. With Chrome installed, run node tests/browser.cjs. The browser suite routes requests directly into the server handler with temporary databases. It requires no live credentials. A real reverse proxy, TLS, streaming reconnect and provider acceptance still require deployment testing.

## Server settings

Read INTEGRATIONS.md and STATUS.md before using any real customer data. The process reads environment variables, not a .env file. Configure a strong persistent RELAY_MASTER_KEY through your deployment's secret manager before saving any integration value. Losing that key will make saved credentials unreadable. MAIL_WEBHOOK is required for invitations, email verification and password resets. Signing up and using local CRM features work without email delivery.

The server automatically applies the versioned SQLite schema in db.ts on first use. 001-manifest.sql is the readable schema snapshot. postgres-target.sql is a separate migration target and is not applied by this runtime. It requires a non-owner role without BYPASSRLS and a server-controlled transaction-local relay.organization_id. It has not been run against PostgreSQL.

## Source map

- app.tsx, studio.tsx, forms.tsx, public/ and build.cjs implement the user interface and frontend build.
- server.ts implements sessions, HTTP endpoints, sign-in links, event streaming and the worker.
- db.ts and adapter.ts implement tenant storage, encryption and offline manifest projection.
- actions.ts, domain.ts, providers.ts and bridge.ts implement business rules and provider boundaries.
- manifest.json preserves the supplied architecture. It is not an importable workflow.
- tests/ contains the automated checks. THIRD-PARTY.txt covers bundled browser dependencies.

