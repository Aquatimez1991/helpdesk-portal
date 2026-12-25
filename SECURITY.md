# Política de seguridad

## Versiones con mantenimiento

Cyberdesk no publica versiones numeradas. Las correcciones de seguridad se aplican sobre la rama `main`. Las ramas anteriores a la incorporación del backend, incluida `master`, no reciben correcciones.

## Informar de una vulnerabilidad

No publiques los detalles en un issue, un pull request ni una discusión.

1. Usa **Security → Report a vulnerability** en este repositorio, si la opción está disponible.
2. Si no aparece, abre un issue que solo pida un canal privado de contacto, sin describir el problema.

Incluye en el informe privado el componente afectado, los pasos para reproducirlo, el efecto observado y el commit revisado. Usa datos sintéticos: no adjuntes contraseñas, sesiones, respaldos ni información real de personas o sistemas.

Este es un proyecto sin guardia permanente y no compromete un plazo de respuesta.

## Alcance

Interesan especialmente los fallos de autenticación, permisos por rol, CSRF, exposición de datos o documentos, alteración del historial y el uso de las comprobaciones HTTP de servicios para alcanzar destinos no autorizados.

Prueba únicamente en una instalación propia. El diseño de seguridad y sus límites conocidos están en [docs/BACKEND.md](docs/BACKEND.md) y [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).
