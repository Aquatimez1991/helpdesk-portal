"""Lee escenarios.csv y textos/*.txt. Cada texto es una de las 12 formas de contar un escenario.

Los de CON-01 a CON-12 están en CONS.txt porque Windows reserva el nombre CON.
"""
from collections import Counter
from pathlib import Path

from escenarios import HERE, load

STYLES = ["formal", "coloquial", "muy breve", "largo", "con faltas", "técnico", "contado por otro", "alarmado", "restándole importancia", "pregunta", "cronológico", "con pistas engañosas"]
# El segundo lote lleva menos textos: la medición mostró que más formas de contar lo mismo apenas ayudan.
# El tercero imita solicitudes operativas: campos, correos y registros. Todas las IP y los dominios son inventados.
SHORT_STYLES = ["coloquial", "largo", "restándole importancia", "con pistas engañosas"]

OPERATIONAL_STYLES = ["formulario", "correo", "datos pegados"]


def styles(scenario: dict[str, str]) -> list[str]:
    return {"1": STYLES, "2": SHORT_STYLES, "3": OPERATIONAL_STYLES}[scenario["lote"]]


def texts() -> list[dict[str, str]]:
    scenarios = {row["id"]: row for row in load()}
    out, errors, current = [], [], None
    for path in sorted((HERE / "textos").glob("*.txt")):
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if line.startswith("# "):
                current, position = line[2:].strip(), 0
                if current not in scenarios:
                    errors.append(f"{path.name}:{number}: {current} no existe en escenarios.csv")
            elif line.strip():
                title, separator, description = line.replace("\\n", "\n").partition(" | ")
                # Los mismos límites que el formulario de la aplicación.
                if not separator or not 6 <= len(title) <= 140 or not 12 <= len(description) <= 5000:
                    errors.append(f"{path.name}:{number}: asunto o descripción fuera de los límites")
                scenario = scenarios.get(current)
                if scenario and position < len(styles(scenario)):
                    out.append({"id": current, "estilo": styles(scenario)[position], "titulo": title, "descripcion": description,
                                "categoria": scenario["categoria"], "prioridad": scenario["prioridad"], "uso": scenario["uso"], "lote": scenario["lote"]})
                position += 1
    count = Counter(row["id"] for row in out)
    errors += [f"{id}: tiene {count[id]} textos y se esperaban {len(styles(row))}" for id, row in scenarios.items() if count[id] != len(styles(row))]
    errors += [f"Texto repetido: {text[:60]}" for text, n in Counter(f"{row['titulo']} {row['descripcion']}".casefold() for row in out).items() if n > 1]
    if errors:
        raise SystemExit("\n".join(errors))
    return out


if __name__ == "__main__":
    rows = texts()
    print(f"{len(rows)} textos correctos: {dict(Counter(row['uso'] for row in rows))}")
