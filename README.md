# Cyberdesk — solicitudes e incidentes de ciberseguridad

Aplicación Angular con backend **Spring Boot y PostgreSQL**. Permite registrar solicitudes e incidentes, asignar responsables, priorizar, documentar acciones, resolver, cerrar y reabrir casos con historial compartido.

## Ejecutar en Windows

Requisitos: Node compatible con Angular 22 (`^22.22.3`, `^24.15.0` o `>=26.0.0`), **JDK 21 o posterior** y Docker Desktop iniciado. Maven Wrapper incluido; el script encuentra un JDK compatible sin cambiar la configuración global de Java.

Desde la raíz del repositorio:

```powershell
npm.cmd ci
npm.cmd run setup:local
npm.cmd run db:start
npm.cmd run backend:dev
```

En otra terminal:

```powershell
npm.cmd start
```

Abrir **http://localhost:4200**. Angular redirige `/api` a Spring Boot en `127.0.0.1:8081`; PostgreSQL escucha únicamente en `127.0.0.1:54320`.

La primera cuenta es `admin@cyberdesk.local`. Su contraseña aleatoria está en `BOOTSTRAP_PASSWORD` dentro del archivo local `.env`. El primer acceso obliga a cambiarla. Las variables de bootstrap solo crean una cuenta si la base no tiene usuarios: no restablecen contraseñas existentes. Retira `BOOTSTRAP_PASSWORD` de `.env` después de crear la cuenta.

`setup:local` conserva un `.env` existente. Este archivo y los datos de PostgreSQL no se incluyen en Git. No se instalan cuentas con contraseñas predeterminadas ni tickets de demostración.

## Funciones

- Acceso por correo y contraseña, cambio de contraseña y sesiones persistidas en PostgreSQL.
- Administración de usuarios, roles y activación de cuentas desde Equipo.
- Roles **Administrador**, **Analista** y **Consulta**, con permisos comprobados en la API.
- Spring Security con permisos HTTP y por método en escrituras de tickets/operaciones; Jakarta Validation en formularios y comandos JSON/multipart.
- Spring Boot Actuator: salud y sondas con respuesta mínima; métricas de diagnóstico solo para administradores autenticados.
- Bandeja, búsqueda, filtros, tablero, visión general, mis asignaciones y actividad.
- Búsqueda de casos con las propias palabras: filtros, fechas, identificadores y texto en español, con coincidencias a la vista.
- Creación y seguimiento de tickets con reglas de transición y resolución documentada.
- Vínculos entre tickets y registros de los módulos de operación, consultables desde ambos lados y con historial.
- Asistencia opcional con IA local: resumen de tickets, sugerencia de categoría y prioridad, borradores de notas y señalar el caso buscado, sin API key ni servicios externos.
- Eventos con usuario autenticado y fecha del servidor, guardados en la misma transacción que el cambio.
- Control de versiones: una edición desactualizada recibe HTTP 409 y no sobrescribe cambios de otra persona.
- Exportación CSV con nombres reales del equipo y neutralización de fórmulas.
- Modo claro y oscuro alternable desde el acceso y la barra superior, con preferencia guardada en el navegador.
- Accesos VPN/Cortex/firewall e identidades inventariadas, aplicaciones/servidores/publicaciones y reportes de vulnerabilidades.
- Comparación CSV local con confirmación XDR validada y persistida por el servidor, historial de IP y cortes mensuales independientes.
- Proveedores, contratos, entregables, informes y archivos documentales con versiones conservadas.
- Panel de servicios con URL, responsable, recarga de vistas y comprobación HTTP para destinos autorizados.

Usa el botón **Actualizar datos del servidor** para consultar cambios recientes del equipo. Los objetivos de atención siguen siendo provisionales, sujetos a aprobación institucional.

Con el backend iniciado, `http://localhost:8081/actuator/health`, `/actuator/health/liveness` y `/actuator/health/readiness` permiten comprobar su estado. `/actuator/metrics` exige la sesión de un administrador que haya cambiado su contraseña temporal. No se exponen variables de entorno, volcados de memoria ni apagado remoto. Contrato y permisos: [seguridad, validación y Actuator](docs/BACKEND.md#spring-security-validation-y-actuator).

## Pruebas y compilación

```powershell
npm.cmd run db:test
npm.cmd run backend:test
npm.cmd run test:ci
npm.cmd run audit
npm.cmd run audit:prod
npm.cmd run build
npm.cmd run backend:build
```

Las pruebas del backend usan HTTP real y una base PostgreSQL separada, `cyberdesk_test`, en `127.0.0.1:54321`. El frontend usa Vitest y jsdom. La prueba funcional con navegador se describe en [docs/BACKEND.md](docs/BACKEND.md).

El paquete `backend/target/cyberdesk-api-1.0.0.jar` incluye el frontend compilado si se ejecutó `npm run build` antes de empaquetar. Con PostgreSQL iniciado:

```powershell
java -jar backend/target/cyberdesk-api-1.0.0.jar
```

Abrir **http://localhost:8081**. Usa Java 21 o posterior también para ejecutar el JAR. Detén ese proceso antes de reemplazar el mismo archivo en Windows.

En Linux/macOS, desde `backend`, ejecutar `./mvnw spring-boot:run`, `./mvnw test` o `./mvnw package -DskipTests`, con un JDK compatible y el `.env` en la raíz.

## Documentación

- [Backend, contrato HTTP, decisiones y operación](docs/BACKEND.md).
- [Despliegue HTTPS, respaldos periódicos y ensayo de recuperación](docs/DESPLIEGUE.md). La configuración Docker del sistema completo se prepara con `npm run deploy:setup`; usa un volumen distinto al de desarrollo y no importa sus datos automáticamente.
- [Arquitectura e integración del frontend](docs/FRONTEND.md).
- [IA local: activación, seguridad y límites](docs/IA-LOCAL.md).
- [Actualización y revisión de dependencias](docs/ACTUALIZACION-DEPENDENCIAS.md).
- [PRD de módulos de operación: accesos, aplicaciones, CSV, inventario XDR, contratos y servicios](docs/PRD-MODULOS-CIBERSEGURIDAD.md). Los seis módulos están conectados a PostgreSQL en `/access`, `/applications`, `/tools`, `/endpoints`, `/contracts` y `/services`. No se importan los ejemplos del prototipo. Para comprobar servicios desde el servidor configura `SERVICE_PROBE_TARGETS` siguiendo [BACKEND.md](docs/BACKEND.md#operación-de-servicios).

Se continúa aplicando el perfil [AI Dev Workspace](https://github.com/Aquatimez1991/herramientas-de-IA/blob/2c2f4a31917e77fa43dbc2587ed7eed12926935c/agentes/ai-dev-workspace/AGENTE.md). La construcción visual original usó [Angular Cybersecurity Frontend Engineer](https://github.com/Aquatimez1991/herramientas-de-IA/blob/2c2f4a31917e77fa43dbc2587ed7eed12926935c/agentes/angular-cybersecurity-frontend-engineer/AGENTE.md).
