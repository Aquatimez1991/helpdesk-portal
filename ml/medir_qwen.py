"""Mide la sugerencia de Qwen en Ollama con el mismo prompt de la aplicación. Uso: python ml/medir_qwen.py salida.jsonl [--ejemplos | --preguntas]

Con --preguntas el modelo responde sí o no sobre los hechos y los criterios aprobados deciden la prioridad. Con --ejemplos añade al prompt los escenarios de entrenamiento ya resueltos, siempre sin el escenario que se está midiendo.
"""
import json
import random
import re
import sys
import textwrap
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from datos import texts
from escenarios import HERE, PRIORITIES, categories, load

JAVA = HERE.parent / "backend/src/main/java/com/cyberdesk/ai"
URL, WORKERS, PER_SCENARIO, FOLDS = "http://127.0.0.1:11435/api/chat", 3, 4, 7


def block(source: str, after: str) -> str:
    """Contenido de un bloque de texto de Java, para no mantener aquí una copia del prompt."""
    raw = source[source.index('"""\n', source.index(after)) + 4:]
    raw = raw[:raw.index('"""')]
    return re.sub(r"\\\n\s*", "", textwrap.dedent(raw.rstrip(" ") if raw.rsplit("\n", 1)[-1].strip() else raw)).replace("\\n", "\n")


def prompt() -> tuple[str, str]:
    model, service = ((JAVA / name).read_text(encoding="utf-8") for name in ("LocalModel.java", "TicketAiService.java"))
    guide = "\n".join(f"- {name}: {text}" for name, text in re.findall(r'CATEGORY_GUIDE\.put\("([^"]+)", "([^"]+)"\)', service))
    task = block(service, "Suggestion suggest(") + guide + block(service, "Collectors.joining(\"\\n\")) + ")
    reminder = re.search(r'REMINDER = "(.*)";', model).group(1).replace("\\n", "\n")
    return block(model, "String RULES") + "\nTarea: " + task, reminder


QUESTIONS = {
    "dano_ocurrido": "true si el texto dice que YA ocurrió al menos uno de estos hechos: se pagó o perdió dinero; se copiaron, enviaron, descargaron o publicaron datos por parte de un atacante o desconocido; "
                     "se cifraron o borraron archivos o respaldos; un ajeno usó una cuenta de administrador o con privilegios; un ajeno controla o modificó un servidor, el firewall o la página web; "
                     "un virus dejó fuera de uso varios equipos; el portal principal o toda la institución están sin servicio. false si solo podría ocurrir, si se bloqueó a tiempo o si es un ejemplo, un simulacro o un plan.",
    "peligro_abierto": "true si AHORA existe algo que un atacante puede aprovechar: contraseña entregada, publicada o filtrada; acceso aprobado o usado por quien no debía; malware detectado o ejecutado en un equipo; "
                       "protección desactivada; equipo perdido sin cifrar; datos personales enviados o visibles a ajenos; página o red falsa activa; fallo, panel o puerto accesible desde Internet. "
                       "false si ya se bloqueó, corrigió o protegió, si nadie cayó en el engaño, si solo afecta a la red interna o si es un trámite.",
    "sospecha_o_trabajo_detenido": "true si hay un intento o mensaje sospechoso sin daño, una debilidad interna, una duda con riesgo actual o alguien que no puede trabajar o terminar su trámite. "
                                   "false si es una consulta, un registro, una mejora o un trámite que se puede planificar, aunque el tono sea urgente.",
}


def ask_questions(task: str) -> str:
    """Sustituye la guía de prioridad del prompt por preguntas sobre los hechos."""
    return task[:task.index('"prioridad":')] + "Responde además estas preguntas solo con lo que dice el texto:\n" + "\n".join(f'"{k}": {v}' for k, v in QUESTIONS.items()) + "\n"


def decide(answer: dict) -> str:
    return next((level for level, key in zip(PRIORITIES, QUESTIONS) if answer[key]), "Baja")


def examples(fold: int) -> str:
    """Los escenarios de entrenamiento menos los del grupo indicado, mezclados para que no queden ordenados por categoría."""
    solved = [row for i, row in enumerate(r for r in load() if r["uso"] == "Entrenamiento") if i % FOLDS != fold]
    random.Random(7).shuffle(solved)
    return ("\nLa categoría indica qué originó el problema o qué se pide, no su consecuencia.\nCasos ya resueltos por el equipo. Úsalos como referencia de categoría y prioridad:\n"
            + "\n".join(f"- {row['hechos']} => {row['categoria']}, {row['prioridad']}" for row in solved) + "\n")


def ask(system: str, reminder: str, row: dict[str, str], questions: bool) -> dict:
    data = {"asunto": row["titulo"], "descripcion": row["descripcion"], "activo": "", "indicadores": ""}
    fields = {"motivo": {"type": "string"}, "categoria": {"type": "string", "enum": categories()}}
    fields |= {key: {"type": "boolean"} for key in QUESTIONS} if questions else {"prioridad": {"type": "string", "enum": PRIORITIES}}
    schema = {"type": "object", "properties": fields, "required": list(fields), "additionalProperties": False}
    body = {"model": "qwen3:4b-instruct", "stream": False, "format": schema, "options": {"temperature": 0, "seed": 7, "num_ctx": 4096, "num_predict": 220},
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": json.dumps(data, ensure_ascii=False) + reminder}]}
    request = urllib.request.Request(URL, json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=180) as response:
        content = json.load(response)["message"]["content"]
    try:
        answer = json.loads(content)
        if questions:
            answer["prioridad"] = decide(answer)
    except json.JSONDecodeError:
        answer = {"categoria": None, "prioridad": None}
    return {"id": row["id"], "estilo": row["estilo"], "categoria": answer["categoria"], "prioridad": answer["prioridad"]}


if __name__ == "__main__":
    path, with_examples, questions = Path(sys.argv[1]), "--ejemplos" in sys.argv, "--preguntas" in sys.argv
    rng, chosen = random.Random(20261225), []
    by_id: dict[str, list] = {}
    for row in texts():
        by_id.setdefault(row["id"], []).append(row)
    for rows in by_id.values():
        chosen += rng.sample(rows, PER_SCENARIO)
    rng.shuffle(chosen)
    done = {(r["id"], r["estilo"]) for r in map(json.loads, path.read_text(encoding="utf-8").splitlines())} if path.exists() else set()
    system, reminder = prompt()
    if questions:
        system = ask_questions(system)
    # Los escenarios de prueba no pertenecen a ningún grupo: reciben todos los de entrenamiento.
    fold = {row["id"]: i % FOLDS for i, row in enumerate(r for r in load() if r["uso"] == "Entrenamiento")} if with_examples else {}
    systems = {f: system + examples(f) for f in range(-1, FOLDS)} if with_examples else {-1: system}
    chosen.sort(key=lambda row: fold.get(row["id"], -1))  # Mismo comienzo seguido: Ollama lo reutiliza.
    start = time.time()
    with path.open("a", encoding="utf-8") as file, ThreadPoolExecutor(WORKERS) as pool:
        for answer in pool.map(lambda row: ask(systems[fold.get(row["id"], -1)], reminder, row, questions), [r for r in chosen if (r["id"], r["estilo"]) not in done]):
            file.write(json.dumps(answer, ensure_ascii=False) + "\n")
            file.flush()
    print(f"{len(chosen)} textos en {time.time() - start:.0f} s")
