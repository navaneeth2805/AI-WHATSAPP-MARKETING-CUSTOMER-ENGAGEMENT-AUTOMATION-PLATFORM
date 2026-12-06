-- Optional PostgreSQL target for a reviewed migration. Run once in a new schema with a migration role.
BEGIN;
CREATE SCHEMA relay;
CREATE TABLE relay.organizations (id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE relay.wf16_customers (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  customer_id text,
  whatsapp_user_id text,
  display_name text,
  phone_identifier text,
  customer_type text,
  lead_status text,
  company text,
  interests text,
  language text,
  consent_status text,
  marketing_opt_in boolean,
  opt_out_timestamp timestamptz,
  support_status text,
  assigned_agent text,
  crm_id text,
  first_interaction timestamptz,
  last_interaction timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, customer_id),
  UNIQUE (organization_id, whatsapp_user_id)
);
ALTER TABLE relay.wf16_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_customers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_customers USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_conversations (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  conversation_id text,
  customer_id text,
  conversation_status text,
  intent text,
  summary text,
  current_stage text,
  pending_action text,
  human_active boolean,
  assigned_agent text,
  message_count numeric,
  unresolved_complaint boolean,
  last_response_at timestamptz,
  started_at timestamptz,
  updated_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, conversation_id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES relay.wf16_customers(organization_id, customer_id)
);
CREATE INDEX ON relay.wf16_conversations(organization_id,customer_id);
ALTER TABLE relay.wf16_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_conversations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_conversations USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_messages (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  message_id text,
  conversation_id text,
  customer_id text,
  direction text,
  message_type text,
  message_content text,
  provider_status text,
  provider_message_id text,
  intent text,
  timestamp timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, message_id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES relay.wf16_customers(organization_id, customer_id),
  FOREIGN KEY (organization_id, conversation_id) REFERENCES relay.wf16_conversations(organization_id, conversation_id),
  UNIQUE (organization_id, provider_message_id)
);
CREATE INDEX ON relay.wf16_messages(organization_id,customer_id);
ALTER TABLE relay.wf16_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_messages USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_leads (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  lead_id text,
  customer_id text,
  lead_score numeric,
  lead_category text,
  lead_status text,
  interest text,
  need text,
  budget text,
  timeline text,
  company text,
  source text,
  score_breakdown_json text,
  sales_notified boolean,
  updated_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, lead_id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES relay.wf16_customers(organization_id, customer_id),
  CHECK (lead_score BETWEEN 0 AND 100)
);
CREATE INDEX ON relay.wf16_leads(organization_id,customer_id);
ALTER TABLE relay.wf16_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_leads FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_leads USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_campaigns (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  campaign_id text,
  campaign_name text,
  campaign_type text,
  objective text,
  segment text,
  template_name text,
  message text,
  cta text,
  landing_page text,
  scheduled_at timestamptz,
  timezone text,
  max_per_customer_per_week numeric,
  status text,
  approval_status text,
  approved_by text,
  send_mode text,
  expires_at timestamptz,
  created_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, campaign_id)
);
ALTER TABLE relay.wf16_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_campaigns FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_campaigns USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_follow_ups (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  follow_up_id text,
  customer_id text,
  conversation_id text,
  reason text,
  message text,
  is_marketing boolean,
  scheduled_at timestamptz,
  attempts numeric,
  max_attempts numeric,
  status text,
  stop_reason text,
  created_at timestamptz,
  updated_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, follow_up_id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES relay.wf16_customers(organization_id, customer_id),
  FOREIGN KEY (organization_id, conversation_id) REFERENCES relay.wf16_conversations(organization_id, conversation_id)
);
CREATE INDEX ON relay.wf16_follow_ups(organization_id,customer_id);
ALTER TABLE relay.wf16_follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_follow_ups FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_follow_ups USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_support_tickets (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  ticket_id text,
  customer_id text,
  conversation_id text,
  issue text,
  category text,
  severity text,
  status text,
  escalation_reason text,
  summary text,
  suggested_team text,
  assigned_agent text,
  notified boolean,
  created_at timestamptz,
  resolved_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, ticket_id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES relay.wf16_customers(organization_id, customer_id),
  FOREIGN KEY (organization_id, conversation_id) REFERENCES relay.wf16_conversations(organization_id, conversation_id)
);
CREATE INDEX ON relay.wf16_support_tickets(organization_id,customer_id);
ALTER TABLE relay.wf16_support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_support_tickets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_support_tickets USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_appointments (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  appointment_id text,
  customer_id text,
  appointment_type text,
  proposed_slots_json text,
  start_time timestamptz,
  end_time timestamptz,
  status text,
  calendar_ref text,
  customer_confirmed boolean,
  created_at timestamptz,
  updated_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, appointment_id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES relay.wf16_customers(organization_id, customer_id)
);
CREATE INDEX ON relay.wf16_appointments(organization_id,customer_id);
ALTER TABLE relay.wf16_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_appointments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_appointments USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_consent_log (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  consent_id text,
  customer_id text,
  consent_type text,
  consent_source text,
  purpose text,
  evidence text,
  status text,
  timestamp timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, consent_id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES relay.wf16_customers(organization_id, customer_id)
);
CREATE INDEX ON relay.wf16_consent_log(organization_id,customer_id);
ALTER TABLE relay.wf16_consent_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_consent_log FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_consent_log USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_suppression (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  customer_id text,
  whatsapp_user_id text,
  reason text,
  source text,
  created_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, customer_id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES relay.wf16_customers(organization_id, customer_id)
);
ALTER TABLE relay.wf16_suppression ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_suppression FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_suppression USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_analytics (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  event_id text,
  customer_id text,
  campaign_id text,
  conversation_id text,
  event_type text,
  intent text,
  sentiment text,
  resolved_by text,
  event_data text,
  timestamp timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, event_id),
  FOREIGN KEY (organization_id, customer_id) REFERENCES relay.wf16_customers(organization_id, customer_id),
  FOREIGN KEY (organization_id, conversation_id) REFERENCES relay.wf16_conversations(organization_id, conversation_id),
  FOREIGN KEY (organization_id, campaign_id) REFERENCES relay.wf16_campaigns(organization_id, campaign_id)
);
CREATE INDEX ON relay.wf16_analytics(organization_id,customer_id);
ALTER TABLE relay.wf16_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_analytics FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_analytics USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_error_log (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  error_id text,
  workflow_name text,
  execution_id text,
  failed_node text,
  error_type text,
  error_message text,
  execution_url text,
  retry_status text,
  timestamp timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, error_id)
);
ALTER TABLE relay.wf16_error_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_error_log FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_error_log USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_knowledge_base (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  kb_id text,
  category text,
  title text,
  content text,
  keywords text,
  product_id text,
  verified_price numeric,
  currency text,
  product_url text,
  status text,
  updated_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, kb_id)
);
ALTER TABLE relay.wf16_knowledge_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_knowledge_base FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_knowledge_base USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_templates (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  template_name text,
  category text,
  language text,
  body text,
  variables_json text,
  cta_buttons_json text,
  status text,
  requires_provider_approval boolean,
  updated_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, template_name)
);
ALTER TABLE relay.wf16_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_templates FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_templates USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
CREATE TABLE relay.wf16_reports (
  organization_id uuid NOT NULL REFERENCES relay.organizations(id),
  report_id text,
  period text,
  period_start timestamptz,
  period_end timestamptz,
  metrics_json text,
  report_text text,
  generated_at timestamptz,
  extra jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (organization_id, report_id)
);
ALTER TABLE relay.wf16_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE relay.wf16_reports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_only ON relay.wf16_reports USING (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid) WITH CHECK (organization_id = NULLIF(current_setting('relay.organization_id',true),'')::uuid);
REVOKE ALL ON ALL TABLES IN SCHEMA relay FROM PUBLIC;
COMMIT;