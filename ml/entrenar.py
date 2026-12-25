"""Entrena el clasificador, elige la variante por validación cruzada y la compara con Qwen en los escenarios reservados.

Uso: python ml/entrenar.py CARPETA_DEL_MODELO_BASE [respuestas de medir_qwen.py]
"""
import json
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import make_pipeline, make_union
from tokenizers import Tokenizer

from datos import texts
from escenarios import PRIORITIES, categories

SEED, FOLDS, REPEATS = 7, 7, 2
MAX_TOKENS, PAD = 512, 1
TARGETS = {"categoria": categories(), "prioridad": PRIORITIES}


def join(row: dict[str, str]) -> str:
    return f"{row['titulo']}\n{row['descripcion']}"


def embed(rows: list[dict[str, str]], folder: Path) -> np.ndarray:
    """Un vector por texto con multilingual-e5-small: media de los tokens, normalizada, como indica su ficha."""
    tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json")).compile()
    session = ort.InferenceSession(str(folder / "model_int8.onnx"), providers=["CPUExecutionProvider"])
    names = {i.name for i in session.get_inputs()}
    order, out = np.argsort([len(join(r)) for r in rows]), [None] * len(rows)
    for start in range(0, len(rows), 16):
        part = order[start:start + 16]
        tokens = [list(tokenizer.encode("query: " + join(rows[i])).ids)[:MAX_TOKENS] for i in part]
        width = max(map(len, tokens))
        ids = np.array([t + [PAD] * (width - len(t)) for t in tokens], dtype=np.int64)
        mask = np.array([[1] * len(t) + [0] * (width - len(t)) for t in tokens], dtype=np.int64)
        inputs = {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
        hidden = session.run(None, {k: v for k, v in inputs.items() if k in names})[0]
        vectors = (hidden * mask[..., None]).sum(1) / mask.sum(1, keepdims=True)
        for i, vector in zip(part, vectors / np.linalg.norm(vectors, axis=1, keepdims=True)):
            out[i] = vector
    return np.array(out)


def words(c: float):
    return make_pipeline(make_union(TfidfVectorizer(strip_accents="unicode", ngram_range=(1, 2), min_df=2, sublinear_tf=True),
                                    TfidfVectorizer(strip_accents="unicode", analyzer="char_wb", ngram_range=(3, 5), min_df=3, sublinear_tf=True)),
                         LogisticRegression(alpha=1 / c, class_weight="balanced", max_iter=2000))


def meaning(c: float):
    return LogisticRegression(alpha=1 / c, class_weight="balanced", max_iter=2000)


VARIANTS = {f"palabras C={c}": (words, "text", c) for c in (1, 10)} | {f"significado C={c}": (meaning, "vector", c) for c in (1, 10, 100)}


def probabilities(name: str, inputs: dict, y: np.ndarray, train, test, labels: list[str]) -> np.ndarray:
    build, key, c = VARIANTS[name]
    model = build(c).fit(inputs[key][train], y[train])
    return model.predict_proba(inputs[key][test])[:, [list(model.classes_).index(label) for label in labels]]


def scores(truth: np.ndarray, guess: np.ndarray, groups: np.ndarray, labels: list[str]) -> dict:
    """Los textos de un mismo escenario no son independientes: el intervalo se calcula sorteando escenarios."""
    hit, ids = truth == guess, np.unique(groups)
    per, rng = np.array([hit[groups == id].mean() for id in ids]), np.random.default_rng(SEED)
    sample = per[rng.integers(0, len(ids), (4000, len(ids)))].mean(1)
    out = {"acierto": hit.mean(), "desde": np.quantile(sample, .025), "hasta": np.quantile(sample, .975)}
    if labels is PRIORITIES:
        distance = np.array([labels.index(g) - labels.index(t) for t, g in zip(truth, guess)])
        out |= {"por_debajo": (distance > 0).mean(), "por_encima": (distance < 0).mean(), "dos_o_mas": (abs(distance) > 1).mean()}
    return out


def show(name: str, s: dict) -> None:
    extra = f"  por debajo {s['por_debajo']:.0%}  por encima {s['por_encima']:.0%}  a dos o más niveles {s['dos_o_mas']:.0%}" if "por_debajo" in s else ""
    print(f"  {name:32} {s['acierto']:.1%}  [{s['desde']:.0%} a {s['hasta']:.0%}]{extra}")


if __name__ == "__main__":
    rows = texts()
    inputs = {"text": np.array([join(r) for r in rows], dtype=object), "vector": embed(rows, Path(sys.argv[1]))}
    groups, use = (np.array([r[key] for r in rows]) for key in ("id", "uso"))
    train, test = np.where(use == "Entrenamiento")[0], np.where(use == "Prueba")[0]
    qwen = {(r["id"], r["estilo"]): r for r in map(json.loads, Path(sys.argv[2]).read_text(encoding="utf-8").splitlines())} if len(sys.argv) > 2 else {}
    asked = np.array([(r["id"], r["estilo"]) in qwen for r in rows])

    for target, labels in TARGETS.items():
        y = np.array([r[target] for r in rows])
        print(f"\n== {target}: validación cruzada con escenarios completos fuera ({len(np.unique(groups[train]))} escenarios)")
        cross = {name: np.zeros((len(rows), len(labels))) for name in VARIANTS}
        for repeat in range(REPEATS):
            for a, b in StratifiedGroupKFold(FOLDS, shuffle=True, random_state=SEED + repeat).split(train, y[train], groups[train]):
                for name in VARIANTS:
                    cross[name][train[b]] += probabilities(name, inputs, y, train[a], train[b], labels) / REPEATS
        for w in [n for n in VARIANTS if VARIANTS[n][1] == "text"]:
            for m in [n for n in VARIANTS if VARIANTS[n][1] == "vector"]:
                cross[f"{w} + {m}"] = (cross[w] + cross[m]) / 2
        result = {name: scores(y[train], np.array(labels)[p[train].argmax(1)], groups[train], labels) for name, p in cross.items()}
        for name, s in result.items():
            show(name, s)
        best = max(result, key=lambda name: result[name]["acierto"])
        if qwen:
            some = train[asked[train]]
            print(f"  -- mismos {len(some)} textos que Qwen")
            show("elegida: " + best, scores(y[some], np.array(labels)[cross[best][some].argmax(1)], groups[some], labels))
            show("Qwen", scores(y[some], np.array([qwen[rows[i]["id"], rows[i]["estilo"]][target] for i in some]), groups[some], labels))

        print(f"== {target}: prueba reservada ({len(np.unique(groups[test]))} escenarios), con «{best}»")
        p = np.mean([probabilities(name, inputs, y, train, test, labels) for name in best.split(" + ")], axis=0)
        guess = np.array(labels)[p.argmax(1)]
        show("los 12 textos", scores(y[test], guess, groups[test], labels))
        if qwen:
            some = asked[test]
            show("mismos textos que Qwen", scores(y[test][some], guess[some], groups[test][some], labels))
            show("Qwen", scores(y[test][some], np.array([qwen[rows[i]["id"], rows[i]["estilo"]][target] for i in test[some]]), groups[test][some], labels))
