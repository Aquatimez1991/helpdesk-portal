"""Comprueba escenarios.csv y genera ESCENARIOS.md para revisarlo. Uso: python ml/escenarios.py"""
import csv
import re
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
PRIORITIES = ["Crítica", "Alta", "Media", "Baja"]
PER_CATEGORY, PER_CATEGORY_PROPOSED = 12, 6
USES = ("Entrenamiento", "Prueba", "Propuesto")
SERVICE = HERE.parent / "backend/src/main/java/com/cyberdesk/tickets/TicketService.java"


def categories() -> list[str]:
    """Las categorías válidas son las del sistema, no una copia."""
    return re.findall(r'"([^"]+)"', re.search(r"CATEGORIES = List\.of\((.*?)\);", SERVICE.read_text(encoding="utf-8")).group(1))


def load() -> list[dict[str, str]]:
    with (HERE / "escenarios.csv").open(encoding="utf-8", newline="") as file:
        rows = list(csv.DictReader(file))
    errors = [f"{row['id']}: prioridad o tipo no válido" for row in rows if row["prioridad"] not in PRIORITIES or row["tipo"] not in ("Incidente", "Solicitud")]
    errors += [f"{row['id']}: faltan los hechos o el motivo" for row in rows if not row["hechos"].strip() or not row["motivo"].strip()]
    errors += [f"{key} repetido: {value}" for key in ("id", "hechos") for value, n in Counter(row[key] for row in rows).items() if n > 1]
    errors += [f"{row['id']}: el uso debe ser uno de {', '.join(USES)}" for row in rows if row["uso"] not in USES]
    for proposed, expected in ((False, PER_CATEGORY), (True, PER_CATEGORY_PROPOSED)):
        count = Counter(row["categoria"] for row in rows if (row["uso"] == "Propuesto") == proposed)
        if count != {name: expected for name in categories()}:
            errors.append(f"Se esperaban {expected} escenarios {'propuestos' if proposed else 'aprobados'} por categoría: {dict(count)}")
    if errors:
        raise SystemExit("\n".join(errors))
    return rows


def render(everything: list[dict[str, str]]) -> str:
    rows, proposed = ([row for row in everything if (row["uso"] == "Propuesto") == flag] for flag in (False, True))
    decisions = [row for row in rows if row["decision"]]
    out = [
        "# Escenarios para entrenar el clasificador de tickets", "",
        "Archivo generado desde `escenarios.csv` con `python ml/escenarios.py`. Todos los casos son ficticios.", "",
        "Los doce primeros de cada categoría se aprobaron el 25/12/2026. Para cambiar uno, edita `escenarios.csv`, ajusta sus textos en `textos/` y vuelve a entrenar.", "",
        "## Criterios de prioridad aprobados", "",
        "| Prioridad | Criterio |", "| --- | --- |",
        "| Crítica | Daño confirmado o en curso: archivos cifrados, datos robados, cuenta de administrador tomada, servicio esencial caído |",
        "| Alta | Aún sin daño grave, pero puede ocurrir pronto: contraseña entregada, malware detectado, equipo perdido con datos personales, fallo explotable desde Internet |",
        "| Media | Sospecha sin daño, o alguien que no puede trabajar |",
        "| Baja | Consulta o trámite que se puede planificar |", "",
        "El tono urgente no sube la prioridad. Ante la duda entre dos niveles se elige el más alto.",
        "La categoría indica qué originó el problema o qué se pide, no su consecuencia.", "",
        "Los marcados con ◆ se reservan para la prueba y no se usan para entrenar. Se eligieron al azar antes del primer entrenamiento.", "",
        "## Decisiones sobre casos dudosos", "",
        "| Caso | Hechos | Decisión |", "| --- | --- | --- |",
        *[f"| {row['id']} | {row['hechos']} | {row['decision']} |" for row in decisions], "",
        "## Reparto", "", "| Categoría | " + " | ".join(PRIORITIES) + " |", "| --- |" + " --- |" * len(PRIORITIES),
    ]
    count = Counter((row["categoria"], row["prioridad"]) for row in rows)
    out += [f"| {name} | " + " | ".join(str(count[name, p]) for p in PRIORITIES) + " |" for name in categories()]
    out.append("| **Total** | " + " | ".join(str(sum(count[name, p] for name in categories())) for p in PRIORITIES) + " |")
    for name in categories():
        out += ["", f"## {name}", "", "| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |", "| --- | --- | --- | --- | --- | --- |"]
        out += [f"| {r['id']}{' ◆' if r['uso'] == 'Prueba' else ''} | {r['prioridad']} | {r['tipo']} | {r['hechos']} | {r['motivo']} | {r['dificultad'] or '—'} |" for r in rows if r["categoria"] == name]
    if proposed:
        out += ["", f"## Propuestos, pendientes de aprobación ({len(proposed)})", "",
                "Todavía no se usan para entrenar. Indica el identificador y el cambio, por ejemplo «DAT-16 a Crítica».", "",
                "| Id | Categoría | Prioridad | Hechos | Por qué | Duda |", "| --- | --- | --- | --- | --- | --- |"]
        out += [f"| {r['id']} | {r['categoria']} | {r['prioridad']} | {r['hechos']} | {r['motivo']} | {r['decision'] or '—'} |" for r in proposed]
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    scenarios = load()
    (HERE / "ESCENARIOS.md").write_text(render(scenarios), encoding="utf-8", newline="\n")
    print(f"{len(scenarios)} escenarios correctos")
