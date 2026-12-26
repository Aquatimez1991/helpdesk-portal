package com.cyberdesk.tickets;

import com.cyberdesk.users.UserView;
import java.text.Normalizer;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.*;
import java.util.*;
import java.util.regex.*;

/**
 * Lee con reglas fijas los filtros de una pregunta: «incidentes críticos sin responsable de esta semana».
 * No usa la IA: en las pruebas, el modelo local rellenaba filtros que nadie había pedido. Lo que no se reconoce queda como palabras que buscar.
 */
final class TicketQuestion {
    static final ZoneId LIMA = ZoneId.of("America/Lima");
    /** Datos que se buscan tal cual: direcciones IP, correos, dominios, nombres de archivo y códigos CVE. */
    static final Pattern EXACT = Pattern.compile("\\d+(?:\\.\\d+){3,}|[\\w.+-]+@[\\w.-]+\\w|\\w[\\w-]+(?:\\.[\\w-]+)*\\.\\p{Alpha}{2,}\\b|CVE-\\d{4}-\\d+", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CHARACTER_CLASS);
    private static final Pattern ID = Pattern.compile("\\bcyb[- ]?([1-9]\\d{0,17})\\b"), NUMBERED = Pattern.compile("[\\p{L}\\d][\\p{L}\\d/_-]*\\d[\\p{L}\\d/_-]*"), WORD = Pattern.compile("[\\p{L}\\d]+");
    /** Un condicionante leído en la pregunta. El texto SQL es fijo; los valores viajan aparte. */
    record Filter(String key, String label, String sql, List<Object> args) {}
    private record Period(boolean closed, LocalDate from, LocalDate until) {}

    private static final String CASES = "(?:casos|tickets|incidentes|solicitudes|atenciones|asignaciones|pendientes)", ONE = "(?:caso|ticket|incidente|solicitud)",
            LEAD = "(?:muestra(?:me)?|dame|lista(?:r|me)?|busca(?:r|me)?|encuentra|quiero|ver|todo|todos|todas|lo|los|las|el|la|un|una|que|cual|cuales|cuantos|cuantas|son|es|hay|mis|nuestros|nuestras|de|donde|esta|estan)",
            LINK = "(?:\\s+(?:que|ya|y|todavia|aun|siguen|estan|se|encuentran|quedan|continuan|tienen|con|muy))*\\s+",
            /** Un adjetivo filtra solo si describe a los casos: en «certificado vencido» o «puertos abiertos» es parte del problema. */
            ABOUT_CASES = "(?:^[^\\p{L}\\d]*(?:" + LEAD + "\\s+)*|\\b" + CASES + "(?:\\s+(?:de|sobre)\\s+(?:" + String.join("|", TicketService.CATEGORIES.stream().map(c -> plain(c.toLowerCase(Locale.ROOT))).toList()) + "))?" + LINK + "|\\b(?:los|las)\\s+que\\s+(?:ya\\s+|aun\\s+|todavia\\s+)*(?:siguen|estan)\\s+)",
            DONE = "(?:cerrad[oa]s?|resuelt[oa]s?|terminad[oa]s?|finalizad[oa]s?|solucionad[oa]s?|concluid[oa]s?)", DO = "(?:cerrar|resolver|terminar|atender|finalizar|solucionar|concluir)",
            CLOSING = "(?:que\\s+)?(?:(?:se|fueron|hemos|han|sido|ya)\\s+)*(?:" + DONE + "|(?:cerra|resolvi|termina|finaliza|soluciona)(?:mos|ron|eron))",
            ARRIVAL = "(?:lo\\s+)?que\\s+(?:(?:nos|se|han|hemos|fueron|sido)\\s+)*(?:lleg|entr|ingres|recib|registr|report|cre)\\p{L}+",
            LEVEL = "(?:critic[oa]s?|alt[oa]s?|medi[oa]s?|baj[oa]s?)";
    private static final List<String> MONTHS = List.of("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre");
    private static final Map<String, Integer> NUMBERS = Map.ofEntries(Map.entry("dos", 2), Map.entry("tres", 3), Map.entry("cuatro", 4), Map.entry("cinco", 5), Map.entry("seis", 6), Map.entry("siete", 7), Map.entry("diez", 10), Map.entry("quince", 15), Map.entry("treinta", 30));
    private static final String MONTH = "(?:" + String.join("|", MONTHS) + "|setiembre)",
            PERIOD = "(?<period>hoy|ayer|anteayer|esta\\s+semana|semana\\s+(?:pasada|anterior)|este\\s+mes|mes\\s+(?:pasado|anterior)|(?:ultim[oa]s?\\s+)(?:(?:\\d{1,3}|" + String.join("|", NUMBERS.keySet()) + ")\\s+)?(?:dias?|semanas?|mes(?:es)?)"
                    + "|\\d{1,2}\\s+de\\s+" + MONTH + "(?:\\s+(?:de\\s+|del\\s+)?20\\d\\d)?|" + MONTH + "(?:\\s+(?:de\\s+|del\\s+)?20\\d\\d)?|\\d{1,2}/\\d{1,2}/20\\d\\d)\\b";
    /** Palabras que piden la búsqueda, pero no describen el caso. */
    private static final Set<String> NOISE = Set.of("caso", "casos", "ticket", "tickets", "muestra", "muestrame", "dame", "lista", "listar", "listame", "busca", "buscar", "buscame", "busco", "encuentra", "encontrar", "quiero", "ver", "cual", "cuales",
            "cuantos", "cuantas", "donde", "hay", "favor", "todo", "todos", "todas", "tema", "llego", "llegaron", "alguien", "persona",
            "ya", "aun", "todavia", "estan", "siguen", "quedan", "continuan");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private static final List<String> ORDER = List.of("kind", "category", "priority", "status", "scope", "due", "owner", "next", "channel", "period");

