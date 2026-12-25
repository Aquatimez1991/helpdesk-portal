-- Relaciones explícitas: nunca se deducen de nombres, IP ni texto libre del ticket.
CREATE TABLE ticket_record_link (
  ticket_number bigint NOT NULL REFERENCES ticket(number),
  record_kind varchar(40) NOT NULL,
  record_id varchar(100) NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id uuid NOT NULL REFERENCES app_user(id),
  actor varchar(100) NOT NULL,
  reason varchar(1000) NOT NULL CHECK (length(trim(reason)) BETWEEN 8 AND 1000),
  PRIMARY KEY(ticket_number,record_kind,record_id),
  FOREIGN KEY(record_kind,record_id) REFERENCES operation_record(kind,id),
  CHECK(record_kind IN ('identity','group','access','server','application','endpoint','supplier','contract','service'))
);
CREATE INDEX ticket_record_reverse_idx ON ticket_record_link(record_kind,record_id,active,ticket_number);
REVOKE ALL ON ticket_record_link FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE ON ticket_record_link TO cyberdesk_app;
-- Los retiros cambian active. Cada alta, retiro o reactivación agrega un ticket_event
-- y un audit_event dentro de la misma transacción que actualiza la versión del ticket.
