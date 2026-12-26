-- Palabras de un texto para la búsqueda en español: sin conjugaciones ni plurales, y también sin tildes, porque muchos tickets se escriben sin ellas.
CREATE FUNCTION search_words(value text) RETURNS tsvector LANGUAGE sql IMMUTABLE PARALLEL SAFE
  RETURN to_tsvector('spanish', lower(value)) || to_tsvector('spanish', translate(lower(value), 'áéíóúü', 'aeiouu'));
-- La expresión debe ser igual a TicketSearch.TEXT; si cambia, la búsqueda sigue funcionando, pero sin este índice.
CREATE INDEX ticket_search_idx ON ticket USING gin (search_words(title || ' ' || description || ' ' || category || ' ' || asset || ' ' || evidence || ' ' || requester || ' ' || official_ticket || ' ' || next_action));
