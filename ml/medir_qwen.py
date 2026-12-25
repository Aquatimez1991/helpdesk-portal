"""Mide lo que hace la aplicación con Qwen en Ollama, con el mismo prompt, leído del código Java.

Uso: python ml/medir_qwen.py salida.jsonl [--aviso] [--uso=Entrenamiento]
Sin --aviso mide la sugerencia de categoría y prioridad; con --aviso, la comprobación de daño ya ocurrido.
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
from escenarios import HERE, PRIORITIES, categories

JAVA = HERE.parent / "backend/src/main/java/com/cyberdesk/ai"
URL, WORKERS, PER_SCENARIO = "http://127.0.0.1:11435/api/chat", 3, 4
SERVICE = (JAVA / "TicketAiService.java").read_text(encoding="utf-8")
TOPICS = list(re.search(r'IN_SCOPE = "(.*)", OUT_OF_SCOPE = "(.*)";', SERVICE).groups())
SUGGESTION = {"motivo": {"type": "string"}, "categoria": {"type": "string", "enum": categories()}, "prioridad": {"type": "string", "enum": PRIORITIES}, "tema": {"type": "string", "enum": TOPICS}}
DAMAGE, NO_DAMAGE = (re.findall(r'"([^"]+)"', re.search(rf"\b{name} = List\.of\((.*?)\)[,;]", SERVICE).group(1)) for name in ("DAMAGE", "NO_DAMAGE"))
CHECK = {"hecho": {"type": "string"}, "resultado": {"type": "string", "enum": DAMAGE + NO_DAMAGE}}


def block(source: str, after: str) -> str:
    """Contenido de un bloque de texto de Java, para no mantener aquí una copia del prompt."""
    raw = source[source.index('"""\n', source.index(after)) + 4:]
    raw = raw[:raw.index('"""')]
    return re.sub(r"\\\n\s*", "", textwrap.dedent(raw.rstrip(" ") if raw.rsplit("\n", 1)[-1].strip() else raw)).replace("\\n", "\n")


def prompt(check: bool) -> tuple[str, str]:
    model, service = (JAVA / "LocalModel.java").read_text(encoding="utf-8"), SERVICE
    guide = "\n".join(f"- {name}: {text}" for name, text in re.findall(r'CATEGORY_GUIDE\.put\("([^"]+)", "([^"]+)"\)', service))
    task = block(service, "CriticalCheck criticalCheck(") if check else block(service, "Suggestion suggest(") + guide + block(service, "Collectors.joining(\"\\n\")) + ")
    reminder = re.search(r'REMINDER = "(.*)";', model).group(1).replace("\\n", "\n")
    return block(model, "String RULES") + "\nTarea: " + task, reminder


def chat(system: str, reminder: str, data: dict, fields: dict, tokens: int) -> dict:
    """Una petición como las de LocalModel.java. Si la respuesta no se puede leer, los campos quedan en None."""
    schema = {"type": "object", "properties": fields, "required": list(fields), "additionalProperties": False}
    body = {"model": "qwen3:4b-instruct", "stream": False, "format": schema, "options": {"temperature": 0, "seed": 7, "num_ctx": 4096, "num_predict": tokens},
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": json.dumps(data, ensure_ascii=False) + reminder}]}
    request = urllib.request.Request(URL, json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=180) as response:
        content = json.load(response)["message"]["content"]
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        return dict.fromkeys(fields)


def ask(system: str, reminder: str, row: dict[str, str], check: bool) -> dict:
    data = {"asunto": row["titulo"], "descripcion": row["descripcion"], "activo": "", "indicadores": ""}
    answer = chat(system, reminder, data, CHECK if check else SUGGESTION, 160 if check else 220)
    kept = {"aviso": answer["resultado"] in DAMAGE} | answer if check else {key: answer[key] for key in ("categoria", "prioridad", "tema")}
    return {"id": row["id"], "estilo": row["estilo"]} | kept


def sample() -> list[dict[str, str]]:
    """Siempre los mismos cuatro textos por situación."""
    rng, by_id = random.Random(20261225), {}
    # Los lotes nuevos van al final para no alterar el sorteo de los anteriores.
    for row in sorted(texts(), key=lambda row: row["lote"]):
        by_id.setdefault(row["id"], []).append(row)
    return [row for rows in by_id.values() for row in rng.sample(rows, min(PER_SCENARIO, len(rows)))]


if __name__ == "__main__":
    path, check = Path(sys.argv[1]), "--aviso" in sys.argv
    use = next((arg.removeprefix("--uso=") for arg in sys.argv if arg.startswith("--uso=")), None)
    chosen = [row for row in sample() if use in (None, row["uso"])]
    random.Random(7).shuffle(chosen)
    done = {(r["id"], r["estilo"]) for r in map(json.loads, path.read_text(encoding="utf-8").splitlines())} if path.exists() else set()
    system, reminder = prompt(check)
    start = time.time()
    with path.open("a", encoding="utf-8") as file, ThreadPoolExecutor(WORKERS) as pool:
        for answer in pool.map(lambda row: ask(system, reminder, row, check), [r for r in chosen if (r["id"], r["estilo"]) not in done]):
            file.write(json.dumps(answer, ensure_ascii=False) + "\n")
            file.flush()
    print(f"{len(chosen)} textos en {time.time() - start:.0f} s")
