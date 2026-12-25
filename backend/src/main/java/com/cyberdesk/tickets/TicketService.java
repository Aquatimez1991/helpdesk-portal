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
            r.getString("asset"), r.getString("evidence"), time(r, "created_at"), time(r, "updated_at"), time(r, "due_at"), time(r, "resolved_at"), r.getLong("version"), List.of());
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
            where.append(" AND (('CYB-' || number::text) ILIKE ? OR title ILIKE ? OR description ILIKE ? OR requester ILIKE ? OR asset ILIKE ? OR category ILIKE ? OR evidence ILIKE ?)");
            for (int i=0; i<7; i++) params.add(search);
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
    private String ownerName(String id) { return id.isEmpty() ? "Sin asignar" : users.byId(UUID.fromString(id)).map(UserAccount::name).orElse("Usuario no disponible"); }
    private void event(long number, UserAccount actor, String action, String detail) {
        db.update("INSERT INTO ticket_event(id, ticket_number, actor_id, actor, action, detail) VALUES (?, ?, ?, ?, ?, ?)", UUID.randomUUID(), number, actor.id(), actor.name(), action, detail);
    }
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','ANALYST')")
    public Ticket create(Draft input, UserAccount actor) {
        checkPriority(input.priority());
        if (!List.of("Incidente", "Solicitud").contains(input.kind()) || !CATEGORIES.contains(input.category())) throw ApiException.invalid("Selecciona un tipo y categoría válidos.");
        if (input.title().trim().length() < 6 || input.description().trim().length() < 12 || input.requester().trim().length() < 2) throw ApiException.invalid("Completa el asunto, descripción y solicitante sin espacios vacíos.");
        UUID assignee = owner(input.assigneeId()); Instant at = Instant.now();
        Long n = db.queryForObject("""
                INSERT INTO ticket(title, description, kind, category, priority, status, assignee_id, requester, requester_email,
                                   asset, evidence, created_at, updated_at, due_at)
                VALUES (?, ?, ?, ?, ?, 'Nueva', ?, ?, ?, ?, ?, ?, ?, ?) RETURNING number
                """, Long.class, input.title().trim(), input.description().trim(), input.kind(), input.category(), input.priority(),
                assignee, input.requester().trim(), input.requesterEmail().trim(), input.asset().trim(), input.evidence().trim(),
                java.sql.Timestamp.from(at), java.sql.Timestamp.from(at), java.sql.Timestamp.from(at.plus(HOURS.get(input.priority()), ChronoUnit.HOURS)));
        event(n, actor, "Ticket registrado", input.kind() + " registrado con prioridad " + input.priority().toLowerCase(Locale.ROOT) + ". Solicitante: " + input.requester().trim() + ".");
        if (assignee != null) event(n, actor, "Responsable asignado", ownerName(input.assigneeId()));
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
        if (!current.status().equals(change.status()) && List.of("Resuelta", "Cerrada").contains(change.status()) && note.length() < 12)
            throw ApiException.invalid("Documenta la resolución o el cierre con al menos 12 caracteres.");
        if (!change.assigneeId().equals(current.assigneeId())) owner(change.assigneeId());
        long n = number(id); int changes = 0;
        if (!current.status().equals(change.status())) { event(n, actor, "Estado actualizado", current.status() + " → " + change.status()); changes++; }
        if (!current.priority().equals(change.priority())) { event(n, actor, "Prioridad actualizada", current.priority() + " → " + change.priority() + ". El objetivo se recalcula desde el registro original."); changes++; }
        if (!current.assigneeId().equals(change.assigneeId())) { event(n, actor, "Responsable actualizado", ownerName(current.assigneeId()) + " → " + ownerName(change.assigneeId())); changes++; }
        if (!note.isEmpty()) { event(n, actor, "Nota de seguimiento", note); changes++; }
        if (changes == 0) throw ApiException.invalid("Modifica un campo o agrega una nota para guardar.");
        Instant at = Instant.now();
        Instant resolved = List.of("Resuelta", "Cerrada").contains(change.status()) ? (current.resolvedAt() == null ? at : current.resolvedAt()) : null;
        db.update("UPDATE ticket SET status = ?, priority = ?, assignee_id = ?, updated_at = ?, due_at = ?, resolved_at = ?, version = version + 1 WHERE number = ?",
                change.status(), change.priority(), change.assigneeId().isEmpty() ? null : UUID.fromString(change.assigneeId()),
                java.sql.Timestamp.from(at), java.sql.Timestamp.from(current.createdAt().plus(HOURS.get(change.priority()), ChronoUnit.HOURS)),
                resolved == null ? null : java.sql.Timestamp.from(resolved), n);
        db.update("INSERT INTO audit_event(actor_id, action, target) VALUES (?, 'Seguimiento actualizado', ?)", actor.id(), id);
        events.publishEvent(new TicketChanged(id));
        return get(id);
    }
}
