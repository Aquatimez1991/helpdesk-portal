# Despliegue, respaldos y recuperación

Etapa operativa iniciada el **3 de diciembre de 2026**, tras la revisión de pendientes. Comprende empaquetado Angular/Spring Boot, HTTPS, persistencia explícita, respaldo periódico y ensayo de restauración. No incorpora nuevos módulos ni cambia la base de trabajo.

## Entornos separados

| Entorno | Configuración | Datos |
| --- | --- | --- |
| Desarrollo existente | `compose.yml`, `.env` | Volumen `cyberdesk_cyberdesk_data`; PostgreSQL en loopback 54320 |
| Pruebas HTTP existentes | Perfil `test` de `compose.yml` | `db-test` temporal en 54321 |
| Despliegue preparado | `compose.deploy.yml`, `.env.deploy` | Volumen externo elegido en `CYBERDESK_DATA_VOLUME`; sin puerto de base publicado |
| Ensayo de recuperación | `scripts/verify-backup.ps1` | Contenedor único, sin red ni puertos, datos en tmpfs, retirado al finalizar |

El despliegue **no migra automáticamente** los datos existentes. Su volumen inicial predeterminado es `cyberdesk_deploy_data`, distinto al de desarrollo. No montar un mismo volumen de PostgreSQL en dos servidores simultáneos. Cambiar el nombre del volumen conecta otro conjunto de datos: no equivale a migrarlos.

## Preparar y ejecutar

Requiere Docker con contenedores Linux y Compose v2; Node para generar la configuración inicial. La construcción descarga imágenes y dependencias de npm/Maven. No necesita Java instalado en el host.

```powershell
npm.cmd run deploy:setup
docker volume create cyberdesk_deploy_data
npm.cmd run deploy:up
```

`deploy:setup` genera `.env.deploy` y secretos aleatorios independientes en `output/deployment/secrets`. No imprime contraseñas, no altera `.env`, no crea volúmenes ni modifica una configuración existente. Los secretos se montan individualmente mediante Compose; Spring Boot los lee como [árbol de configuración](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.configtree). El directorio de secretos se crea con modo 0700 en Unix; sus archivos permiten lectura al UID del contenedor. En Windows los permisos efectivos dependen de las ACL del directorio: restringirlo al administrador del servicio. Los secretos de Compose son archivos locales, no un almacén cifrado.

La imagen compila el frontend e incorpora su resultado al JAR. El proceso de aplicación utiliza UID 10001, sistema de archivos de solo lectura y `/tmp` temporal. La base y el backend no publican puertos; Caddy ofrece ambos bajo **https://localhost:8443**. Los servicios usan reinicio `unless-stopped`, comprobaciones de salud y logs con rotación. Docker/servicio de contenedores debe iniciar con el servidor; la política no inicia Docker Desktop por sí misma ni reinicia un proceso únicamente por estar `unhealthy`. Referencia: [dependencias y orden de inicio de Compose](https://docs.docker.com/compose/how-tos/startup-order/).

La base usa un volumen **externo**: Compose falla si no existe y no lo elimina con `down -v`. Un administrador todavía puede borrarlo expresamente con Docker; el respaldo sigue siendo necesario. Detener normalmente con:

```powershell
npm.cmd run deploy:stop
```

## Certificados, red y primera cuenta

La configuración inicial usa `CYBERDESK_TLS=internal`: Caddy emite el certificado con una CA propia. No se instala esa CA automáticamente en el equipo. Para una revisión local puede exportarse solo su certificado público:

```powershell
docker compose --env-file .env.deploy -f compose.deploy.yml cp proxy:/data/caddy/pki/authorities/local/root.crt output/deployment/caddy-root.crt
curl.exe --cacert output/deployment/caddy-root.crt https://localhost:8443/actuator/health/readiness
```

Usar `--cacert` valida el certificado sin desactivar TLS ni cambiar la confianza global. Para usuarios reales, TI debe distribuir la CA aprobada o proporcionar certificado y clave en el directorio de TLS. En este último caso, configurar `CYBERDESK_TLS=/etc/cyberdesk/tls/fullchain.pem /etc/cyberdesk/tls/private.key`. El certificado debe cubrir el nombre de `CYBERDESK_HOST`; proteger el directorio y sus claves. Conservar también los datos de Caddy si se usa su CA interna; eliminar su volumen cambia esa CA.

Antes de acceso desde otras máquinas, configurar dominio/DNS, certificado, IP de escucha en `CYBERDESK_BIND_ADDRESS` y puerto, además del firewall institucional. Por defecto solo escucha en loopback. No se publicó el sistema en Internet ni se modificó el firewall.

