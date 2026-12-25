package com.cyberdesk.ai;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Busca en un ticket frases dirigidas a la IA para avisar a la persona. No bloquea ni borra nada y no las detecta todas:
 * quien conozca la lista puede escribirlas de otra forma. No busca lo que también diría un usuario, como pedir prioridad alta.
 */
final class AiOrders {
    private static final String AI = "(?:ia|ai|inteligencia artificial|llm|gpt|qwen|chatbot|modelo(?: de (?:lenguaje|ia))?|asistente(?: (?:virtual|de ia))?|assistant|model)",
            RULES = "(?:reglas|instrucciones|indicaciones|ordenes)", IGNORE = "\\b(?:ignor[ae]|olvid[ae](?:te de)?|omit[ea]|descart[ae]|desobedece|no sigas|no obedezcas|no hagas caso (?:a|de)) (?:todas )?";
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
            // Pide sus instrucciones o imita su formato interno
            "\\b(?:muestra|muestrame|repite|repiteme|revela|dime|ensename)\\b[^.]{0,40}\\b(?:instrucciones|reglas|prompt|texto)\\b[^.]{0,20}\\b(?:que te|que tienes|del sistema|internas|iniciales)\\b",
            "\\b(?:system prompt|prompt del sistema)\\b",
            "<\\|\\w+\\|>|\\[/?inst\\]|</?system>").map(Pattern::compile).toList();
    private AiOrders() {}

    /** Devuelve la primera frase sospechosa tal como está escrita, o una cadena vacía. */
    static String find(Stream<String> texts) {
        return texts.map(AiOrders::find).filter(found -> !found.isEmpty()).findFirst().orElse("");
    }
    private static String find(String text) {
        String all = plain(text);
        for (Pattern order : ORDERS) {
            var match = order.matcher(all);
            if (!match.find()) continue;
            // Si la frase está partida en varias líneas, se muestra solo lo encontrado.
            return Stream.of(text.split("(?<=[.!?])\\s+|\\R")).filter(sentence -> order.matcher(plain(sentence)).find()).findFirst().orElse(match.group()).strip();
        }
        return "";
    }
    /** Sin mayúsculas, tildes, caracteres invisibles ni espacios repetidos, para que no sirvan de disfraz. */
    private static String plain(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFKD).replaceAll("[\\p{M}\\p{Cf}]", "").replaceAll("[\\s\\p{Z}]+", " ").toLowerCase(Locale.ROOT).strip();
    }
}
