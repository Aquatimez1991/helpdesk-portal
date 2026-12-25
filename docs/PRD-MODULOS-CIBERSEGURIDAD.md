# PRD — módulos de operación de ciberseguridad

| Dato | Valor |
| --- | --- |
| Producto | Cyberdesk |
| Versión del documento | 0.7 — M01–M06 persistidos; preparación operativa |
| Fecha de registro | 1 de noviembre de 2026, America/Lima |
| Estado | Frontend y backend de M01–M06 implementados para pruebas funcionales locales |
| Trabajo solicitado ahora | Backend de todos los módulos nuevos, confirmado expresamente por el usuario |
| Entrega actual | Angular conectado a Spring Boot y PostgreSQL con sesión, permisos e historial |
| Aprobación del frontend | Pendiente del usuario |
| Backend de estos módulos | Autorizado el 4 de noviembre de 2026: «Todos los módulos nuevos» |

## 1. Cómo usar este documento

**Estado vigente:** el usuario solicitó implementar el backend y confirmó que comprende todos los módulos nuevos. Esta instrucción sustituye las restricciones de «solo frontend» de las fases históricas que se conservan abajo. La aprobación visual definitiva sigue siendo independiente. La entrega operativa y sus límites se describen en la sección 19 y en [BACKEND.md](BACKEND.md#operaciones-m01m06).

**Lectura de las etapas históricas:** las secciones 3–18 conservan requisitos, propuestas y resultados de cuando se trabajaba solo el frontend. Sus frases «backend no autorizado», «sin persistencia» o «datos simulados» describen esa entrega anterior, no el estado actual. La sección 19 documenta la conexión real de los seis módulos. La preparación de despliegue y recuperación iniciada el 3 de diciembre de 2026 se registra en [DESPLIEGUE.md](DESPLIEGUE.md).

Este archivo conserva la solicitud inicial de cuatro módulos y su primera entrega F1; después se incorporaron M05 y M06 y se autorizó el backend de todos ellos. Los ejemplos siguientes pertenecen al procedimiento histórico de aprobación por fases.

Se construyó una primera versión visual e interactiva **solo en el frontend**, para revisar cómo se ve y cómo se usa. La aceptación de esa versión tampoco autoriza por sí sola desarrollar el backend.

Ejemplo de petición futura:

> Usa `docs/PRD-MODULOS-CIBERSEGURIDAD.md` e implementa únicamente el prototipo frontend del módulo M01. Usa datos sintéticos, conserva los modos claro y oscuro y presenta el resultado para mi revisión. No implementes ni conectes el backend de estos módulos.

Para avanzar después:

> Revisa mis observaciones sobre el prototipo de los módulos indicados en este PRD y ajusta solo el frontend.

> Apruebo el frontend de los módulos indicados. Ahora prepara la propuesta de backend correspondiente; todavía no la implementes.

El alcance de cada petición futura prevalece: se puede pedir un módulo, varios o una fase concreta. No se dará por aprobado un módulo porque otro haya sido aceptado.

## 2. Contexto y resultado esperado

Cyberdesk tiene tickets, seguimiento, usuarios de la aplicación, roles y modos claro/oscuro. Los seis módulos de este PRD están conectados a Spring Boot y PostgreSQL. La situación existente se describe en [FRONTEND.md](FRONTEND.md) y [BACKEND.md](BACKEND.md); los requisitos y propuestas históricos de las secciones siguientes se conservan para trazabilidad.

La ampliación busca consultar rápidamente quién tiene un acceso registrado, qué aplicaciones se administran, quién responde por ellas y sus servidores, y qué se conoce del estado e historial de los agentes de protección. Herramientas debe facilitar la comparación de archivos CSV grandes antes de proponer altas o actualizaciones.

Las necesidades descritas como **solicitadas** proceden del usuario. Las pantallas, campos adicionales, estados, rutas y reglas de resolución son **propuestas de diseño pendientes de validación**, salvo la restricción expresa de revisar primero el frontend y autorizar por separado cualquier backend.

| ID | Módulo solicitado | Pregunta principal |
| --- | --- | --- |
| M01 | Gestión de accesos | ¿Qué acceso tiene registrado una persona, grupo, equipo, entidad o aplicación, mediante qué regla o excepción y con qué historial? |
| M02 | Inventario de aplicaciones y exposición | ¿Quién responde por una aplicación, dónde está, cómo está publicada y cuál es su último análisis de vulnerabilidades? |
| M03 | Herramientas y comparación CSV | ¿Qué registros coinciden, cuáles faltan y qué cambios se proponen antes de registrar información? |
| M04 | Inventario de equipos y agentes Cortex XDR | ¿Qué instalación está registrada, cuál es su estado conocido y qué IP se observó en cada momento? |
| M05 | Contratos y proveedores (ampliación, sección 16) | ¿Qué servicio se contrató, qué debe entregar el proveedor, qué presentó y qué observaciones o conformidades constan? |
| M06 | Administración visual de servicios (sección 18) | ¿Qué páginas internas puede revisar el equipo en una cuadrícula, quién responde por ellas y cómo se recargan? |

## 3. Límites de la fase de frontend

- Mantener Angular, navegación, componentes, estilos y temas actuales. Los módulos deben integrarse visualmente con la ticketera.
- Usar por defecto escenarios sintéticos identificados como **prototipo con datos de ejemplo**, con transporte y estado aislados de los datos de trabajo.
- Simular formularios, filtros, relaciones, comparación, revisión y confirmación. Una confirmación debe indicar que solo afecta al entorno de prueba.
- Si se autoriza probar archivos, leerlos localmente en el navegador. No enviarlos a la API existente, a Cortex, VPN, firewall, WAF ni servicios externos por efecto de esta fase.
- No crear cuentas reales, otorgar o revocar accesos efectivos, ejecutar comandos, reinstalar agentes, cambiar reglas ni depurar consolas reales.
- No agregar endpoints, migraciones ni escrituras al backend actual para estos módulos. Los enlaces entre módulos se representarán primero con datos de prueba.
- Definir antes de implementar el prototipo si su estado será temporal o se conservará localmente. No guardar por defecto CSV completos, reportes sensibles o credenciales en localStorage.
- Incluir estados de carga, vacío, error, datos incompletos, ambigüedad, revisión y resultado; no completar información ausente con valores inventados.
- La trazabilidad simulada debe distinguirse del historial autenticado que ya ofrece el backend de tickets.

No se fijan en este PRD cantidades máximas de filas, tamaños de archivo, fechas de entrega, tiempos de respuesta ni umbrales de desconexión. Esos valores necesitan muestras y decisiones posteriores.

## 4. Conceptos compartidos

| Concepto propuesto | Significado y separación necesaria |
| --- | --- |
| Persona o identidad inventariada | Usuario corporativo o de una fuente importada. Puede tener varias cuentas o dominios. No tiene que poseer una cuenta de Cyberdesk. |
| Cuenta de Cyberdesk | Identidad que inicia sesión y tiene rol de administrador, analista o consulta. Importar un usuario VPN o XDR no crea una cuenta de acceso a la aplicación. |
| Grupo de acceso | Agrupación de identidades con membresías e historial. Su nombre no sustituye un identificador de origen. |
| Concesión o asignación de acceso | Relación entre un sujeto y un acceso, grupo, regla o excepción, con estado, contexto y evidencia. |
| Host o activo lógico | Equipo físico o virtual que se quiere seguir a lo largo del tiempo. Su nombre y sus IP pueden cambiar. |
| Instalación o registro de agente | Registro de una instalación o de una entrada en una consola. Un host puede acumular registros por reinstalaciones o migraciones. |
| Aplicación | Servicio o sistema de negocio, con responsables, entornos, servidores y publicaciones. |
| Publicación | Exposición concreta de una aplicación o entorno: interna, Internet u otra ubicación identificada. Puede haber varias simultáneas. |
| Observación | Hecho aportado por un archivo o revisión en un momento conocido, con procedencia. No demuestra continuidad fuera de ese momento. |
| Lote de comparación | Archivo, mapeo, referencia usada, momento de observación y resultados de una comparación. |

Los identificadores estables y las relaciones se propondrán para el frontend sin crear todavía un esquema SQL. No usar nombre de persona, hostname o IP como única clave definitiva.

### Procedencia y tiempo

Toda observación relevante debe poder mostrar: fuente, identificador de origen si existe, lote o evidencia, fecha observada, fecha de importación y actor de registro o revisión. En el prototipo, el actor será de demostración.

La fecha del hecho, la fecha del archivo, la última conexión y el momento de importarlo son datos distintos. Si falta una fecha, se mostrará `Dato no disponible`; no se reemplazará silenciosamente por la fecha de carga. Una fecha declarada manualmente debe conservar esa procedencia.

Las fechas visibles usarán Lima, manteniendo zona y precisión de origen cuando se conozcan. Un archivo sin zona horaria requiere aclaración antes de ordenar hechos como si fueran inequívocos.

## 5. M01 — Gestión de accesos

### 5.1 Necesidades solicitadas

| Requisito | Necesidad |
| --- | --- |
| ACC-01 | Registrar usuarios con acceso VPN y determinar a qué grupos VPN pertenecen. |
| ACC-02 | Gestionar agrupaciones y consultar sus integrantes y accesos asociados. |
| ACC-03 | Registrar permisos o excepciones de Cortex XDR para USB, lectora, ejecución permitida y otros tipos que se definan. |
| ACC-04 | Registrar reglas de firewall y a quién o a qué se asignan: IP, usuarios, grupos, entidades y aplicaciones. |
| ACC-05 | Identificar las reglas usadas para permitir Internet y distinguir los ámbitos de firewall Internet y externo. |
| ACC-06 | Consultar el seguimiento e historial de asignaciones, cambios y retiros. |

### 5.2 Pantallas propuestas

1. **Accesos:** bandeja con pestañas VPN, excepciones Cortex y reglas de firewall.
2. **Grupos VPN:** nombre, referencia de origen, descripción, integrantes y cambios de membresía.
3. **Detalle de identidad o sujeto:** accesos registrados, grupos, vigencia conocida e historial.
4. **Detalle de regla o excepción:** alcance, asignaciones, responsables, evidencia y movimientos.

Filtros propuestos: tipo, grupo, sujeto, recurso, responsable, estado registrado, ámbito y vigencia. Las etiquetas deben diferenciar acceso solicitado, aprobación administrativa, configuración registrada y comprobación efectiva.

### 5.3 Datos propuestos por tipo

| Tipo | Datos para representar |
| --- | --- |
| VPN | Identidad y dominio/fuente, grupo, perfil o servicio VPN si se conoce, referencia de asignación, estado informado, fechas conocidas y responsable. |
| Grupo VPN | Identificador de origen, nombre, descripción, miembros y fechas de incorporación/retiro conocidas. No asumir grupos anidados sin confirmación. |
| Excepción Cortex | Tipo de permiso, sujeto o grupo objetivo, host si aplica, política o referencia de consola, justificación, aprobador/operador cuando se conozcan y vigencia. |
| USB o lectora | Tipo de dispositivo y sus identificadores cuando estén disponibles, alcance y permiso registrado. El significado de «lectora» debe confirmarse. |
| Ejecución permitida | Aplicación, ejecutable u objeto permitido; ruta, firma, hash u otro identificador solo si la fuente los aporta; alcance de la excepción. |
| Regla de firewall | Identificador, nombre, dispositivo o contexto de administración, ámbito, origen, destino, servicio/puerto/protocolo, acción registrada y asignaciones. |
| Asignación de firewall | Sujetos tipados: IP/CIDR u objeto de red, identidad, grupo, entidad organizativa o aplicación. Mantener varias asignaciones cuando una regla abarque varios sujetos. |

La separación entre firewall Internet, externo/perimetral y un posible ámbito interno debe validarse con la nomenclatura del equipo. No convertir esos términos en una topología supuesta.

### 5.4 Reglas propuestas de seguimiento

- Conservar altas, modificaciones, cambios de grupo, ampliaciones, vencimientos y revocaciones como movimientos, sin sobrescribir la historia.
- Separar la vigencia administrativa de lo observado en una fuente. Una solicitud aprobada no demuestra que el cambio se haya aplicado en VPN o firewall.
- La membresía de un grupo no prueba por sí sola un acceso VPN efectivo. Deben explicarse la referencia consultada y el criterio usado.
- Si el archivo solo contiene una lista de miembros, mostrar «presente en la lista de referencia» y su fecha, sin afirmar una verificación de conexión.
- Registrar «sin acceso VPN registrado» únicamente cuando se haya identificado a la persona y la referencia permita esa conclusión. Una identidad no localizada o ambigua tiene resultado distinto.
- Los vínculos con tickets, aplicaciones y hosts son una propuesta de navegación contextual. No crear ni modificar tickets reales desde el prototipo.

## 6. M02 — Aplicaciones, responsables y exposición

### 6.1 Necesidades solicitadas

| Requisito | Necesidad |
| --- | --- |
| APL-01 | Inventariar las aplicaciones y quién está encargado de cada una. |
| APL-02 | Registrar cuándo se publicaron o incorporaron a WAF y Cloud WAF. |
| APL-03 | Consultar cuándo pasaron por análisis de vulnerabilidades y quién lo realizó. |
| APL-04 | Identificar el último reporte y sus vulnerabilidades, conservando los reportes anteriores. |
| APL-05 | Saber en qué servidor o servidores está una aplicación. |
| APL-06 | Identificar al responsable del servidor y qué aplicaciones aloja. |
| APL-07 | Diferenciar publicación interna, en Internet o en ambos ámbitos. |
| APL-08 | Registrar la baja o retiro de una aplicación/publicación y cuándo ocurrió. |

### 6.2 Pantallas propuestas

1. **Aplicaciones:** inventario con responsables, entornos, exposición y estado registrado.
2. **Detalle de aplicación:** resumen, servidores, publicaciones WAF/Cloud WAF, análisis y línea de tiempo.
3. **Servidores:** inventario y detalle con responsable y aplicaciones relacionadas.
4. **Análisis y reportes:** historial por aplicación, entorno y alcance, con detalle del último reporte identificable.

Filtros propuestos: aplicación, responsable, servidor, entorno, exposición, WAF/Cloud WAF, estado y disponibilidad de análisis. La ausencia de un reporte se mostrará como información pendiente, sin presentarla como ausencia de vulnerabilidades.

### 6.3 Datos y relaciones propuestas

| Registro | Datos principales |
| --- | --- |
| Aplicación | Identificador, nombre, descripción, responsable funcional/técnico cuando se conozcan y estado registrado. |
| Entorno | Contexto de despliegue, por ejemplo producción o pruebas, sujeto a catálogo aprobado. |
| Servidor | Identificador, hostname, IP observadas con procedencia, responsable y aplicaciones alojadas. |
| Relación aplicación-servidor | Aplicación, entorno, servidor, función si se conoce y fechas de relación. Permitir varios servidores por aplicación y varias aplicaciones por servidor. |
| Publicación | Aplicación/entorno, ubicación o URL como texto, alcance interno/Internet, WAF o Cloud WAF, referencia de origen, estado y fechas conocidas. |
| Movimiento de publicación | Alta, cambio o retiro; fecha del hecho, quién lo registró o ejecutó si se conoce, motivo y evidencia. |
| Análisis | Aplicación/entorno/versión o alcance analizado, fecha, persona o equipo que analizó, herramienta si se informa y referencia de reporte. |
| Reporte | Identificador, nombre o referencia del documento, fecha, autor, alcance, versión si existe y hallazgos asociados. |
| Hallazgo | Identificador de origen, descripción, ubicación o componente, severidad y evidencia informadas. CVE/CWE/CVSS y su versión solo cuando existan en la fuente. |

### 6.4 Reglas propuestas de seguimiento

- No asumir que el responsable del servidor es también el de todas sus aplicaciones. Mostrar cada relación por separado.
- Una aplicación puede tener varias publicaciones y proveedores de protección simultáneos. Registrar WAF y Cloud WAF sin forzar exclusividad.
- Distinguir fecha de publicación de la aplicación y fecha de incorporación al WAF. Tampoco deducir exposición a Internet solo porque exista un registro WAF.
- Retirar una publicación de Internet no implica dar de baja toda la aplicación si permanece disponible internamente. Registrar el alcance del retiro.
- Conservar responsables y servidores anteriores con sus fechas conocidas; no perderlos al modificar el registro actual.
- Determinar el «último análisis» por la fecha del análisis y su alcance, no por el orden de carga del archivo. Si las fechas no permiten decidir, mostrar la ambigüedad.
- Consultar el último reporte pertinente para la aplicación y su entorno. No mezclar hallazgos de versiones o alcances diferentes como si fueran una evaluación única.
- Los totales por severidad deben derivarse de los hallazgos del reporte seleccionado. Sin resultados suficientes, mostrar `Dato no disponible`, no cero.
- La falta de un hallazgo en otro reporte no demuestra su corrección. Cualquier estado de remediación necesita evidencia o declaración identificada.
- La primera propuesta visual usa referencias y contenido sintético de reportes; no presupone un repositorio real de adjuntos ni un analizador automático de PDF.

## 7. M03 — Herramientas y comparación de CSV

### 7.1 Necesidades solicitadas

| Requisito | Necesidad |
| --- | --- |
| HER-01 | Trabajar con CSV de listas grandes y revisar sus campos. |
| HER-02 | Comparar nombres y usuarios del archivo con las identidades y accesos VPN registrados en la aplicación. |
| HER-03 | Distinguir coincidencias, ausencias y casos que requieren revisión. |
| HER-04 | Cargar exportaciones de equipos/agentes y compararlas con M04 antes de proponer nuevos registros. |
| HER-05 | Mostrar la comparación antes de confirmar altas o cambios; no registrar automáticamente al subir el archivo. |

### 7.2 Operaciones iniciales propuestas

- **Comparar usuarios con VPN:** archivo de personas/usuarios frente a una referencia seleccionada del inventario de M01.
- **Conciliar inventario Cortex XDR:** exportación de agentes/equipos frente a los registros y observaciones de M04.

Otras utilidades quedarían para solicitudes posteriores. Este módulo no debe convertirse por defecto en un editor genérico o una integración de todos los productos.

### 7.3 Flujo propuesto

1. Elegir operación y archivo; identificar fuente y fecha de observación, si están disponibles.
2. Revisar codificación, separador y encabezados con una muestra del contenido.
3. Mapear columnas del CSV a los campos del módulo destino. No asumir que todos los exportadores usan el mismo formato.
4. Seleccionar la referencia de comparación y mostrar su procedencia y fecha. Conservar esa referencia durante el proceso.
5. Validar filas y proponer normalizaciones, manteniendo siempre los valores originales.
6. Ejecutar la comparación con progreso real y opción de cancelar.
7. Presentar resultados, errores, duplicados y conflictos; permitir filtrar y revisar los casos ambiguos.
8. Mostrar una vista previa de altas, actualizaciones, observaciones históricas y filas que se omitirán.
9. Exigir confirmación explícita para aplicar cambios **simulados** al estado del prototipo.
10. Permitir consultar el resumen del lote y exportar sus resultados de prueba.

Cancelar antes de la confirmación no debe modificar el inventario. Un error de lectura o validación no se interpretará como una comparación con cero coincidencias.

### 7.4 Campos y correspondencias

Los siguientes son campos canónicos propuestos; no constituyen una especificación universal del CSV de VPN o de Cortex.

| Uso | Campos a mapear según disponibilidad |
| --- | --- |
| Identidad | ID de origen, usuario, dominio/proveedor, correo, nombre y agrupación cuando exista. |
| VPN | Identidad o usuario, grupo, estado informado y fechas disponibles. |
| Equipo/agente | ID de registro o agente, identificador de activo si existe, hostname, dominio, usuario observado, versión del agente, conectividad, salud informada, última conexión, IP y plataforma. |
| Plataforma | Familia, versión y compilación del sistema operativo si la fuente las incluye. |
| Tiempo | Fecha de observación/exportación, última conexión y otros eventos expresamente informados. |

Una columna ausente se registra como no disponible. Los campos mínimos de cada operación se acordarán con archivos de muestra antes de implementar su confirmación.

### 7.5 Reglas propuestas para comparar usuarios

- Priorizar identificadores estables de origen. Después, combinaciones de usuario y dominio/proveedor, o correo, cuando su unicidad esté comprobada.
- El nombre de persona sirve para búsqueda y candidatos de revisión. Nombres iguales o parecidos no autorizan una coincidencia automática.
- Proponer limpieza de espacios, BOM y diferencias de mayúsculas según el campo y el directorio. No eliminar dominios ni ceros iniciales de manera que dos identidades distintas se fusionen.
- Mantener el valor original junto al normalizado y explicar por qué dos registros se consideran equivalentes.
- Detectar duplicados dentro del CSV y dentro de la referencia. No contar cada repetición como una persona nueva.
- Si hay varias coincidencias posibles, pedir resolución o dejar la fila pendiente. No elegir la primera sin avisar.

| Resultado propuesto | Interpretación |
| --- | --- |
| Identidad coincidente con VPN registrada | Coincidencia suficiente y evidencia de asignación en la referencia elegida. Mostrar grupo y estado conocido. |
| Identidad coincidente sin VPN registrada | La persona se identifica, pero la referencia no registra una asignación según el criterio explícito de la comparación. |
| Identidad no localizada | No se identificó a la persona en la referencia. No equivale a demostrar que carece de VPN. |
| Coincidencia ambigua | Más de una identidad o coincidencia solo aproximada por nombre. |
| Información insuficiente | Faltan claves, estado, fechas u otros datos necesarios para decidir. |
| Fila duplicada o inválida | Se conserva el motivo para revisión y se evita una alta repetida. |

Ejemplo de aceptación, con datos ficticios: dos personas llamadas «Persona Demo» y usuarios distintos deben generar candidatos separados; no se decidirá su acceso VPN únicamente por el nombre.

### 7.6 Reglas propuestas para CSV grandes y resultados

- Admitir selección y revisión de codificación y separador; contemplar UTF-8/BOM, campos entrecomillados, separadores dentro de un campo y saltos de línea válidos. Otras codificaciones requieren una decisión explícita cuando no puedan identificarse con fiabilidad.
- No convertir automáticamente identificadores a números ni interpretar fórmulas de una celda como instrucciones.
- Proponer lectura por bloques y procesamiento fuera del hilo de interfaz cuando sea necesario; validar la estrategia con archivos representativos antes de comprometer rendimiento.
- Usar paginación o virtualización de resultados. No renderizar una fila de DOM por cada registro de una lista inmensa.
- Indicar filas procesadas y errores reales. Mostrar porcentaje solo si se conoce un total válido.
- Separar filas leídas, filas válidas, identidades únicas y cambios propuestos; explicar los denominadores y las categorías para no duplicar conteos.
- Neutralizar fórmulas al exportar resultados CSV, conservando el dato original para consulta.
- Conservar en el resumen de lote: archivo o referencia, huella cuando se calcule, mapeo, referencia comparada, fecha observada, fecha de ejecución, resultados y decisiones del revisor.
- Repetir el mismo archivo y mapeo contra la misma referencia debe producir una revisión coherente. No crear otra instalación ni otro cambio de IP por repetir observaciones ya conocidas.
- Una corrección del mapeo puede generar otra comparación, sin convertir automáticamente la carga anterior en un hecho nuevo del inventario.

## 8. M04 — Equipos y agentes Cortex XDR

### 8.1 Necesidades solicitadas

| Requisito | Necesidad |
| --- | --- |
| XDR-01 | Inventariar equipos y usuarios asociados que tienen un agente registrado. |
| XDR-02 | Consultar versión del agente, conexión, actividad y dirección IP de registro. |
| XDR-03 | Identificar los casos de agente posiblemente dañado o que requiere reinstalación. |
| XDR-04 | Identificar agentes desactualizados frente a una referencia aprobada. |
| XDR-05 | Revisar registros con el mismo hostname, por ejemplo uno conectado y otro desconectado. |
| XDR-06 | Preparar la depuración de registros obsoletos o duplicados preservando su historia. |
| XDR-07 | Agrupar por familia y versión del sistema operativo. |
| XDR-08 | Recibir desde Herramientas las propuestas de nuevos registros y cambios después de comparar un CSV. |
| XDR-09 | Conservar las IP que se observaron para cada equipo y cuándo se conocieron. |
| XDR-10 | Consultar la relación histórica con usuarios, sin atribuir permanentemente un equipo a la última persona observada. |

### 8.2 Pantallas propuestas

1. **Inventario XDR:** tabla con host, identidad de activo si existe, usuario observado, plataforma, agente, conexión, salud informada, IP y última observación.
2. **Detalle de host:** instalaciones/registros relacionados, versiones, usuarios e historial de IP y eventos.
3. **Revisión de agentes:** filtros para posibles daños, versión fuera de referencia, desconexión informada y datos insuficientes.
4. **Revisión de duplicados:** candidatos con evidencia lado a lado y decisión explícita del revisor.
5. **Historial de lotes:** comparación de origen y decisiones que generaron cada registro u observación.

### 8.3 Dimensiones de estado independientes

| Dimensión | Regla propuesta |
| --- | --- |
| Presencia/instalación | Diferenciar una entrada existente en consola de una instalación actualmente verificada en el equipo. |
| Conectividad | Mostrar conectado, desconectado u otro estado aportado por la fuente, con última conexión y fecha de observación. |
| Actividad o salud | Usar el estado informado por la fuente o una revisión identificada. Sin señal suficiente, mostrar «No determinado». |
| Versión | Conservar el valor original y contrastarlo solo con una referencia compatible y aprobada. |
| Reinstalación | Distinguir sospecha, revisión y acción registrada. No declarar completada una reinstalación por cambiar el nombre o ver otro registro. |
| Duplicidad | Diferenciar candidato, duplicado confirmado y coexistencia legítima. |
| Depuración | Distinguir propuesta, decisión registrada y ejecución comprobada. En el prototipo solo se simula la decisión. |

Un equipo desconectado no se marcará automáticamente como agente dañado. Que una fila diga «instalado» tampoco prueba protección operativa. Si el CSV no contiene salud del agente, esa condición queda pendiente de comprobación.

### 8.4 Agrupación por sistema operativo

Catálogo solicitado para visualizar el inventario:

- Windows de escritorio: 7, 8, 10 y 11; contemplar 8.1 como variante por validar.
- Windows Server: desde 2008, distinguiendo ediciones y variantes R2 cuando la fuente las informe; permitir registrar las versiones posteriores sin mezclar sus nombres.
- macOS: familia y versión informadas.
- Android: familia y versión informadas.
- Otro o no identificado: conservar el valor original para revisión.

Este catálogo expresa una necesidad de inventario; **no afirma que un agente de Cortex esté disponible o soportado en todas esas plataformas/versiones**. La matriz real de compatibilidad y las versiones objetivo deberán confirmarse antes de evaluar actualización o reinstalación. No se ha investigado ni aprobado esa política en este documento.

La comparación de versiones debe respetar su formato y plataforma; no usar orden alfabético simple, por ejemplo para comparar componentes «8.9» y «8.10». Si el formato o la referencia no permiten decidir, dejar «Versión sin evaluar».

### 8.5 Revisión de duplicados y reinstalaciones

1. Agrupar por hostname normalizado para encontrar **candidatos**, conservando dominio y nombre original.
2. Comparar los identificadores de origen de registro/agente y del activo, cuando existan; revisar plataforma, últimas conexiones, instalaciones y otros datos disponibles.
3. Mostrar por separado el registro conectado y el desconectado. La diferencia de conexión por sí sola no confirma que uno ya no exista.
4. Distinguir una reinstalación del mismo host, dos activos legítimos con igual nombre y una duplicación de inventario.
5. Si la evidencia es insuficiente, mantener la relación como pendiente. No fusionar ni eliminar automáticamente.
6. Una decisión de vincular o depurar debe conservar la referencia anterior, el motivo, el revisor y los historiales de IP, versión y usuario.
7. Marcar un registro antiguo como retirado no debe borrar las observaciones del host ni reasignarlas arbitrariamente al registro nuevo.

Caso de aceptación: dos registros llamados `HOST-DEMO-01`, uno conectado y otro desconectado, deben abrir una revisión. Solo se propondrá conservar uno como vigente cuando exista evidencia suficiente y una decisión explícita. La acción visual nunca elimina entradas de una consola real.

### 8.6 Historial de IP y relación con usuarios

La unidad inicial de trazabilidad es la **observación**. Campos propuestos:

| Campo | Uso |
| --- | --- |
| Host/activo lógico | Equipo al que se relaciona la observación, con nivel de certeza de esa relación. |
| Registro o instalación de agente | Entrada de origen que reportó la información. |
| IP original y normalizada | Dirección válida, conservando la entrada de origen para revisión. |
| Tipo/interfaz/contexto | IP de registro, local, VPN, pública u otra clasificación solo si la fuente permite distinguirla. |
| Usuario observado | Identidad asociada en ese momento, cuando exista. No es automáticamente el propietario permanente. |
| Fecha observada y última conexión | Tiempos distintos, conservando zona, fuente y precisión. |
| Recepción | Cuándo se incorporó el archivo al proceso. No reemplaza la fecha del hecho. |
| Inicio/fin conocidos | Fechas exactas únicamente si una evidencia las aporta; en otro caso, límites observados o fecha desconocida. |
| Fuente y lote | Procedencia que permita volver a la fila y comparación que generaron el dato. |

Reglas propuestas:

- Permitir varias IP simultáneas por host, por ejemplo interfaces o contextos diferentes. No cerrar todas las direcciones previas al encontrar una nueva.
- No identificar o fusionar hosts por IP: una dirección puede reutilizarse y una IP compartida no demuestra que se trate del mismo equipo.
- Conservar observaciones repetidas como evidencia de continuidad si corresponde, sin inventar otro cambio de dirección cada vez que se importa un archivo.
- Si una IP desaparece de un snapshot, registrar que no fue observada allí. No afirmar por ello una fecha exacta de fin de uso.
- Un CSV antiguo importado después debe insertarse en su posición temporal; no sustituir sin revisión el estado más reciente por su fecha de recepción.
- Una corrección debe conservar qué observación fue corregida y su motivo. No eliminar la evidencia anterior sin trazabilidad.

Ejemplo ficticio: en `T1` se observa `192.0.2.10` y en `T2` se observa `192.0.2.20` para el mismo host identificado. Puede mostrarse «cambio detectado entre T1 y T2», con las últimas/primeras observaciones respectivas. **No se puede afirmar que la primera IP dejó de usarse exactamente en T2**, ni que las dos no coexistieron, salvo que otra evidencia lo demuestre.

La consulta «qué IP tenía este equipo en una fecha» debe mostrar la evidencia temporal y su incertidumbre. Si no hay observaciones suficientes para esa fecha, la respuesta será «No determinado».

## 9. Relación entre módulos y navegación propuesta

```mermaid
flowchart LR
  CSV[Herramientas CSV] --> REV[Comparación y revisión]
  REV -->|Confirmación simulada| ACC[Gestión de accesos]
  REV -->|Confirmación simulada| XDR[Inventario XDR]
  ACC --- ID[Identidades y grupos]
  XDR --- HOST[Hosts e instalaciones]
  XDR --- ID
  ACC --- APP[Aplicaciones]
  APP --- SRV[Servidores y responsables]
  SRV -. Relación identificada si existe .-> HOST
  APP --- PUB[Publicaciones y análisis]
```

| Módulo | Ruta frontend implementada | Vínculos propuestos |
| --- | --- | --- |
| M01 | `/access` | Identidad, grupos, regla/excepción, aplicación, host y ticket de referencia. |
| M02 | `/applications` | Aplicación, entorno, servidor, publicación, responsable y reporte. |
| M03 | `/tools` | Operación, archivo, mapeo, comparación, revisión y resultado de lote. |
| M04 | `/endpoints` | Host, registro de agente, usuario observado, observaciones IP y lote de origen. |

Los nombres de menú y las rutas quedan sujetos a revisión visual. Las referencias a responsables no crearán cuentas de Cyberdesk. Los enlaces entre servidor y host XDR requieren identificación suficiente; no se resolverán solo por un hostname parecido.

## 10. Trazabilidad y reglas transversales propuestas

| ID | Criterio |
| --- | --- |
| TRZ-01 | Cada alta, cambio, vinculación, retiro o decisión de revisión muestra actor, motivo, fuente y fechas conocidas. |
| TRZ-02 | Se conserva el vínculo con el lote y el dato de origen, diferenciándolo de valores normalizados o corregidos. |
| TRZ-03 | No se sobreescriben silenciosamente membresías, responsables, publicaciones, instalaciones o IP anteriores. |
| TRZ-04 | Las ambigüedades y los datos faltantes permanecen visibles y no se transforman en certezas o valores cero. |
| TRZ-05 | Una comparación no produce cambios hasta confirmar su vista previa. Las filas pendientes se explican y no se aceptan por defecto. |
| TRZ-06 | La misma evidencia no genera automáticamente nuevas identidades, agentes ni cambios de IP al repetir una carga. |
| TRZ-07 | El prototipo distingue acciones y datos simulados de operaciones e historiales reales. |

Los roles existentes de Cyberdesk servirán como referencia para diseñar los controles. Una matriz nueva de permisos, aprobadores y operadores debe acordarse antes de implementar autorizaciones para estos módulos. No se asumirá que ser responsable de un servidor concede acceso de administrador a la aplicación.

## 11. Escenarios que deberá mostrar el prototipo

Los escenarios siguientes guían la revisión. La cobertura implementada y las comprobaciones de la fase F1 se registran en la sección 15; su verificación técnica no equivale a aprobación del usuario.

| Caso | Resultado esperado para revisión |
| --- | --- |
| Persona con varios grupos VPN | Consultar sus membresías y la evidencia de cada acceso sin duplicar su identidad. |
| Permiso USB, lectora o ejecución | Ver alcance, sujeto, referencia de política, vigencia conocida e historial. |
| Regla de Internet para varias IP y una aplicación | Mostrar sujetos tipados y sus relaciones, sin confundir la regla con la aplicación. |
| Aplicación interna y pública | Ver publicaciones separadas, WAF/Cloud WAF y responsables de aplicación y servidor. |
| Retiro de publicación pública | Conservar fecha/motivo y mantener visible una publicación interna que continúe registrada. |
| Varios análisis de la misma aplicación | Identificar el último análisis pertinente por fecha/alcance y consultar reportes anteriores. |
| CSV con nombres iguales y usuarios distintos | Mostrar candidatos separados y evitar afirmar coincidencias o acceso por nombre. |
| Usuario no localizado en referencia VPN | Informar la ausencia de coincidencia, sin concluir un acceso efectivo inexistente. |
| CSV grande, filas inválidas y cancelación | Mantener la interfaz operable, mostrar errores y evitar registros parciales antes de confirmar. |
| Nuevo agente detectado en CSV | Mostrar alta propuesta, origen y relación con host antes de la confirmación de prueba. |
| Agente desconectado y salud desconocida | Mantener ambos estados separados; no diagnosticar daño automáticamente. |
| Versión diferente de la referencia | Mostrar el criterio por plataforma y la necesidad de revisión si la política es insuficiente. |
| Dos entradas con el mismo hostname | Revisar evidencia, distinguir posible reinstalación y preservar ambos historiales hasta decidir. |
| Host con varias IP o cambio de IP | Mostrar observaciones e intervalos conocidos sin inventar fechas de fin. |
| CSV antiguo o repetido | Evitar que sustituya datos más recientes o genere cambios históricos duplicados. |

## 12. Aceptación de la entrega frontend

- [x] El usuario autorizó expresamente la fase frontend M01–M04 el 4 de noviembre de 2026.
- [x] Las pantallas permiten recorrer los casos de la primera versión con datos sintéticos visibles como tales.
- [x] La navegación utiliza parámetros de consulta para filtros y selección; los registros conservan acceso a su historial simulado.
- [x] Revisados ambos temas a 1440, 390 y 320 px, navegación móvil y foco de formularios con teclado.
- [ ] Rendimiento con archivos reales representativos pendiente. Se verificó una muestra sintética de 25 000 filas con 10 resultados por página y cancelación de otra carga; no establece capacidad máxima.
- [x] La comparación muestra procedencia, referencia con fecha/revisión, mapeo, criterio y resultados antes de confirmar.
- [x] Las filas ambiguas no son elegibles para confirmación. Las revisiones XDR conservan los registros y no ejecutan depuración.
- [x] Las altas y cambios de prueba conservan eventos y evidencia original de identidad, agente, IP y publicación.
- [x] Verificados errores de CSV y cancelación sin aplicar cambios; las confirmaciones rechazan referencias obsoletas antes de mutar el inventario.
- [x] Se ejecutaron pruebas del frontend y recorridos de navegador, y se inspeccionaron capturas; la compilación no equivale a aprobación del usuario.
- [x] Primera versión frontend disponible para revisión, con limitaciones registradas en la sección 15.
- [ ] El usuario aprobó explícitamente el frontend de cada módulo que se considera aceptado.

El backend solo podrá planificarse o implementarse según una nueva solicitud que indique ese alcance. No se reutilizará una aprobación visual como autorización tácita para conectar servicios reales.

## 13. Decisiones pendientes para cuando se retome

No hace falta resolverlas para registrar este PRD. Se consultarán al autorizar el módulo correspondiente.

| Tema | Información por confirmar |
| --- | --- |
| Orden de entrega | M01–M04 incluidos en F1; el usuario puede priorizar las observaciones por módulo. |
| VPN | Fuentes, grupos, identificadores, relación con directorios y criterio de «tiene VPN» según la evidencia disponible. |
| Excepciones Cortex | Tipos reales, significado de lectora, campos de dispositivo/ejecutable y referencias de política. |
| Firewall | Proveedores, ámbitos Internet/externo/interno, entidades y representación de reglas/objetos. |
| Aplicaciones | Catálogos de entornos, responsables, servidores, publicaciones y estructura de reportes. |
| XDR | Columnas y estados de exportación, identificadores estables, conectividad, salud y significado de la IP de registro. |
| Sistemas operativos | Nombres de plataforma, compatibilidad del producto y política de versión objetivo por plataforma. |
| Datos temporales | Fechas y zonas presentes en cada exportación; disponibilidad de evidencia de inicio/fin exactos. |
| Comparación | Columnas de identidad, reglas de normalización, candidatos aproximados y revisión de conflictos. |
| Archivos grandes | Muestras anonimizadas o sintéticas, cantidad de filas/tamaño y equipo donde se validará el rendimiento. |
| Persistencia de prueba | Resuelto para F1: memoria temporal y restablecimiento exclusivo del prototipo; no guardar archivos/inventarios en localStorage. |
| Gobierno | Roles, aprobación de accesos, conservación de evidencias y responsables de depuración. |
| Integraciones futuras | Si se necesitará solo registro manual/CSV o conexión real; cualquier automatización necesita aprobación independiente. |

## 14. Fases y registro de aprobación

| Fase | Entrega | Estado actual |
| --- | --- | --- |
| F0 | Registrar requisitos y límites en este Markdown | Documentada |
| F1 | Prototipo frontend M01–M06 | Primeras versiones implementadas; ver secciones 15–18 |
| F2 | Revisión visual, ajustes y aceptación por módulo | Pendiente |
| F3 | Propuesta de backend, datos e integraciones para el alcance aprobado | No autorizada |
| F4 | Implementación y verificación del backend autorizado | No autorizada |

| Módulo | Prototipo solicitado | Prototipo entregado | Frontend aprobado | Backend autorizado |
| --- | --- | --- | --- | --- |
| M01 Accesos | Sí, 4 de noviembre de 2026 | Primera versión frontend | Pendiente | No |
| M02 Aplicaciones | Sí, 4 de noviembre de 2026 | Primera versión frontend | Pendiente | No |
| M03 Herramientas CSV | Sí, 4 de noviembre de 2026 | Primera versión frontend | Pendiente | No |
| M04 Inventario XDR | Sí, 4 de noviembre de 2026 | Primera versión frontend | Pendiente | No |
| M05 Contratos y proveedores | Sí, 4 de noviembre de 2026 | Primera versión frontend | Pendiente | No |
| M06 Administración de servicios | Sí, 4 de noviembre de 2026 | Primera versión frontend | Pendiente | No |

Las futuras aprobaciones deben indicar módulo, alcance y referencia de la revisión aceptada. La fecha, observaciones y decisión se añadirán cuando el usuario realmente las comunique; no se completarán de antemano.

## 15. Entrega F1 — 4 de noviembre de 2026

### Decisiones de esta primera versión

- **Alcance:** los cuatro módulos, solo frontend. El backend existente de tickets/autenticación no recibe nuevos endpoints, tablas ni migraciones.
- **Estado de prueba:** memoria de la pestaña, compartida entre módulos mientras se navega. Recargar, cerrar sesión, cambiar de usuario o confirmar «Restablecer ejemplos» descarta los cambios de prueba. No se persisten CSV ni inventarios en localStorage.
- **Identidades:** ejemplos de inventario independientes de las cuentas de Cyberdesk. Los controles de prueba no constituyen la matriz definitiva de roles; todas las operaciones de estos módulos son simuladas.
- **CSV:** selección local explícita, UTF-8/BOM o Windows-1252 elegida por el revisor; separadores seleccionables, cabeceras y muestra, mapeo manual y referencia congelada con fecha/revisión. Los ejemplos descargables permiten recorrer el flujo sin datos corporativos.
- **Campos mínimos de la simulación XDR:** fuente, ID de agente, hostname y fecha de observación ISO con zona por fila o declarada para el lote. Una IP no informada queda como tal. Estos mínimos deberán revisarse con exportaciones reales anonimizadas.
- **VPN:** conciliación de consulta. Distingue asignación registrada, identidad sin asignación, identidad no localizada, ambigüedad y errores; no concede accesos ni crea identidades a partir del archivo.
- **XDR:** solo propuestas explícitamente seleccionadas y elegibles pueden confirmarse en memoria. La confirmación exige motivo y reconocimiento de la simulación. Un cambio de referencia invalida la confirmación; se debe comparar de nuevo.

### Pantallas y comportamiento entregado

| Módulo | Primera versión frontend |
| --- | --- |
| M01 `/access` | VPN, Cortex, firewall y grupos; búsqueda/filtros por estado/grupo, alta de grupo, registro/edición/retiro administrativo de asignaciones, sujetos tipados, referencias a aplicación/host y eventos con motivo/actor de prueba. Los cambios conservan valores anteriores y registrados. |
| M02 `/applications` | Inventario y registro/edición de aplicaciones, responsables funcional/técnico, registro de servidores con responsable propio y relaciones mediante identificadores explícitos; publicaciones internas/Internet, WAF/Cloud WAF, fechas separadas, alta/retiro de publicación e historial. Reportes sintéticos registrables, alcance, analista, fecha y hallazgos; consulta de anteriores y selección del último por fecha/alcance, indicando incertidumbre cuando falta fecha. |
| M03 `/tools` | Lectura y comparación en Web Worker, progreso real y cancelación, errores de formato, valores originales/normalizados, claves contradictorias/duplicadas, resultados paginados de 10 filas, selección explícita, vista previa, confirmación XDR simulada, resumen de lote y exportación CSV con neutralización de fórmulas. |
| M04 `/endpoints` | Inventario paginado de 8 agentes, filtros por plataforma/revisión y búsqueda por host/agente/activo/usuario/IP; dimensiones de presencia/conexión/salud/versión separadas; referencia numérica de ejemplo por plataforma sin política real aprobada. Candidatos de duplicidad lado a lado y decisiones con motivo, sin fusionar/borrar. Observaciones IP/usuario con procedencia, recepción y lote; consulta de evidencia por fecha de Lima, valores originales e historial. |

El archivo CSV antiguo se inserta en su posición histórica sin hacer retroceder el estado más reciente del agente. Repetir una observación conocida no crea otra instalación ni otro registro de IP. Las IP simultáneas permanecen independientes; no se inventa el inicio ni el fin exactos de su uso. Un agente desconocido con hostname ya registrado y los estados contradictorios para un mismo agente/momento quedan pendientes de revisión, sin alta automática.

### Verificación y evidencias

- Compilación de producción con `npm.cmd run build`; módulos cargados por rutas diferidas y worker separado.
- `npm.cmd run test:ci`: **40 pruebas pasaron** (23 existentes y 17 nuevas), en seis archivos. Cobertura: parser, claves de identidad, dominios/ceros iniciales, fechas con zona, IPv4/IPv6, ambigüedad, duplicados, estados contradictorios, reimportación, cronología, revisión de agentes, retiro parcial de publicación y limpieza al cambiar de sesión.
- Navegador con API de autenticación/tickets **simulada y aislada**, sin datos corporativos ni escrituras reales: alta/retiro VPN, grupos, retiro externo conservando publicación interna, reportes, revisión XDR, confirmación de tres observaciones CSV y reimportación sin propuestas repetidas. Se observaron cero solicitudes de escritura a la API durante ese recorrido.
- Muestra sintética de 25 000 filas comparada y paginada con 10 filas de resultados en el DOM. Otra carga sintética de 400 000 filas se canceló sin aplicar cambios. No son un límite ni una garantía para otros equipos/archivos.
- Revisión de 24 combinaciones de pantalla/tema/ancho: cuatro módulos × claro/oscuro × 1440/390/320 px. Sin desbordamiento del documento ni errores JavaScript; comprobación parcial de contraste de texto sin incidencias en los pares inspeccionados. No sustituye una auditoría completa de accesibilidad.
- Formulario móvil: foco contenido tras 20 tabulaciones, cierre con Escape y navegación móvil comprobados. Capturas inspeccionadas de accesos, aplicaciones, XDR, herramientas y formulario.
- Evidencias locales de prueba (ignoradas por Git): `output/playwright/operations-*`. Los escenarios automáticos mantenidos están en `src/app/operations/*.spec.ts`.

### Límites y decisiones que siguen pendientes

La comparación usa un worker para evitar procesar el texto CSV en el hilo visual, pero esta primera versión conserva el archivo decodificado y las filas/resultados en memoria: **todavía no es lectura por bloques ni procesamiento de archivos de tamaño ilimitado**. Se necesita validar memoria/rendimiento con muestras representativas antes de fijar capacidad. Las vistas previas de confirmación muestran hasta diez propuestas seleccionadas; el conjunto se revisa en los resultados paginados.

La edición avanzada de catálogos, las integraciones con directorios/consolas, la resolución asistida de ambigüedades, adjuntos/PDF, conservación duradera, matriz de permisos de estos módulos, políticas reales de versiones/compatibilidad y ejecución efectiva de accesos/depuración no forman parte de esta primera versión. Una fila ambigua exige corregir la fuente/mapeo o revisar manualmente el registro y volver a comparar; no existe un botón de aceptación automática de candidatos.

Los enlaces de las publicaciones y evidencias se muestran como texto. Las decisiones y observaciones son de prueba y no equivalen a auditoría autenticada. El backend de los módulos sigue **no autorizado**. El frontend de M01–M04 sigue **pendiente de revisión del usuario**.

### Recorrido sugerido de revisión

1. Abre `http://localhost:4200` e inicia sesión con tu cuenta existente. Entra a los cuatro módulos nuevos del menú.
2. En Accesos, revisa los dos grupos de la misma identidad, las excepciones y las reglas; prueba un registro y su retiro.
3. En Aplicaciones, abre «Portal de ejemplo», revisa los responsables de sus servidores, los dos reportes y retira solo la publicación de Internet.
4. En Herramientas, selecciona VPN o XDR, descarga el CSV de ejemplo, vuelve a seleccionarlo localmente y mapea las cabeceras. Compara antes de confirmar. La confirmación solo está disponible para propuestas XDR elegibles.
5. Consulta el historial del agente, su evidencia IP y el lote. Repite el archivo para comprobar que no se proponen nuevamente las mismas observaciones.
6. Registra tus observaciones por módulo. La aprobación del frontend y cualquier fase de backend deberán indicarse expresamente después.

## 16. M05 — Contratos, proveedores y ejecución del servicio

Ampliación solicitada el **4 de noviembre de 2026** e implementada como **prototipo frontend**. El usuario pidió registrar trazabilidad de contratos con proveedores, gestionar entregables, informes de ejecución y documentos según el servicio. La ubicación definitiva y la reorganización o retiro de otros módulos quedan para una revisión posterior; esta entrega agrega `/contracts` al menú actual y conserva los demás módulos.

### Alcance y requisitos

| ID | Necesidad / primera versión para revisión |
| --- | --- |
| CON-01 | Registrar y editar proveedores: nombre, referencia declarada, servicios ofrecidos, contacto y correo. Un proveedor puede tener varios contratos; no crea una cuenta de Cyberdesk. |
| CON-02 | Registrar y editar contrato: referencia, proveedor, servicio contratado, alcance/obligaciones, responsable interno, firma declarada, inicio/término y estado registrado. |
| CON-03 | Programar entregables con descripción, responsable y fecha prevista conocida; registrar recepción, revisión, observaciones y conformidad por separado. |
| CON-04 | Exigir recepción para Entregado/En revisión/Observado/Conforme; exigir observaciones en Observado y revisor/fecha en Conforme. Conservar lo anterior al corregir fechas, reprogramar o reabrir una revisión. |
| CON-05 | Registrar y editar informes de ejecución: referencia, título, autor, período, emisión, actividades y entregable relacionado cuando corresponda. Un informe no confirma automáticamente una entrega ni el cumplimiento del servicio. |
| CON-06 | Registrar documentos: contrato, adenda, entregable, informe, acta, conformidad, correspondencia u otro; referencia textual, autor, emisión, versión y vínculos explícitos con el contrato, entregable e informe. |
| CON-07 | Adjuntar opcionalmente un archivo local temporal y descargarlo desde el prototipo. Mostrar nombre y tamaño reales; no enviar el archivo a la API, persistirlo en localStorage ni abrir/ejecutar su contenido. Las referencias sintéticas iniciales no simulan archivos adjuntos inexistentes. |
| CON-08 | Registrar una nueva versión documental conservando la previa y su archivo. La relación con la versión anterior queda explícita; los cambios se registran con motivo, actor simulado, fecha de registro y valores anteriores/registrados. |
| CON-09 | Consultar inventario, filtros de proveedor/estado y seguimiento por fecha de entrega superada; detalle con entregables, informes, documentos e historial. |
| CON-10 | Mantener el frontend claro/oscuro, navegación móvil, foco accesible, errores de validación, vacíos y paginación. No agregar tablas, endpoints o integraciones del módulo. |

Los estados propuestos son **Borrador, Vigente, Suspendido, Finalizado y Cancelado** para el contrato, y **Pendiente, Entregado, En revisión, Observado, Conforme y Cancelado** para el entregable. Son vocabulario del prototipo por validar con el equipo. El cierre del contrato no cancela ni acepta automáticamente sus entregables.

La fecha superada se deriva de una fecha prevista anterior al día de Lima y de la falta de recepción registrada. Es una señal de seguimiento, no una conclusión de incumplimiento legal ni una penalidad. No se inventan fechas, montos, porcentajes de ejecución, plazos de alerta ni obligaciones. Las fechas ausentes aparecen como `Dato no disponible`. Las fechas declaradas no equivalen a una comprobación externa.

### Recorrido implementado

1. En **Proveedores**, registrar o editar la ficha y consultar sus contratos.
2. En **Contratos**, registrar servicio y alcance, responsable y fechas; buscar o filtrar por proveedor, estado o entregas pendientes con fecha superada.
3. Abrir un contrato y **programar un entregable**. Registrar su recepción y revisión. Una conformidad exige revisor y fecha; una observación requiere explicación.
4. En **Informes de ejecución**, registrar actividades y período y, opcionalmente, relacionar el entregable del mismo contrato.
5. En **Documentos**, registrar referencia o seleccionar un archivo local. Vincularlo al entregable/informe correspondiente; registrar una nueva versión conservando la anterior.
6. Consultar **Historial** para revisar cambios, motivos y valores anteriores/registrados.

Hay ejemplos visibles de un contrato vigente con entregables observado, conforme y pendiente, y un borrador sin fechas ni entregas. Los datos y documentos iniciales son sintéticos. La lista de contratos se pagina de ocho en ocho y las colecciones de detalle de diez en diez.

### Verificación de esta ampliación

- `npm.cmd run test:ci`: **49 pruebas pasaron** en ocho archivos: 40 previas, ocho nuevas de integridad contractual y una del formulario compartido. Se verifica cronología, conformidad incompleta, reprogramación con historial, informes y vínculos del mismo contrato, conservación de versiones y archivos, cierre sin pérdida de registros y limpieza por sesión/restablecimiento.
- Compilación de producción con carga diferida del módulo, sin nuevas dependencias.
- Recorrido de navegador con sesión/API de prueba aisladas: proveedor → contrato → entregable → conformidad → informe → archivo local → nueva versión → historial → cierre → restablecimiento. Descarga verificada contra el contenido sintético original y cero escrituras a la API en ese recorrido.
- Evidencias visuales y scripts locales en `output/playwright/contracts-*` (ignorados por Git). La inspección y pruebas del frontend no equivalen a aprobación del usuario.
- Verificadas 36 combinaciones de seis vistas, dos temas y anchos 1440/390/320 px, sin desbordamiento de la página ni errores JavaScript. Se inspeccionaron capturas de entregables, documentos y formulario; 22 tabulaciones permanecieron dentro del diálogo y Escape lo cerró.

### Persistencia, límites y decisiones pendientes

Todos los registros y archivos de M05 se mantienen **solo en memoria de la pestaña**, compartiendo el restablecimiento de los prototipos existentes. Recargar, cerrar sesión, cambiar de usuario o confirmar el restablecimiento descarta los datos y archivos. Cancelar el formulario no adjunta el archivo al contrato. No hay carga, conservación ni descarga documental desde servidor.

Quedan para decisión posterior: ubicación definitiva del módulo, reorganización del menú, matriz de roles/aprobaciones, catálogos de servicios y obligaciones reales, conservación y permisos documentales, integración con compras/pagos, penalidades, firmas, notificaciones, análisis del contenido y validación/seguridad de adjuntos. El prototipo no incluye esos servicios ni interpreta jurídicamente los contratos.

**Frontend M05:** implementado para revisión, aprobación del usuario pendiente. **Backend M05:** no autorizado ni implementado. Los módulos M01–M04 permanecen disponibles; no se han retirado ni reubicado.

## 17. M04 — Gráficas y conteos por mes

El usuario solicitó comparar la cantidad de equipos con Cortex XDR instalado por período y eligió expresamente **un período por mes**. La ampliación es solo frontend y se consulta en `/endpoints?view=charts`, mediante «Gráficas por mes» dentro del inventario XDR.

### Comportamiento implementado

- Un registro por **año y mes**, con cantidad de equipos con instalación **reportada**, fuente, fecha de emisión del reporte si se conoce, observaciones e historial de registro/corrección.
- Gráfica de barras con los doce meses del año seleccionado y una gráfica propia para el mes elegido. Las cantidades se mantienen independientes: no se suman períodos para afirmar un total de equipos nuevos.
- Un mes sin información muestra **Sin registro**. Un cero declarado es un dato diferente y conserva su registro/gráfica. No se rellenan meses faltantes con cero.
- Dos formas de registro: **Registrar mes**, para el total de un reporte, o **Seleccionar equipos del inventario**, para conservar un corte de los activos elegidos y derivar su cantidad.
- En la selección, la identidad se agrupa por **fuente + ID de activo**. Varios agentes del mismo activo cuentan como un equipo. Hostname e IP no se usan para fusionar equipos. Los registros sin ID de activo/fuente quedan fuera del conteo automático; un total agregado puede registrarse desde un reporte que lo respalde.
- La selección corresponde a una declaración del revisor respaldada por la fuente indicada. **No se infiere instalación operativa de una entrada de consola, de su conexión, de una fila CSV ni de su fecha de importación.** El formulario exige declarar el significado del conteo antes de confirmar.
- Registrar otro mes no cambia los anteriores. El corte guarda una copia de los activos seleccionados, sus hostnames, plataformas y agentes relacionados; las modificaciones posteriores del inventario o nuevas cargas CSV no alteran ese corte.
- Un mes repetido no crea otra barra ni se acumula: se debe abrir «Actualizar este mes con historial». La corrección conserva la cifra anterior, el motivo, el actor simulado y la fecha de registro. El mes de un registro existente no se puede mover a otro período.
- Los selectores conservan año y mes en los parámetros de navegación y permiten volver al inventario. La selección/evidencia de equipos se pagina de ocho en ocho.

Los tres conteos iniciales son **reportes mensuales ficticios**, identificados como tales; no se derivan del inventario de ejemplo ni representan una consola real. Los nuevos períodos, como el resto del prototipo, se conservan únicamente en memoria y se descartan al recargar, cambiar/cerrar sesión o restablecer los ejemplos.

### Verificación y decisiones pendientes

`npm.cmd run test:ci`: **57 pruebas pasaron**, incluidas ocho nuevas de independencia mensual, cero frente a ausencia de datos, meses duplicados, validación de cantidades/fechas, correcciones con historial, agrupación de agentes por activo, conservación de cortes frente a CSV posteriores y limpieza por sesión. Compilación de producción sin nuevas dependencias.

Recorrido de navegador con sesión/API simuladas: cambio de mes, alta de diciembre sin modificar noviembre, rechazo de duplicado, corrección de noviembre, selección de un activo con dos agentes contando un equipo, cambio de año, cero explícito y restablecimiento; sin errores JavaScript ni escrituras a la API. Evidencias locales en `output/playwright/xdr-month-*` (ignoradas por Git).

Verificadas 18 combinaciones visuales: mes registrado, mes ausente y año sin datos, en claro/oscuro a 1440/390/320 px. Sin desbordamiento de la página ni errores JavaScript; capturas de escritorio y móvil inspeccionadas. Los formularios conservaron sus márgenes laterales, el foco tras 18 tabulaciones y los cierres con Cancelar/Escape.

La elaboración automática de cortes desde exportaciones completas de la consola, las reglas de evidencia de instalación, la aprobación del conteo, comparaciones entre fuentes y la persistencia duradera requerirán especificación posterior. Una carga CSV no crea por sí sola un período ni permite asumir que el archivo representa todos los equipos del mes. La aprobación visual y el backend de esta ampliación permanecen pendientes.

## 18. M06 — Administración visual de servicios

Módulo frontend solicitado para registrar servicios internos y ver sus páginas en **pequeñas ventanas organizadas en una cuadrícula** dentro de una misma pantalla. La referencia visual aportada es una ventana de navegador. Se implementa en `/services`, con acceso desde el menú «Servicios», sin reorganizar los módulos anteriores.

### Funciones implementadas

| ID | Primera versión frontend |
| --- | --- |
| SER-01 | Agregar/editar nombre, URL absoluta HTTP/HTTPS, responsable, agrupación, entorno, notas, posición y estado del registro. No se admiten esquemas ejecutables ni credenciales embebidas en la URL. |
| SER-02 | Cuadrícula adaptable con barra de dirección, controles de recarga/ampliación, ventana incrustada, responsable y última solicitud de vista. Orden por posición y, en empates, nombre; filtros por texto y estado. |
| SER-03 | Iniciar, detener o recargar cada vista y aplicar las mismas acciones a los servicios visibles. Las URLs registradas permanecen detenidas hasta iniciarlas; los ejemplos locales no hacen solicitudes a los dominios de ejemplo. |
| SER-04 | Configurar recarga individual manual, cada 1, 5, 10, 15 u otros minutos enteros; el formulario admite un intervalo personalizado y el panel permite aplicarlo a los servicios visibles. Cero significa recarga manual. |
| SER-05 | Pausar la recarga programada con la pestaña oculta. Al volver, programar un nuevo plazo sin ráfagas para recuperar recargas atrasadas. Detener la vista elimina su marco; al salir del módulo se destruyen las vistas y el temporizador del panel. |
| SER-06 | Abrir el servicio en una pestaña independiente cuando sea necesario. El panel no intenta saltarse restricciones de integración, autenticación, contenido mixto o seguridad del navegador. |
| SER-07 | Registrar una revisión **manual** como Accesible observado, No accesible observado o Inconcluso, con descripción, actor de prueba, motivo y fecha. Mantenerla separada de los eventos de carga del marco. |
| SER-08 | Consultar historial de configuración/revisiones; retirar un registro conservando su historial. Una modificación de URL o tipo de vista invalida la observación anterior como estado actual y conserva su evidencia histórica. |

La configuración y el historial continúan siendo **temporales en memoria**. Recargar/cerrar sesión, cambiar de usuario o restablecer ejemplos descarta los registros de prueba. Las páginas configuradas se cargan **desde el navegador del usuario** al iniciarlas, no desde un nuevo servidor de Cyberdesk. Por eso el aviso del módulo distingue los ejemplos locales de las vistas de URL.

### Alcance real de la disponibilidad

Este módulo permite una **revisión visual**, no una comprobación automática de salud. Un evento `load` del iframe puede ocurrir aunque no se haya mostrado correctamente el servicio; no se obtiene con él un estado HTTP fiable ni se deduce «Disponible». La página puede impedir la incrustación mediante sus políticas y exigir acceso en una pestaña normal. Estas limitaciones se fundamentan en la [referencia de iframe de MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe) y la [directiva frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors).

Las vistas usan un marco aislado que permite scripts/formularios, sin acceso al origen de Cyberdesk, navegación superior ni ventanas emergentes desde el marco. Este aislamiento puede limitar autenticación, almacenamiento o scripts de algunas aplicaciones: se ofrece «Abrir en pestaña». Un destino HTTP desde un Cyberdesk HTTPS se ofrece en pestaña y no se fuerza dentro del marco. Las páginas y sus propios scripts mantienen su comportamiento de aplicación; la pausa del panel controla su recarga programada, no cambia el servicio externo.

La vista previa se revisa en `http://localhost:4200/services`. No se debilitó el CSP ni se añadieron endpoints al backend existente. Para una publicación posterior deberán definirse los orígenes permitidos en `frame-src`, las políticas de las páginas destino y el acceso desde la red/VPN correspondiente. Quedan pendientes las comprobaciones de disponibilidad desde un backend autorizado, reglas de alertas, historial duradero, matriz de permisos, autenticación integrada y cualquier métrica real de disponibilidad. La recarga de pantalla no es un monitor de red 24/7.

### Verificación

- **65 pruebas pasaron**: 57 anteriores y ocho nuevas sobre URLs, temporizadores de 1/5 minutos, modo manual, pausa/reanudación, ausencia de ráfagas, observaciones manuales, retiro, limpieza por sesión y renderizado/recarga de iframe sin afirmar salud. Editar metadatos no navega inesperadamente la ventana.
- Recorrido con páginas sintéticas interceptadas y reloj de Playwright: alta de URL, rechazo de URL ejecutable, inicio explícito, contenido mostrado en el marco, recarga al minuto, modo manual, pestaña oculta/reanudada, parada, intervalo común, ampliación, revisión visual y retiro. Sin escrituras a la API de Cyberdesk ni acceso a servicios internos reales.
- Cuadrícula revisada en claro/oscuro a 1440/390/320 px, sin desbordamiento de página ni errores JavaScript. Se comprobó una página con `frame-ancestors 'none'`: no se le atribuyó caída/disponibilidad y pudo abrirse en pestaña. El error esperado de política del navegador no se presenta como una comprobación de salud.
- Formulario móvil: márgenes conservados, veinte tabulaciones dentro del diálogo y cierre con Escape. Evidencias locales en `output/playwright/services-*`, ignoradas por Git.
- Compilación de producción correcta, sin advertencias y sin nuevas dependencias; carga inicial de 499,36 kB dentro del presupuesto existente de 500 kB. Los estilos compartidos de los prototipos se cargan con sus componentes.

**Frontend M06:** primera versión para revisión, aprobación pendiente. **Backend M06:** no autorizado ni implementado.

## 19. Entrega F2 — backend M01–M06 autorizado

El 4 de noviembre de 2026 el usuario pidió el backend para probar la funcionalidad y confirmó expresamente **todos los módulos nuevos**. Se conserva Spring Boot y PostgreSQL, con las cuentas y roles actuales. La autorización de implementación no equivale a aceptación visual ni a autorización para operar consolas externas.

| Módulo | Comportamiento persistido |
| --- | --- |
| M01 | Identidades inventariadas, grupos y asignaciones VPN/Cortex/firewall con referencias e historial |
| M02 | Servidores, responsables, aplicaciones, publicaciones/retiros y reportes con hallazgos por alcance |
| M03 | Comparación local; confirmación XDR validada en servidor, lote, origen, actor y filas seleccionadas. VPN solo consulta |
| M04 | Agentes, revisiones, cronología IP y cortes mensuales independientes; conteos seleccionados derivados por servidor |
| M05 | Proveedores, contratos, entregables/conformidad, informes, documentos y archivos/versiones conservados |
| M06 | Configuración, responsables y revisiones; comprobaciones HEAD para destinos autorizados, separadas de la vista incrustada |

Se agrega migración Flyway V2 sin convertir ejemplos sintéticos en datos operativos. El historial usa usuario autenticado y fecha de servidor, con valores anteriores/registrados; los documentos y sus archivos no se sobrescriben. Cada escritura usa una revisión compartida y transacción. Un conflicto devuelve 409 y requiere revisión, sin aplicar cambios parciales. No se implementan borrados físicos desde la interfaz.

Los límites técnicos iniciales (comandos JSON 8 MiB, archivo 8 MiB y multipart 9 MiB) protegen la memoria del servidor y son configurables por evolución del contrato; no son límites de negocio acordados. Los CSV extensos se analizan localmente y se pueden confirmar mediante selecciones menores si una petición supera el tamaño permitido. No se ha medido volumen institucional.

No se conectan APIs de VPN, Cortex, firewall o WAF para conceder accesos, reinstalar, depurar o modificar reglas. No se infiere continuidad de una IP entre observaciones ni instalación efectiva a partir de un registro. HEAD no certifica funcionalidad o disponibilidad integral. No se incluyen programación de comprobaciones cuando el navegador está cerrado, notificaciones, firma, pagos, retención institucional ni extracción automática de PDF.

Configuración, contrato, evidencia y verificaciones: [BACKEND.md](BACKEND.md#operaciones-m01m06). Interfaz vigente: [FRONTEND.md](FRONTEND.md#operaciones-conectadas-a-postgresql).
