"""Entrena el clasificador, elige la variante por validación cruzada y la compara con Qwen en las situaciones reservadas.

Uso: python ml/entrenar.py CARPETA_DEL_MODELO_BASE qwen.jsonl aviso.jsonl [categoria | prioridad]
Sin el último argumento hace las dos; por separado se pueden ejecutar a la vez.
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
WEIGHTS = (.05, .1, .15, .2, .3, .4, .5)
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


def probabilities(name: str, inputs: dict, y: np.ndarray, groups: np.ndarray, train, test, labels: list[str]) -> np.ndarray:
    """Cada situación pesa lo mismo, tenga 12 textos o 4."""
    build, key, c = VARIANTS[name]
    model, (_, where, count) = build(c), np.unique(groups[train], return_inverse=True, return_counts=True)
    weight = len(train) / len(count) / count[where]
    model.fit(inputs[key][train], y[train], **({"logisticregression__sample_weight": weight} if hasattr(model, "steps") else {"sample_weight": weight}))
    return model.predict_proba(inputs[key][test])[:, [list(model.classes_).index(label) for label in labels]]


def mixed(name: str, *args) -> np.ndarray:
    return np.mean([probabilities(part, *args) for part in name.split(" + ")], axis=0)


def scores(truth: np.ndarray, guess: np.ndarray, groups: np.ndarray, labels: list[str]) -> dict:
    """Los textos de una situación no son independientes: se promedia por situación y el intervalo sortea situaciones."""
    ids, rng = np.unique(groups), np.random.default_rng(SEED)
    per = np.array([(truth == guess)[groups == id].mean() for id in ids])
    sample = per[rng.integers(0, len(ids), (4000, len(ids)))].mean(1)
    out = {"acierto": per.mean(), "desde": np.quantile(sample, .025), "hasta": np.quantile(sample, .975)}
    if labels is PRIORITIES:
        distance = np.array([labels.index(g) - labels.index(t) for t, g in zip(truth, guess)])
        out |= {"por_debajo": (distance > 0).mean(), "por_encima": (distance < 0).mean(), "dos_o_mas": (abs(distance) > 1).mean()}
    return out


def difference(title: str, new: np.ndarray, old: np.ndarray, groups: np.ndarray, part: np.ndarray) -> None:
    """Cambio en el acierto por situación, con los mismos textos en ambos lados."""
    ids, hit = np.unique(groups[part]), new.astype(float) - old
    change = np.array([hit[part][groups[part] == id].mean() for id in ids])
    sample = change[np.random.default_rng(SEED).integers(0, len(ids), (4000, len(ids)))].mean(1)
    print(f"  {title} en {len(ids)} situaciones: {change.mean():+.1%} [{np.quantile(sample, .025):+.1%} a {np.quantile(sample, .975):+.1%}]")


def agreement(truth: np.ndarray, own: np.ndarray, qwen: np.ndarray) -> None:
    same = own == qwen
    print(f"  propio y Qwen coinciden en {same.mean():.0%} y entonces aciertan {(own == truth)[same].mean():.0%}; si no coinciden, Qwen acierta {(qwen == truth)[~same].mean():.0%}")


def show(name: str, s: dict) -> None:
    extra = f"  por debajo {s['por_debajo']:.0%}  por encima {s['por_encima']:.0%}  a dos o más niveles {s['dos_o_mas']:.0%}" if "por_debajo" in s else ""
    print(f"  {name:34} {s['acierto']:.1%}  [{s['desde']:.0%} a {s['hasta']:.0%}]{extra}")


if __name__ == "__main__":
    rows = texts()
    inputs = {"text": np.array([join(r) for r in rows], dtype=object), "vector": embed(rows, Path(sys.argv[1]))}
    groups, use, batch = (np.array([r[key] for r in rows]) for key in ("id", "uso", "lote"))
    train, test = np.where(use == "Entrenamiento")[0], np.where(use == "Prueba")[0]
    qwen = {(r["id"], r["estilo"]): r for r in map(json.loads, Path(sys.argv[2]).read_text(encoding="utf-8").splitlines())}
    asked = np.array([(r["id"], r["estilo"]) in qwen for r in rows])
    alert = {(r["id"], r["estilo"]) for r in map(json.loads, Path(sys.argv[3]).read_text(encoding="utf-8").splitlines()) if r["aviso"]}
    warned = np.array([(r["id"], r["estilo"]) in alert for r in rows])

    for target, labels in TARGETS.items():
        if target not in (sys.argv[4:] or TARGETS):
            continue
        y, names = np.array([r[target] for r in rows]), np.array(labels)
        said = np.array([qwen[r["id"], r["estilo"]][target] if ok else labels[0] for r, ok in zip(rows, asked)])
        vote = (said[:, None] == names[None]).astype(float)

        print(f"\n== {target}: validación cruzada con situaciones completas fuera ({len(np.unique(groups[train]))})")
        cross = {name: np.zeros((len(rows), len(labels))) for name in VARIANTS}
        for repeat in range(REPEATS):
            for a, b in StratifiedGroupKFold(FOLDS, shuffle=True, random_state=SEED + repeat).split(train, y[train], groups[train]):
                for name in VARIANTS:
                    cross[name][train[b]] += probabilities(name, inputs, y, groups, train[a], train[b], labels) / REPEATS
        for w in [n for n in VARIANTS if VARIANTS[n][1] == "text"]:
            for m in [n for n in VARIANTS if VARIANTS[n][1] == "vector"]:
                cross[f"{w} + {m}"] = (cross[w] + cross[m]) / 2
        result = {name: scores(y[train], names[p[train].argmax(1)], groups[train], labels) for name, p in cross.items()}
        best = max(result, key=lambda name: result[name]["acierto"])
        some = train[asked[train]]
        blends = {w: scores(y[some], names[((1 - w) * cross[best] + w * vote)[some].argmax(1)], groups[some], labels) for w in WEIGHTS}
        weight = max(blends, key=lambda w: blends[w]["acierto"])
        show("propio: " + best, scores(y[some], names[cross[best][some].argmax(1)], groups[some], labels))
        show("Qwen", scores(y[some], said[some], groups[some], labels))
        for w, s in blends.items():
            show(f"combinado, peso de Qwen {w}" + (" (elegido)" if w == weight else ""), s)

        agreement(y[some], names[cross[best][some].argmax(1)], said[some])

        print(f"== {target}: prueba reservada")
        p = np.zeros((len(rows), len(labels)))
        p[test] = mixed(best, inputs, y, groups, train, test, labels)
        for title, part in (("todas", test), ("primer lote", test[batch[test] == "1"]), ("segundo lote", test[batch[test] == "2"]), ("tercer lote", test[batch[test] == "3"])):
            part = part[asked[part]]
            print(f" {title}: {len(np.unique(groups[part]))} situaciones, {len(part)} textos")
            own, both = names[p[part].argmax(1)], names[((1 - weight) * p + weight * vote)[part].argmax(1)]
            for name, guess in (("propio", own), ("Qwen", said[part]), ("combinado", both)):
                show(name, scores(y[part], guess, groups[part], labels))
            agreement(y[part], own, said[part])
        every = np.concatenate([some, test[asked[test]]])
        final = (1 - weight) * (cross[best] + p) + weight * vote  # Cada texto con la predicción de un modelo que no vio su situación
        blended = names[final.argmax(1)]
        difference("combinado menos Qwen", blended == y, said == y, groups, test[asked[test]])
        difference("combinado menos Qwen", blended == y, said == y, groups, every)
        if labels is PRIORITIES:
            critical = y[every] == "Crítica"
            for name, guess in (("Qwen", said), ("combinado", blended)):
                alone = guess[every] == "Crítica"
                both = alone | warned[every]
                print(f"  {name}: críticos {alone[critical].sum()} de {critical.sum()}, con el aviso {both[critical].sum()}; de más {alone[~critical].sum()} de {(~critical).sum()}, con el aviso {both[~critical].sum()}")

        print(f"== {target}: ¿ayuda entrenar con el tercer lote?")
        third, older = np.where(batch == "3")[0], train[batch[train] != "3"]
        for title, part in (("solicitudes operativas", third), ("reservadas anteriores", test[batch[test] != "3"])):
            without = np.zeros((len(rows), len(labels)))
            without[part] = mixed(best, inputs, y, groups, older, part, labels)
            before, after = (names[q.argmax(1)] == y for q in (without, cross[best] + p))
            difference(f"propio con él menos sin él, {title},", after, before, groups, part)
