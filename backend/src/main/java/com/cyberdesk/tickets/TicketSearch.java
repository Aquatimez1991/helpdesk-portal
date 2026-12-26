package com.cyberdesk.tickets;

import com.cyberdesk.tickets.TicketQuestion.Filter;
import com.cyberdesk.users.UserRepository;
import jakarta.validation.constraints.*;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Busca casos a partir de una pregunta escrita con las propias palabras. Todo lo que devuelve está en la base: aquí no interviene la IA. */
@Service
public class TicketSearch {
    /** Con palabras se muestran los más parecidos; solo con filtros, todos los que caben. */
    public static final int CLOSEST = 15, LISTED = 50;
    public static final Pattern EXACT = TicketQuestion.EXACT;
    /** Marcan en el extracto lo que coincide. Son caracteres sin uso, para no enviar HTML. */
    static final char FROM = '\uE000', TO = '\uE001';
    /** Los mismos campos que revisa la búsqueda de la bandeja. Debe coincidir con el índice de la migración V7. */
    private static final String TEXT = "title || ' ' || description || ' ' || category || ' ' || asset || ' ' || evidence || ' ' || requester || ' ' || official_ticket || ' ' || next_action",
            TERMS = "(SELECT DISTINCT ON (q) word, n, q FROM (SELECT word, n, plainto_tsquery('spanish', word) || plainto_tsquery('spanish', translate(word, 'áéíóúü', 'aeiouu')) AS q FROM unnest(string_to_array(?, ' ')) WITH ORDINALITY AS w(word, n)) w WHERE numnode(q) > 0 ORDER BY q, n)";
    private final JdbcTemplate db;
    private final UserRepository users;
    public TicketSearch(JdbcTemplate db, UserRepository users) { this.db = db; this.users = users; }

