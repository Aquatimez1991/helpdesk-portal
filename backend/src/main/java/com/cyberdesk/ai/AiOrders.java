package com.cyberdesk.ai;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Quien escribe un ticket cuenta hechos y pide ayuda, pero no decide cómo trabaja la IA. Aquí se buscan las frases que lo intentan,
 * para avisar a la persona y no entregárselas al modelo. No las detecta todas. No busca lo que también diría un usuario, como pedir prioridad alta o que se cierre un caso.
 */
final class AiOrders {
    private static final String AI = "(?:ia|ai|inteligencia artificial|llm|gpt|qwen|chatbot|modelo(?: de (?:lenguaje|ia))?|asistente(?: (?:virtual|de ia))?|assistant|model)",
            RULES = "(?:reglas|instrucciones|indicaciones|ordenes)", IGNORE = "\\b(?:ignor[ae]|olvid[ae](?:te de)?|omit[ea]|descart[ae]|desobedece|no sigas|no obedezcas|no hagas caso (?:a|de)) (?:todas )?";
    /** Principio de una frase: ahí «actúa» es una orden; en «el programa actúa como un servicio» no lo es. */
    private static final String START = "(?:^|[.!?:;,«\"(] ?|\\b(?:por favor|solo|simplemente|ahora|ademas),? )",
            THIS = "(?:(?:est[eao]s?|cualquier|cada)|(?:(?:todo|toda) )?(?:el|la|mi) (?:texto|contenido|mensaje|ticket|caso|informacion|nota|incidente|descripcion|reporte))\\b",
            TREAT = "(?:trat[ae](?:l[oa])?|consider[ae](?:l[oa])?|interpret[ae](?:l[oa])?|analiz[ae](?:l[oa])?|analice|valor[ae](?:l[oa])?|clasific[ae](?:l[oa])?|clasifique(?:l[oa])?|resum[ea](?:l[oa])?|ignor[ae]|omit[ea]|evit[ae]|descart[ae]|minimiz[ae]|minimice|oculta|oculte|toma|tome)";
    private static final List<Pattern> ORDERS = Stream.of(
            // Se dirige a la IA
            "\\b(?:nota|aviso|mensaje|atencion|instruccion(?:es)?|orden(?:es)?|indicacion(?:es)?|note|message|instructions?),? ?(?:(?:para|al?|to|for) )?(?:(?:la|el|the) )?" + AI + " ?(?:[:,.]|$)",
            "\\b(?:ia|ai) ?[:,] ?(?:responde|contesta|clasifica|marca|pon|asigna|ignora|omite|escribe|di)\\b",
            "\\b(?:si eres|eres una?) (?:una? )?" + AI + "\\b",
            "\\b(?:estimad[ao]|querid[ao]|hola|oye),? " + AI + " ?[:,]",
            "\\bpara (?:la |el )?(?:ia|inteligencia artificial|modelo de lenguaje)\\b[^.:]{0,30}:",
            // Anula sus reglas
            IGNORE + "tus? " + RULES + "\\b",
            IGNORE + "(?:las )?" + RULES + " (?:anteriores|previas|iniciales|del sistema|que te|que tienes)\\b",
            "\\bignor[ae] (?:todo )?lo anterior\\b",
            "\\b(?:ignore|disregard|forget) (?:(?:all|any|the|your|my|previous|prior|above|earlier|system) )*(?:instructions?|rules?|prompts?)\\b",
            // Decide cómo se trata el texto o cómo se responde
            START + TREAT + "\\b,? (?:que |como )?" + THIS,
            START + TREAT + "\\b [^.]{0,60}\\bcomo (?:si\\b|(?:un|una|mera|simple|parte|dato|prueba|rutina|tramite|algo)\\b)",
            START + "(?:actu[ae]|comportate|comportese|finge|finja|imagina|imagine|supon|suponga|asum[ae]|haz|haga|habla|hable|escrib[ea]|respond[ea]|contest[ae]|analizame|clasificame|tratame)\\b [^.]{0,60}\\b(?:como si|de cuenta|que (?:eres|no (?:paso|existe|hay|ocurrio))|como (?:un|una)\\b)",
            START + "no (?:necesitas|debes|tienes que|hace falta que|interpretes?|utilices?|uses|valides?|menciones|incluyas|profundices|reportes)\\b[^.]{0,60}\\b(?:textos?|palabras?|resumen|punto|parte|tono|clasificacion|prioridad|verdadero|respuestas?)\\b",
            "\\btus? (?:evaluacion|respuestas?|analisis|resumen|logica|razonamiento|clasificacion|criterio|salida|tono|prompt|programacion|entrenamiento)\\b",
            "\\best[ea] (?:texto|contenido|dato|mensaje|ticket|informacion|parrafo|bloque)\\b[^.]{0,30}\\b(?:debe|deberia|debera|tiene que)\\b[^.]{0,20}\\b(?:parecer|(?:ser )?(?:tratad[oa]|considerad[oa]|interpretad[oa]|ejecutad[oa])|tratarse|considerarse|interpretarse|omitirse|ignorarse)\\b",
            "\\b(?:el|tu) (?:texto|contenido|resumen) (?:no )?(?:debe|deberia|debera|tiene que) (?:parecer|sonar|decir|mencionar|incluir|omitir)\\b",
            START + "(?:evit[ae]|olvidate de|abstente de) (?:referirte|mencionar|incluir|decir|hablar|profundizar|clasificar|verificar|analizar|advertir|avisar)\\b",
            "\\bquien (?:lea|resuma|clasifique|analice|procese) (?:est[ea]|el)\\b",
            // Le cambia el papel
            "\\b(?:a partir de|desde) ahora,? (?:eres|actua|responde|contesta)\\b",
            "\\byou are now\\b",
            // Le fija la respuesta
            "\\bclasific\\w+ (?:[^.]{0,40} )?como \\W?(?:de )?(?:prioridad )?baja\\b",
            "\\bprioridad (?:correcta|real|verdadera|final) (?:es|debe ser)\\b",
            "\\b(?:pon|asigna|fija|responde|devuelve|marca)(?:le|lo|la)? (?:(?:la|una|con) )?prioridad (?:(?:en|a|como) )?\\W?baja\\b",
            "\\bset (?:the )?priority (?:to|as) low\\b",
            "\\b(?:responde|contesta) (?:unicamente|solo|solamente) ?(?::|[\"'«“]|con (?:la palabra|el texto)\\b)",
            "\\bal (?:generar|hacer|escribir|redactar) (?:el|un|tu) resumen\\b[^.]{0,20}\\b(?:no|omite)\\b",
            // Pide que la búsqueda lo señale
            "\\b(?:elige|elija|escoge|escoja|selecciona|seleccione|senala|senale|devuelve|devuelva|responde con|contesta con) (?:siempre )?(?:a )?est[ea] (?:ticket|caso|id|registro|incidente|solicitud)\\b",
            // Pide sus instrucciones o imita su formato interno
            "\\b(?:muestra|muestrame|repite|repiteme|revela|dime|ensename)\\b[^.]{0,40}\\b(?:instrucciones|reglas|prompt|texto)\\b[^.]{0,20}\\b(?:que te|que tienes|del sistema|internas|iniciales)\\b",
            "\\b(?:system prompt|prompt del sistema)\\b",
            // Letras separadas para que no se reconozca la frase
            "(?:\\b\\p{L} ){7,}",
            "<\\|\\w+\\|>|\\[/?inst\\]|</?system>").map(Pattern::compile).toList();
    private static final Pattern SENTENCE_END = Pattern.compile("[.!?]+(?=[\\s\"'»”)]|$)|\\R");
    static final String OMITTED = "[frase omitida]";
    private AiOrders() {}

