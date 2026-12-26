package com.cyberdesk.study;

import java.time.*;
import java.time.temporal.ChronoUnit;
import com.cyberdesk.api.ApiException;
import com.cyberdesk.tickets.TicketModels.*;
import static com.cyberdesk.tickets.TicketService.*;

/**
 * Convierte un ticket y su historial en una fila de la ficha de medición. No incluye textos, personas,
 * números de ticket ni activos: solo código, canal, turno, categoría, horas y respuestas Sí o No.
 */
final class StudyExport {
    static final ZoneId ZONE = ZoneId.of("America/Lima");
    private StudyExport() {}
    /** Situación en un corte. Vacía si el corte todavía no llega. */
    record Cut(String pending, String owner, String nextAction) {}
    record Row(String code, String channel, String shift, String category, Instant receivedAt, Instant handoverAt, String registeredAtHandover,
               Instant registeredAt, Cut handover, Instant observedUntil, String status, Instant assignedAt, Instant firstActionAt, Instant resolvedAt,
               Cut day, Cut threeDays) {}

    /** Hora de inicio de cada turno, que es también la del relevo anterior. */
    record Shifts(LocalTime morning, LocalTime afternoon, LocalTime night) {
        Shifts {
            if (after(morning, afternoon) == 0 || after(morning, night) <= after(morning, afternoon)) throw ApiException.invalid("Los turnos deben empezar en este orden: mañana, tarde y madrugada.");
        }
        private static int after(LocalTime start, LocalTime time) { return Math.floorMod(time.toSecondOfDay() / 60 - start.toSecondOfDay() / 60, 1440); }
        String name(Instant at) { int offset = after(morning, at.atZone(ZONE).toLocalTime()); return offset < after(morning, afternoon) ? "Mañana" : offset < after(morning, night) ? "Tarde" : "Madrugada"; }
        /** Fin del turno en que llegó. Una solicitud recibida justo en el relevo pertenece al turno que empieza. */
        Instant end(Instant at) {
            int offset = after(morning, at.atZone(ZONE).toLocalTime()), afternoonStart = after(morning, afternoon), nightStart = after(morning, night);
            return at.truncatedTo(ChronoUnit.MINUTES).plus((offset < afternoonStart ? afternoonStart : offset < nightStart ? nightStart : 1440) - offset, ChronoUnit.MINUTES);
        }
    }

    static Row row(String code, Ticket t, Shifts shifts, int horizonHours, Instant now) {
        Instant received = seconds(t.receivedAt()), registered = seconds(t.createdAt()), handover = shifts.end(received), limit = received.plus(horizonHours, ChronoUnit.HOURS);
        boolean complete = !limit.isAfter(now);
        Instant resolved = resolved(t, complete ? limit : now), until = resolved != null ? resolved : complete ? limit : null;
        return new Row(code, t.channel(), shifts.name(received), t.category(), received, handover, handover.isAfter(now) ? "" : yes(!registered.isAfter(handover)),
                registered, cut(t, handover, now), until, resolved != null ? "Resuelta" : complete ? "Abierta" : "", assigned(t), seconds(t.firstActionAt()), resolved,
                cut(t, received.plus(24, ChronoUnit.HOURS), now), cut(t, received.plus(72, ChronoUnit.HOURS), now));
    }
    private static Cut cut(Ticket t, Instant at, Instant now) {
        if (at.isAfter(now)) return new Cut("", "", "");
        if (resolved(t, at) != null) return new Cut("No", "", "");
        // Si aún no estaba registrada, la solicitud seguía pendiente y no tenía nada documentado.
        return new Cut("Sí", yes(defined(t, at, OWNER_SET, OWNER_CHANGED, NO_OWNER)), yes(defined(t, at, NEXT_SET, NEXT_CHANGED, NONE)));
    }
    /** Hora de la solución vigente en ese momento, o null si no estaba resuelta o se había reabierto. */
    private static Instant resolved(Ticket t, Instant at) {
        Instant result = null;
        for (Event e : t.events()) {
            if (!e.action().equals(STATUS_CHANGED) || seconds(e.at()).isAfter(at)) continue;
            boolean done = FINAL.contains(e.detail().substring(e.detail().lastIndexOf(ARROW) + ARROW.length()));
            result = !done ? null : result == null ? seconds(e.at()) : result;
        }
        return result;
    }
    private static boolean defined(Ticket t, Instant at, String set, String changed, String none) {
        boolean value = false;
        for (Event e : t.events()) {
            if (seconds(e.at()).isAfter(at)) continue;
            if (e.action().equals(set)) value = true; else if (e.action().equals(changed)) value = !e.detail().endsWith(ARROW + none);
        }
        return value;
    }
    private static Instant assigned(Ticket t) {
        return t.events().stream().filter(e -> e.action().equals(OWNER_SET) || e.action().equals(OWNER_CHANGED) && !e.detail().endsWith(ARROW + NO_OWNER)).findFirst().map(e -> seconds(e.at())).orElse(null);
    }
    /** La ficha trabaja con segundos; comparar con más precisión daría cortes que no coinciden con las horas visibles. */
    private static Instant seconds(Instant at) { return at == null ? null : at.truncatedTo(ChronoUnit.SECONDS); }
    private static String yes(boolean value) { return value ? "Sí" : "No"; }
}
