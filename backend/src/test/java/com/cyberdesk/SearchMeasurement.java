package com.cyberdesk;

import static org.junit.jupiter.api.Assertions.*;

import com.cyberdesk.ai.TicketAiService;
import com.cyberdesk.tickets.*;
import com.cyberdesk.users.*;
import java.nio.file.*;
import java.sql.Timestamp;
import java.time.*;
import java.time.temporal.*;
import java.util.*;
import java.util.function.Predicate;
import java.util.stream.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

/**
 * Medición con el modelo real, fuera de las pruebas habituales. Un ticket inventado por cada una de las 154 situaciones de ml/ y las preguntas de ml/busquedas.csv.
 * Uso, con Ollama encendido: mvnw test -Dtest=SearchMeasurement -Dbusqueda=Ajuste (o Prueba). Añade -Dbusqueda.ia=false para medir solo la base.
 */
@SpringBootTest(properties = {"cyberdesk.ai.enabled=true", "cyberdesk.ai.automatic=false"})
@ActiveProfiles("test")
@EnabledIfSystemProperty(named = "busqueda", matches = "Ajuste|Prueba")
class SearchMeasurement {
    static final Path ML = Path.of("../ml");
    static final ZoneId LIMA = ZoneId.of("America/Lima");
    static final List<String> CHANNELS = TicketService.CHANNELS, STATUSES = TicketService.STATUSES;
    @Autowired TicketSearch search;
    @Autowired TicketService tickets;
    @Autowired TicketAiService ai;
    @Autowired UserService users;
    @Autowired UserRepository repository;
    @Autowired JdbcTemplate db;
    record Case(String situation, String id, String text) {}
    static List<String[]> csv(String file) throws Exception {
        try (var lines = Files.lines(ML.resolve(file))) {
            return lines.skip(1).map(line -> { var cells = new ArrayList<String>(); var cell = new StringBuilder(); boolean quoted = false;
                for (char c : line.toCharArray()) if (c == '"') quoted = !quoted; else if (c == ',' && !quoted) { cells.add(cell.toString()); cell.setLength(0); } else cell.append(c);
                cells.add(cell.toString()); return cells.toArray(String[]::new); }).toList();
        }
    }
    /** El texto y los datos de cada ticket salen de un sorteo fijo: se repiten en cada medición. */
    List<Case> load(UserView me) throws Exception {
        assertTrue(db.queryForObject("SELECT current_database()", String.class).endsWith("_test")); assertEquals(0, db.queryForObject("SELECT count(*) FROM ticket", Long.class), "La base de pruebas debe estar vacía: reinicia su contenedor");
        var texts = new TreeMap<String, List<String>>(); String current = "";
        try (var files = Files.list(ML.resolve("textos"))) {
            for (Path file : files.sorted().toList()) for (String line : Files.readAllLines(file)) if (line.startsWith("# ")) current = line.substring(2).strip(); else if (!line.isBlank()) texts.computeIfAbsent(current, k -> new ArrayList<>()).add(line.replace("\\n", "\n"));
        }
        var random = new Random(20261225); var owners = Stream.of("Rosa Quispe", "Diego Salas").map(n -> repository.all().stream().filter(u -> u.name().equals(n)).findFirst().orElseGet(() -> users.create(n, UUID.randomUUID() + "@cyberdesk.example", "Frase-sintetica-2026!", "ANALYST", null)).id()).toList();
        var assignees = new ArrayList<>(List.of("", me.id())); assignees.addAll(owners); var out = new ArrayList<Case>(); Instant now = Instant.now();
        for (String[] s : csv("escenarios.csv")) {
            var options = texts.get(s[0]); String text = options.get(random.nextInt(options.size())); int cut = text.indexOf(" | "); String owner = assignees.get(random.nextInt(4)), status = STATUSES.get(random.nextInt(5));
            Instant received = now.minus(random.nextInt(60 * 24 * 60), ChronoUnit.MINUTES); if (random.nextInt(4) == 0) received = now.minus(random.nextInt(3 * 24 * 60), ChronoUnit.MINUTES);
            boolean done = TicketService.FINAL.contains(status); Instant resolved = done ? received.plus(random.nextInt((int) Math.max(1, ChronoUnit.MINUTES.between(received, now))), ChronoUnit.MINUTES) : null;
            long number = db.queryForObject("INSERT INTO ticket(title, description, kind, category, priority, status, assignee_id, requester, requester_email, created_at, updated_at, due_at, resolved_at, channel, received_at, official_ticket, next_action) VALUES (?,?,?,?,?,?,?::uuid,'Persona de prueba','',?,?,?,?,?,?,?,?) RETURNING number", Long.class,
                    text.substring(0, cut), text.substring(cut + 3), s[4], s[2], s[3], status, owner.isEmpty() ? null : owner, Timestamp.from(received), Timestamp.from(resolved == null ? received : resolved), Timestamp.from(received.plus(TicketService.HOURS.get(s[3]), ChronoUnit.HOURS)), resolved == null ? null : Timestamp.from(resolved),
                    CHANNELS.get(random.nextInt(4)), Timestamp.from(received), "", done || random.nextBoolean() ? "" : "Coordinar la revisión");
            out.add(new Case(s[0], "CYB-" + number, text));
        }
        return out;
    }
    /** Lo que se espera de cada lista, calculado sin usar el código de la búsqueda. */
    static Predicate<TicketModels.Ticket> expected(String conditions, UserView me, List<UserView> users) {
        LocalDate today = LocalDate.now(LIMA), monday = today.minusDays(today.getDayOfWeek().getValue() - 1); Predicate<TicketModels.Ticket> all = t -> true; boolean closed = conditions.contains("periodOf=cierre");
        for (String condition : conditions.split(";")) {
            String key = condition.split("=")[0], value = condition.split("=")[1];
            all = all.and(switch (key) {
                case "kind" -> t -> t.kind().equals(value); case "category" -> t -> t.category().equals(value); case "priority" -> t -> t.priority().equals(value); case "status" -> t -> t.status().equals(value); case "channel" -> t -> t.channel().equals(value);
                case "next" -> t -> t.nextAction().isEmpty() && t.resolvedAt() == null; case "periodOf" -> t -> t.resolvedAt() != null;
                case "words" -> t -> Stream.of(t.title(), t.description(), t.category()).anyMatch(v -> v.toLowerCase().matches("(?s).*\\b" + value + "\\b.*"));
                case "owner" -> t -> t.assigneeId().equals(value.equals("none") ? "" : value.equals("me") ? me.id() : users.stream().filter(u -> u.name().equals(value)).findFirst().orElseThrow().id());
                case "scope" -> t -> switch (value) { case "active" -> t.resolvedAt() == null; case "resolved" -> t.resolvedAt() != null; case "overdue" -> t.resolvedAt() == null && !t.dueAt().isAfter(Instant.now()); default -> t.resolvedAt() == null && t.dueAt().isAfter(Instant.now()) && t.dueAt().isBefore(Instant.now().plus(4, ChronoUnit.HOURS)); };
                default -> t -> { Instant at = closed ? t.resolvedAt() : t.receivedAt(); if (at == null) return false; LocalDate day = at.atZone(LIMA).toLocalDate();
                    return switch (value) { case "hoy" -> day.equals(today); case "ayer" -> day.equals(today.minusDays(1)); case "esta semana" -> !day.isBefore(monday); case "semana pasada" -> day.isBefore(monday) && !day.isBefore(monday.minusDays(7)); case "este mes" -> YearMonth.from(day).equals(YearMonth.from(today));
                        case "mes pasado" -> YearMonth.from(day).equals(YearMonth.from(today).minusMonths(1)); case "últimos 7 días" -> day.isAfter(today.minusDays(7)); default -> throw new AssertionError(value); }; };
            });
        }
        return all;
    }
    /** La búsqueda de la bandeja exige el texto seguido. Se le concede la mejor palabra de la pregunta, que nadie conoce de antemano. */
    int conventional(String question, String id, UUID me) {
        int best = 0;
        for (String word : question.toLowerCase().split("[^\\p{L}\\d]+")) if (word.length() > 2) { var page = (List<?>) tickets.list(word, "", "", "", "", false, "", 1, 100, me).get("tickets");
            for (int i = 0; i < page.size(); i++) if (((TicketModels.Ticket) page.get(i)).id().equals(id) && (best == 0 || i + 1 < best)) best = i + 1; }
        return best;
    }
    static String within(List<Integer> positions, int limit) { return positions.stream().filter(p -> p > 0 && p <= limit).count() + "/" + positions.size(); }
    static String times(List<Long> nanos) { var sorted = nanos.stream().sorted().toList(); return sorted.isEmpty() ? "—" : "mediana %.2f s, máximo %.2f s".formatted(sorted.get(sorted.size() / 2) / 1e9, sorted.getLast() / 1e9); }