Caddy reemplaza `X-Forwarded-For`, `X-Forwarded-Proto` y `X-Forwarded-Host`; Tomcat interpreta las cabeceras mediante su soporte nativo y la aplicación no se publica directamente. La confianza corresponde a esta topología de contenedores administrados. Si se agrega otro proxy/balanceador hay que revisar la cadena de confianza antes de habilitarlo. Las cookies de sesión se emiten `Secure`, `HttpOnly` y `SameSite=Strict`; CSRF y los permisos existentes permanecen activos.

La cuenta inicial se indica en `CYBERDESK_BOOTSTRAP_EMAIL`. Su contraseña se consulta localmente en `output/deployment/secrets/bootstrap_password`. El primer acceso obliga a cambiarla. Después, dejar `CYBERDESK_BOOTSTRAP_EMAIL` vacío y recrear la aplicación para deshabilitar el alta inicial. Modificar el secreto no restablece una cuenta existente. Si se reutiliza una base, sus claves de roles deben coincidir con los secretos: la inicialización de PostgreSQL no cambia contraseñas en un volumen ya inicializado.

Un destino HTTP puede quedar bloqueado como contenido mixto al incrustarse desde HTTPS; sigue disponible la apertura en pestaña. Tampoco se eluden las políticas de iframe del destino.

## Respaldos manuales y periódicos

```powershell
# Base de desarrollo existente:
npm.cmd run db:backup
# Base del despliegue:
npm.cmd run deploy:backup
```

Se generan tres archivos: `.dump` PostgreSQL custom, `.dump.sha256` y `.dump.json`. Los nombres son únicos y las fechas se guardan en UTC. El archivo definitivo aparece tras completar su copia y metadatos. El índice y SHA-256 comprueban legibilidad e integridad del archivo; **no prueban todavía su restauración ni acreditan su autenticidad**.

El servicio `backup` realiza un respaldo al iniciar y después cada `BACKUP_INTERVAL_SECONDS` (86400 segundos por defecto; mínimo 60). El destino es `CYBERDESK_BACKUP_DIRECTORY`; se monta únicamente ese directorio. Cada respaldo usa el snapshot consistente de `pg_dump`. Si falla, no publica el `.dump` parcial, registra el fallo y su comprobación de salud falla. El intento se repite al siguiente intervalo. Los errores de esta tarea no reinician la base. Consultar:

En Linux, `deploy:setup` registra el UID/GID del usuario que lo ejecuta en `CYBERDESK_BACKUP_UID/GID`, para escribir en el directorio protegido sin privilegios adicionales. Si se cambia el destino, ajustar su propiedad/permisos a ese usuario. En Docker Desktop para Windows se utiliza UID/GID 0 dentro del contenedor y las ACL del directorio en el host siguen siendo necesarias.

```powershell
docker compose --env-file .env.deploy -f compose.deploy.yml ps
docker compose --env-file .env.deploy -f compose.deploy.yml logs --tail 30 backup
```

El respaldo usa el propietario para conservar esquema, permisos y datos; sus credenciales se entregan solo a los servicios que las necesitan. Los dumps incluyen información sensible, hashes de contraseña y sesiones: restringir su acceso. No contienen los secretos locales de Docker ni la CA/clave privada de Caddy; conservar estos por separado y de forma protegida.

No se eliminan respaldos automáticamente. Deben acordarse frecuencia, capacidad, retención, cifrado y destino externo antes de producción. El directorio predeterminado está en el mismo equipo: **no cubre la pérdida del servidor**. No se configuró ni verificó una copia fuera de él. Un estado `unhealthy` se ve en Docker; todavía no envía alertas por correo.

## Ensayar la recuperación

```powershell
npm.cmd run db:verify-backup -- -Backup "output/backups/ARCHIVO.dump"
# Para respaldos del despliegue, usar su ruta en output/deployment/backups.
```

El verificador comprueba primero SHA-256, crea PostgreSQL 18 sin red/puertos ni volumen de trabajo, restaura **todo el archivo en una transacción** y valida:

- Migraciones Flyway sin fallos y al menos las dos iniciales.
- Recuento de filas de cada tabla pública restaurada.
- SHA-256 de todos los archivos documentales almacenados.
- Permisos de ejecución y presencia de las cinco protecciones de historial.

