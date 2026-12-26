package com.cyberdesk.tickets;

import com.cyberdesk.users.UserView;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class TicketQuestionTest {
    static final UUID ME = UUID.randomUUID(), ROSA = UUID.randomUUID();
    static final List<UserView> USERS = List.of(new UserView(ROSA.toString(), "Rosa Quispe", "", "ANALYST", true, false, "RQ", ""), new UserView(UUID.randomUUID().toString(), "Diego Salas", "", "ANALYST", true, false, "DS", ""), new UserView(ME.toString(), "Ana Salas", "", "ADMIN", true, false, "AS", ""));
    /** Viernes 25 de diciembre de 2026, 23:30 en Lima: en UTC ya es sábado 26. */
    static final Instant NOW = Instant.parse("2026-12-26T04:30:00Z");
    static TicketQuestion read(String question, String... skip) { return new TicketQuestion(question, List.of(skip), USERS, ME, NOW); }
    static String filters(String question, String... skip) { return read(question, skip).filters.stream().map(TicketQuestion.Filter::label).collect(Collectors.joining(" | ")); }
    static void check(String question, String filters, String... words) {
        assertEquals(filters, filters(question), question); if (words.length > 0) assertEquals(List.of(words), read(question).words, question);
    }
    @Test void readsWhoWhenAndInWhatState() {
        check("Incidentes críticos que siguen abiertos", "Incidentes | Prioridad Crítica | Sin terminar");
        check("casos de prioridad alta o crítica, sin responsable", "Prioridad Alta o Crítica | Sin responsable");
        check("mis casos vencidos", "Objetivo vencido | Míos"); check("lo que tengo pendiente", "Sin terminar | Míos"); check("los que estoy analizando", "Estado: En análisis | Míos");
        check("casos de Rosa que todavía no se cierran", "Sin terminar | Rosa Quispe"); check("vulnerabilidades asignadas a Diego Salas", "Vulnerabilidades | Diego Salas");
        check("tickets nuevos o en espera", "Estado: Nueva o En espera"); check("casos cerrados de malware", "Malware | Estado: Cerrada"); check("pendientes sin siguiente acción", "Sin terminar | Sin siguiente acción");
        check("casos de protección de datos ya terminados", "Protección de datos | Finalizados"); check("solicitudes de la mesa de ayuda", "Solicitudes | Canal: Mesa de Ayuda"); check("casos por vencer", "Por vencer en 4 h");
    }
    @Test void countsDaysInLima() {
        check("solicitudes que llegaron ayer", "Solicitudes | Recibidos el 24/12/2026"); check("lo que entró hoy por teléfono", "Canal: Teléfono | Recibidos el 25/12/2026");
        check("¿qué resolvimos la semana pasada?", "Finalizados del 14/12/2026 al 20/12/2026"); check("casos de esta semana", "Recibidos del 21/12/2026 al 25/12/2026"); check("incidentes de los últimos 7 días", "Incidentes | Recibidos del 19/12/2026 al 25/12/2026");
        check("casos del mes pasado", "Recibidos del 01/11/2026 al 30/11/2026"); check("casos de marzo", "Recibidos del 01/03/2026 al 31/03/2026"); check("casos del 3 de diciembre de 2025", "Recibidos el 03/12/2025"); check("casos del 15/11/2026", "Recibidos el 15/11/2026");
        assertEquals(List.of(java.sql.Timestamp.from(Instant.parse("2026-12-25T05:00:00Z")), java.sql.Timestamp.from(Instant.parse("2026-12-26T05:00:00Z"))), read("casos de hoy").filters.getFirst().args());
        assertEquals("", filters("casos del 31/02/2026"));
    }
    /** Las mismas palabras, cuando cuentan el problema y no el estado del caso. */
    @Test void leavesTheDescriptionOfTheProblemAlone() {
        for (String question : List.of("certificado vencido que no deja entrar", "puertos abiertos a internet", "cuenta activa de un extrabajador", "equipos nuevos sin antivirus", "página que necesitan para hoy", "plan de respuesta ante incidentes",
                "fallo crítico con ataque público", "simulacro de phishing", "contrato que se firmará el próximo mes", "estafa por correo", "clientes que pagaron solicitudes falsas", "el phishing que reportó Rosa Quispe", "se cayó el firewall y nadie tenía internet")) assertEquals("", filters(question), question);
        check("el incidente del certificado vencido", "", "el", "del", "certificado", "vencido"); check("solicitudes de vpn pendientes", "Solicitudes | Sin terminar", "de", "vpn");
        assertTrue(read("el phishing que reportó Rosa Quispe").words.containsAll(List.of("rosa", "quispe")));
    }
    @Test void separatesExactDataAndKeepsAccents() {
        var question = read("¿Dónde está CYB-12 o cyb 7, con 10.1.2.3, mesa@prueba.example y CVE-2026-1234? Ticket INC-2026-004 de contraseña");
        assertEquals(List.of(12L, 7L), question.ids); assertEquals(List.of("10.1.2.3", "mesa@prueba.example", "cve-2026-1234"), question.exact); assertTrue(question.codes.contains("inc-2026-004")); assertTrue(question.words.contains("contraseña"));
    }
    @Test void longOrOddQuestionsAreReadAtOnce() {
        assertTimeout(java.time.Duration.ofSeconds(2), () -> { for (String part : List.of("los que ", "casos que ya ", "de la ", "últimos ", "no se han ", "prioridad alta, ", "a", "1.", "casos de casos ", "😀 ñ\n")) read(part.repeat(300 / part.length())); });
        assertEquals(List.of(), read("¿¡?! \u0000").words); assertEquals(List.of("niño"), read("nin\u0303o").words);
    }
    @Test void aRemovedFilterIsNotAppliedNorSearchedAsWords() {
        assertEquals("Sin responsable", filters("casos de ayer sin responsable", "period")); assertFalse(read("casos de ayer sin responsable", "period").words.contains("ayer"));
    }
}