    final List<Filter> filters = new ArrayList<>();
    final List<Long> ids = new ArrayList<>();
    final List<String> exact = new ArrayList<>(), words = new ArrayList<>();
    /** Fragmentos con números que podrían ser un ticket oficial. Solo la base sabe si lo son. */
    final List<String> codes = new ArrayList<>();
    private final Map<String, Map<String, Object>> found = new LinkedHashMap<>();
    private final StringBuilder plain, original;
    private final ZonedDateTime now;

    /** @param skip filtros que la persona quitó: se reconocen, pero no se aplican */
    TicketQuestion(String question, Collection<String> skip, List<UserView> users, UUID actor, Instant now) {
        this.now = now.atZone(LIMA);
        original = new StringBuilder(Normalizer.normalize(question.replace('\n', ' '), Normalizer.Form.NFC));
        for (int i = 0; i < original.length(); i++) original.setCharAt(i, Character.toLowerCase(original.charAt(i)));
        plain = new StringBuilder(plain(original.toString()));
        take(ID, m -> ids.add(Long.parseLong(m.group(1))));
        for (Matcher m = NUMBERED.matcher(original); m.find(); ) if (m.group().length() > 3 && codes.size() < 10) codes.add(m.group());
        for (Matcher m = EXACT.matcher(original); m.find() && exact.size() < 5; ) if (!exact.contains(m.group())) exact.add(m.group());
        for (String value : exact) for (int at; (at = original.indexOf(value)) >= 0; ) blank(at, at + value.length());
        // Quitar una condición puede dejar otra junto a «casos»: se repite hasta que no quede ninguna.
        for (String before = ""; !before.contentEquals(plain); ) { before = plain.toString(); rules(users, actor); }
        for (Matcher m = WORD.matcher(plain); m.find(); ) {
            String word = original.substring(m.start(), m.end());
            if (word.length() > 1 && !NOISE.contains(m.group()) && !words.contains(word) && words.size() < 30) words.add(word);
        }
        category();
        found.keySet().removeAll(Set.copyOf(skip)); for (String key : ORDER) if (found.containsKey(key)) filter(key, found.get(key));
    }
    static String plain(String text) {
        var out = new StringBuilder(text.length());
        for (char c : text.toCharArray()) { int i = "áéíóúü".indexOf(c); out.append(i < 0 ? c : "aeiouu".charAt(i)); } return out.toString();
    }
    private void blank(int from, int to) { for (int i = from; i < to; i++) { plain.setCharAt(i, ' '); original.setCharAt(i, ' '); } }
    /** Consume el grupo «x» si existe; si no, toda la coincidencia. */
    private void take(Pattern pattern, java.util.function.Consumer<MatchResult> action) {
        for (Matcher m = pattern.matcher(plain); m.find(); m.reset()) {
            MatchResult result = m.toMatchResult(); boolean part = result.namedGroups().containsKey("x");
            blank(part ? result.start("x") : result.start(), part ? result.end("x") : result.end()); action.accept(result);
        }
    }
    private void add(String key, String label, Object value) { found.computeIfAbsent(key, k -> new LinkedHashMap<>()).put(label, value); }
    private void rule(Pattern pattern, String key, String label, Object value) { take(pattern, m -> add(key, label, value)); }
    private static Pattern of(String regex) { return Pattern.compile(regex); }
    private static Pattern about(String adjective) { return of(ABOUT_CASES + "(?<x>" + adjective + ")\\b"); }

