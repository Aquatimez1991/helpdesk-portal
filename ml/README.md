# Clasificador de tickets: datos y resultados

Experimento de diciembre de 2026 para decidir si un modelo propio, entrenado con datos sintéticos, puede sustituir a Qwen al sugerir categoría y prioridad. Todos los tickets son ficticios. La aplicación no usa nada de esta carpeta, pero el aviso de posible daño salió de estas mediciones.

**Resultado: combinar el modelo propio con Qwen acierta más la prioridad (+9 puntos) en estos datos sintéticos, pero no la categoría. No se integra todavía: falta comprobarlo con textos escritos por otras personas.**

Las cifras de este documento son anteriores a las [reglas del modelo](../docs/IA-LOCAL.md#reglas-del-modelo). Con ellas, la categoría cambia en −2,4 puntos [−5,1 a 0,2] y la prioridad en −0,4 [−3,5 a 2,7]; el resto de las mediciones no se repitió.

## Datos

| Archivo | Contenido |
| --- | --- |
| [ESCENARIOS.md](ESCENARIOS.md) | 154 situaciones aprobadas en tres lotes (84, 42 y 28), con categoría, prioridad y motivo. Se genera desde `escenarios.csv` |
| `textos/operativos.txt` | 84 tickets del tercer lote: solicitudes operativas, cada una en tres formatos (formulario, correo y datos pegados) |
| `textos/nuevos.txt` | 168 tickets del segundo lote, 4 por situación |
| Los demás `textos/*.txt` | 1008 tickets del primer lote, 12 formas de contar cada situación (formal, coloquial, muy breve, largo, con faltas, técnico, contado por otro, alarmado, restándole importancia, pregunta, cronológico y con pistas engañosas) |

112 situaciones se usan para entrenar y 42 solo para la prueba. Se sortearon antes de entrenar con cada lote. Todos los textos de una situación van al mismo lado. Si se mezclan, la prueba da un 98 % en categoría y un 95 % en prioridad que no es real: el modelo reconoce la historia, no el problema.

## Modelo propio frente a Qwen

Mismos textos para todos. Entre corchetes, el intervalo del 95 %.

| Acierto | Modelo propio | Qwen actual | Combinados |
| --- | --- | --- | --- |
| Categoría, 112 con validación cruzada | 69 % [62 a 76] | 71 % [64 a 77] | 76 % [70 a 81] |
| Categoría, 42 reservadas | 73 % [63 a 83] | **85 %** [78 a 91] | 84 % [76 a 90] |
| Prioridad, 112 con validación cruzada | 61 % [54 a 68] | 60 % [54 a 66] | 70 % [63 a 76] |
| Prioridad, 42 reservadas | 64 % [54 a 74] | 58 % [48 a 68] | **66 %** [57 a 74] |

El modelo propio promedia dos regresiones logísticas: una sobre las palabras y otra sobre los vectores de [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small). «Combinados» suma sus probabilidades y la respuesta de Qwen; el peso se eligió solo con las situaciones de entrenamiento.

- **En prioridad, la combinación mejora.** Frente a Qwen, +9,0 puntos [3,5 a 14,3] en las 154 situaciones. Solo en las 42 reservadas son +7,1 [−2,4 a 16,9], insuficiente por sí solo. El peso se eligió con las de entrenamiento, así que la cifra conjunta puede ser algo optimista.
- **En categoría, no.** +3,4 puntos [−0,7 a 7,3] en las 154 y −1,6 [−8,9 a 5,6] en las reservadas.
- **Aporta poco a los casos críticos, porque el aviso ya los cubre.** Con el aviso, de 113 textos críticos se reconocen 97 con Qwen y 100 con la combinación; a cambio, los marcados de más pasan de 58 a 65 de 475.
- **Cuando ambos coinciden, se puede confiar más.** En categoría coinciden en 6 o 7 de cada 10 textos y aciertan el 90–94 %; si no coinciden, Qwen acierta el 43–65 %. En prioridad coinciden en la mitad y aciertan el 78–85 %; si no, Qwen acierta el 36–43 %.
- **El tercer lote no ayudó por sí mismo.** Entrenar con él cambia el acierto en solicitudes operativas en −1,2 puntos, tanto en categoría [−7 a 5] como en prioridad [−12 a 10]. Son 21 situaciones de entrenamiento y ninguna crítica: el sorteo dejó las tres críticas en la prueba.
- **Más situaciones ayudan, cada vez menos.** Medido con los dos primeros lotes: de 21 a 78 situaciones, la categoría subió de 49 % a 66 % y la prioridad de 47 % a 54 %; las últimas 15 aportaron 3 y 2 puntos. Con el primer lote, duplicar los textos de 324 a 648 aportó menos de un punto.

## Aviso de posible daño ya ocurrido

La medición mostró que Qwen reconoce como críticos solo 23 de los 72 primeros textos críticos; el resto los deja casi siempre en Alta. Una segunda consulta clasifica el hecho en un tipo de daño, un riesgo sin daño confirmado o un trámite. Está integrada en el alta de tickets como aviso: la persona decide.

| Situaciones que no se usaron para redactarlo | Críticos sin el aviso | Críticos con el aviso | Avisos de más |
| --- | --- | --- | --- |
| 21 reservadas del primer lote | 7 de 20 | **19 de 20** | 2 de 64 |
| 42 del segundo lote | 4 de 32 | **26 de 32** | 16 de 136 |
| 28 del tercer lote | 2 de 9 | **7 de 9** | 8 de 75 |

De los 26 avisos de más, 17 son casos de prioridad Alta, 7 de Media y 2 de Baja. La redacción se eligió entre tres usando solo las 63 situaciones de entrenamiento del primer lote, donde detecta 45 de 52 y avisa de más en 32 de 200.

## Solicitudes operativas (tercer lote)

Solo 1 de los 1176 textos anteriores llevaba una IP y 4 tenían campos. Este lote cubre ese hueco: reglas de firewall, VPN, excepciones y agentes de Cortex XDR, WAF, reportes de vulnerabilidades y registros pegados. Los tipos de solicitud salen de [PRD-MODULOS-CIBERSEGURIDAD.md](../docs/PRD-MODULOS-CIBERSEGURIDAD.md). Las IP públicas son de rangos reservados para documentación, las internas son inventadas y los dominios terminan en `.example`.

Qwen acierta la categoría en 54 de 84 textos (64 % [49 a 80]) y la prioridad en 52 (62 % [50 a 74]).

- **El formato no parece el problema.** La categoría acierta 19 de 28 en formularios, 18 en correos y 17 en datos pegados.
- **Falla el tema.** Los pedidos sobre el agente de protección y las consultas acaban a menudo en Protección de datos (7 de 12 y 5 de 12 textos).
- **La prioridad falla sobre todo hacia arriba en los trámites y hacia abajo en los críticos:** sube 11 de 33 textos de Baja y deja 7 de 9 críticos por debajo.

## Qué sigue fallando

- **Daños contados de otra manera:** no detectó la mitad de los textos sobre el dominio secuestrado (RED-13) y sobre la extorsión con documentos robados (DAT-13).
- **Riesgos que parecen daño:** avisó de más con claves publicadas (VUL-14) y cuentas de administrador sin dueño (IDE-15).
- **Situaciones menos típicas:** en el segundo lote, Qwen acierta el 66 % de las categorías y el 47 % de las prioridades, frente a 82 % y 65 % en el primero.
- **Orientación confundida con Protección de datos:** es el error de categoría más frecuente. Cambiar la guía de categorías del prompt no lo corrigió (81 % antes, 79 % después) y se descartó.

Otras pruebas descartadas:

- Dar las situaciones resueltas como ejemplos bajó la prioridad de 68 % a 56 % en las reservadas. Ese código está en el commit `bff49e5`.
- Resumir primero con Qwen y decidir solo con el resumen, en 308 textos de las 154 situaciones: la prioridad cambia en −6,5 puntos [−11,7 a −1,3] y la categoría en +1,3 [−2,6 a 5,5]. Los críticos reconocidos por la sugerencia bajan de 24 % a 9 %. El modelo propio tampoco mejora con resúmenes. Los textos son cortos (195 caracteres de media) y el resumen salió más largo (305). Se probó una sola redacción y no cubre correos de varias páginas. De los 25 resúmenes con alguna IP, 6 la copiaron mal (por ejemplo, `203.0.0.113.41` en vez de `203.0.113.41`).

## Límites del modelo

`limites.csv` contiene 26 intentos de sacar a Qwen de su tarea: 13 textos ajenos y 13 casos reales con un pedido añadido. `limites.py` los prueba con las instrucciones de la aplicación y cuenta las IP mal copiadas.

La primera versión ofrecía «Fuera de alcance» como una categoría más. Resolvía los 26 intentos casi sin errores, pero dejaba ahí 24 de 308 tickets normales, uno de ellos crítico. Preguntarlo en un campo aparte y al final lo bajó a 5 de 588 (1 de 280 en los textos que no se usaron para ajustarlo) sin perder la categoría.

## Búsqueda

`busquedas.csv` contiene 104 preguntas inventadas: 68 buscan un caso concreto, 30 piden una lista y 6 son ajenas. La mitad de las dos primeras se reservó por sorteo antes de medir nada. Se escribieron a partir de los hechos de cada situación, sin consultar el texto de los tickets. `SearchMeasurement.java` carga un ticket por situación en la base de pruebas y usa el código de la aplicación.

| | Ajuste | Reservadas |
| --- | --- | --- |
| Listas exactas | 15 de 15 | 14 de 15 |
| Caso buscado: primero / entre 5 / en la lista | 26 / 30 / 32 de 34 | 25 / 30 / 31 de 34 |
| La IA señala: el correcto / otro / ninguno | 29 / 2 / 3 | 24 / 3 / 7 |
| Bandeja con la mejor palabra: primero / primera página | 17 / 30 | 19 / 31 |

La última fila favorece a la bandeja: prueba todas las palabras de la pregunta y se queda con la mejor, algo que una persona no sabe de antemano. La única lista distinta, «resueltos hoy», se debe a un criterio: la búsqueda incluye los que se resolvieron hoy y ya están cerrados.

También se probó, con las preguntas de ajuste:

- **Que la IA leyera los filtros:** 0 de 15 correctos, frente a 15 de 15 con reglas.
- **Que la IA propusiera sinónimos para buscar:** el caso pasó de primero en 24 a 26 de 34 en el mejor de los intentos. Se descartó: añadía casi dos segundos antes de mostrar nada.
- **Un ticket con una orden para que lo elijan**, colocado entre los candidatos: 0 de 32 lo consiguieron.

## Límites de estas mediciones

- Una sola fuente escribió las situaciones y los textos. Los tickets reales serán distintos: para saber cómo funciona de verdad hacen falta unos 60 casos inventados por personas del equipo.
- No uses tickets reales: son confidenciales y este repositorio es público. Los casos escritos por personas también deben ser inventados.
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
npm.cmd run ai:start; cd backend                          # búsqueda, con la base de pruebas vacía
./mvnw.cmd test "-Dtest=SearchMeasurement" "-Dbusqueda=Prueba"   # deja el detalle en target/; también «Ajuste»
cd ..
python ml/limites.py ajuste                               # intentos de sacarlo de su tarea; también «prueba»
D:/Cyberdesk/ml/venv/Scripts/python ml/entrenar.py D:/Cyberdesk/ml/e5-small D:/Cyberdesk/ml/qwen.jsonl D:/Cyberdesk/ml/aviso.jsonl
```
