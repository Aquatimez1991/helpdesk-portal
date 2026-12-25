"""Resume la sugerencia de Qwen y el aviso de posible daño. Uso: python ml/comparar.py sugerencia.jsonl aviso.jsonl"""
import json
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

from datos import texts
from escenarios import PRIORITIES


def read(path: str) -> dict[tuple[str, str], dict]:
    return {(row["id"], row["estilo"]): row for row in map(json.loads, Path(path).read_text(encoding="utf-8").splitlines())}


def rate(hits: dict[tuple[str, str], bool]) -> str:
    """Porcentaje con intervalo del 95 % sorteando escenarios: sus textos no son independientes entre sí."""
    groups = defaultdict(list)
    for (id, _), hit in hits.items():
        groups[id].append(hit)
    means, rng = [sum(g) / len(g) for g in groups.values()], random.Random(7)
    sample = sorted(sum(rng.choices(means, k=len(means))) / len(means) for _ in range(4000))
    return f"{sum(hits.values())} de {len(hits)} = {sum(hits.values()) / len(hits):.0%} [{sample[100]:.0%} a {sample[-101]:.0%}]"


if __name__ == "__main__":
    truth = {(row["id"], row["estilo"]): row for row in texts()}
    suggestion, check = read(sys.argv[1]), read(sys.argv[2])
    # El aviso se redactó mirando solo el entrenamiento del primer lote; el segundo es posterior.
    for title, batch, uses in (("Usadas para redactar el aviso", "1", ["Entrenamiento"]), ("Reservadas del primer lote", "1", ["Prueba"]), ("Segundo lote", "2", ["Entrenamiento", "Prueba"]),
                                 ("Tercer lote, solicitudes operativas", "3", ["Entrenamiento", "Prueba"])):
        keys = [key for key in suggestion if key in check and truth[key]["lote"] == batch and truth[key]["uso"] in uses]
        if not keys:
            continue
        real = {key: truth[key]["prioridad"] for key in keys}
        # La aplicación solo comprueba el daño cuando la sugerencia no es ya Crítica.
        before = {key: suggestion[key]["prioridad"] == "Crítica" for key in keys}
        after = {key: before[key] or check[key]["aviso"] for key in keys}
        critical = [key for key in keys if real[key] == "Crítica"]
        print(f"\n{title}: {len(keys)} textos de {len({key[0] for key in keys})} situaciones")
        print(f"  categoría acertada     {rate({key: suggestion[key]['categoria'] == truth[key]['categoria'] for key in keys})}")
        print(f"  prioridad acertada     {rate({key: suggestion[key]['prioridad'] == real[key] for key in keys})}")
        print(f"  críticos sin el aviso  {rate({key: before[key] for key in critical})}")
        print(f"  críticos con el aviso  {rate({key: after[key] for key in critical})}")
        for level in PRIORITIES[1:]:
            some = [key for key in keys if real[key] == level]
            print(f"  avisos de más en {level:6}{rate({key: after[key] for key in some})}")
        missed, extra = (Counter(key[0] for key in keys if (real[key] == "Crítica") == flag and after[key] != flag) for flag in (True, False))
        print(f"  críticos sin detectar: {dict(missed)}\n  avisos de más: {dict(extra)}")
        wrong = Counter((truth[key]["categoria"], suggestion[key]["categoria"]) for key in keys if suggestion[key]["categoria"] != truth[key]["categoria"])
        print("  confusiones de categoría: " + "; ".join(f"{a} -> {b} ({n})" for (a, b), n in wrong.most_common(4)))