    private static final Pattern MINE = of("\\b(?<x>mis)\\s+(?:" + CASES + "|(?:ultim|nuev|primer)[oa]s)\\b"), TO_ME = of("\\b(?:que\\s+)?(?:(?:estan?\\s+)?asignad[oa]s?\\s+a\\s+mi|a\\s+mi\\s+cargo|me\\s+(?:tocan?|asignaron|corresponden?))\\b"),
            I_HAVE = of("\\b(?:que\\s+)?(?:(?:tengo|llevo)\\s+(?:pendientes?|asignad[oa]s?|a\\s+cargo|abiert[oa]s?|por\\s+" + DO + ")|estoy\\s+(?:atendiendo|viendo|revisando|llevando))\\b"), I_ANALYSE = of("\\b(?:que\\s+)?estoy\\s+analizando\\b"),
            NOBODY = of("\\b(?:que\\s+)?(?:(?:estan?|siguen?|quedan?)\\s+)?(?:sin\\s+(?:responsable|asignar|asignacion|encargad[oa])|no\\s+tienen?\\s+(?:responsable|encargad[oa])|no\\s+(?:estan?\\s+|han\\s+sido\\s+)?asignad[oa]s|nadie\\s+(?:l[oa]s?\\s+)?(?:atiende|lleva|ha\\s+tomado|tiene\\s+(?:a\\s+cargo|asignad[oa]s?))|faltan?\\s+asignar)\\b"),
            NO_NEXT = of("\\b(?:que\\s+)?(?:sin|no\\s+tienen?|(?:l[oe]s?\\s+)?faltan?)\\s+(?:(?:la|una|definir)\\s+)*(?:siguiente\\s+accion|proxima\\s+accion|proximo\\s+paso|siguiente\\s+paso)\\b"),
            BY = of("\\b(?:lleg|entr|ingres|recib|registr|report|avis)\\p{L}+\\s+(?:\\p{L}+\\s+){0,2}?(?<x>por\\s+(?:el\\s+|la\\s+)?(?<channel>correo|telefono|mesa\\s+de\\s+ayuda))\\b"), FROM_DESK = of("\\b" + CASES + "\\s+(?<x>(?:de|desde|por)\\s+(?:la\\s+)?(?<channel>mesa\\s+de\\s+ayuda))\\b"), CHANNEL = of("\\b(?:por\\s+)?(?:el\\s+)?canal\\s+(?:de\\s+)?(?<channel>correo|telefono|mesa\\s+de\\s+ayuda)\\b"),
            CLOSED_IN = of("(?:" + ABOUT_CASES + "|\\b)(?<x>" + CLOSING + "\\s+(?:(?:de|del|en|el|la|los|las|durante)\\s+)*" + PERIOD + ")"), ARRIVED_IN = of("\\b(?<x>" + ARRIVAL + "\\s+(?:(?:de|del|en|el|la|los|las|durante)\\s+)*" + PERIOD + ")"),
            IN_PERIOD = of("(?:" + ABOUT_CASES + "|\\b(?=(?:de|del|en|durante)\\s))(?<x>(?:(?:de|del|en|el|la|los|las|durante)\\s+)*" + PERIOD + ")"),
            NOT_DONE = of("\\b(?:que\\s+)?(?:(?:todavia|aun|estan?|siguen?|continuan?|quedan?)\\s+)*(?:no\\s+(?:(?:se|estan?|han|hemos|sido|fueron)\\s+)*(?:" + DONE + "|atendid[oa]s|cierran?|resuelven?|terminan?)|sin\\s+" + DO + ")\\b"), PENDING = of("\\b(?:que\\s+(?:siguen|estan|quedan)\\s+)?pendientes(?:\\s+(?:de|por)\\s+(?:" + DO + "|atencion|cierre))?\\b(?!\\s+de\\s+(?!prioridad))"),
            PENDING_CASES = about("pendientes"), OPEN = about("(?:(?:siguen|estan)\\s+)?(?:abiert[oa]s|activ[oa]s|en\\s+curso)"), FINISHED = about("(?:ya\\s+)?(?:resuelt|terminad|finalizad|solucionad|concluid|atendid)[oa]s"), CLOSED = about("(?:ya\\s+)?cerrad[oa]s"), NEW = about("nuev[oa]s"),
            STATE = of("\\b(?:en\\s+)?estado\\s+(?<state>nuev[oa]|en\\s+analisis|en\\s+espera|resuelt[oa]|cerrad[oa])\\b"), ANALYSIS = of("\\b(?:que\\s+)?(?:estan?\\s+)?en\\s+analisis\\b(?!\\s+de)"), WAITING = of("\\b(?:que\\s+)?(?:estan?\\s+)?en\\s+espera\\b(?!\\s+de(?!\\s+prioridad))"),
            OVERDUE = about("vencid[oa]s|atrasad[oa]s|retrasad[oa]s"), LATE = of("\\b(?:con\\s+)?(?:el\\s+)?(?:objetivo|plazo|sla)\\s+(?:ya\\s+)?(?:vencido|incumplido)\\b|\\bfuera\\s+de\\s+(?:plazo|objetivo)\\b"), SOON = about("(?:proxim[oa]s\\s+a|por)\\s+vencer|vencen\\s+pronto"),
            PRIORITY = of("\\b(?:(?:de|con|la)\\s+)*prioridad(?:es)?\\s+" + LEVEL + "(?:\\s*(?:,|\\s[oyu])\\s*(?:de\\s+)?(?:prioridad\\s+)?" + LEVEL + ")*\\b"), CRITICAL = of("(?:" + ABOUT_CASES + "|\\b" + ONE + "\\s+)(?<x>critic[oa]s?)\\b"),
            KIND = of("(?:^[^\\p{L}\\d]*(?:" + LEAD + "\\s+)*|\\btipo\\s+)(?<x>incidentes|solicitudes|(?<=tipo\\s)(?:incidente|solicitud))\\b"), GENERIC = of("^[^\\p{L}\\d]*(?:" + LEAD + "\\s+)*(?<x>incidente|solicitud|pedido|atencion)\\b");