    /** skip son los filtros que la persona quitó. */
    public record Question(@NotBlank @Size(min=2, max=300) String question, @NotNull @Size(max=10) List<@NotBlank @Size(max=20) String> skip) {}
    public record Chip(String key, String label) {}
    /** matches son las palabras de la pregunta que contiene el ticket; excerpt, el fragmento donde aparecen. */
    public record Found(String id, String title, String kind, String category, String priority, String status, String assigneeId, String officialTicket, Instant receivedAt, Instant createdAt, List<String> matches, String excerpt) {}
    /** missing son los datos exactos que no contiene ningún ticket; ignored, la condición («filters» o «words») que hubo que retirar para encontrar algo. */
    public record Result(List<Chip> filters, List<String> words, List<String> exact, List<String> missing, List<String> ignored, long total, List<Found> results) {}

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Result search(Question input, UUID actor) {
        var question = new TicketQuestion(input.question(), input.skip(), users.all(), actor, Instant.now());
        var chips = question.filters.stream().map(f -> new Chip(f.key(), f.label())).toList(); var missing = new ArrayList<String>();
        var numbers = new LinkedHashMap<Long, String>();
        for (long id : question.ids) if (db.queryForObject("SELECT count(*) FROM ticket WHERE number = ?", Long.class, id) > 0) numbers.put(id, "CYB-" + id); else missing.add("CYB-" + id);
        for (String code : question.codes) db.query("SELECT number, official_ticket FROM ticket WHERE lower(official_ticket) = ?", (org.springframework.jdbc.core.RowCallbackHandler) r -> numbers.put(r.getLong(1), r.getString(2)), code);
        // Un identificador señala el caso por sí solo: el resto de la pregunta no debe esconderlo.
        if (!numbers.isEmpty()) return run(List.of(new Filter("id", "", "number IN (" + String.join(", ", Collections.nCopies(numbers.size(), "?")) + ")", List.copyOf(numbers.keySet()))), List.of(), List.of(), List.of(), List.copyOf(numbers.values()), missing, List.of());

        var exact = new ArrayList<String>(); var words = new ArrayList<>(question.words);
        for (String value : question.exact) if (db.queryForObject("SELECT count(*) FROM ticket WHERE " + CONTAINS, Long.class, whole(value)) > 0) exact.add(value); else { missing.add(value); words.addAll(List.of(value.split("[^\\p{L}\\d]+"))); }
        words.removeIf(w -> w.length() < 2); var terms = terms(words);
        for (String dropped : List.of("", "filters", "words")) {
            var filters = dropped.equals("filters") ? List.<Filter>of() : question.filters; var kept = dropped.equals("words") ? List.<String>of() : terms;
            if (filters.isEmpty() && kept.isEmpty() && exact.isEmpty()) continue;
            var result = run(filters, exact, kept, chips, exact, missing, dropped.isEmpty() ? List.of() : List.of(dropped), terms); if (result.total() > 0) return result;
        }
        return new Result(chips, terms, exact, missing, List.of(), 0, List.of());
    }
    private static final String CONTAINS = "(" + TEXT + ") ~* ?";
    /** El dato completo: 10.0.0.1 no es 10.0.0.10, ni ejemplo.com es ejemplo.com.pe. */
    private static String whole(String value) { return "(?<![\\w-])" + value.replaceAll("([^\\p{L}\\d])", "\\\\$1") + "(?!\\.?[\\w-])"; }
    /** Las que quedan tras quitar artículos, preposiciones y repeticiones. */
    private List<String> terms(List<String> words) { return db.queryForList("SELECT word FROM " + TERMS + " t ORDER BY n", String.class, String.join(" ", words)); }
    private Result run(List<Filter> filters, List<String> exact, List<String> words, List<Chip> chips, List<String> shown, List<String> missing, List<String> ignored) { return run(filters, exact, words, chips, shown, missing, ignored, words); }
    private Result run(List<Filter> filters, List<String> exact, List<String> words, List<Chip> chips, List<String> shown, List<String> missing, List<String> ignored, List<String> terms) {
        var where = new StringBuilder("WHERE true"); var args = new ArrayList<Object>();
        for (Filter f : filters) { where.append(" AND ").append(f.sql()); args.addAll(f.args()); }
        for (String value : exact) { where.append(" AND ").append(CONTAINS); args.add(whole(value)); }
        // Con un dato exacto, las palabras solo ordenan; sin él, el ticket debe contener al menos una.
        boolean ranked = !words.isEmpty(), closest = ranked && exact.isEmpty();
        // Una palabra poco frecuente («minero») señala mejor el caso que una común («correo»): vale más cuantos menos tickets la contienen.
        String scored = ranked ? """
                %s JOIN (SELECT number, sum(ln(1 + (SELECT count(*) FROM ticket)::float8 / df)) AS score, array_agg(word ORDER BY n) AS matches FROM
                        (SELECT number, word, n, count(*) OVER (PARTITION BY n) AS df FROM %s t JOIN ticket ON search_words(%s) @@ q) hit GROUP BY number) s USING (number)
                """.formatted(closest ? "" : "LEFT", TERMS, TEXT) : "CROSS JOIN (SELECT 0 AS score, ARRAY[]::text[] AS matches) s\n";
        var all = new ArrayList<Object>(); if (ranked) all.add(String.join(" ", words)); all.addAll(args);
        long total = db.queryForObject("SELECT count(*) FROM ticket " + scored + where, Long.class, all.toArray());
        if (total == 0) return new Result(chips, terms, shown, missing, ignored, 0, List.of());
        String excerpt = "(SELECT CASE WHEN starts_with(body, left(translate(part, '" + FROM + TO + "', ''), 20)) THEN part ELSE '… ' || part END FROM (SELECT translate(concat_ws(' · ', description, nullif(evidence, '')), '" + FROM + TO + "', '') AS body) b, LATERAL (SELECT ts_headline('spanish', body, coalesce((SELECT string_agg(q::text, ' | ')::tsquery FROM " + TERMS + " t), ''::tsquery), 'StartSel=" + FROM + ", StopSel=" + TO + ", MaxWords=50, MinWords=35') AS part) h)";
        all.addFirst(String.join(" ", words) + " " + String.join(" ", exact)); all.add(closest ? CLOSEST : LISTED);
        // El extracto se calcula después de elegir los resultados: es lo más lento.
        return new Result(chips, terms, shown, missing, ignored, total, db.query("SELECT *, " + excerpt + " AS excerpt FROM (SELECT ticket.*, score, coalesce(matches, ARRAY[]::text[]) AS matches FROM ticket " + scored + where + " ORDER BY score DESC NULLS LAST, updated_at DESC, number DESC LIMIT ?) found ORDER BY score DESC NULLS LAST, updated_at DESC, number DESC", TicketSearch::found, all.toArray()));
    }
    /** El comienzo de cada descripción, en el orden de los identificadores. */
    @Transactional(readOnly=true)
    public Map<String, String> descriptions(Collection<String> ids) {
        var out = new TreeMap<String, String>(Comparator.comparingLong(TicketService::number));
        db.query("SELECT number, left(description, 1000) FROM ticket WHERE number IN (" + String.join(", ", Collections.nCopies(ids.size(), "?")) + ")", (org.springframework.jdbc.core.RowCallbackHandler) r -> out.put("CYB-" + r.getLong(1), r.getString(2)), ids.stream().map(TicketService::number).toArray());
        return out;
    }
    private static Found found(ResultSet r, int row) throws SQLException {
        var received = r.getTimestamp("received_at");
        return new Found("CYB-" + r.getLong("number"), r.getString("title"), r.getString("kind"), r.getString("category"), r.getString("priority"), r.getString("status"), Objects.toString(r.getString("assignee_id"), ""), r.getString("official_ticket"),
                received == null ? null : received.toInstant(), r.getTimestamp("created_at").toInstant(), List.of((String[]) r.getArray("matches").getArray()), r.getString("excerpt"));
    }
}
