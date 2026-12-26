-- Por dónde y cuándo llegó cada solicitud, su ticket oficial y lo que falta hacer.
-- Los tickets anteriores quedan sin canal ni hora de recepción: no se conocen y no se inventan.
ALTER TABLE ticket
  ADD COLUMN channel varchar(20) CHECK (channel IN ('Mesa de Ayuda','Correo','Teléfono','Otro autorizado')),
  ADD COLUMN received_at timestamptz CHECK (received_at <= created_at),
  ADD COLUMN official_ticket varchar(40) NOT NULL DEFAULT '',
  ADD COLUMN next_action varchar(300) NOT NULL DEFAULT '';
-- Un ticket oficial pertenece a un solo caso, para no registrar dos veces la misma solicitud.
CREATE UNIQUE INDEX ticket_official_idx ON ticket (lower(official_ticket)) WHERE official_ticket <> '';
