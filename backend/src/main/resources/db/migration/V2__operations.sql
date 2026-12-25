CREATE TABLE operation_revision (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), version bigint NOT NULL DEFAULT 1);
INSERT INTO operation_revision(singleton,version) VALUES(true,1);
CREATE TABLE operation_record (
  kind varchar(40) NOT NULL, id varchar(100) NOT NULL,
  parent_kind varchar(40), parent_id varchar(100), data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_by uuid NOT NULL REFERENCES app_user(id), PRIMARY KEY(kind,id),
  FOREIGN KEY(parent_kind,parent_id) REFERENCES operation_record(kind,id),
  CHECK((parent_kind IS NULL)=(parent_id IS NULL)),
  CHECK(kind IN ('identity','group','access','server','application','publication','analysis','endpoint','observation','supplier','contract','deliverable','execution','document','month','service','batch'))
);
CREATE INDEX operation_parent_idx ON operation_record(parent_kind,parent_id);
CREATE UNIQUE INDEX operation_supplier_reference ON operation_record(lower(data->>'reference')) WHERE kind='supplier';
CREATE UNIQUE INDEX operation_contract_reference ON operation_record(lower(data->>'reference')) WHERE kind='contract';
CREATE UNIQUE INDEX operation_month_unique ON operation_record((data->>'month')) WHERE kind='month';
CREATE UNIQUE INDEX operation_agent_unique ON operation_record(lower(data->>'source'),lower(data->>'agentId')) WHERE kind='endpoint';
CREATE UNIQUE INDEX operation_identity_unique ON operation_record(lower(data->>'source'),lower(data->>'sourceId')) WHERE kind='identity' AND coalesce(data->>'sourceId','')<>'';
CREATE UNIQUE INDEX operation_observation_unique ON operation_record(parent_id,(data->>'ip'),(data->>'observedAt'),lower(data->>'user'),(data->>'context')) WHERE kind='observation';
CREATE TABLE operation_link (
  source_kind varchar(40) NOT NULL, source_id varchar(100) NOT NULL, relation varchar(50) NOT NULL,
  target_kind varchar(40) NOT NULL, target_id varchar(100) NOT NULL,
  PRIMARY KEY(source_kind,source_id,relation,target_kind,target_id),
  FOREIGN KEY(source_kind,source_id) REFERENCES operation_record(kind,id),
  FOREIGN KEY(target_kind,target_id) REFERENCES operation_record(kind,id)
);
CREATE TABLE operation_event (
  sequence bigserial PRIMARY KEY, id uuid NOT NULL UNIQUE, kind varchar(40) NOT NULL, record_id varchar(100) NOT NULL,
  at timestamptz NOT NULL DEFAULT clock_timestamp(), actor_id uuid NOT NULL REFERENCES app_user(id), actor varchar(100) NOT NULL,
  action varchar(120) NOT NULL, reason text NOT NULL, source text NOT NULL, previous jsonb, registered jsonb,
  FOREIGN KEY(kind,record_id) REFERENCES operation_record(kind,id)
);
CREATE INDEX operation_event_record ON operation_event(kind,record_id,sequence);
CREATE TRIGGER operation_event_append_only BEFORE UPDATE OR DELETE ON operation_event FOR EACH ROW EXECUTE FUNCTION prevent_history_mutation();
CREATE TABLE operation_file (
  document_kind varchar(40) NOT NULL DEFAULT 'document' CHECK(document_kind='document'), document_id varchar(100) PRIMARY KEY,
  filename varchar(500) NOT NULL, content_type varchar(200) NOT NULL, content bytea NOT NULL,
  sha256 char(64) NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(document_kind,document_id) REFERENCES operation_record(kind,id)
);
CREATE TRIGGER operation_file_append_only BEFORE UPDATE OR DELETE ON operation_file FOR EACH ROW EXECUTE FUNCTION prevent_history_mutation();
CREATE TABLE service_check (
  sequence bigserial PRIMARY KEY, service_kind varchar(40) NOT NULL DEFAULT 'service' CHECK(service_kind='service'),
  service_id varchar(100) NOT NULL, at timestamptz NOT NULL DEFAULT clock_timestamp(), actor_id uuid NOT NULL REFERENCES app_user(id),
  url text NOT NULL, result varchar(30) NOT NULL, http_status integer, duration_ms bigint NOT NULL, detail varchar(500) NOT NULL,
  FOREIGN KEY(service_kind,service_id) REFERENCES operation_record(kind,id)
);
CREATE INDEX service_check_service ON service_check(service_id,sequence DESC);
CREATE TRIGGER service_check_append_only BEFORE UPDATE OR DELETE ON service_check FOR EACH ROW EXECUTE FUNCTION prevent_history_mutation();
REVOKE ALL ON operation_revision,operation_record,operation_link,operation_event,operation_file,service_check FROM PUBLIC;
GRANT SELECT,UPDATE ON operation_revision TO cyberdesk_app;
GRANT SELECT,INSERT,UPDATE ON operation_record TO cyberdesk_app;
GRANT SELECT,INSERT,DELETE ON operation_link TO cyberdesk_app;
GRANT SELECT,INSERT ON operation_event,operation_file,service_check TO cyberdesk_app;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO cyberdesk_app;
