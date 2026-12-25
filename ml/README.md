# Clasificador de tickets: datos y resultados

Experimento de diciembre de 2026 para decidir si un modelo propio, entrenado con datos sintéticos, puede sustituir a Qwen al sugerir categoría y prioridad. Todos los tickets son ficticios. La aplicación no usa nada de esta carpeta, pero el aviso de posible daño salió de estas mediciones.

**Resultado: el modelo propio mejoró al darle más situaciones, pero no supera a Qwen y no se integra.**

## Datos

| Archivo | Contenido |
| --- | --- |
| [ESCENARIOS.md](ESCENARIOS.md) | 126 situaciones aprobadas en dos lotes (84 y 42), con categoría, prioridad y motivo. Se genera desde `escenarios.csv` |
| `textos/operativos.txt` | 84 tickets de 28 situaciones **propuestas, sin aprobar**: solicitudes operativas en tres formatos (formulario, correo y datos pegados) |
| `textos/nuevos.txt` | 168 tickets del segundo lote, 4 por situación |
| Los demás `textos/*.txt` | 1008 tickets del primer lote, 12 formas de contar cada situación (formal, coloquial, muy breve, largo, con faltas, técnico, contado por otro, alarmado, restándole importancia, pregunta, cronológico y con pistas engañosas) |

91 situaciones se usan para entrenar y 35 solo para la prueba. Se sortearon antes de entrenar con cada lote. Todos los textos de una situación van al mismo lado. Si se mezclan, la prueba da un 98 % en categoría y un 95 % en prioridad que no es real: el modelo reconoce la historia, no el problema.

## Modelo propio frente a Qwen

Mismos textos para todos. Entre corchetes, el intervalo del 95 %.

| Acierto | Modelo propio | Qwen actual | Combinados |
| --- | --- | --- | --- |
| Categoría, 91 con validación cruzada | 70 % [63 a 77] | 74 % [67 a 81] | 77 % [71 a 83] |
| Categoría, 35 reservadas | 65 % [54 a 76] | **84 %** [76 a 91] | 82 % [74 a 90] |
| Prioridad, 91 con validación cruzada | 56 % [49 a 64] | 58 % [51 a 65] | 65 % [57 a 72] |
| Prioridad, 35 reservadas | 57 % [46 a 68] | 61 % [51 a 72] | **66 %** [57 a 75] |

El modelo propio promedia dos regresiones logísticas: una sobre las palabras y otra sobre los vectores de [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small). «Combinados» suma sus probabilidades y la respuesta de Qwen; el peso se eligió solo con las situaciones de entrenamiento.

- **La combinación no está demostrada.** Frente a Qwen, en las 126 situaciones cambia la prioridad en +5,8 puntos [0 a 12] y la categoría en +1,6 [−2 a 5].
- **Cuando ambos coinciden, se puede confiar más.** En categoría coinciden en 6 de cada 10 textos y aciertan el 92–93 %; si no coinciden, Qwen acierta el 46–69 %. En prioridad coinciden en 4 de cada 10 y aciertan el 75–85 %; si no, Qwen acierta el 43–46 %.
- **Más situaciones ayudan, cada vez menos.** De 21 a 78 situaciones, la categoría subió de 49 % a 66 % y la prioridad de 47 % a 54 %; las últimas 15 aportaron 3 y 2 puntos. Con el primer lote, duplicar los textos de 324 a 648 aportó menos de un punto.

## Aviso de posible daño ya ocurrido

La medición mostró que Qwen reconoce como críticos solo 23 de los 72 primeros textos críticos; el resto los deja casi siempre en Alta. Una segunda consulta clasifica el hecho en un tipo de daño, un riesgo sin daño confirmado o un trámite. Está integrada en el alta de tickets como aviso: la persona decide.

| Situaciones que no se usaron para redactarlo | Críticos sin el aviso | Críticos con el aviso | Avisos de más |
| --- | --- | --- | --- |
| 21 reservadas del primer lote | 7 de 20 | **19 de 20** | 2 de 64 |
| 42 del segundo lote | 4 de 32 | **26 de 32** | 16 de 136 |

De los 18 avisos de más, 12 son casos de prioridad Alta, 4 de Media y 2 de Baja. La redacción se eligió entre tres usando solo las 63 situaciones de entrenamiento del primer lote, donde detecta 45 de 52 y avisa de más en 32 de 200.

## Solicitudes operativas (tercer lote, sin aprobar)

Solo 1 de los 1176 textos anteriores llevaba una IP y 4 tenían campos. Este lote cubre ese hueco: reglas de firewall, VPN, excepciones y agentes de Cortex XDR, WAF, reportes de vulnerabilidades y registros pegados. Los tipos de solicitud salen de [PRD-MODULOS-CIBERSEGURIDAD.md](../docs/PRD-MODULOS-CIBERSEGURIDAD.md). Las IP públicas son de rangos reservados para documentación, las internas son inventadas y los dominios terminan en `.example`.

Qwen con esas 28 situaciones, según las etiquetas propuestas:

| Medida | Resultado |
| --- | --- |
| Categoría | 54 de 84, 64 % [49 a 80] |
| Prioridad | 52 de 84, 62 % [50 a 74] |
| Críticos sin el aviso / con el aviso | 2 de 9 / 7 de 9 |
| Avisos de más | 8 de 75: 5 en Alta, 3 en Media, 0 en Baja |

- **El formato no parece el problema.** La categoría acierta 19 de 28 en formularios, 18 en correos y 17 en datos pegados.
- **Falla el tema.** Los pedidos sobre el agente de protección y las consultas acaban a menudo en Protección de datos (7 de 12 y 5 de 12 textos).
- **La prioridad falla sobre todo hacia arriba en los trámites y hacia abajo en los críticos:** sube 11 de 33 textos de Baja y deja 7 de 9 críticos por debajo.

## Qué sigue fallando

- **Daños contados de otra manera:** no detectó la mitad de los textos sobre el dominio secuestrado (RED-13) y sobre la extorsión con documentos robados (DAT-13).
- **Riesgos que parecen daño:** avisó de más con claves publicadas (VUL-14) y cuentas de administrador sin dueño (IDE-15).
- **Situaciones menos típicas:** en el segundo lote, Qwen acierta el 66 % de las categorías y el 47 % de las prioridades, frente a 82 % y 65 % en el primero.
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
