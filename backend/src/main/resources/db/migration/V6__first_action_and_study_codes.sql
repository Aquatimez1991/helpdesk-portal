-- Primera gestión real de una persona. La marca quien atiende: no se deduce de cambios de estado ni acuses automáticos.
ALTER TABLE ticket ADD COLUMN first_action_at timestamptz CHECK (first_action_at >= received_at);
-- Código al azar que sustituye al número del ticket fuera de la entidad. No cambia entre exportaciones.
CREATE TABLE ticket_study_code (
  ticket_number bigint PRIMARY KEY REFERENCES ticket(number),
  code varchar(8) NOT NULL UNIQUE CHECK (code ~ '^E-[A-Z2-9]{6}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON ticket_study_code FROM PUBLIC;
GRANT SELECT, INSERT ON ticket_study_code TO cyberdesk_app;
