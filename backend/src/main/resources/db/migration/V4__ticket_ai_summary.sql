-- Texto derivado y reemplazable: no es evidencia ni forma parte del historial del ticket.
CREATE TABLE ticket_ai_summary (
  ticket_number bigint PRIMARY KEY REFERENCES ticket(number),
  ticket_version bigint NOT NULL,
  summary varchar(1500) NOT NULL CHECK (length(trim(summary)) > 0),
  model varchar(100) NOT NULL,
  automatic boolean NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON ticket_ai_summary FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON ticket_ai_summary TO cyberdesk_app;
