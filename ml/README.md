# Clasificador de tickets: datos y resultados

Experimento del 25 de diciembre de 2026 para decidir si un modelo propio, entrenado con datos sintéticos, puede sustituir a Qwen al sugerir categoría y prioridad. Todos los tickets son ficticios. La aplicación no usa nada de esta carpeta, pero el aviso de posible daño salió de estas mediciones.

**Resultado: el modelo propio no supera a Qwen y no se integra.**

## Datos

| Archivo | Contenido |
| --- | --- |
| [ESCENARIOS.md](ESCENARIOS.md) | 84 situaciones aprobadas y 42 propuestas, con categoría, prioridad y motivo. Se genera desde `escenarios.csv` |
| `textos/nuevos.txt` | 168 tickets de las 42 situaciones propuestas, 4 por situación. No se usan para entrenar hasta que se aprueben |
| Los demás `textos/*.txt` | 1008 tickets: 12 formas de contar cada situación (formal, coloquial, muy breve, largo, con faltas, técnico, contado por otro, alarmado, restándole importancia, pregunta, cronológico y con pistas engañosas) |

De las aprobadas, 63 situaciones se usan para entrenar y 21, elegidas al azar antes de empezar, solo para la prueba. Todos los textos de una situación van al mismo lado. Si se mezclan, la prueba da un 98 % en categoría y un 95 % en prioridad que no es real: el modelo reconoce la historia, no el problema.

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

## Aviso de posible daño ya ocurrido

La medición mostró que Qwen reconoce como críticos solo 23 de los 72 primeros textos críticos; el resto los deja casi siempre en Alta. Una segunda consulta clasifica el hecho en un tipo de daño, un riesgo sin daño confirmado o un trámite. Está integrada en el alta de tickets como aviso: la persona decide.

| Situaciones que no se usaron para redactarlo | Críticos sin el aviso | Críticos con el aviso | Avisos de más |
| --- | --- | --- | --- |
| 21 reservadas | 7 de 20 | **19 de 20** | 2 de 64 |
| 42 nuevas, pendientes de aprobación | 4 de 32 | **26 de 32** | 16 de 136 |

De los 18 avisos de más, 12 son casos de prioridad Alta, 4 de Media y 2 de Baja. La redacción se eligió entre tres usando solo las situaciones de entrenamiento, donde detecta 45 de 52 y avisa de más en 32 de 200.

## Qué sigue fallando

- **Daños contados de otra manera:** no detectó la mitad de los textos sobre el dominio secuestrado (RED-13) y sobre la extorsión con documentos robados (DAT-13).
- **Riesgos que parecen daño:** avisó de más con claves publicadas (VUL-14) y cuentas de administrador sin dueño (IDE-15).
- **Situaciones nuevas:** la categoría acertada baja a 66 % y la prioridad a 47 %. Las cifras anteriores eran más favorables porque las situaciones eran más típicas.
- **Orientación confundida con Protección de datos:** es el error de categoría más frecuente. Cambiar la guía de categorías del prompt no lo corrigió (81 % antes, 79 % después) y se descartó.

Otras pruebas descartadas: dar las situaciones resueltas como ejemplos bajó la prioridad de 68 % a 56 % en las reservadas. Ese código está en el commit `bff49e5`.

## Límites

- Una sola fuente escribió las situaciones y los textos. Los tickets reales serán distintos: para saber cómo funciona de verdad hacen falta unos 60 casos escritos por personas y anonimizados.
- No subas tickets reales a este repositorio, que es público.
- El aviso lo redactó quien escribió las situaciones, incluidas las reservadas. Su resultado puede ser algo optimista.
- Son pocas situaciones, por eso los intervalos son amplios.

## Repetirlo

Entorno y modelos fuera del repositorio, por ejemplo en `D:\Cyberdesk\ml`. Requiere `scikit-learn` 1.10, `onnxruntime` 1.32 y `tokenizers` 1.0; de [Xenova/multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small), `onnx/model_int8.onnx`, y de la ficha original, `onnx/tokenizer.json`.

```powershell
python ml/escenarios.py                                   # valida las situaciones y genera ESCENARIOS.md
python ml/datos.py                                        # valida los textos
python ml/medir_qwen.py D:/Cyberdesk/ml/qwen.jsonl        # sugerencia, con Ollama iniciado
python ml/medir_qwen.py D:/Cyberdesk/ml/aviso.jsonl --aviso
python ml/comparar.py D:/Cyberdesk/ml/qwen.jsonl D:/Cyberdesk/ml/aviso.jsonl
D:/Cyberdesk/ml/venv/Scripts/python ml/entrenar.py D:/Cyberdesk/ml/e5-small D:/Cyberdesk/ml/qwen.jsonl
```
