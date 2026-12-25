CREATE TABLE app_user (
  id uuid PRIMARY KEY,
  name varchar(100) NOT NULL CHECK (length(trim(name)) >= 2),
  email varchar(254) NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash varchar(100) NOT NULL,
  role varchar(12) NOT NULL CHECK (role IN ('ADMIN','ANALYST','VIEWER')),
  active boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT true,
  credential_version bigint NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ticket (
  number bigserial PRIMARY KEY,
  title varchar(140) NOT NULL,
  description varchar(5000) NOT NULL,
  kind varchar(12) NOT NULL CHECK (kind IN ('Incidente','Solicitud')),
  category varchar(80) NOT NULL,
  priority varchar(12) NOT NULL CHECK (priority IN ('Crítica','Alta','Media','Baja')),
  status varchar(20) NOT NULL CHECK (status IN ('Nueva','En análisis','En espera','Resuelta','Cerrada')),
  assignee_id uuid REFERENCES app_user(id),
  requester varchar(100) NOT NULL,
  requester_email varchar(254) NOT NULL,
  asset varchar(200) NOT NULL DEFAULT '',
  evidence varchar(2000) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  due_at timestamptz NOT NULL,
  resolved_at timestamptz,
  version bigint NOT NULL DEFAULT 1,
  CHECK ((status IN ('Resuelta','Cerrada')) = (resolved_at IS NOT NULL))
);
CREATE INDEX ticket_status_priority_idx ON ticket(status, priority, due_at);
CREATE INDEX ticket_assignee_idx ON ticket(assignee_id, updated_at DESC);
CREATE INDEX ticket_updated_idx ON ticket(updated_at DESC, number DESC);
CREATE TABLE ticket_event (
  sequence bigserial PRIMARY KEY,
  id uuid NOT NULL UNIQUE,
  ticket_number bigint NOT NULL REFERENCES ticket(number),
  at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id uuid NOT NULL REFERENCES app_user(id),
  actor varchar(100) NOT NULL,
  action varchar(100) NOT NULL,
  detail text NOT NULL
);
CREATE INDEX ticket_event_ticket_idx ON ticket_event(ticket_number, sequence);
CREATE TABLE audit_event (
  sequence bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id uuid REFERENCES app_user(id),
  action varchar(100) NOT NULL,
  target varchar(254) NOT NULL
);
CREATE TABLE auth_rate (
  key varchar(64) PRIMARY KEY,
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL
);
-- Esquema JDBC de Spring Session; las sesiones sobreviven al reinicio de la API.
CREATE TABLE spring_session (
  primary_id char(36) NOT NULL PRIMARY KEY,
  session_id char(36) NOT NULL UNIQUE,
  creation_time bigint NOT NULL,
  last_access_time bigint NOT NULL,
  max_inactive_interval integer NOT NULL,
  expiry_time bigint NOT NULL,
  principal_name varchar(100)
);
CREATE INDEX spring_session_expiry_idx ON spring_session(expiry_time);
CREATE INDEX spring_session_principal_idx ON spring_session(principal_name);
CREATE TABLE spring_session_attributes (
  session_primary_id char(36) NOT NULL REFERENCES spring_session(primary_id) ON DELETE CASCADE,
  attribute_name varchar(200) NOT NULL,
  attribute_bytes bytea NOT NULL,
  PRIMARY KEY (session_primary_id, attribute_name)
);
CREATE FUNCTION prevent_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'El historial es de solo anexado'; END;
$$;
CREATE TRIGGER ticket_event_append_only BEFORE UPDATE OR DELETE ON ticket_event
  FOR EACH ROW EXECUTE FUNCTION prevent_history_mutation();
CREATE TRIGGER audit_event_append_only BEFORE UPDATE OR DELETE ON audit_event
  FOR EACH ROW EXECUTE FUNCTION prevent_history_mutation();
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO cyberdesk_app;
GRANT SELECT, INSERT, UPDATE ON app_user, ticket TO cyberdesk_app;
GRANT SELECT, INSERT ON ticket_event, audit_event TO cyberdesk_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_rate, spring_session, spring_session_attributes TO cyberdesk_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO cyberdesk_app;
