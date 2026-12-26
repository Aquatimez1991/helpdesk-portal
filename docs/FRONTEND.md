# Frontend de Cyberdesk

## Estado vigente

La fase inicial, solo frontend, se publicó en `dev-v1` y se integró en `main` mediante `42110c0`. Esta evolución incorpora Spring Boot y PostgreSQL por solicitud del usuario. La identidad ficticia, los fixtures, el repositorio local y la función de restablecer demostración se retiraron de la operación de tickets. Los seis módulos de operación también usan la API, según la autorización posterior del usuario.

El contrato y la operación actuales están en [BACKEND.md](BACKEND.md). No se importan automáticamente los antiguos datos de `cyberdesk.demo.v1`: carecen de identidad verificable y podrían haber sido modificados en el navegador. La aplicación no los borra ni los envía al servidor.

## Estructura

| Ruta | Responsabilidad |
| --- | --- |
| `src/app/core` | Cliente HTTP, sesión, acceso y cambio obligatorio de contraseña |
| `src/app/tickets/ticket.store.ts` | Signals de tickets, usuarios y totales; carga desde `/api/workspace` y escrituras confirmadas por la API |
| `src/app/tickets/ticket.model.ts` | Contratos TypeScript y utilidades de presentación |
| `src/app/tickets` | Bandeja, filtros en URL, paginación visual, tablero, creación y detalle |
| `src/app/overview` | Totales y gráficos derivados de registros cargados |
| `src/app/workspace` | Actividad, administración de equipo y configuración de cuenta |
| `src/app/shared` | Diálogos accesibles, tabla y etiquetas |
| `src/styles` | Tokens, estructura, componentes y acceso adaptable |

## Integración

1. El inicializador consulta `/api/csrf` y `/api/auth/session`.
2. Sin sesión se presenta el acceso. Una contraseña temporal exige cambio antes de cargar el espacio.
3. `TicketStore` obtiene un snapshot consistente de tickets, historial y usuarios.
4. Crear y guardar esperan la confirmación del servidor. Un fallo no crea una copia local ni muestra éxito.
5. Cada actualización envía la versión vista por el usuario. Un conflicto conserva el error para que se actualicen y revisen los cambios.
6. Al cerrar sesión se limpian los tickets y usuarios cargados en memoria.

La cookie de sesión es HttpOnly; Angular no almacena tokens en localStorage. `HttpClient` usa la cookie CSRF `XSRF-TOKEN` con el encabezado `X-XSRF-TOKEN`. La API y el frontend comparten origen en el JAR; en desarrollo se usa `proxy.conf.json`.

El snapshot completo conserva los cálculos actuales de visión general y actividad. Es una decisión inicial para un equipo pequeño; no se ha medido un volumen de producción. La API también ofrece búsqueda y paginación en `/api/tickets`, para evolucionar esas pantallas a consultas remotas y agregados sin descargar todo el historial. No se presentan resultados parciales como totales completos.

## Interfaz y límites

### Apariencia

El interruptor de sol/luna permite alternar entre modo claro y oscuro desde la barra superior o desde el acceso. Antes de elegir, se sigue el tema del sistema. La elección se conserva en este navegador bajo `cyberdesk.theme.v1` y se sincroniza entre pestañas; si el almacenamiento está bloqueado, el cambio funciona durante la sesión.

`ThemeService` controla la preferencia y `ThemeToggleComponent` comparte el control accesible, operable con teclado. El script local `public/theme-init.js` se carga antes del CSS para aplicar el tema guardado desde el inicio, compatible con la política `script-src 'self'`. Las paletas y los colores semánticos están en `_tokens.scss`; se aplican también a formularios, tablas, estados, diálogos y gráficos SVG.

Verificación: 23 pruebas del frontend aprobadas; recorrido visual de ambos temas en las pantallas de trabajo, detalle e historial, creación y acceso. Se comprobaron recarga, teclado, sincronización de pestañas, preferencia del sistema, almacenamiento bloqueado y anchos de 390 y 320 px con API simulada en un navegador aislado. La comprobación parcial de contraste de texto de las pantallas de trabajo no encontró pares bajo el umbral aplicado; no constituye una auditoría WCAG completa. Evidencia local en `output/playwright/theme-*`.

### Comportamiento del espacio