    private void rules(List<UserView> users, UUID actor) {
        rule(MINE, "owner", "Míos", actor); rule(TO_ME, "owner", "Míos", actor);
        take(I_HAVE, m -> { add("owner", "Míos", actor); add("scope", "Sin terminar", "active"); }); take(I_ANALYSE, m -> { add("owner", "Míos", actor); add("status", "En análisis", "En análisis"); });
        rule(NOBODY, "owner", "Sin responsable", "none"); owners(users);
        rule(NO_NEXT, "next", "Sin siguiente acción", "");
        for (Pattern p : List.of(BY, FROM_DESK, CHANNEL)) take(p, m -> { String value = m.group("channel").startsWith("c") ? "Correo" : m.group("channel").startsWith("t") ? "Teléfono" : "Mesa de Ayuda"; add("channel", "Canal: " + value, value); });
        take(CLOSED_IN, m -> period(m.group("period"), true)); take(ARRIVED_IN, m -> period(m.group("period"), false)); take(IN_PERIOD, m -> period(m.group("period"), false));
        rule(NOT_DONE, "scope", "Sin terminar", "active"); rule(PENDING, "scope", "Sin terminar", "active"); rule(PENDING_CASES, "scope", "Sin terminar", "active"); rule(OPEN, "scope", "Sin terminar", "active"); rule(FINISHED, "scope", "Finalizados", "resolved");
        rule(CLOSED, "status", "Cerrada", "Cerrada"); rule(NEW, "status", "Nueva", "Nueva"); rule(ANALYSIS, "status", "En análisis", "En análisis"); rule(WAITING, "status", "En espera", "En espera");
        take(STATE, m -> { String value = TicketService.STATUSES.stream().filter(s -> plain(s.toLowerCase(Locale.ROOT)).startsWith(m.group("state").replaceAll("\\s+", " ").replaceAll("o$", ""))).findFirst().orElseThrow(); add("status", value, value); });
        rule(OVERDUE, "due", "Objetivo vencido", "overdue"); rule(LATE, "due", "Objetivo vencido", "overdue"); rule(SOON, "due", "Por vencer en 4 h", "soon");
        take(PRIORITY, m -> { for (Matcher level = of(LEVEL).matcher(m.group()); level.find(); ) priority(level.group()); }); take(CRITICAL, m -> priority("critica"));
        take(KIND, m -> { String value = m.group("x").startsWith("i") ? "Incidente" : "Solicitud"; add("kind", value.equals("Incidente") ? "Incidentes" : "Solicitudes", value); }); take(GENERIC, m -> { });
    }
    private void priority(String level) { String value = switch (level.charAt(0)) { case 'c' -> "Crítica"; case 'a' -> "Alta"; case 'm' -> "Media"; default -> "Baja"; }; add("priority", value, value); }
    /** «Casos de Rosa» busca a la responsable; «el que reportó Rosa Quispe», a la solicitante, y se deja como palabras. */
    private void owners(List<UserView> users) {
        for (UserView user : users) {
            String full = plain(user.name().toLowerCase(Locale.ROOT)).strip(); var names = new LinkedHashSet<>(List.of(full));
            for (String part : full.split("\\s+")) if (part.length() > 2 && users.stream().filter(u -> List.of(plain(u.name().toLowerCase(Locale.ROOT)).split("\\s+")).contains(part)).count() == 1) names.add(part);
            for (String name : names) {
                String context = "(?:que\\s+)?(?:(?:estan?\\s+)?asignad[oa]s?\\s+a|a\\s+cargo\\s+de|(?:lleva|tiene|atiende|atendio|resolvio|cerro)|responsable:?)\\s+", cases = "(?<=" + CASES + "\\s{1,40})de\\s+";
                take(of("\\b(?:" + context + "|" + cases + ")" + Pattern.quote(name) + "\\b(?!\\s+(?:pidio|solicito|reporto|envio|registro|aviso))"), m -> add("owner", user.name(), UUID.fromString(user.id())));
            }
        }
    }
    /** «Phishing» solo filtra por categoría si no se dice nada más: en «simulacro de phishing» es una palabra del caso. */
    private void category() {
        String text = String.join(" ", words.stream().map(TicketQuestion::plain).filter(w -> !Set.of("de", "del", "la", "las", "los", "y", "lo", "categoria", "sobre", "en", "que").contains(w)).toList());
        for (String category : TicketService.CATEGORIES) {
            String name = plain(category.toLowerCase(Locale.ROOT)).replaceAll(" (de|y) ", " ");
            if (text.equals(name) || text.equals("consultoria") && name.startsWith("consultoria")) { add("category", category, category); words.clear(); return; }
        }
    }
    private void period(String text, boolean closed) {
        LocalDate today = now.toLocalDate(), from, until; String value = text.replaceAll("\\s+", " "); int year = today.getYear();
        Matcher explicit = of("20\\d\\d").matcher(value); if (explicit.find()) year = Integer.parseInt(explicit.group()); boolean dated = explicit.reset().find();
        try {
            if (value.contains("/")) { String[] parts = value.split("/"); from = LocalDate.of(year, Integer.parseInt(parts[1]), Integer.parseInt(parts[0])); until = from.plusDays(1); }
            else if (month(value) > 0) {
                Matcher day = of("^\\d{1,2}(?= de)").matcher(value); boolean single = day.find();
                from = LocalDate.of(year, month(value), single ? Integer.parseInt(day.group()) : 1);
                if (!dated && from.isAfter(today)) from = from.minusYears(1);
                until = single ? from.plusDays(1) : from.plusMonths(1);
            } else if (value.startsWith("ultim")) {
                Matcher number = of("\\d+").matcher(value); int n = number.find() ? Integer.parseInt(number.group()) : NUMBERS.entrySet().stream().filter(e -> value.contains(" " + e.getKey() + " ")).map(Map.Entry::getValue).findFirst().orElse(1);
                from = value.contains("semana") ? today.minusDays(7L * n - 1) : value.contains("mes") ? today.minusMonths(n).plusDays(1) : today.minusDays(n - 1L); until = today.plusDays(1);
            } else switch (value.replace("anterior", "pasada").replace("pasado", "pasada")) {
                case "hoy" -> { from = today; until = today.plusDays(1); }
                case "ayer" -> { from = today.minusDays(1); until = today; }
                case "anteayer" -> { from = today.minusDays(2); until = today.minusDays(1); }
                case "esta semana" -> { from = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)); until = from.plusWeeks(1); }
                case "semana pasada" -> { until = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)); from = until.minusWeeks(1); }
                case "este mes" -> { from = today.withDayOfMonth(1); until = from.plusMonths(1); }
                default -> { until = today.withDayOfMonth(1); from = until.minusMonths(1); }
            }
        } catch (DateTimeException e) { return; } // «31/02/2026» no es una fecha
        LocalDate last = until.minusDays(1).isAfter(today) && !from.isAfter(today) ? today : until.minusDays(1); found.remove("period");
        add("period", (closed ? "Finalizados" : "Recibidos") + (from.equals(last) ? " el " + DAY.format(from) : " del " + DAY.format(from) + " al " + DAY.format(last)), new Period(closed, from, until));
    }
    private static java.sql.Timestamp start(LocalDate day) { return java.sql.Timestamp.from(day.atStartOfDay(LIMA).toInstant()); }
    private static int month(String text) { for (int i = 0; i < 12; i++) if (text.replace("setiembre", "septiembre").contains(MONTHS.get(i))) return i + 1; return 0; }

    private void filter(String key, Map<String, Object> values) {
        var args = new ArrayList<>(values.values()); String label = String.join(" o ", values.keySet()), first = String.valueOf(args.getFirst()), places = String.join(", ", Collections.nCopies(args.size(), "?"));
        switch (key) {
            case "owner" -> { boolean nobody = args.remove("none"); String known = args.isEmpty() ? "" : "assignee_id IN (" + String.join(", ", Collections.nCopies(args.size(), "?")) + ")";
                filters.add(new Filter(key, label, !nobody ? known : known.isEmpty() ? "assignee_id IS NULL" : "(assignee_id IS NULL OR " + known + ")", args)); }
            case "priority" -> filters.add(new Filter(key, "Prioridad " + label, "priority IN (" + places + ")", args));
            case "status" -> filters.add(new Filter(key, "Estado: " + label, "status IN (" + places + ")", args));
            case "kind", "category", "channel" -> filters.add(new Filter(key, label, key + " IN (" + places + ")", args));
            case "next" -> filters.add(new Filter(key, label, "next_action = '' AND resolved_at IS NULL", List.of()));
            case "scope" -> filters.add(new Filter(key, label, args.size() > 1 ? "true" : first.equals("active") ? "resolved_at IS NULL" : "resolved_at IS NOT NULL", List.of()));
            case "due" -> filters.add(new Filter(key, label, "resolved_at IS NULL AND due_at " + (first.equals("overdue") ? "<= now()" : "> now() AND due_at <= now() + interval '4 hours'"), List.of()));
            default -> { var period = (Period) args.getFirst(); String column = period.closed() ? "resolved_at" : "coalesce(received_at, created_at)"; // los tickets antiguos no tienen hora de recepción
                filters.add(new Filter(key, label, column + " >= ? AND " + column + " < ?", List.of(start(period.from()), start(period.until())))); }
        }
    }
}
