# Backend de Cyberdesk

## Alcance y decisiones

Implementación del 1 de noviembre de 2026 (America/Lima). El usuario eligió **PostgreSQL con Spring Boot**. La API se desarrolla en el mismo repositorio e integra las funciones existentes de Angular.

| Decisión | Elección y consecuencia |
| --- | --- |
| Plataforma | Spring Boot 4.1.2, Java 21 como objetivo de compilación; ejecución verificada con JDK 25.0.5.0.2. Versión estable consultada en [Spring](https://spring.io/projects/spring-boot/) y su [compatibilidad](https://docs.spring.io/spring-boot/system-requirements.html). |
| Persistencia | PostgreSQL 18 (imagen resuelta a 18.6 en la verificación local). Relaciones, restricciones, transacciones y bloqueo de fila para escrituras concurrentes. |
| Acceso a datos | Spring JDBC y consultas parametrizadas. La estructura actual no necesita una capa ORM adicional. |
| Evolución del esquema | Flyway, con propietario separado de la cuenta de ejecución. No se recrean tablas al arrancar. |
| Identidad | Cuentas locales y sesiones con Spring Session JDBC. Cookies HttpOnly y CSRF para Angular siguiendo [Spring Security](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html). |
| Contraseñas | BCrypt, coste 12; al menos 12 caracteres y máximo 72 bytes UTF-8. Contraseñas temporales exigen cambio. |
| Despliegue inicial | Local, enlazado a loopback. Angular en desarrollo usa proxy; el JAR puede servir también los recursos estáticos. No se ha desplegado en un servidor externo. |

No se incluyen autenticación corporativa/OIDC, MFA, integración con correo, recuperación automática por correo, notificaciones push ni SLA institucional aprobado. Los tickets conservan evidencia textual; los contratos ahora admiten archivos documentales versionados, según la ampliación M01–M06 descrita abajo.

## Componentes y datos

`backend/src/main/java/com/cyberdesk` contiene `security` (sesión, contraseña, CSRF y límites), `users` (cuentas y permisos), `tickets` (casos y seguimiento) y `api` (errores, salud y entrega de la SPA). `backend/src/main/resources/db/migration` contiene las migraciones SQL.

| Tabla | Contenido |
| --- | --- |
| `app_user` | UUID, identidad, correo normalizado, hash, rol, estado y versión de credenciales |
| `ticket` | Número secuencial `CYB-n`, datos del caso, responsable, fechas y versión de edición |
| `ticket_study_code` | Código al azar que sustituye al número del ticket en la exportación con códigos |
| `ticket_event` | Eventos de cada caso, orden de inserción, actor autenticado y descripción |
| `audit_event` | Accesos exitosos y cambios administrativos o de tickets, sin contraseñas |
| `auth_rate` | Contadores de intentos de acceso por cuenta e IP, identificados mediante hash |
| `spring_session`, `spring_session_attributes` | Sesiones persistidas y atributos mínimos de identidad |

No hay datos ficticios insertados al iniciar la aplicación. La cuenta inicial se crea solo cuando no existen usuarios y se configuran las variables `BOOTSTRAP_*`. Después, los administradores crean cuentas desde Equipo.

## Permisos

| Acción | Administrador | Analista | Consulta |
| --- | --- | --- | --- |
| Leer tickets, actividad y equipo; exportar | Sí | Sí | Sí |
| Registrar, asignar, priorizar y actualizar tickets | Sí | Sí | No |
| Crear usuarios, cambiar roles, desactivar, restablecer contraseña | Sí | No | No |
| Consultar auditoría administrativa `/api/audit` | Sí | No | No |
| Exportar datos con códigos y sus equivalencias `/api/study` | Sí | No | No |
| Cambiar contraseña propia y cerrar sesión | Sí | Sí | Sí |

El servidor carga la cuenta actual en cada petición, comprobando activación y versión de credenciales. Cambiar contraseña, restablecerla o modificar permisos invalida sesiones anteriores en su siguiente petición. No se puede retirar el propio permiso de administrador ni dejar el equipo sin un administrador activo.

## Contrato HTTP

Base: `/api`. Los cuerpos son JSON y los campos desconocidos se rechazan. Salvo salud, CSRF y acceso, se exige una sesión válida. Antes de una escritura se obtiene `/api/csrf` y se envía la cookie con el encabezado `X-XSRF-TOKEN` correspondiente. También se exige CSRF al iniciar sesión. Tras entrar, salir o cambiar contraseña, el cliente obtiene un nuevo token.

| Método y ruta | Resultado |
| --- | --- |
| `GET /health` | `{ "status": "UP" }`; 503 si la base no responde |
| `GET /csrf` | 204 y cookie CSRF |
| `POST /auth/login` | `{email,password}` → `{user}` y cookie de sesión |
| `GET /auth/session` | `{user}` de la cuenta autenticada |
| `POST /auth/logout` | Invalida sesión, 204 |
| `POST /auth/password` | `{currentPassword,newPassword}`; invalida sesiones, 204 |
| `GET /workspace` | Snapshot consistente `{tickets,users,serverTime}` con historial completo |
| `GET /tickets` | `{tickets,total,page,limit}`; búsqueda, filtros y paginación |
| `POST /search` | Búsqueda con una pregunta en español; ver [abajo](#búsqueda-con-una-pregunta) |
| `GET /tickets/{id}` | Ticket completo con eventos y versión |
| `POST /tickets` | Crea ticket, 201 |
| `PATCH /tickets/{id}` | Aplica seguimiento y devuelve ticket confirmado |
| `GET /users` | `{users}` sin hashes ni contraseñas |
| `POST /users` | `{name,email,password,role}`; crea cuenta temporal, 201 |
| `PATCH /users/{uuid}` | `{role,active}`; modifica acceso e invalida sesiones |
| `POST /users/{uuid}/password` | `{password}` temporal; invalida sesiones, 204 |
| `GET /audit?page=1&limit=50` | Auditoría administrativa paginada |
| `POST /study/export` | `{from,to,morning,afternoon,night,horizonHours}`; filas con códigos, sin datos personales |
| `POST /study/equivalences` | `{from,to}`; qué ticket corresponde a cada código |

Roles del contrato: `ADMIN`, `ANALYST`, `VIEWER`.

Ejemplo de creación:

```json
{
  "title": "Investigar correo reportado",
  "description": "Se reportó un mensaje que solicita credenciales de acceso.",
  "kind": "Incidente",
  "category": "Phishing",
  "priority": "Alta",
  "assigneeId": "",
  "requester": "Persona solicitante",
  "requesterEmail": "persona@organizacion.example",
  "asset": "Buzón corporativo",
  "evidence": "Indicadores tratados como texto",
  "channel": "Correo",
  "receivedAt": "2026-12-25T14:05:00Z",
  "officialTicket": "",
  "nextAction": "Revisar las cabeceras del mensaje"
}
```

Los campos `asset`, `evidence`, `assigneeId`, `officialTicket` y `nextAction` admiten cadena vacía, pero deben enviarse. `requesterEmail` solo puede ir vacío cuando el canal no es Correo. Un responsable debe ser una cuenta activa con rol `ADMIN` o `ANALYST`.

Ejemplo de seguimiento:

```json
{
  "status": "En análisis",
  "priority": "Alta",
  "assigneeId": "",
  "note": "Se inició la revisión de las cabeceras del mensaje.",
  "officialTicket": "MDA-000123",
  "nextAction": "Pedir al área la confirmación de los equipos afectados",
  "firstActionAt": "2026-12-25T14:20:00Z",
  "version": 1
}
```

El cliente no puede definir ID, actor, eventos ni fechas. Los límites de tamaño se corresponden con los formularios: asunto 6–140, descripción 12–5000, solicitante 2–100, correo hasta 254, activo hasta 200, evidencia hasta 2000, nota hasta 3000, ticket oficial hasta 40 y siguiente acción hasta 300 caracteres. Se rechazan entradas vacías tras quitar espacios.

`GET /tickets` admite `q`, `kind`, `priority`, `status`, `scope` (`active`, `resolved`, `overdue`, `soon`), `mine=true`, `sort` (`recent`, `priority`, `due`), `page` y `limit` (1–100). El filtro `q` también busca en el ticket oficial y la siguiente acción, y trata los comodines SQL como texto. El snapshot permite conservar los gráficos del frontend; su evolución a agregados y consultas remotas se describe en [FRONTEND.md](FRONTEND.md).

Errores:

```json
{ "error": { "code": "STALE_TICKET", "message": "Otra persona actualizó este ticket. Actualiza los datos y revisa el cambio antes de guardar." } }
```

Se usan 400 (validación), 401 (acceso), 403 (permisos/CSRF o contraseña temporal), 404 (recurso), 409 (conflicto), 413 (cuerpo mayor que 64 KiB), 415 (tipo de contenido), 429 (intentos de acceso) y 500 (error interno sin detalles sensibles).

## Seguimiento y concurrencia

Se conservan las transiciones de la fase anterior: Nueva → En análisis; En análisis → En espera o Resuelta; En espera → En análisis o Resuelta; Resuelta → En análisis o Cerrada; Cerrada → En análisis.

Resolver o cerrar exige una nota de al menos 12 caracteres. Se rechazan guardados sin cambios ni notas. Reabrir limpia `resolvedAt` y conserva todos los eventos. Cambiar la prioridad recalcula el objetivo desde la creación: Crítica 4 h, Alta 12 h, Media 24 h y Baja 72 h, todavía provisionales.

Cada actualización bloquea la fila con `SELECT FOR UPDATE`, compara la versión y guarda el cambio, eventos y registro administrativo en una transacción. Una versión anterior recibe 409; la transacción se revierte y no añade eventos parciales. Los números de ticket provienen de una secuencia PostgreSQL y pueden tener saltos normales por transacciones revertidas.

La cuenta `cyberdesk_app` no puede crear tablas, borrar tickets ni actualizar/eliminar eventos. Hay además triggers que rechazan alteraciones del historial. Esto protege frente a cambios desde la aplicación y errores de permisos; un propietario o superusuario de PostgreSQL conserva capacidad administrativa. No se presenta como auditoría criptográfica ni como certificación de cumplimiento.

## Búsqueda con una pregunta

`POST /search` recibe `{"question":"mis casos vencidos","skip":[]}`, con 2 a 300 caracteres. Solo lee: usa POST para que la pregunta no quede en direcciones ni registros de acceso. Lo pueden usar todos los roles, porque ya ven los mismos tickets.

| Campo de la respuesta | Contenido |
| --- | --- |
| `filters` | Filtros reconocidos, `{key,label}`. Para quitar uno se repite la pregunta con su `key` en `skip` |
| `words`, `exact` | Palabras y datos exactos que se buscaron |
| `missing` | Identificadores o datos exactos que no tiene ningún ticket |
| `ignored` | `filters` o `words` si hubo que retirarlos para encontrar algo |
| `total`, `results` | Total y resultados: hasta 15 con palabras, los más parecidos; hasta 50 en los demás casos |

Cada resultado incluye `matches` (palabras de la pregunta que contiene) y `excerpt`, donde los caracteres U+E000 y U+E001 encierran cada coincidencia. No se envía HTML.

`TicketQuestion` lee la pregunta con reglas fijas y `TicketSearch` ejecuta la consulta con parámetros. Un adjetivo filtra solo si describe a los casos: «casos vencidos» filtra; «certificado vencido» son palabras. Los datos exactos coinciden completos: `10.0.0.1` no encuentra `10.0.0.10`.

La migración V7 agrega la función `search_words` y un índice GIN sobre los mismos campos que revisa la bandeja. No cambia ninguna tabla ni requiere extensiones de PostgreSQL. No se ha medido con miles de tickets. La ayuda opcional de la IA está en [IA-LOCAL.md](IA-LOCAL.md#búsqueda-con-tus-palabras).

## Recepción, ticket oficial y siguiente acción

La migración V5 agrega cuatro datos al ticket para no perder de dónde vino una atención ni qué sigue:

| Campo | Reglas |
| --- | --- |
| `channel` | Mesa de Ayuda, Correo, Teléfono u Otro autorizado. Obligatorio al registrar; no se modifica después. |
| `receivedAt` | Hora en que se recibió el pedido, distinta de `createdAt`, que es la hora del registro. No puede ser futura (tolerancia de 2 minutos por diferencias de reloj) ni anterior a 365 días. No se modifica después. |
| `officialTicket` | Número del ticket en la mesa de ayuda oficial. Opcional al registrar y editable en el seguimiento. Un mismo número, sin distinguir mayúsculas, no puede vincularse a dos tickets: 409 `OFFICIAL_TICKET_LINKED` indica cuál lo tiene. |
| `nextAction` | Lo que corresponde hacer a continuación. Se vacía al resolver o cerrar, y el historial conserva las anteriores. |

Los tickets registrados antes de V5 quedan sin canal ni hora de recepción (`null`): no se deducen. El objetivo de atención se sigue calculando desde la creación. Cyberdesk no consulta ni modifica la mesa de ayuda oficial; solo guarda el número que escribe una persona.

## Primera atención

`firstActionAt` (migración V6) guarda cuándo una persona gestionó el caso por primera vez. La marca quien atiende: no se deduce de abrir el ticket, cambiar su estado ni enviar un acuse automático. Siempre se envía en el seguimiento, vacío si no se conoce.

- Debe estar entre la recepción y el momento actual (tolerancia de 2 minutos). Si el ticket no tiene hora de recepción, se acepta hasta un año antes del registro.
- Marcarla, corregirla o retirarla exige una nota de al menos 12 caracteres, y las tres acciones quedan en el historial.
- Resolver sin marcarla está permitido; la interfaz avisa de que falta.

## Exportación con códigos

Prepara las filas de la ficha de medición de la investigación. `POST /api/study/export` devuelve las solicitudes recibidas entre dos fechas de Lima (máximo 367 días). Solo contiene código, canal, turno, categoría, horas y respuestas Sí o No: nunca textos, nombres, correos, activos ni números de ticket.

- **Códigos:** cada ticket recibe uno al azar (`E-` y seis caracteres) la primera vez que se exporta y lo conserva. La cuenta de ejecución no puede modificarlos ni borrarlos.
- **Equivalencias:** se piden por separado y no deben salir de la entidad.
- **Turnos y seguimiento:** se indican en cada petición (inicio de mañana, tarde y madrugada; de 72 a 2160 horas). Un pedido recibido justo en el relevo pertenece al turno que empieza.
- **Situación en cada corte** (primer relevo, 24 y 72 horas): se reconstruye con el historial, no con el estado actual. Un corte que aún no llega queda vacío.
- **Auditoría:** cada exportación registra persona, periodo y cantidad de solicitudes.

Solo aparecen las solicitudes registradas en Cyberdesk. La exportación no reemplaza la revisión independiente de los canales, y la persona que audita completa la referencia de recepción y los criterios del historial.

## Configuración y operación

`npm run setup:local` crea `.env` con secretos aleatorios. Variables principales: `DB_URL`, `DB_USER`, `DB_OWNER`, `APP_DB_PASSWORD`, `POSTGRES_PASSWORD`, `SERVER_ADDRESS`, `SERVER_PORT`, `SESSION_COOKIE_SECURE` y `BOOTSTRAP_*`. Las variables `TEST_*` usan credenciales independientes. El archivo no debe versionarse.

En local, cookies Secure desactivadas por HTTP en loopback. Para alojar la aplicación se requiere HTTPS, `SESSION_COOKIE_SECURE=true`, configuración del proxy de confianza y una base respaldada. Mantén el frontend y `/api` bajo un mismo origen; no se habilitó CORS abierto. El script Windows desactiva los flags DEBUG/TRACE heredados para evitar trazas inesperadas. Los DTO de contraseñas redactan su representación textual.

Las sesiones vencen a las 8 horas como máximo y también tienen expiración por inactividad. Los intentos de acceso se limitan en PostgreSQL a 10 por cuenta y 30 por IP en una ventana de 15 minutos; 429 incluye `Retry-After`. La configuración Docker opcional usa Caddy y cabeceras reenviadas nativas de Tomcat, sin publicar directamente la API. Su alcance, certificados y límites de confianza están en [DESPLIEGUE.md](DESPLIEGUE.md).

El volumen `cyberdesk_data` persiste al detener PostgreSQL. `db-test` usa tmpfs y una base distinta; su contenido es descartable. No usar `docker compose down -v` para detener el entorno de trabajo, porque eliminaría el volumen de datos.

Para respaldar:

```powershell
powershell -NoProfile -File scripts/backup-db.ps1
```

El script guarda un dump PostgreSQL con índice comprobado, SHA-256 y metadatos en `output/backups`. `npm run db:verify-backup -- -Backup RUTA.dump` ensaya su restauración completa en un PostgreSQL sin red, puertos ni acceso al volumen de trabajo. Los resultados se guardan en `output/recovery`. El despliegue opcional incorpora respaldos periódicos y salud de la tarea; todavía requiere acordar retención y una copia protegida fuera del servidor. Procedimiento y recuperación en [DESPLIEGUE.md](DESPLIEGUE.md). Flyway ejecuta migraciones versionadas con el propietario y tiene `clean` deshabilitado; los cambios futuros deben añadirse como nuevas migraciones.

## Verificación

- Compilación Angular y empaquetado Spring Boot ejecutados localmente.
- **17 pruebas HTTP aprobadas** con PostgreSQL real y credenciales de ejecución limitadas: acceso, CSRF, roles, validación, cambios de contraseña, revocación, ciclo de ticket, búsqueda, paginación, concurrencia, cuerpo chunked y permisos SQL.
- **23 pruebas Angular aprobadas** con Vitest/jsdom: acceso, identidad, carga desde API, escrituras confirmadas, fallo de red, conflicto, limpieza de sesión, permisos, presentación, continuidad de notas y preferencia de tema. Se comprobó además la visualización del responsable desactivado.
- Playwright sobre la aplicación integrada y la base de pruebas: cambio inicial de contraseña, registro, seguimiento, rechazo de resolución sin nota, resolución y recarga, historial, exportación CSV, creación de una cuenta de consulta, acceso con esa cuenta y ausencia de controles de edición. La sesión persistió tras reiniciar Spring Boot.
- Bandeja, notificaciones, menú y acceso comprobados a 390 y 320 px, sin desbordamiento horizontal. La última comprobación no registró errores de ejecución de página ni violaciones de CSP. Capturas y resultados en `output/playwright/backend-*`.
- Verificación histórica inicial: respaldo de la base local e inspección del índice del dump. La etapa del 3 de diciembre añade un ensayo completo de restauración aislada; sus resultados y límites están en [DESPLIEGUE.md](DESPLIEGUE.md).
- `npm audit` se ejecuta sobre el árbol npm. No constituye un análisis de vulnerabilidades de Maven ni una evaluación de seguridad completa.

La consulta a OSV de 70 dependencias Maven de compilación/ejecución no devolvió avisos conocidos. Véanse los límites de esa consulta en [ACTUALIZACION-DEPENDENCIAS.md](ACTUALIZACION-DEPENDENCIAS.md). No se han medido carga de producción, recuperación ante desastre, compatibilidad con SSO ni una auditoría externa.

## Vínculos entre tickets y registros

Un ticket puede relacionarse con identidades, grupos, accesos, servidores, aplicaciones, equipos XDR, proveedores, contratos y servicios. La relación siempre la declara una persona: nunca se deduce de nombres, IP ni texto del ticket.

La migración V3 agrega `ticket_record_link`, con claves foráneas al ticket y a `operation_record`. Un vínculo no se borra: retirarlo cambia `active`, y puede reactivarse. Cada alta, retiro o reactivación incrementa la versión del ticket y agrega un `ticket_event` y un `audit_event` en la misma transacción.

| Método y ruta, bajo /api | Resultado |
| --- | --- |
| GET /tickets/{id}/links | Vínculos del ticket y su versión; `retired=true` incluye los retirados |
| PATCH /tickets/{id}/links | `{action,kind,recordId,reason,version}` con `action` `link` o `unlink`; devuelve el ticket confirmado |
| GET /operations/link-options | Registros vinculables según `kind` y búsqueda `q` |
| GET /operations/records/{kind}/{id}/tickets | Tickets relacionados con un registro |

Todos los roles consultan; solo ADMIN y ANALYST modifican. El motivo admite de 8 a 1000 caracteres. Las listas admiten `page` y `limit` (1–50). Una versión anterior del ticket recibe 409 `STALE_TICKET` y un vínculo ya vigente, 409 `LINK_ALREADY_ACTIVE`.

## IA local

Es opcional y está desactivada por defecto. Usa Spring AI con Ollama para resumir tickets, sugerir categoría y prioridad y redactar borradores. Rutas, configuración y límites en [IA-LOCAL.md](IA-LOCAL.md).

## Operaciones M01–M06

Ampliación autorizada el 4 de noviembre de 2026 para **todos los módulos nuevos**. Se reutilizan las sesiones, CSRF, roles, errores y JDBC existentes, sin nuevas dependencias. La revisión visual definitiva permanece pendiente. La API real inicia con inventarios vacíos; los fixtures anteriores solo se usan en pruebas aisladas.

### Persistencia y decisiones

V2 agrega registros tipados en `operation_record` con datos JSONB, clave compuesta tipo+ID, relaciones padre/hijo y vínculos `operation_link` con claves foráneas. Permite conservar el contrato visual heterogéneo sin un endpoint SQL genérico ni esquema dirigido por el cliente: cada comando admite campos y reglas expresos. Las restricciones únicas protegen referencias de proveedores/contratos, mes, fuente+agente e identidad de origen.

`operation_event` conserva usuario autenticado, instante de servidor, motivo y valores anteriores/registrados. Los eventos se agregan a la entidad principal (aplicación, contrato o agente) y se registran también en la auditoría administrativa. `operation_file` guarda bytes, nombre, MIME declarado y SHA-256 junto al documento. `service_check` conserva resultados HTTP por URL y momento. Eventos, archivos y comprobaciones tienen privilegios de solo lectura/inserción y triggers que impiden modificación/borrado. Los registros no tienen borrado físico desde la API.

Se usa una revisión global de operaciones: bloqueo de `operation_revision`, comparación de versión y escritura completa en una transacción. Una modificación concurrente recibe 409 `STALE_OPERATIONS`; no hay mezcla automática ni importación parcial. El GET usa aislamiento REPEATABLE READ. La revisión global simplifica las relaciones entre módulos a costa de conflictos entre ediciones independientes; deberá evaluarse una revisión por agregado con volúmenes mayores. No hay sincronización push.

### Contrato HTTP de operaciones

| Método/ruta, bajo /api | Comportamiento |
| --- | --- |
| GET /operations | Snapshot `{data,revision,batches,serverTime}` con inventarios, hijos, historial y última comprobación de la URL actual |
| POST /operations/commands | Comando JSON validado; devuelve snapshot confirmado |
| POST /operations/documents | Multipart: parte `command` con JSON de addContractDocument y parte opcional `file` |
| GET /operations/documents/{id}/file | Descarga autenticada como attachment, application/octet-stream, nosniff, no-store |
| POST /operations/services/{id}/check | HEAD de un destino autorizado; conserva resultado y devuelve snapshot |

Todos los roles pueden leer/descargar; solo ADMIN y ANALYST pueden escribir, importar, adjuntar o solicitar HEAD. Una contraseña temporal no puede consultar estos datos hasta cambiarse.

Sobre del comando:

```json
{"type":"addGroup","id":"","parentId":"","reason":"Crear agrupación de trabajo remoto","version":1,"data":{"name":"VPN Operaciones","description":"Grupo declarado por el equipo","sourceId":"VPN-OP"}}
```

La versión debe ser la recibida por GET. ID vacío crea un registro con UUID del servidor; las actualizaciones admitidas usan un ID existente. `parentId` identifica la aplicación o contrato en acciones hijas. No se aceptan actor, eventos ni fecha de recepción del cliente. Las fechas de fuente/declaradas se validan y se mantienen separadas de las de registro. Motivo: 8–1000 caracteres. Los textos se recortan y normalizan a NFC.

| Comandos | Datos principales |
| --- | --- |
| saveIdentity, addGroup, saveAccess | Identidad fuente/usuario/dominio, grupo y asignación con sujetos tipados. VPN exige identidad y grupo existentes |
| addServer, saveApplication | Responsables, IP opcional validada, entorno y servidores existentes |
| publication, retirePublication, addReport | Publicación con fuente/fechas; retiro de esa publicación; cada análisis agrega otro reporte con hallazgos. No sobrescriben reportes previos |
| confirmBatch | batch: file/source/observedAt/mapping/total; rows: line/original/values. Valores propuestos se ignoran: el servidor los deriva del original y el mapeo |
| reviewEndpoint | Decisión de revisión; conserva agente y observaciones |
| saveXdrMonth | month/installedCount/mode/source/reportDate/notes/equipmentKeys; el conteo de selección y la lista se derivan del inventario |
| saveSupplier, saveContract | Referencias, responsables, servicio, alcance y fechas válidas |
| saveDeliverable, saveExecutionReport | Contrato padre; recepción/conformidad coherentes e informes vinculados al mismo contrato |
| addContractDocument | Nueva versión, referencia o archivo, relación opcional con versión previa/entregable/informe del mismo contrato |
| saveService, observeService | URL HTTP(S) sin credenciales, responsable, posición/intervalo; revisión manual con fecha del servidor |

Los campos completos corresponden a los modelos TypeScript de `src/app/operations` y al validador explícito `OperationsService`. Se rechazan campos desconocidos y referencias cruzadas inválidas. Un estado de baja/retiro no ejecuta cambios en plataformas externas. Archivos y reportes documentales se agregan mediante nuevas versiones; una solicitud de alta con ID existente se rechaza.

### CSV y cortes XDR

El servidor vuelve a leer las columnas mapeadas de cada fila seleccionada. Conserva los originales mapeados, origen, lote, momento observado, usuario e IP; no conserva el CSV completo. Exige agente, hostname, fuente y fecha con zona por fila o común. Rechaza contradicciones entre activo/agente, hostname ambiguo de un agente nuevo, estados distintos para un mismo agente+momento y columnas repetidas. Otra instalación con el mismo hostname puede registrarse por separado si declara el mismo ID de activo y fuente que un registro existente; se conserva para revisión y no se fusiona ni elimina automáticamente. No crea cuentas de Cyberdesk.

La clave de observación normaliza fuente/agente/IP/instante/usuario/contexto. Reimportar la misma observación no crea otra. Una observación antigua amplía la cronología sin reemplazar la versión/conexión más reciente. El lote completo, sus observaciones y el historial se confirman atómicamente. Un lote sin cambios puede quedar auditado con applied=0. `total` es la cantidad de filas de origen declarada por el cliente; `applied` y los resultados de la selección los calcula el servidor. El mapeo y las filas no acreditan autenticidad de una exportación de consola.

Cada mes admite un corte y correcciones con historial. La selección agrupa por fuente+ID de activo; no se deduplican equipos por nombre/IP ni se confunden agentes con equipos. El corte guarda su lista/total independiente de futuras importaciones. Los registros sin activo no se incluyen en la selección; se permite un total agregado respaldado por un reporte. No se infiere instalación efectiva ni salud continua.

### Límites técnicos

Tickets mantienen 64 KiB por JSON. Operaciones permite 8 MiB por comando JSON, también con transferencia chunked. Archivos de contratos: 8 MiB; petición multipart completa: 9 MiB. Son límites iniciales de recursos, no una política de negocio o retención. Un CSV extenso se analiza localmente; si la selección excede 8 MiB debe reducirse y volver a comparar con la revisión actual. No hay almacenamiento de CSV completos ni reanudación automática por fragmentos.

Los archivos se sirven únicamente como adjuntos y no se interpretan en el servidor. El hash permite comparar bytes almacenados; no acredita autoría ni inocuidad del contenido. No hay extracción de PDF, firma electrónica, análisis antivirus de adjuntos, pagos o eliminación/retención institucional implementados.

### Operación de servicios

Las vistas de URL son solicitudes explícitas del navegador en iframe aislado. El CSP permite frame-src 'self' http: https: para los servicios registrados; las demás directivas se conservan. El destino puede bloquear incrustación por sus propias políticas, autenticación o contenido mixto. No se elimina el sandbox ni se eluden certificados o cabeceras del destino.

El botón **Comprobar HTTP** ejecuta una petición HEAD independiente desde Spring Boot. Por defecto ningún destino está autorizado. En `.env`, configura orígenes exactos e IP literales propias, luego reinicia el backend:

```properties
SERVICE_PROBE_TARGETS=https://portal.interno.example=10.0.0.20,http://10.0.0.30:8080=10.0.0.30
```

Para varias IP de un origen, separarlas con `|`. No incluir rutas ni credenciales. Un destino no configurado recibe 422 PROBE_NOT_CONFIGURED. Una resolución fuera de las IP configuradas recibe 422 PROBE_ADDRESS_CHANGED. Las IP privadas se admiten expresamente porque son servicios internos; la lista debe contener solo servidores administrados y autorizados por el equipo.

Se resuelve el hostname, se validan todas sus direcciones contra la lista y la conexión se fija a una IP validada. HTTPS valida cadena de confianza y nombre. No se envían cookies, credenciales ni cuerpos; no se siguen redirecciones. Tiempos de conexión/lectura: 3 segundos cada uno, respuesta inicial acotada a 1024 bytes, dos comprobaciones concurrentes por proceso y diez segundos entre comprobaciones del mismo registro. El resolvedor DNS del sistema tiene su propio tiempo de resolución; debe configurarse en el entorno. Una IP permitida es un límite de confianza: el propietario debe controlar también los vhosts/rutas publicados en ese servicio. Diseño basado en la [guía OWASP SSRF](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

El resultado indica respuesta/error HTTP o falta de respuesta, con código, fecha y duración. Un 302 se registra sin visitar Location; un 401/403 o 405 sigue siendo una respuesta HTTP que requiere interpretación. Un fallo de conexión/TLS se muestra sin detalles de infraestructura. Se mantienen todos los antecedentes y solo se muestra el último resultado si corresponde a la URL actual. Las revisiones visuales permanecen separadas. HEAD no es una prueba de la funcionalidad interna ni un monitor 24/7; la recarga automática de las ventanas requiere el navegador abierto en el módulo.

### Verificación de la ampliación

- 29 pruebas HTTP con PostgreSQL real: las 17 existentes más 12 flujos de operaciones, autenticación/roles/CSRF, historial, relaciones, documentos binarios, nuevas versiones, importación idempotente/cronológica/atómica, agentes diferentes de un mismo activo identificado, cortes derivados, concurrencia, límites JSON/multipart y HEAD autorizado sin redirecciones.
- 75 pruebas Angular: 65 anteriores más ocho de integración API, una de conservación de observaciones textuales de entregables y una de otra instalación de un activo identificado. Incluyen carga real vacía, confirmación remota, error/conflicto sin copia local, doble envío, cambio de sesión, permisos, multipart y actualización sin borrado.
- Navegador contra la API real y `cyberdesk_test`: identidad/grupo/asignación VPN, servidor/aplicación/publicación/reporte, importación de dos observaciones IP de distintos meses, conservación de la versión más reciente, dos cortes mensuales independientes, proveedor/contrato/entregable/conformidad/informe, adjunto descargable y segunda versión documental. Se verificó la persistencia tras recargar.
- Servicios: alta, iframe con página HTTP sintética local, HEAD 200 desde Spring Boot, intervalo de cinco minutos persistido, revisión visual independiente, recarga e historial. Se probó además 409 por edición concurrente, conservación del formulario y guardado posterior tras actualizar datos.
- Consulta: lectura permitida y controles de edición deshabilitados en accesos, aplicaciones, contratos, gráficas XDR y servicios. Panel en claro/oscuro a 1280/390/320 px sin desbordamiento de página; formularios con márgenes, foco atrapado y Escape. Comprobación visual parcial, no auditoría WCAG completa. Capturas y scripts en `output/playwright/operations-*`, excluidos de Git.
- El 7 de noviembre de 2026 se repitieron con éxito las 29 pruebas HTTP y las 75 de Angular. Compilación Angular correcta, carga inicial 499,60 kB dentro del presupuesto de 500 kB; JAR empaquetado. Se respaldó la base de trabajo y Flyway aplicó V2; los totales existentes se conservaron y el inventario operativo quedó vacío, sin ejemplos importados. El servidor local responde en `http://localhost:8081` mientras su proceso permanezca activo.
- No se ha probado carga institucional, recuperación completa de respaldos, conectividad con redes internas del usuario ni HEAD HTTPS contra certificados de sus servicios. La lista `SERVICE_PROBE_TARGETS` del entorno de trabajo queda vacía hasta configurarse con destinos propios.

### JPA y Python: estado de la implementación

Esta versión usa **Spring JDBC con JdbcTemplate**, consultas parametrizadas y transacciones de Spring. No incorpora JPA/Hibernate ni entidades `@Entity`. Flyway administra el esquema y no depende de usar JPA. Adoptar JPA sería una decisión posterior de persistencia, no un requisito para usar Spring Boot o Flyway. Referencias: [Spring JDBC](https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html) y [Spring Data JPA](https://docs.spring.io/spring-data/jpa/reference/jpa.html).

Herramientas compara CSV en un Web Worker y confirma las selecciones en Java. No se añadió Python. La recomendación inicial es conservar este flujo para comparación de identificadores y trazabilidad; evaluar un trabajador Python si se requieren transformaciones o análisis especializados, o si mediciones con archivos representativos justifican mover el procesamiento. [Polars](https://docs.pola.rs/user-guide/lazy/using/) ofrece lectura diferida de CSV y optimización de consultas como una opción a evaluar, sin suponer mejoras de rendimiento no medidas. En esa evolución, Spring Boot conservaría autenticación, permisos, confirmación y persistencia; el trabajador recibiría trabajos definidos y devolvería propuestas para revisión. Esta alternativa está documentada, no implementada.

## Spring Security, Validation y Actuator

Ampliación solicitada el 7 de noviembre de 2026. Security y Validation ya estaban presentes; se conservan sus versiones administradas por Spring Boot 4.1.2 y se incorpora `spring-boot-starter-actuator` sin fijar versiones independientes. Esta ampliación no agrega migraciones Flyway ni requiere recrear la base de trabajo.

### Autenticación y autorización

Se mantiene el acceso mediante sesiones JDBC, BCrypt, cookies HttpOnly/SameSite y CSRF para Angular. No se habilita HTTP Basic ni una cuenta predeterminada de Spring Security. La opción Secure de la cookie sigue siendo configurable para el despliegue HTTPS; el entorno local permanece en HTTP de loopback.

`@EnableMethodSecurity` y `@PreAuthorize` agregan autorización en los servicios que crean/actualizan tickets, confirman operaciones, adjuntan documentos o comprueban servicios. Solo ADMIN y ANALYST pueden ejecutar esas escrituras, incluso mediante una invocación al bean que no pase por un controlador HTTP. Las reglas HTTP siguen protegiendo las cuentas y la auditoría administrativa. Las escrituras de API no contempladas expresamente se deniegan por defecto; las lecturas conservan autenticación y sus errores 404 habituales.

Una cuenta con contraseña temporal recibe únicamente la autoridad `ROLE_PASSWORD_CHANGE_REQUIRED`; no adquiere las autoridades de su rol hasta completar el cambio e iniciar una nueva sesión. Puede acceder a sus funciones de autenticación y a sondas públicas, pero no a datos de negocio ni métricas. El filtro consulta activación y versión de credenciales en cada petición, también para Actuator: cambiar permisos o desactivar una cuenta invalida su acceso anterior.

### Validación de entradas

Login, contraseñas, usuarios y tickets conservan sus DTO con `@Valid` y restricciones Jakarta (`@NotBlank`, `@Email`, `@Size`, etc.). El sobre `OperationsService.Command` agrega restricciones declarativas para tipo, identificadores, motivo, versión positiva y datos obligatorios. JSON pasa por `@Valid`; el servicio aplica además `Validator.validate` para cubrir metadatos multipart deserializados manualmente. Los identificadores de operaciones admiten letras ASCII, números, guion y guion bajo, con un máximo de 100 caracteres.

Las reglas específicas de acceso, fechas, relaciones, observaciones IP, CSV, conformidad y documentos permanecen en sus validadores de dominio; no se reemplazan por anotaciones genéricas. Los errores de restricciones devuelven HTTP 400 con `error.code=VALIDATION`, sin incluir el valor rechazado, contraseñas ni trazas. Los rechazos de autorización por método se traducen a 401/403, manteniendo el contrato de errores del frontend.

### Endpoints de observación

| Ruta del backend | Acceso | Contenido |
| --- | --- | --- |
| GET/HEAD `/actuator/health` | Público | Estado agregado; sin componentes ni detalles |
| GET/HEAD `/actuator/health/liveness` | Público | Estado de vida del proceso; no depende de PostgreSQL |
| GET/HEAD `/actuator/health/readiness` | Público | Disponibilidad para atender solicitudes; incluye estado de aplicación y conexión a PostgreSQL |
| GET/HEAD `/actuator/metrics` y `/actuator/metrics/{name}` | Solo ADMIN con sesión válida y contraseña definitiva | Métricas registradas por Micrometer, por ejemplo `jvm.memory.used` |
| GET `/api/health` | Público | Comprobación de conexión SQL existente, conservada por compatibilidad |

Las respuestas públicas de salud contienen el estado (`UP` o el aplicable); la raíz de Actuator también enumera los grupos públicos `liveness` y `readiness`. Una readiness que rechaza tráfico devuelve 503; liveness puede seguir respondiendo 200. No se incluyen errores de conexión, URL JDBC, credenciales, componentes ni información del disco en sus respuestas. Las sondas se consultan en el mismo puerto del backend para observar la infraestructura HTTP usada por la aplicación.

La configuración permite únicamente `health` y `metrics`, aplica acceso máximo de solo lectura, desactiva el índice de descubrimiento y excluye todos los endpoints de JMX. `env`, `configprops`, `beans`, `mappings`, `heapdump`, `threaddump`, `loggers`, `shutdown`, `sessions`, `flyway` e `info` no están disponibles en esta configuración. Las peticiones de escritura a `/actuator` se rechazan, incluso con una sesión de administrador y CSRF válido.

Las reglas usan `EndpointRequest` además de proteger `/actuator/**`, para mantener la autorización sobre endpoints reales si se cambia su ruta base. Se mantiene CSRF activo. En desarrollo con Angular en 4200, estas rutas se consultan directamente en el backend 8081; el proxy actual solo redirige `/api`. No se añadió un panel de métricas al frontend ni un servidor Prometheus/Grafana.

Prueba básica en PowerShell, con el backend iniciado:

```powershell
Invoke-RestMethod http://localhost:8081/actuator/health
Invoke-RestMethod http://localhost:8081/actuator/health/liveness
Invoke-RestMethod http://localhost:8081/actuator/health/readiness
```

La consulta de métricas utiliza la misma sesión autenticada del administrador. No se publican credenciales de monitoreo ni se abre CORS para otros orígenes. Para producción deben definirse HTTPS, acceso de red y herramientas de monitoreo según el entorno; Actuator por sí solo no configura reinicios, alertas ni respaldos.

Referencias de la implementación: [endpoints y seguridad de Actuator](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html), [autorización HTTP de Spring Security](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html) y [Bean Validation](https://docs.spring.io/spring-framework/reference/core/validation/beanvalidation.html).

### Verificación de esta ampliación

El 7 de noviembre de 2026 pasaron **35 pruebas HTTP con PostgreSQL real**, incluidas las 29 anteriores y seis nuevas para:

- Salud pública sin detalles de componentes; acceso HEAD y rutas de salud internas ocultas.
- Métricas restringidas a administradores, contraseña temporal bloqueada y endpoints sensibles no disponibles.
- Readiness en 503 mientras liveness sigue en 200, con recuperación del estado posterior.
- Invalidación de sesiones de diagnóstico tras cambiar permisos.
- Rechazo de invocaciones directas a servicios de escritura sin autenticación o con rol Consulta.
- Validación de comandos JSON y metadatos multipart, sin devolver valores rechazados ni avanzar la revisión ante errores; escrituras HTTP no contempladas denegadas.

Las pruebas usan únicamente `cyberdesk_test`. No se ejecutaron pruebas de intrusión ni una auditoría externa, y no se simuló un corte real de PostgreSQL: el caso de disponibilidad usa el estado de readiness de Spring Boot. Las reglas de inclusión de PostgreSQL en readiness y su exclusión de liveness están declaradas en la configuración. El frontend conserva sus contratos y no requirió cambios.
