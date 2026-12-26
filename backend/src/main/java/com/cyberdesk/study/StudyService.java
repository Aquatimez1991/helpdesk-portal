package com.cyberdesk.study;

import java.security.SecureRandom;
import java.time.*;
import java.util.*;
import com.cyberdesk.api.ApiException;
import com.cyberdesk.study.StudyExport.*;
import com.cyberdesk.tickets.TicketModels.Ticket;
import com.cyberdesk.tickets.TicketService;
import com.cyberdesk.users.UserAccount;
import jakarta.validation.constraints.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Exportación con códigos para la investigación. Las equivalencias se entregan aparte y no salen de la entidad. */
@Service
public class StudyService {
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin 0, 1, I ni O, que se confunden al leer
    private final JdbcTemplate db;
    private final TicketService tickets;
    private final SecureRandom random = new SecureRandom();
    public StudyService(JdbcTemplate db, TicketService tickets) { this.db = db; this.tickets = tickets; }
    public record Period(@NotNull LocalDate from, @NotNull LocalDate to) {}
    public record Request(@NotNull LocalDate from, @NotNull LocalDate to, @NotNull LocalTime morning, @NotNull LocalTime afternoon,
                          @NotNull LocalTime night, @NotNull @Min(72) @Max(2160) Integer horizonHours) {}
    public record Equivalence(String code, String id, String officialTicket) {}
    public record Export(List<Row> rows, long unfinished, long withoutReception, Instant generatedAt) {}

    @Transactional
    @PreAuthorize("hasRole('ADMIN')")
    public Export export(Request r, UserAccount actor) {
        Shifts shifts = new Shifts(r.morning(), r.afternoon(), r.night()); Instant now = Instant.now();
        List<Ticket> found = received(r.from(), r.to()); Map<String, String> codes = codes(found);
        List<Row> rows = found.stream().map(t -> StudyExport.row(codes.get(t.id()), t, shifts, r.horizonHours(), now)).toList();
        Long without = db.queryForObject("SELECT count(*) FROM ticket WHERE received_at IS NULL AND created_at >= ? AND created_at < ?", Long.class, start(r.from()), start(r.to().plusDays(1)));
        audit(actor, "Base con códigos exportada", r.from(), r.to(), rows.size());
        return new Export(rows, found.stream().filter(t -> t.receivedAt().plus(Duration.ofHours(r.horizonHours())).isAfter(now)).count(), without, now);
    }
    @Transactional
    @PreAuthorize("hasRole('ADMIN')")
    public List<Equivalence> equivalences(Period p, UserAccount actor) {
        List<Ticket> found = received(p.from(), p.to()); Map<String, String> codes = codes(found);
        audit(actor, "Equivalencias de códigos exportadas", p.from(), p.to(), found.size());
        return found.stream().map(t -> new Equivalence(codes.get(t.id()), t.id(), t.officialTicket())).toList();
    }
    private List<Ticket> received(LocalDate from, LocalDate to) {
        if (to.isBefore(from) || to.isAfter(from.plusDays(366))) throw ApiException.invalid("El periodo debe terminar después de empezar y durar como máximo un año.");
        return tickets.receivedBetween(start(from).toInstant(), start(to.plusDays(1)).toInstant());
    }
    private static java.sql.Timestamp start(LocalDate day) { return java.sql.Timestamp.from(day.atStartOfDay(StudyExport.ZONE).toInstant()); }
    /** Un ticket conserva su código en todas las exportaciones, para no contar dos veces la misma solicitud. */
    private Map<String, String> codes(List<Ticket> found) {
        for (int attempt = 0; attempt < 5; attempt++) {
            Map<String, String> known = new HashMap<>();
            db.query("SELECT ticket_number, code FROM ticket_study_code", (org.springframework.jdbc.core.RowCallbackHandler) r -> known.put("CYB-" + r.getLong(1), r.getString(2)));
            List<Object[]> missing = found.stream().filter(t -> !known.containsKey(t.id())).map(t -> new Object[]{Long.parseLong(t.id().substring(4)), code()}).toList();
            if (missing.isEmpty()) return known;
            db.batchUpdate("INSERT INTO ticket_study_code(ticket_number, code) VALUES (?, ?) ON CONFLICT DO NOTHING", missing);
        }
        throw new IllegalStateException("No se pudieron asignar los códigos de estudio");
    }
    private String code() {
        StringBuilder value = new StringBuilder("E-");
        for (int i = 0; i < 6; i++) value.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        return value.toString();
    }
    private void audit(UserAccount actor, String action, LocalDate from, LocalDate to, int size) {
        db.update("INSERT INTO audit_event(actor_id, action, target) VALUES (?, ?, ?)", actor.id(), action, from + " a " + to + " (" + size + " solicitudes)");
    }
}
