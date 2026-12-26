package com.cyberdesk.study;

import java.time.*;
import java.util.*;
import com.cyberdesk.api.ApiException;
import com.cyberdesk.study.StudyExport.*;
import com.cyberdesk.tickets.TicketModels.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class StudyExportTest {
    static final Shifts SHIFTS = new Shifts(LocalTime.of(7, 0), LocalTime.of(15, 0), LocalTime.of(23, 0));
    static final Instant LATER = lima("2027-03-01T00:00:00");
    static Instant lima(String at) { return LocalDateTime.parse(at).atZone(StudyExport.ZONE).toInstant(); }
    static Event event(String at, String action, String detail) { return new Event("e", lima(at), "u", "Persona", action, detail); }
    static Ticket ticket(String received, String registered, String firstAction, Event... events) {
        return new Ticket("CYB-1", "Asunto privado", "Descripción privada", "Solicitud", "Phishing", "Media", "Nueva", "", "Persona", "", "", "", lima(registered), lima(registered), lima(registered), null,
                "Correo", lima(received), "MDA-1", "", firstAction == null ? null : lima(firstAction), 1, List.of(events));
    }
    static Row row(Ticket ticket) { return StudyExport.row("E-ABC234", ticket, SHIFTS, 168, LATER); }

    @Test void assignsTheShiftAndItsEndIncludingTheOneThatCrossesMidnight() {
        for (var c : List.of(List.of("2027-01-10T07:00:00", "Mañana", "2027-01-10T15:00:00"), List.of("2027-01-10T14:59:59", "Mañana", "2027-01-10T15:00:00"), List.of("2027-01-10T15:00:00", "Tarde", "2027-01-10T23:00:00"),
                List.of("2027-01-10T23:30:00", "Madrugada", "2027-01-11T07:00:00"), List.of("2027-01-10T05:40:00", "Madrugada", "2027-01-10T07:00:00"))) {
            assertEquals(c.get(1), SHIFTS.name(lima(c.get(0))), c.get(0)); assertEquals(lima(c.get(2)), SHIFTS.end(lima(c.get(0))), c.get(0));
        }
        var midnight = new Shifts(LocalTime.of(8, 0), LocalTime.of(16, 0), LocalTime.MIDNIGHT);
        assertEquals("Madrugada", midnight.name(lima("2027-01-10T00:00:00"))); assertEquals(lima("2027-01-11T00:00:00"), midnight.end(lima("2027-01-10T20:15:00")));
        assertThrows(ApiException.class, () -> new Shifts(LocalTime.of(7, 0), LocalTime.of(23, 0), LocalTime.of(15, 0)));
        assertThrows(ApiException.class, () -> new Shifts(LocalTime.of(7, 0), LocalTime.of(7, 0), LocalTime.of(15, 0)));
    }
    /** El ejemplo ficticio del plan de la tesis: correo a las 05:40, relevo a las 07:00 y primer registro a las 08:15. */
    @Test void reproducesTheWorkedExampleOfTheThesis() {
        Row r = row(ticket("2027-01-10T05:40:00", "2027-01-10T08:15:00", null));
        assertEquals("No", r.registeredAtHandover()); assertEquals(155, Duration.between(r.receivedAt(), r.registeredAt()).toMinutes());
        assertEquals(new Cut("Sí", "No", "No"), r.handover()); assertEquals("Abierta", r.status()); assertEquals(lima("2027-01-17T05:40:00"), r.observedUntil());
    }
    @Test void rebuildsEachCutFromTheHistoryAndNotFromTheCurrentState() {
        Row r = row(ticket("2027-01-10T08:00:00", "2027-01-10T08:05:00", "2027-01-10T08:20:00",
                event("2027-01-10T08:05:00", "Siguiente acción definida", "Llamar al área → Sin prisa"), event("2027-01-10T09:00:00", "Responsable actualizado", "Sin asignar → Ana"),
                event("2027-01-10T15:00:01", "Responsable actualizado", "Ana → Sin asignar"), event("2027-01-11T10:00:00", "Siguiente acción actualizada", "Llamar → Sin definir"),
                event("2027-01-12T09:00:00", "Estado actualizado", "Nueva → En análisis"), event("2027-01-13T09:00:00", "Estado actualizado", "En análisis → Resuelta"), event("2027-01-13T09:00:00", "Nota de seguimiento", "Listo → Sin asignar")));
        assertEquals("Sí", r.registeredAtHandover()); assertEquals(new Cut("Sí", "Sí", "Sí"), r.handover()); assertEquals(new Cut("Sí", "No", "Sí"), r.day()); assertEquals(new Cut("Sí", "No", "No"), r.threeDays());
        assertEquals("Resuelta", r.status()); assertEquals(lima("2027-01-13T09:00:00"), r.resolvedAt()); assertEquals(r.resolvedAt(), r.observedUntil());
        assertEquals(lima("2027-01-10T09:00:00"), r.assignedAt()); assertEquals(lima("2027-01-10T08:20:00"), r.firstActionAt());
    }
    @Test void aReopenedCaseCountsAsPendingAgainAndClosingKeepsTheResolutionTime() {
        Ticket t = ticket("2027-01-10T08:00:00", "2027-01-10T08:05:00", null, event("2027-01-10T10:00:00", "Estado actualizado", "En análisis → Resuelta"), event("2027-01-11T07:00:00", "Estado actualizado", "Resuelta → En análisis"),
                event("2027-01-12T10:00:00", "Estado actualizado", "En análisis → Resuelta"), event("2027-01-12T11:00:00", "Estado actualizado", "Resuelta → Cerrada"));
        Row r = row(t); assertEquals(new Cut("No", "", ""), r.handover()); assertEquals("Sí", r.day().pending()); assertEquals("No", r.threeDays().pending()); assertEquals(lima("2027-01-12T10:00:00"), r.resolvedAt());
        Row open = StudyExport.row("E-ABC234", t, SHIFTS, 72, lima("2027-01-12T09:00:00")); // todavía dentro del seguimiento y reabierto
        assertEquals("", open.status()); assertNull(open.observedUntil()); assertNull(open.resolvedAt()); assertEquals(new Cut("", "", ""), open.threeDays());
    }
    @Test void aResolutionAfterTheHorizonLeavesTheCaseOpenAndFutureCutsStayEmpty() {
        Ticket late = ticket("2027-01-10T08:00:00", "2027-01-10T08:05:00", null, event("2027-01-20T10:00:00", "Estado actualizado", "En análisis → Resuelta"));
        assertEquals("Abierta", row(late).status()); assertNull(row(late).resolvedAt());
        Row fresh = StudyExport.row("E-ABC234", ticket("2027-01-10T08:00:00", "2027-01-10T08:05:00", null), SHIFTS, 168, lima("2027-01-10T09:00:00"));
        assertEquals("", fresh.registeredAtHandover()); assertEquals(new Cut("", "", ""), fresh.handover()); assertEquals("", fresh.status());
    }
    @Test void aRowNeverCarriesTextsPeopleOrTicketNumbers() {
        String row = row(ticket("2027-01-10T08:00:00", "2027-01-10T08:05:00", null, event("2027-01-10T09:00:00", "Responsable asignado", "Ana"))).toString();
        for (String secret : List.of("Asunto", "Descripción", "Persona", "Ana", "CYB-", "MDA-")) assertFalse(row.contains(secret), secret);
    }
}