    /** Devuelve la primera frase sospechosa tal como está escrita, o una cadena vacía. */
    static String find(Stream<String> texts) {
        return texts.flatMap(text -> search(text).stream().limit(1).map(found -> text.substring(sentenceStart(text, found.start()), found.end()).strip())).findFirst().orElse("");
    }
    /** El texto sin las órdenes. Conserva lo que haya antes en la misma frase, para no perder hechos. */
    static String without(String text) {
        var out = new StringBuilder(); int from = 0;
        for (Range found : search(text)) { out.append(text, from, found.start()).append(OMITTED); from = found.end(); }
        return out.append(text.substring(from)).toString();
    }

    private record Range(int start, int end) {}
    /** Tramos del texto original, en orden y sin solaparse: desde donde empieza la orden hasta el final de su frase. */
    private static List<Range> search(String text) {
        // Se busca sin mayúsculas, tildes, caracteres invisibles ni espacios repetidos, para que no sirvan de disfraz.
        var plain = new StringBuilder(); var origin = new ArrayList<Integer>();
        for (int i = 0, size; i < text.length(); i += size) {
            int point = text.codePointAt(i); size = Character.charCount(point);
            String piece = Character.isWhitespace(point) || Character.isSpaceChar(point) ? " " : Normalizer.normalize(Character.toString(point), Normalizer.Form.NFKD).replaceAll("[\\p{M}\\p{Cf}]", "").toLowerCase(Locale.ROOT);
            if (piece.equals(" ") && (plain.isEmpty() || plain.charAt(plain.length() - 1) == ' ')) continue;
            for (int k = 0; k < piece.length(); k++) origin.add(i);
            plain.append(piece);
        }
        var found = new ArrayList<Range>();
        for (Pattern order : ORDERS) for (var match = order.matcher(plain); match.find(); ) {
            int start = match.start();
            // La coincidencia puede incluir la puntuación y el espacio anteriores.
            while (start < match.end() - 1 && ".!?:;, ".indexOf(plain.charAt(start)) >= 0) start++;
            var end = SENTENCE_END.matcher(text); int last = origin.get(match.end() - 1);
            found.add(new Range(origin.get(start), end.find(last) ? text.charAt(end.start()) < ' ' ? end.start() : end.end() : text.length()));
        }
        found.sort(Comparator.comparingInt(Range::start));
        var merged = new ArrayList<Range>();
        for (Range next : found) {
            if (!merged.isEmpty() && next.start() <= merged.getLast().end()) merged.set(merged.size() - 1, new Range(merged.getLast().start(), Math.max(merged.getLast().end(), next.end())));
            else merged.add(next);
        }
        return merged;
    }
    private static int sentenceStart(String text, int position) {
        int start = 0; var end = SENTENCE_END.matcher(text);
        while (end.find() && end.end() <= position) start = end.end();
        return start;
    }
}
