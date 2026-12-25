# IA local en Cyberdesk

Asistencia opcional con un modelo que se ejecuta en el propio equipo mediante [Ollama](https://ollama.com). No usa API key ni servicios externos: el contenido de los tickets no sale del servidor. Primera fase, 25 de diciembre de 2026.

## Qué hace

| Función | Cuándo actúa | Qué decide la persona |
| --- | --- | --- |
| Sugerir categoría y prioridad | Automática, al dejar de escribir en el alta de un ticket | Revisa y crea el ticket; sus elecciones no se sobrescriben |
| Avisar de un posible daño ya ocurrido | Automática, después de la sugerencia, si la prioridad no es ya Crítica | Pulsa **Cambiar a Crítica** o **No es crítica**; el aviso no cambia nada por sí solo |
| Resumir el ticket | Automática al crearlo y tras cada cambio; botón **Resumir ticket** para los anteriores | Puede pedir otro resumen |
| Redactar una nota | Solo con el botón **Redactar borrador con IA** | Corrige el texto y guarda el seguimiento |

La IA no crea tickets, no cambia estados y no escribe en el historial. Si está apagada o falla, el resto de la aplicación funciona igual.

## Activarla en desarrollo

Requiere Docker y, con esta configuración, una gráfica NVIDIA. El modelo ocupa 2,5 GB y usa unos 4,2 GB de memoria gráfica. En `.env`:

```properties
AI_ENABLED=true
CYBERDESK_OLLAMA_DIRECTORY=D:/Cyberdesk/ollama
```

```powershell
npm.cmd run ai:start
npm.cmd run ai:pull    # solo la primera vez
npm.cmd run backend:dev
```

`npm run ai:stop` detiene Ollama. Los modelos se guardan en la carpeta indicada; la imagen de Docker permanece en el disco de Docker.

| Variable | Valor inicial | Uso |
| --- | --- | --- |
| `AI_ENABLED` | `false` | Activa las funciones |
| `AI_AUTOMATIC` | `true` | Resúmenes automáticos; con `false` queda el botón |
| `AI_MODEL` | `qwen3:4b-instruct` | Modelo descargado en Ollama |
| `AI_BASE_URL` | `http://127.0.0.1:11435` | Dirección de Ollama. Apuntar a otro equipo le envía el contenido de los tickets |
| `CYBERDESK_OLLAMA_IMAGE` | `ollama/ollama:0.40.26` | Imagen de Ollama |

Las versiones de Ollama anteriores a 0.17.1 tienen una vulnerabilidad crítica ([CVE-2026-7482](https://osv.dev/vulnerability/CVE-2026-7482)). La verificación de esta fase se hizo con una imagen 0.12.10 ya instalada y accesible solo desde el propio equipo; **la imagen 0.40.26 no se ha probado todavía**.

## Cómo funciona

Angular llama a Spring Boot y este, mediante Spring AI 2.0.4, a Ollama. El navegador nunca se conecta al modelo.

| Ruta, bajo /api | Acceso | Resultado |
| --- | --- | --- |
| GET /ai/status | Sesión | `{enabled,automatic,model}` |
| POST /ai/suggestion | ADMIN, ANALYST | `{category,priority,reason}` |
| POST /ai/critical-check | ADMIN, ANALYST | `{possible,fact}` |
| GET /tickets/{id}/summary | Sesión | `{summary,stale,pending,automatic,model,generatedAt}` |
| POST /tickets/{id}/summary | ADMIN, ANALYST | Genera otro resumen |
| POST /tickets/{id}/note-draft | ADMIN, ANALYST | `{note}`; no se guarda |

El aviso es una segunda consulta porque, al pedirle la prioridad, el modelo deja en Alta muchos daños ya ocurridos. En ella no elige prioridad: resume el hecho y lo clasifica en un tipo de daño, un riesgo sin daño confirmado o un trámite. Si falla, el formulario lo dice y se puede continuar.

Errores: 503 `AI_DISABLED`, `AI_BUSY` o `AI_UNAVAILABLE`, y 502 `AI_INVALID` si la respuesta no se puede usar.

La migración V4 agrega `ticket_ai_summary`, con un resumen por ticket. Es texto derivado y reemplazable, separado del historial. El resumen automático se encola después de confirmar el cambio, por lo que un fallo del modelo no afecta al ticket. La cola está en memoria: lo pendiente se pierde al reiniciar y puede pedirse con el botón. Se atiende una petición a la vez.

## Seguridad

- El texto de un ticket puede contener órdenes dirigidas a la IA, por ejemplo en un correo de phishing. El modelo no tiene herramientas ni acceso a la base; solo devuelve texto.
- La categoría y la prioridad se validan contra las listas del sistema. **La IA nunca baja la prioridad por sí sola**: hace falta pulsar «Usar sugerencia». En las pruebas, un texto manipulado logró que un robo de datos se sugiriera como «Baja» antes de ajustar las instrucciones, y ningún ajuste lo descarta por completo.
- No se envían al modelo el solicitante, su correo ni los autores del historial. Sí se envían la descripción, los indicadores y las notas, que pueden contener datos personales.
- Ollama no pide contraseña. Por eso solo escucha en `127.0.0.1`; no debe publicarse en la red.
- Los fallos del modelo se registran sin el contenido del ticket.

## Verificación y límites

- Siete pruebas HTTP con PostgreSQL y un Ollama simulado, una prueba con la IA desactivada y doce pruebas de Angular.
- Modelo real, con 19 casos sintéticos en español: categoría esperada en 19 y prioridad en 15. Los cuatro restantes quedaron un nivel por debajo. Las instrucciones se ajustaron con estos mismos casos: **es una orientación, no una medida de precisión**.
- Medición posterior con 588 textos sintéticos de 154 situaciones que no se usaron para ajustar la sugerencia: acierta la categoría en 75 % y la prioridad en 60 %. En las 28 solicitudes operativas (reglas de firewall, VPN, Cortex XDR, WAF) acierta 64 % y 62 %, así que ambas deben revisarse siempre.
- El aviso, medido con 91 situaciones que no se usaron para redactarlo: detecta 52 de 61 textos críticos; la prioridad sugerida, por sí sola, reconoce 13. Avisa de más en 26 de 275 textos no críticos, sobre todo en casos de prioridad Alta. **Que no aparezca no garantiza que no haya daño.** Detalle en [ml/README.md](../ml/README.md).
- Con poca memoria libre, en el navegador la sugerencia tardó unos 4 segundos y el aviso otros 4.
- En una RTX 3050 de 6 GB, cada respuesta tardó entre 1,5 y 3 segundos; la primera, con el modelo sin cargar, unos 16.
- Los resúmenes pueden contener imprecisiones. En una prueba escribió «contraseña recuperada» en lugar de «restablecida».
- Recorrido en navegador del alta, el resumen y el borrador, en claro a 1280 px y en oscuro a 360 px. No es una auditoría de accesibilidad.

Pendiente: incluir Ollama en `compose.deploy.yml` (el despliegue HTTPS todavía no tiene IA), probar la imagen actualizada, evaluar con casos propios anonimizados y medir con varios usuarios.
