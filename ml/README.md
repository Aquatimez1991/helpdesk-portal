# Clasificador de tickets: datos y resultados

Experimento del 25 de diciembre de 2026 para decidir si un modelo propio, entrenado con datos sintéticos, puede sustituir a Qwen al sugerir categoría y prioridad. Todos los tickets son ficticios. La aplicación no usa nada de esta carpeta.

**Resultado: el modelo propio no supera a Qwen y no se integra.**

## Datos

| Archivo | Contenido |
| --- | --- |
| [ESCENARIOS.md](ESCENARIOS.md) | 84 situaciones aprobadas, con categoría, prioridad y motivo. Se genera desde `escenarios.csv` |
| `textos/*.txt` | 1008 tickets: 12 formas de contar cada situación (formal, coloquial, muy breve, largo, con faltas, técnico, contado por otro, alarmado, restándole importancia, pregunta, cronológico y con pistas engañosas) |

63 situaciones se usan para entrenar y 21, elegidas al azar antes de empezar, solo para la prueba. Todos los textos de una situación van al mismo lado. Si se mezclan, la prueba da un 98 % en categoría y un 95 % en prioridad que no es real: el modelo reconoce la historia, no el problema.

## Modelo propio frente a Qwen

Mismos textos para ambos. Entre corchetes, el intervalo del 95 %.

| | Modelo propio | Qwen actual |
| --- | --- | --- |
| Categoría, 63 situaciones con validación cruzada | 64 % [54 a 73] | **81 %** [73 a 88] |
| Categoría, 21 situaciones reservadas | 70 % [57 a 82] | **86 %** [75 a 95] |
| Prioridad, 63 situaciones con validación cruzada | 49 % [40 a 58] | **64 %** [56 a 72] |
| Prioridad, 21 situaciones reservadas | 61 % [44 a 76] | **68 %** [55 a 80] |

El modelo propio promedia dos regresiones logísticas: una sobre las palabras y otra sobre los vectores de [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small). Se eligió entre once variantes sin mirar la prueba reservada.

Con las mismas situaciones, duplicar los textos de 324 a 648 mejoró la categoría menos de un punto. Pasar de 4 a 9 situaciones por categoría la mejoró de 50 % a 61 %. **Hacen falta más situaciones distintas, no más formas de contar las mismas.**

## Qué falla en Qwen y qué lo mejora

La medición mostró un problema que las 19 pruebas iniciales no revelaron: **Qwen reconoce como críticos solo 23 de 72 textos críticos**. El resto los deja casi siempre en Alta.

| Prueba reservada: 84 textos, 20 críticos | Acierto en prioridad | Críticos reconocidos | Falsos críticos |
| --- | --- | --- | --- |
| Qwen actual | 68 % | 7 | 2 |
| Con las situaciones resueltas como ejemplos (descartado) | 56 % | 7 | 0 |
| Preguntas sobre los hechos | 65 % | 10 | 1 |
| **Combinada** | **75 %** | **13** | **3** |

En «preguntas», el modelo no elige la prioridad: responde si ya hubo daño, si hay un peligro abierto y si alguien no puede trabajar, y los criterios aprobados la deciden. «Combinada» conserva la prioridad actual y la sube a Crítica solo cuando las preguntas indican daño ya ocurrido.

En los otros 252 textos, la combinada pasó de 64 % a 67 % y reconoció 36 de 52 críticos en vez de 16, pero también subió los falsos críticos de 2 a 21. Cuando las dos respuestas coinciden, aciertan entre el 81 % y el 85 %; sirve para mostrar cuánta confianza merece la sugerencia.

La combinada necesita dos respuestas del modelo por ticket. No está integrada en la aplicación.

## Límites

- Una sola fuente escribió las situaciones y los textos. Los tickets reales serán distintos: para saber cómo funciona de verdad hacen falta unos 60 casos escritos por personas y anonimizados.
- No subas tickets reales a este repositorio, que es público.
- Las preguntas las redactó quien escribió las situaciones, incluidas las reservadas. Su mejora puede ser algo optimista.
- Son pocas situaciones, por eso los intervalos son amplios.

## Repetirlo

Entorno y modelos fuera del repositorio, por ejemplo en `D:\Cyberdesk\ml`. Requiere `scikit-learn` 1.10, `onnxruntime` 1.32 y `tokenizers` 1.0; de [Xenova/multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small), `onnx/model_int8.onnx`, y de la ficha original, `onnx/tokenizer.json`.

```powershell
python ml/escenarios.py                                   # valida las situaciones y genera ESCENARIOS.md
python ml/datos.py                                        # valida los textos
python ml/medir_qwen.py D:/Cyberdesk/ml/qwen.jsonl        # con Ollama iniciado
python ml/medir_qwen.py D:/Cyberdesk/ml/qwen-ejemplos.jsonl --ejemplos
python ml/medir_qwen.py D:/Cyberdesk/ml/qwen-preguntas.jsonl --preguntas
python ml/comparar.py D:/Cyberdesk/ml/qwen.jsonl D:/Cyberdesk/ml/qwen-preguntas.jsonl
D:/Cyberdesk/ml/venv/Scripts/python ml/entrenar.py D:/Cyberdesk/ml/e5-small D:/Cyberdesk/ml/qwen.jsonl
```
