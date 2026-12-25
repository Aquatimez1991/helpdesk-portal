"""Compara dos resultados de medir_qwen.py sobre los mismos textos. Uso: python ml/comparar.py antes.jsonl despues.jsonl

La línea «combinada» conserva la prioridad de «antes» y solo la sube a Crítica cuando «después» dice Crítica.
"""
import json
import random
import sys
from pathlib import Path

from datos import texts
from escenarios import PRIORITIES


def read(path: str) -> dict[tuple[str, str], dict]:
    return {(row["id"], row["estilo"]): row for row in map(json.loads, Path(path).read_text(encoding="utf-8").splitlines())}


def interval(per_scenario: list[float]) -> str:
    """Intervalo del 95 % sorteando escenarios: sus textos no son independientes entre sí."""
    rng = random.Random(7)
    means = sorted(sum(rng.choices(per_scenario, k=len(per_scenario))) / len(per_scenario) for _ in range(4000))
    return f"[{means[100]:+.0%} a {means[-101]:+.0%}]"


if __name__ == "__main__":
    truth = {(row["id"], row["estilo"]): row for row in texts()}
    before, after = read(sys.argv[1]), read(sys.argv[2])
    keys = sorted(before.keys() & after.keys())
    mixed = {key: {"prioridad": "Crítica" if after[key]["prioridad"] == "Crítica" else before[key]["prioridad"]} for key in keys}
    for use in ("Entrenamiento", "Prueba"):
        some = [key for key in keys if truth[key]["uso"] == use]
        ids = sorted({key[0] for key in some})
        if not some:
            continue
        print(f"\n{use}: {len(some)} textos de {len(ids)} escenarios")
        for target in ("categoria", "prioridad"):
            hits = [{key: run[key][target] == truth[key][target] for key in some} for run in (before, after)]
            change = [sum(hits[1][k] - hits[0][k] for k in some if k[0] == id) / sum(k[0] == id for k in some) for id in ids]
            print(f"  {target:10} {sum(hits[0].values()) / len(some):.1%} -> {sum(hits[1].values()) / len(some):.1%}  cambio {sum(change) / len(change):+.1%} {interval(change)}")
        level = PRIORITIES.index
        for name, run in (("antes", before), ("después", after), ("combinada", mixed)):
            gap = [level(run[k]["prioridad"]) - level(truth[k]["prioridad"]) for k in some if run[k]["prioridad"] in PRIORITIES]
            critical = [k for k in some if truth[k]["prioridad"] == "Crítica"]
            print(f"  {name:9} acierto {sum(g == 0 for g in gap) / len(some):.1%}, por debajo {sum(g > 0 for g in gap) / len(some):.0%}, por encima {sum(g < 0 for g in gap) / len(some):.0%}, a dos o más niveles {sum(abs(g) > 1 for g in gap) / len(some):.0%}, "
                  f"críticos reconocidos {sum(run[k]['prioridad'] == 'Crítica' for k in critical)} de {len(critical)}, falsos críticos {sum(run[k]['prioridad'] == 'Crítica' for k in some) - sum(run[k]['prioridad'] == 'Crítica' for k in critical)}")
        same = [k for k in some if before[k]["prioridad"] == after[k]["prioridad"]]
        print(f"  ambas coinciden en {len(same) / len(some):.0%} y entonces aciertan {sum(before[k]['prioridad'] == truth[k]['prioridad'] for k in same) / len(same):.0%}")