    @Test void measure() throws Exception {
        String use = System.getProperty("busqueda"); boolean withModel = !"false".equals(System.getProperty("busqueda.ia"));
        UserView me = users.create("Persona que mide", UUID.randomUUID() + "@cyberdesk.example", "Frase-sintetica-2026!", "ANALYST", null); var account = repository.byId(UUID.fromString(me.id())).orElseThrow();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(me.id(), null, AuthorityUtils.createAuthorityList("ROLE_ANALYST")));
        var cases = load(me).stream().collect(Collectors.toMap(Case::situation, c -> c)); var everything = tickets.receivedBetween(Instant.now().minus(90, ChronoUnit.DAYS), Instant.now().plusSeconds(60)); var known = repository.all();
        var ranks = new ArrayList<Integer>(); var before = new ArrayList<Integer>(); var search_ = new ArrayList<Long>(); var model = new ArrayList<Long>(); var out = new StringBuilder("\n"); int marked = 0, silent = 0, wrong = 0, lists = 0, right = 0;
        for (String[] q : csv("busquedas.csv")) {
            if (!q[2].equals(use)) continue; var question = new TicketSearch.Question(q[3], List.of());
            long start = System.nanoTime(); var result = search.search(question, account.id()); search_.add(System.nanoTime() - start); String pick = null; boolean asked = withModel && !q[1].equals("lista");
            if (asked) { start = System.nanoTime(); pick = ai.match(question, account).id(); model.add(System.nanoTime() - start); }
            var ids = result.results().stream().map(TicketSearch.Found::id).toList(); String filters = result.filters().stream().map(TicketSearch.Chip::label).collect(Collectors.joining(", "));
            switch (q[1]) {
                case "caso" -> { Case target = cases.get(q[4]); int rank = ids.indexOf(target.id()) + 1; ranks.add(rank); before.add(conventional(q[3], target.id(), account.id())); boolean ok = target.id().equals(pick); if (ok) marked++; else if (asked) { if (pick == null) silent++; else wrong++; }
                    if (rank != 1 || asked && !ok || !filters.isEmpty()) { String chosen = pick; out.append("%s puesto %d, IA %s | %s [%s]%n".formatted(q[4], rank, !asked ? "—" : ok ? "bien" : chosen == null ? "no señala" : "señala " + cases.values().stream().filter(c -> c.id().equals(chosen)).findFirst().orElseThrow().situation(), q[3], filters)); } }
                case "lista" -> { lists++; var truth = everything.stream().filter(expected(q[4], me, known)).map(TicketModels.Ticket::id).collect(Collectors.toSet()); boolean ok = truth.isEmpty() ? !result.ignored().isEmpty() || result.total() == 0 : result.ignored().isEmpty() && result.total() == truth.size() && truth.containsAll(ids); if (ok) right++;
                    out.append("%s %d de %d | %s [%s] %s %s%n".formatted(ok ? "lista bien" : "LISTA MAL", result.total(), truth.size(), q[3], filters, result.words(), result.ignored())); }
                default -> out.append("ajena | %s → %d resultados, palabras %s, IA %s%n".formatted(q[3], result.total(), result.words(), pick));
            }
        }
        out.append("%n%s: primer puesto %s, entre los 5 primeros %s, en la lista %s%n".formatted(use, within(ranks, 1), within(ranks, 5), within(ranks, 15)));
        out.append("Bandeja con la mejor palabra: primer puesto %s, primera página (8) %s, con cualquier palabra %s%n".formatted(within(before, 1), within(before, 8), within(before, 100)));
        if (withModel) out.append("La IA señala el caso correcto en %d/%d, otro en %d y ninguno en %d; %s%n".formatted(marked, ranks.size(), wrong, silent, times(model)));
        out.append("Listas correctas %d/%d. Búsqueda: %s%n".formatted(right, lists, times(search_)));
        Files.writeString(Path.of("target/busqueda-" + use + ".txt"), out); SecurityContextHolder.clearContext();
    }
}