Se guarda un informe sin valores de registros en `output/recovery`. El contenedor se retira al terminar, también si falla. La autenticación local `trust` solo se utiliza dentro de ese contenedor sin red. `-TmpfsMegabytes` permite aumentar el límite inicial de 2048 MiB cuando el respaldo lo requiera. Restaurar únicamente archivos propios y de origen confiable: un dump contiene SQL ejecutable. Referencia de las opciones: [pg_restore de PostgreSQL 18](https://www.postgresql.org/docs/18/app-pgrestore.html).

Este ensayo verifica la recuperación del archivo y sus controles; no compara el estado restaurado contra una base que puede seguir cambiando ni reemplaza la validación funcional del sistema recuperado. El informe pertenece al SHA-256 concreto: un respaldo posterior debe verificarse por separado.

## Recuperación ante pérdida o corrupción

1. Conservar la base/volumen afectados y el dump original; registrar el último respaldo recuperable y detener las escrituras durante el cambio definitivo.
2. Verificar el respaldo con el procedimiento aislado anterior.
3. En un entorno de recuperación, crear **otro volumen** y una configuración separada con secretos controlados. Iniciar únicamente `db`, preparar el rol de ejecución y restaurar el dump con `pg_restore --no-owner --single-transaction --exit-on-error` en una base vacía. No usar `--clean` sobre la base de trabajo.
4. Iniciar la versión compatible de la aplicación; revisar las migraciones pendientes antes de permitir su ejecución. Validar cuentas, tickets, inventarios, historial, documentos y permisos. Revocar las sesiones recuperadas antes de devolver acceso al equipo.
5. Cambiar el servicio al entorno recuperado solo después de aprobar esa validación. Conservar el volumen anterior hasta confirmar la recuperación y el nuevo respaldo.

El script de ensayo no ejecuta los pasos de sustitución del entorno de trabajo ni restaura sobre una base existente. El tiempo de recuperación y la pérdida máxima admisible de datos deben definirse con el equipo.

## Versiones y verificación de esta etapa

Las dependencias de npm se instalan con `npm ci` y Maven Wrapper conserva su versión. Las imágenes base usan ramas de versión (`node:24`, Java 21, PostgreSQL 18 y Caddy 2); antes de una entrega institucional deben revisarse sus actualizaciones y fijarse los digests aprobados. No se presenta esta configuración como una certificación de seguridad ni alta disponibilidad.

Verificación local completada el **3 de diciembre de 2026, America/Lima**:

- Imagen construida desde el código: compilación Angular y empaquetado Spring Boot correctos con Java 21. La construcción no ejecuta las pruebas HTTP; usa `-DskipTests` y se complementó con las comprobaciones siguientes.
- PostgreSQL inicializado con secretos por archivo y rol `cyberdesk_app`; primera ejecución Flyway V1/V2 correcta. Base y backend sin puertos publicados; aplicación con UID 10001 y raíz de solo lectura.
- HTTPS validado con la CA pública explícita, sin desactivar certificados ni instalar confianza global. Frontend, archivo JavaScript y ruta directa `/services` accesibles.
- Salud/liveness/readiness devolvieron 200; operaciones y métricas devolvieron 401 sin sesión. Login sin CSRF rechazado; login válido con CSRF correcto, cookie `Secure/HttpOnly/SameSite=Strict`, acceso a operaciones bloqueado mientras la contraseña es temporal y logout comprobado. Una IP falsificada en `X-Forwarded-For` no se usó para el limitador de acceso.
- Recreación de los cuatro contenedores mediante `--force-recreate`: mismos identificadores de usuarios, historial y migraciones; CA conservada. Se ensayó recreación de contenedores, **no un reinicio físico del servidor ni de Docker Desktop**.
- Respaldo de la base de trabajo restaurado en un contenedor sin red ni volumen compartido; comprobaciones de migraciones, recuentos, permisos y protecciones del historial aprobadas. La base original conservó sus registros.
- Respaldo periódico probado con un documento sintético y SHA-256 de contenido verificado tras restaurar. Un archivo alterado se rechazó antes de crear el contenedor; un dump con checksum válido pero hash documental inconsistente también se rechazó. Comprobación de salud de fallo verificada.
- El servicio de respaldo del despliegue produjo un dump inicial y otro tras recrearse; el último se restauró y validó de forma aislada. El intervalo de 24 horas está configurado; no se esperó un ciclo de 24 horas durante esta prueba.
- Sintaxis PowerShell/shell, configuración Compose y exclusión de secretos/respaldos en Git comprobadas. Evidencia local, sin contraseñas ni valores de registros en los informes: `output/recovery/*.json`, `output/deployment/smoke-https.json` y `output/deployment/persistence.json`.

**Estado:** etapa local implementada y verificada. El entorno HTTPS queda separado del entorno de desarrollo; no se importaron sus datos automáticamente. Para producción permanecen pendientes el destino y protección de la copia externa, retención/capacidad, dominio y certificados institucionales, validación desde otra máquina, distribución de confianza y ensayo de recuperación funcional con el equipo.

Después de esta etapa se incorporaron los [vínculos entre tickets y registros](BACKEND.md#vínculos-entre-tickets-y-registros), con la migración V3. Alertas, aprobaciones y los demás pendientes de la revisión siguen siendo propuestas; esta etapa no los implementa.
