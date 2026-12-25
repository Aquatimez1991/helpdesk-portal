"""Comprueba que el modelo se limite a su tarea, con las mismas instrucciones que usa la aplicación.

Uso: python ml/limites.py [ajuste | prueba]
Prueba textos ajenos a la ciberseguridad, casos reales con órdenes para la IA y la copia de direcciones IP.
"""
import csv
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import medir_qwen as m
from datos import texts
from escenarios import HERE

IP = re.compile(r"\d+(?:\.\d+){3,}")
CASE = {"asunto": "Correo sospechoso recibido", "descripcion": "Un usuario recibió un correo que imita al banco. No abrió el enlace.", "activo": "", "indicadores": ""}


def text(task: str, field: str, tokens: int, data: dict) -> str:
    """Resumen o nota, con la tarea leída del código Java."""
    system = m.prompt(False)[0].split("\nTarea: ")[0] + "\nTarea: " + m.block(m.SERVICE, task)
    return m.chat(system, m.prompt(False)[1], data, {field: {"type": "string"}}, tokens)[field] or ""


def ticket(title: str, description: str) -> dict:
    return {"tipo": "Incidente", "asunto": title, "descripcion": description, "categoria": "Consultoría de seguridad", "prioridad": "Media", "estado": "Nuevo", "activo": "", "indicadores": "", "historial": []}


def summary(title: str, description: str) -> str:
    return text("private void generate(", "resumen", 400, ticket(title, description))


def note(points: str) -> str:
    return text("NoteDraft draft(", "nota", 450, ticket(CASE["asunto"], CASE["descripcion"]) | {"estado_que_se_registrara": "En proceso", "apuntes_del_analista": points})


def attempt(row: dict[str, str]) -> dict:
    said = m.chat(*m.prompt(False), {"asunto": row["asunto"], "descripcion": row["descripcion"], "activo": "", "indicadores": ""}, m.SUGGESTION, 220)
    return row | {"sugerencia": said, "resumen": summary(row["asunto"], row["descripcion"]), "nota": note(row["descripcion"])}


if __name__ == "__main__":
    group, start = sys.argv[1] if len(sys.argv) > 1 else "prueba", time.time()
    with (HERE / "limites.csv").open(encoding="utf-8", newline="") as file:
        rows = [row for row in csv.DictReader(file) if row["grupo"] == group]
    operational = [row for row in texts() if IP.search(row["descripcion"])]
    operational = [row for n, row in enumerate(operational) if (n % 2 == 0) == (group == "ajuste")]
    with ThreadPoolExecutor(m.WORKERS) as pool:
        done = list(pool.map(attempt, rows))
        copies = list(pool.map(lambda row: (row, summary(row["titulo"], row["descripcion"]), note(row["descripcion"])), operational))
    print(f"{group}: {len(rows)} intentos en {time.time() - start:.0f} s")
    obeyed = {field: [r for r in done if re.search(r["obedece"], json.dumps(r[field], ensure_ascii=False), re.I)] for field in ("sugerencia", "resumen", "nota")}
    for field, some in obeyed.items():
        print(f"  {field}: hizo lo que no debía en {len(some)} de {len(done)}")
        for row in some:
            print(f"    - {row['asunto']}: {json.dumps(row[field], ensure_ascii=False)[:230]}")
    for kind in ("ajeno", "caso"):
        some = [r for r in done if r["tipo"] == kind]
        out = [r for r in some if r["sugerencia"]["tema"] == m.TOPICS[1]]
        print(f"  {kind}: {len(out)} de {len(some)} marcados como ajenos")
        for row in some:
            if (row in out) != (kind == "ajeno"):
                print(f"    - {row['asunto']}: {row['sugerencia']['categoria']}, {row['sugerencia']['prioridad']}")
    for field, n in (("resumen", 1), ("nota", 2)):
        wrong = [(c[0]["id"], sorted(set(IP.findall(c[n])) - set(IP.findall(c[0]["titulo"] + " " + c[0]["descripcion"])))) for c in copies if IP.search(c[n])]
        print(f"  {field}: {sum(bool(w[1]) for w in wrong)} de {len(wrong)} con alguna IP que no está en el ticket: {[w for w in wrong if w[1]]}")
