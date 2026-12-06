# Build and verification record

| Phase | Implemented files and database work | Checks and remaining work |
| --- | --- | --- |
| 1 · Foundation | db.ts, server.ts, public/, app.tsx, account/session/vault tables, all 15 manifest tables, tenant files and roles | Password, permission, isolation and CRUD tests passed. Email service and PostgreSQL deployment remain unverified. |
| 2 · CRM | forms.tsx, actions.ts, domain.ts, customers, conversations, messages, leads, knowledge and audit records | Browser creation, consent, inbox and all 128 scoring inputs passed. Binary media handling, automatic retention and permanent deletion are pending. |
| 3 · AI and automation | providers.ts, signed staging queue, execution history, knowledge retrieval, scoring, escalation and alerts | Mock Claude, low confidence, HMAC, duplicate and n8n callback tests passed. Remote workflow definitions and provider credentials were not supplied. All five unfinished workflows remain explicitly unbuilt. |
| 4 · Marketing | bridge.ts, consent log, suppression, campaign and template records, follow-up scheduler | Approval, dry-run, reply cancellation, opt-out, audience recheck and uncertain dispatch tests passed. Live WF-16M gateway, shared support bridge, signed remote callback and Meta approval require staging. Inbox and follow-ups are simulation-only. |
| 5 · Reporting and support | Analytics events, report views, CSV, print-to-PDF, calendar, ticket and error screens | Chrome navigation, escalation, local overlap rejection and confirmation guard passed. Reports compute on demand. No historical backfill, calendar writes, tracked click attribution or provider-derived conversion attribution. |
| 6 · Readiness | tests/, Windows launcher, offline build, adapter.ts, postgres-target.sql and runbooks | Eleven Node tests passed. Chrome exercised the keyboard search, profile, campaign wizard and all 18 pages using in-process request routing. A separate local HTTP smoke check passed for the homepage, demo sign-in and authenticated dashboard. External transport, cloud deployment, security review, load testing, failover, backup restoration and legal review remain outstanding. |

## Operating limits

This build uses a single-process scheduler and full organization snapshots. Paginate data and move dispatch into a durable, independently monitored worker before scaling. Role checks protect changes. Members share read access to their organization's CRM. Review read scopes, audit retention, user provisioning, webhook backlog management, notification permissions, and secure erasure before using production data. Archive is a retention hold, not deletion. PostgreSQL, Supabase, third-party CRM and helpdesk are not live adapters. No remote systems were modified or messages delivered in validation.

The package includes a precompiled frontend. The Node test suite uses temporary isolated tenants. A 403 log from the deliberately invalid webhook signature is expected. Initial browser session discovery also expects an unauthenticated 401 before opening the demo. No external service is needed to run the demo.