- Navegación, filtros y detalle conservan las rutas de la fase anterior.
- Las asignaciones proceden de cuentas activas con rol de administrador o analista. Los usuarios inactivos permanecen visibles como referencia histórica.
- El rol Consulta tiene lectura y exportación. Los controles de escritura se deshabilitan; la API vuelve a verificar el permiso.
- El botón Actualizar consulta cambios de otros usuarios. No hay notificaciones push ni sincronización en tiempo real.
- El historial muestra fechas de Lima; el CSV conserva UTC y agrega la versión del ticket.
- El registro pide el canal y la hora de recepción, que se escribe y muestra en hora de Lima aunque el equipo use otra zona. El correo solo es obligatorio si el canal es Correo. La bandeja muestra la siguiente acción o avisa que falta.
- **Buscar un caso** (`/search`) admite una pregunta con las propias palabras. Muestra los filtros que entendió, que se pueden quitar, y dónde coincide cada resultado. La última búsqueda se conserva solo en memoria y se borra al cambiar de sesión. Los tickets se abren sin salir de los resultados. La bandeja ofrece pasar a esta búsqueda cuando hay texto en su filtro.
- **Relevo de turno** (`/handover`) separa los pendientes que ya tienen responsable disponible y siguiente acción de los que falta completar, y permite completarlos sin salir de la vista. Al abrirse pide datos recientes al servidor.
- **Exportación con códigos**, en Configuración y solo para administradores, descarga un CSV cuyas columnas y filas coinciden con las hojas de la ficha: los datos empiezan en la fila 8 y se copian los bloques B:AB y AJ:AO. Los turnos no tienen un valor supuesto; se recuerdan en el equipo después de la primera exportación.
- Referencias e indicadores se muestran como texto escapado y no se abren automáticamente.
- Los diálogos conservan gestión de foco, Escape, tabulación y restauración. El diseño incluye acceso y pantallas de trabajo para móvil.
- La compilación de producción usa CSS externo, evitando el script de estilos críticos incompatible con `script-src 'self'`.

Las pruebas unitarias usan el [ejecutor Vitest de Angular](https://angular.dev/guide/testing); la verificación funcional del navegador complementa jsdom. La evidencia y las comprobaciones pendientes están en [BACKEND.md](BACKEND.md).
## Operaciones conectadas a PostgreSQL

Las rutas `/access`, `/applications`, `/tools`, `/endpoints`, `/contracts` y `/services` usan `OperationStore`, que carga `GET /api/operations`. El inventario real empieza vacío. No se envían fixtures ni datos antiguos de localStorage a la API. El token `OPERATIONS_API=false` existe exclusivamente para pruebas aisladas del prototipo; la aplicación usa el valor predeterminado `true`.

Las escrituras esperan una respuesta confirmada y envían la revisión leída. Durante una escritura se evita un segundo envío. Los formularios permanecen abiertos ante validaciones, fallos de red o conflictos; después de un 409 se debe actualizar y revisar antes de volver a guardar. El botón Actualizar vuelve a consultar el servidor y nunca borra datos. Al cambiar o cerrar sesión se limpia el estado y se ignoran respuestas tardías de la sesión anterior. El rol Consulta conserva lectura y exportación; la API aplica los mismos permisos.

M01 permite registrar identidades inventariadas antes de asignarlas a grupos VPN. Estas identidades no crean cuentas de Cyberdesk. M02 conserva servidores, publicaciones y cada reporte de análisis con sus hallazgos y alcance. Dar de baja una aplicación no retira automáticamente sus publicaciones.

CSV mantiene el análisis y la comparación en un Web Worker. Solo al confirmar XDR se envían las filas seleccionadas, sus celdas originales y el mapeo. El servidor vuelve a derivar los valores, valida referencias y cronología y aplica todo el lote en una transacción. La comparación VPN permanece de consulta. El historial persistido conserva los lotes XDR confirmados y sus observaciones; no se guarda el archivo CSV completo ni se conservan resultados VPN automáticamente.

M04 conserva agentes y observaciones IP por momento. Las decisiones de revisión no depuran la consola. Gráficas por mes conserva un corte independiente, total declarado o selección de activos fuente+ID; el servidor deriva el conteo y la lista de equipos seleccionados. Importaciones posteriores no recalculan períodos existentes. Cero explícito y mes sin registro se presentan por separado.

M05 guarda proveedores, contratos, entregables, revisiones, informes y documentos. Los archivos se envían mediante multipart y se descargan desde una ruta autenticada como adjuntos. Cada nueva versión documental preserva la anterior. El límite técnico inicial es 8 MiB por archivo, visible en el formulario; no constituye una política de retención institucional.

M06 conserva URLs, responsables, intervalos y revisiones visuales. Las ventanas usan marcos aislados y cargan solo tras Iniciar; la recarga automática funciona con el módulo abierto y se pausa al ocultar la pestaña. La comprobación HTTP es una acción independiente: necesita destinos autorizados en el servidor y muestra estado HTTP, fecha y duración. Una carga de iframe, una revisión manual y una respuesta HEAD son evidencias diferentes. Las políticas de incrustación/autenticación del servicio pueden exigir abrirlo en pestaña. El CSP permite marcos HTTP/HTTPS sin relajar script-src, connect-src ni la protección de incrustación de Cyberdesk.

Los formularios conservan ancho máximo de 560 px, márgenes de 24 px, altura máxima del 78 % (hasta 760 px), cabecera/acciones visibles y desplazamiento solo de campos. Foco, Escape, teclado y modos claro/oscuro se mantienen. Los estilos compartidos se cargan con los módulos para conservar el presupuesto inicial.

El detalle de un ticket permite buscar y relacionar registros de estos módulos, indicando el motivo, y retirar o reactivar vínculos sin perder su historial. Cada registro muestra a su vez sus tickets relacionados. El rol Consulta solo puede leerlos. Reglas y rutas: [vínculos entre tickets y registros](BACKEND.md#vínculos-entre-tickets-y-registros).

El contrato HTTP y los límites operativos están en [BACKEND.md](BACKEND.md#operaciones-m01m06). La validación visual definitiva y las políticas de retención siguen pendientes del usuario.
