package com.cyberdesk.tickets;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import com.cyberdesk.api.ApiException;
import com.cyberdesk.users.*;
import static com.cyberdesk.tickets.TicketModels.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TicketService {
    public static final List<String> STATUSES = List.of("Nueva", "En análisis", "En espera", "Resuelta", "Cerrada");
    public static final List<String> CATEGORIES = List.of("Phishing", "Identidad y accesos", "Malware", "Vulnerabilidades", "Protección de datos", "Redes y perímetro", "Consultoría de seguridad");
    public static final List<String> CHANNELS = List.of("Mesa de Ayuda", "Correo", "Teléfono", "Otro autorizado");
    public static final List<String> FINAL = List.of("Resuelta", "Cerrada");
    /** Nombres de eventos y valores vacíos que también lee la exportación con códigos para reconstruir el pasado. */
    public static final String STATUS_CHANGED = "Estado actualizado", OWNER_SET = "Responsable asignado", OWNER_CHANGED = "Responsable actualizado",
            NEXT_SET = "Siguiente acción definida", NEXT_CHANGED = "Siguiente acción actualizada", NO_OWNER = "Sin asignar", NONE = "Sin definir", ARROW = " → ";
    private static final java.time.format.DateTimeFormatter LIMA = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(java.time.ZoneId.of("America/Lima"));
    public static final Map<String, Integer> HOURS = Map.of("Crítica",4,"Alta",12,"Media",24,"Baja",72);
    private static final Map<String, List<String>> NEXT = Map.of("Nueva", List.of("En análisis"),
            "En análisis", List.of("En espera", "Resuelta"), "En espera", List.of("En análisis", "Resuelta"),
            "Resuelta", List.of("En análisis", "Cerrada"), "Cerrada", List.of("En análisis"));
    private final JdbcTemplate db;
    private final UserRepository users;
    private final ApplicationEventPublisher events;
    public TicketService(JdbcTemplate db, UserRepository users, ApplicationEventPublisher events) { this.db = db; this.users = users; this.events = events; }
    private static Instant time(ResultSet r, String column) throws SQLException { var t = r.getTimestamp(column); return t == null ? null : t.toInstant(); }
    private static final RowMapper<Ticket> MAPPER = (r, n) -> new Ticket("CYB-" + r.getLong("number"), r.getString("title"), r.getString("description"),
            r.getString("kind"), r.getString("category"), r.getString("priority"), r.getString("status"),
            r.getString("assignee_id") == null ? "" : r.getString("assignee_id"), r.getString("requester"), r.getString("requester_email"),
            r.getString("asset"), r.getString("evidence"), time(r, "created_at"), time(r, "updated_at"), time(r, "due_at"), time(r, "resolved_at"),
            Objects.toString(r.getString("channel"), ""), time(r, "received_at"), r.getString("official_ticket"), r.getString("next_action"), time(r, "first_action_at"), r.getLong("version"), List.of());
    private static final RowMapper<Event> EVENT_MAPPER = (r, n) -> new Event(r.getString("id"), time(r, "at"), r.getString("actor_id"), r.getString("actor"), r.getString("action"), r.getString("detail"));
    static long number(String id) {
        try { if (!id.matches("CYB-[1-9][0-9]{0,17}")) throw new NumberFormatException(); return Long.parseLong(id.substring(4)); }
        catch (NumberFormatException e) { throw new ApiException(404, "NOT_FOUND", "El ticket no está disponible."); }
    }
    private Ticket load(String id, boolean lock) {
        return db.query("SELECT * FROM ticket WHERE number = ?" + (lock ? " FOR UPDATE" : ""), MAPPER, number(id)).stream().findFirst()
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "El ticket no está disponible."));
    }
    private List<Ticket> history(List<Ticket> tickets) {
        if (tickets.isEmpty()) return tickets;
        Map<Long, List<Event>> grouped = new HashMap<>();
        List<Long> ids = tickets.stream().map(t -> number(t.id())).toList();
        String placeholders = String.join(",", Collections.nCopies(ids.size(), "?"));
        db.query("SELECT * FROM ticket_event WHERE ticket_number IN (" + placeholders + ") ORDER BY sequence", (org.springframework.jdbc.core.RowCallbackHandler) r -> {
            grouped.computeIfAbsent(r.getLong("ticket_number"), k -> new ArrayList<>()).add(EVENT_MAPPER.mapRow(r, 0));
        }, ids.toArray());
        return tickets.stream().map(t -> t.withEvents(grouped.getOrDefault(number(t.id()), List.of()))).toList();
    }
    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Map<String, Object> workspace() {
        return Map.of("tickets", history(db.query("SELECT * FROM ticket ORDER BY updated_at DESC, number DESC", MAPPER)),
                "users", users.all(), "serverTime", Instant.now());
    }
    /** Tickets recibidos en el periodo, con su historial. Los que no tienen hora de recepción quedan fuera. */
    @Transactional(readOnly=true)
    public List<Ticket> receivedBetween(Instant from, Instant until) {
        return history(db.query("SELECT * FROM ticket WHERE received_at >= ? AND received_at < ? ORDER BY received_at, number", MAPPER, java.sql.Timestamp.from(from), java.sql.Timestamp.from(until)));
    }
    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Ticket get(String id) { return history(List.of(load(id, false))).getFirst(); }
    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Map<String, Object> list(String q, String kind, String priority, String status, String scope, boolean mine,
                                     String sort, int page, int limit, UUID actor) {
        if (page < 1 || page > 1_000_000 || limit < 1 || limit > 100 || q.length() > 200) throw ApiException.invalid("Paginación o búsqueda inválida (1 a 100 registros por página).");
        List<Object> params = new ArrayList<>(); StringBuilder where = new StringBuilder(" WHERE true");
        if (!kind.isEmpty()) { if (!List.of("Incidente", "Solicitud").contains(kind)) throw ApiException.invalid("Tipo inválido."); where.append(" AND kind = ?"); params.add(kind); }
        if (!priority.isEmpty()) { checkPriority(priority); where.append(" AND priority = ?"); params.add(priority); }
        if (!status.isEmpty()) { if (!STATUSES.contains(status)) throw ApiException.invalid("Estado inválido."); where.append(" AND status = ?"); params.add(status); }
        if (mine) { where.append(" AND assignee_id = ?"); params.add(actor); }
        switch (scope) {
            case "" -> { }
            case "active" -> where.append(" AND resolved_at IS NULL");
            case "resolved" -> where.append(" AND resolved_at IS NOT NULL");
            case "overdue" -> where.append(" AND resolved_at IS NULL AND due_at <= now()");
            case "soon" -> where.append(" AND resolved_at IS NULL AND due_at > now() AND due_at <= now() + interval '4 hours'");
            default -> throw ApiException.invalid("Filtro de atención inválido.");
        }
        if (!q.isBlank()) {
            String search = "%" + q.trim().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            where.append(" AND (('CYB-' || number::text) ILIKE ? OR title ILIKE ? OR description ILIKE ? OR requester ILIKE ? OR asset ILIKE ? OR category ILIKE ? OR evidence ILIKE ? OR official_ticket ILIKE ? OR next_action ILIKE ?)");
            for (int i=0; i<9; i++) params.add(search);
        }
        String order = switch (sort) {
            case "", "recent" -> "updated_at DESC, number DESC";
            case "priority" -> "CASE priority WHEN 'Crítica' THEN 0 WHEN 'Alta' THEN 1 WHEN 'Media' THEN 2 ELSE 3 END, created_at DESC, number DESC";
            case "due" -> "due_at, number DESC";
            default -> throw ApiException.invalid("Orden inválido.");
        };
        Long total = db.queryForObject("SELECT count(*) FROM ticket" + where, Long.class, params.toArray());
        params.add(limit); params.add((long) (page - 1) * limit);
        return Map.of("tickets", history(db.query("SELECT * FROM ticket" + where + " ORDER BY " + order + " LIMIT ? OFFSET ?", MAPPER, params.toArray())), "total", total, "page", page, "limit", limit);
    }
    private void checkPriority(String value) { if (!HOURS.containsKey(value)) throw ApiException.invalid("Selecciona una prioridad válida."); }
    private UUID owner(String id) {
        if (!users.assignable(id)) throw ApiException.invalid("El responsable debe ser un administrador o analista activo.");
        return id.isEmpty() ? null : UUID.fromString(id);
    }
    private String ownerName(String id) { return id.isEmpty() ? NO_OWNER : users.byId(UUID.fromString(id)).map(UserAccount::name).orElse("Usuario no disponible"); }
    private void event(long number, UserAccount actor, String action, String detail) {
        db.update("INSERT INTO ticket_event(id, ticket_number, actor_id, actor, action, detail) VALUES (?, ?, ?, ?, ?, ?)", UUID.randomUUID(), number, actor.id(), actor.name(), action, detail);
    }
    /** El mismo ticket oficial en dos casos significaría que una solicitud se registró dos veces. */
    private String official(String value, long except) {
        String clean = value.trim();
        if (!clean.isEmpty()) db.queryForList("SELECT number FROM ticket WHERE lower(official_ticket) = lower(?) AND number <> ?", Long.class, clean, except).stream().findFirst()
                .ifPresent(n -> { throw new ApiException(409, "OFFICIAL_TICKET_LINKED", "El ticket oficial " + clean + " ya está vinculado a CYB-" + n + "."); });
        return clean;
    }
    /** El reloj del navegador puede ir algo adelantado; más de dos minutos en el futuro ya es un error de fecha. */
    private static Instant received(Instant value, Instant now) {
        if (value.isAfter(now.plusSeconds(120)) || value.isBefore(now.minus(365, ChronoUnit.DAYS))) throw ApiException.invalid("La recepción debe estar entre hace un año y este momento.");
        return value.isAfter(now) ? now : value;
    }
    private static String orNone(String value) { return value.isEmpty() ? NONE : value; }
    /** Escribir «Sin definir» equivale a dejarla vacía: no debe contar como una siguiente acción. */
    private static String next(String value) { String clean = value.trim(); return clean.equalsIgnoreCase(NONE) ? "" : clean; }
    private static Instant firstAction(String value, Ticket ticket, Instant now) {
        if (value.isBlank()) return null;
        Instant at;
        try { at = Instant.parse(value); } catch (java.time.format.DateTimeParseException e) { throw ApiException.invalid("La hora de la primera atención no es válida."); }
        if (at.equals(ticket.firstActionAt())) return at;
        Instant from = ticket.receivedAt() == null ? ticket.createdAt().minus(365, ChronoUnit.DAYS) : ticket.receivedAt();
        if (at.isBefore(from) && at.isAfter(from.minusSeconds(60))) at = from; // el formulario trabaja con minutos
        if (at.isBefore(from) || at.isAfter(now.plusSeconds(120))) throw ApiException.invalid("La primera atención debe estar entre la recepción y este momento.");
        return at.isAfter(now) ? now : at;
    }
    private void firstActionEvent(long n, UserAccount actor, Ticket ticket, Instant first) {
        Instant old = ticket.firstActionAt();
        if (first == null) event(n, actor, "Primera atención retirada", "Se retira la marca del " + LIMA.format(old) + " (Lima).");
        else if (old != null) event(n, actor, "Primera atención corregida", LIMA.format(old) + ARROW + LIMA.format(first) + " (Lima).");
        else event(n, actor, "Primera atención registrada", LIMA.format(first) + " (Lima)" + (ticket.receivedAt() == null ? "." : ", " + ChronoUnit.MINUTES.between(ticket.receivedAt(), first) + " min después de la recepción."));
    }
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','ANALYST')")
    public Ticket create(Draft input, UserAccount actor) {
        checkPriority(input.priority());
        if (!List.of("Incidente", "Solicitud").contains(input.kind()) || !CATEGORIES.contains(input.category())) throw ApiException.invalid("Selecciona un tipo y categoría válidos.");
        if (input.title().trim().length() < 6 || input.description().trim().length() < 12 || input.requester().trim().length() < 2) throw ApiException.invalid("Completa el asunto, descripción y solicitante sin espacios vacíos.");
        if (!CHANNELS.contains(input.channel())) throw ApiException.invalid("Selecciona por qué canal llegó.");
        if (input.channel().equals("Correo") && input.requesterEmail().isBlank()) throw ApiException.invalid("Indica el correo del solicitante: la solicitud llegó por correo.");
        UUID assignee = owner(input.assigneeId()); Instant at = Instant.now(), received = received(input.receivedAt(), at);
        String official = official(input.officialTicket(), 0), next = next(input.nextAction());
        Long n = db.queryForObject("""
                INSERT INTO ticket(title, description, kind, category, priority, status, assignee_id, requester, requester_email,
                                   asset, evidence, created_at, updated_at, due_at, channel, received_at, official_ticket, next_action)
                VALUES (?, ?, ?, ?, ?, 'Nueva', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING number
                """, Long.class, input.title().trim(), input.description().trim(), input.kind(), input.category(), input.priority(),
                assignee, input.requester().trim(), input.requesterEmail().trim(), input.asset().trim(), input.evidence().trim(),
                java.sql.Timestamp.from(at), java.sql.Timestamp.from(at), java.sql.Timestamp.from(at.plus(HOURS.get(input.priority()), ChronoUnit.HOURS)),
                input.channel(), java.sql.Timestamp.from(received), official, next);
        event(n, actor, "Ticket registrado", "Registrado como " + input.kind().toLowerCase(Locale.ROOT) + " con prioridad " + input.priority().toLowerCase(Locale.ROOT) + ". Solicitante: " + input.requester().trim() + ". Canal: " + input.channel() + ". Recepción: " + LIMA.format(received) + " (Lima).");
        if (assignee != null) event(n, actor, OWNER_SET, ownerName(input.assigneeId()));
        if (!official.isEmpty()) event(n, actor, "Ticket oficial vinculado", official);
        if (!next.isEmpty()) event(n, actor, NEXT_SET, next);
        db.update("INSERT INTO audit_event(actor_id, action, target) VALUES (?, 'Ticket registrado', ?)", actor.id(), "CYB-" + n);
        events.publishEvent(new TicketChanged("CYB-" + n));
        return get("CYB-" + n);
    }
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','ANALYST')")
    public Ticket update(String id, Update change, UserAccount actor) {
        Ticket current = load(id, true);
        if (change.version() != current.version()) throw new ApiException(409, "STALE_TICKET", "Otra persona actualizó este ticket. Actualiza los datos y revisa el cambio antes de guardar.");
        checkPriority(change.priority());
        if (!current.status().equals(change.status()) && !NEXT.get(current.status()).contains(change.status())) throw ApiException.invalid("La transición de estado no es válida.");
        String note = change.note().trim();
        if (!current.status().equals(change.status()) && FINAL.contains(change.status()) && note.length() < 12)
            throw ApiException.invalid("Documenta la resolución o el cierre con al menos 12 caracteres.");
        if (!change.assigneeId().equals(current.assigneeId())) owner(change.assigneeId());
        long n = number(id); int changes = 0; Instant at = Instant.now();
        String official = official(change.officialTicket(), n);
        String next = FINAL.contains(change.status()) ? "" : next(change.nextAction()); // un caso terminado no tiene pendientes
        Instant first = firstAction(change.firstActionAt(), current, at); boolean attention = !Objects.equals(current.firstActionAt(), first);
        if (attention && note.length() < 12) throw ApiException.invalid("Describe en la nota la primera atención, o el motivo de la corrección, con al menos 12 caracteres.");
        if (!current.status().equals(change.status())) { event(n, actor, STATUS_CHANGED, current.status() + ARROW + change.status()); changes++; }
        if (!current.priority().equals(change.priority())) { event(n, actor, "Prioridad actualizada", current.priority() + " → " + change.priority() + ". El objetivo se recalcula desde el registro original."); changes++; }
        if (!current.assigneeId().equals(change.assigneeId())) { event(n, actor, OWNER_CHANGED, ownerName(current.assigneeId()) + ARROW + ownerName(change.assigneeId())); changes++; }
        if (!current.officialTicket().equals(official)) { event(n, actor, "Ticket oficial actualizado", orNone(current.officialTicket()) + " → " + orNone(official)); changes++; }
        if (!current.nextAction().equals(next)) { event(n, actor, NEXT_CHANGED, orNone(current.nextAction()) + ARROW + orNone(next)); changes++; }
        if (attention) { firstActionEvent(n, actor, current, first); changes++; }
        if (!note.isEmpty()) { event(n, actor, "Nota de seguimiento", note); changes++; }
        if (changes == 0) throw ApiException.invalid("Modifica un campo o agrega una nota para guardar.");
        Instant resolved = FINAL.contains(change.status()) ? (current.resolvedAt() == null ? at : current.resolvedAt()) : null;
        db.update("UPDATE ticket SET status = ?, priority = ?, assignee_id = ?, updated_at = ?, due_at = ?, resolved_at = ?, official_ticket = ?, next_action = ?, first_action_at = ?, version = version + 1 WHERE number = ?",
                change.status(), change.priority(), change.assigneeId().isEmpty() ? null : UUID.fromString(change.assigneeId()),
                java.sql.Timestamp.from(at), java.sql.Timestamp.from(current.createdAt().plus(HOURS.get(change.priority()), ChronoUnit.HOURS)),
                resolved == null ? null : java.sql.Timestamp.from(resolved), official, next, first == null ? null : java.sql.Timestamp.from(first), n);
        db.update("INSERT INTO audit_event(actor_id, action, target) VALUES (?, 'Seguimiento actualizado', ?)", actor.id(), id);
        events.publishEvent(new TicketChanged(id));
        return get(id);
    }
}
