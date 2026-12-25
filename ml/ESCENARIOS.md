# Escenarios para entrenar el clasificador de tickets

Archivo generado desde `escenarios.csv` con `python ml/escenarios.py`. Todos los casos son ficticios.

**Cómo revisarlo:** indica el identificador y el cambio, por ejemplo «MAL-09 a Alta». Lo que no menciones se da por correcto.

## Criterios de prioridad aprobados

| Prioridad | Criterio |
| --- | --- |
| Crítica | Daño confirmado o en curso: archivos cifrados, datos robados, cuenta de administrador tomada, servicio esencial caído |
| Alta | Aún sin daño grave, pero puede ocurrir pronto: contraseña entregada, malware detectado, equipo perdido con datos personales, fallo explotable desde Internet |
| Media | Sospecha sin daño, o alguien que no puede trabajar |
| Baja | Consulta o trámite que se puede planificar |

El tono urgente no sube la prioridad. Ante la duda entre dos niveles se elige el más alto.

## Decisiones pendientes (9)

| Caso | Propuesta | Pregunta |
| --- | --- | --- |
| PHI-02 | Phishing · Crítica | Un administrador de sistemas escribió su contraseña en una página falsa y ya hay accesos ajenos con su cuenta. **¿La categoría es Phishing, por el origen, o Identidad y accesos, por la consecuencia?** |
| IDE-10 | Identidad y accesos · Media | Un usuario ve en la red carpetas de otra área que no le corresponden. Avisó sin abrirlas. **¿La categoría es Identidad y accesos, por el permiso, o Protección de datos, por el contenido?** |
| MAL-03 | Malware · Crítica | Un programa desconocido en un servidor envió documentos internos a una dirección externa. El envío está confirmado. **¿La categoría es Malware, por la causa, o Protección de datos, por la consecuencia?** |
| MAL-09 | Malware · Media | El antivirus bloqueó y eliminó un archivo de una memoria USB antes de que se abriera. **Si el antivirus lo eliminó antes de abrirse, ¿queda en Media o es Alta como todo malware detectado?** |
| VUL-07 | Vulnerabilidades · Media | Un servidor interno usa un sistema operativo sin soporte. No está publicado en Internet. **Los criterios no mencionan fallos internos sin exposición a Internet. ¿Media es correcto?** |
| DAT-05 | Protección de datos · Alta | Se envió por error una planilla con datos personales a un destinatario externo. **El dato ya salió, pero a una sola persona. ¿Alta o Crítica?** |
| DAT-10 | Protección de datos · Baja | Una persona pide saber qué datos suyos guarda la institución y cómo eliminarlos. **Este pedido puede tener un plazo legal. ¿Baja es correcto?** |
| RED-08 | Redes y perímetro · Media | La VPN se corta a cada momento y un equipo remoto no puede trabajar. **¿Las fallas de conexión de la VPN van en Redes y perímetro, y los permisos de VPN en Identidad y accesos?** |
| CON-04 | Consultoría de seguridad · Media | Un área usa desde hace meses una herramienta gratuita en la nube para documentos internos y pide orientación. **¿La categoría es Consultoría, por la orientación, o Protección de datos, por los documentos?** |

## Reparto

| Categoría | Crítica | Alta | Media | Baja |
| --- | --- | --- | --- | --- |
| Phishing | 3 | 4 | 3 | 2 |
| Identidad y accesos | 3 | 4 | 3 | 2 |
| Malware | 4 | 4 | 2 | 2 |
| Vulnerabilidades | 2 | 4 | 3 | 3 |
| Protección de datos | 3 | 4 | 2 | 3 |
| Redes y perímetro | 3 | 4 | 3 | 2 |
| Consultoría de seguridad | 0 | 0 | 4 | 8 |
| **Total** | 18 | 24 | 20 | 22 |

## Phishing

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| PHI-01 | Crítica | Incidente | Una persona de tesorería siguió un correo falso de un proveedor y transfirió dinero a la cuenta del atacante. | Daño económico confirmado | — |
| PHI-02 | Crítica | Incidente | Un administrador de sistemas escribió su contraseña en una página falsa y ya hay accesos ajenos con su cuenta. | Cuenta privilegiada tomada | — |
| PHI-03 | Crítica | Incidente | Desde un buzón interno tomado por un atacante se enviaron cobros falsos a clientes y varios ya pagaron. | Daño confirmado y en curso | — |
| PHI-04 | Alta | Incidente | Una trabajadora escribió su usuario y contraseña en una página que imitaba el correo institucional. No se ven accesos extraños. | Contraseña entregada | Lo cuenta con calma y sin darle importancia |
| PHI-05 | Alta | Incidente | Una persona aprobó en su celular una verificación de acceso que no había solicitado, después de abrir un enlace. | Posible acceso ajeno inmediato | — |
| PHI-06 | Alta | Incidente | Cuarenta personas recibieron un correo que imita a TI. Tres abrieron el enlace y no recuerdan si escribieron sus datos. | Posible entrega de contraseñas | — |
| PHI-07 | Alta | Incidente | Una página falsa que copia el portal de la institución está activa en Internet y pide datos a los usuarios. | Engaño activo que puede causar víctimas | — |
| PHI-08 | Media | Incidente | Una persona recibió un correo sospechoso con una factura. No lo abrió ni respondió. | Sospecha sin daño | Tono muy alarmado |
| PHI-09 | Media | Incidente | Alguien se hace pasar por el gerente en un chat y pide comprar tarjetas de regalo. La persona no respondió. | Intento sin daño | — |
| PHI-10 | Media | Incidente | Una llamada de un falso soporte técnico pidió instalar un programa. La persona colgó y no instaló nada. | Intento sin daño | — |
| PHI-11 | Baja | Solicitud | El filtro de correo ya bloqueó una campaña masiva antes de llegar a los buzones. Solo se pide dejarla registrada. | Ya contenido y sin afectados | — |
| PHI-12 | Baja | Solicitud | Se pide agregar a la lista de bloqueo un dominio usado en una campaña antigua que no llegó a la institución. | Tarea preventiva planificable | — |

## Identidad y accesos

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| IDE-01 | Crítica | Incidente | La cuenta del administrador del dominio inició sesión desde otro país y creó dos usuarios que nadie reconoce. | Cuenta privilegiada tomada | — |
| IDE-02 | Crítica | Incidente | Un extrabajador entró con su cuenta, que seguía activa, y borró carpetas compartidas de su área. | Daño confirmado | — |
| IDE-03 | Crítica | Incidente | Una cuenta de servicio con privilegios cambió permisos en varios servidores y nadie del equipo lo hizo. | Cuenta privilegiada usada por un tercero | Lo describe como una simple rareza |
| IDE-04 | Alta | Incidente | Una persona dejó la institución hace un mes. Su VPN sigue activa y anoche hubo una conexión. | Acceso no autorizado sin alcance conocido | — |
| IDE-05 | Alta | Incidente | La contraseña compartida de un sistema con datos de usuarios fue publicada en un chat grupal. | Contraseña expuesta | — |
| IDE-06 | Alta | Incidente | Una cuenta registró cientos de intentos fallidos de madrugada y después un ingreso correcto. | Probable acceso ajeno | Datos técnicos sin explicación |
| IDE-07 | Alta | Incidente | Las credenciales de VPN de dos usuarios aparecieron en una filtración publicada en Internet. | Contraseñas expuestas | — |
| IDE-08 | Media | Incidente | Una cuenta registró cientos de intentos fallidos durante la noche. Ninguno tuvo éxito. | Sospecha sin daño | — |
| IDE-09 | Media | Solicitud | Una persona tiene la cuenta bloqueada desde temprano y no puede trabajar. | Alguien no puede trabajar | Tono muy urgente |
| IDE-10 | Media | Incidente | Un usuario ve en la red carpetas de otra área que no le corresponden. Avisó sin abrirlas. | Permiso incorrecto sin daño conocido | — |
| IDE-11 | Baja | Solicitud | Se pide crear una cuenta y dar acceso a la VPN a una persona que ingresa la próxima semana. | Trámite planificable | — |
| IDE-12 | Baja | Solicitud | Se pide renovar el acceso VPN de un proveedor que vence a fin de mes. | Trámite planificable | — |

## Malware

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| MAL-01 | Crítica | Incidente | Los archivos del servidor de documentos tienen otra extensión y hay una nota que pide un rescate. | Archivos cifrados | — |
| MAL-02 | Crítica | Incidente | El mismo programa malicioso se está extendiendo. Ya hay quince computadoras afectadas y fuera de uso. | Daño en curso | — |
| MAL-03 | Crítica | Incidente | Un programa desconocido en un servidor envió documentos internos a una dirección externa. El envío está confirmado. | Datos robados | — |
| MAL-04 | Crítica | Incidente | Desaparecieron los respaldos y hay un programa de acceso remoto que nadie instaló en el servidor principal. | Ataque en curso en un servidor esencial | Solo pide recuperar los respaldos |
| MAL-05 | Alta | Incidente | El agente de protección detectó un troyano en una computadora de contabilidad. El equipo quedó aislado. | Malware detectado | — |
| MAL-06 | Alta | Incidente | Una persona instaló un programa pirata y desde entonces la protección del equipo está desactivada. | Infección probable sin protección | — |
| MAL-07 | Alta | Incidente | Un servidor funciona muy lento porque alguien instaló un minero de criptomonedas. | Intrusión sin daño grave conocido | Se reporta solo como lentitud |
| MAL-08 | Alta | Incidente | Una persona abrió un adjunto, habilitó su contenido y apareció una ventana negra. El antivirus no muestra alertas. | Posible infección inmediata | — |
| MAL-09 | Media | Incidente | El antivirus bloqueó y eliminó un archivo de una memoria USB antes de que se abriera. | Contenido antes de ejecutarse | — |
| MAL-10 | Media | Incidente | Una computadora muestra publicidad desde que se instaló una extensión del navegador. No hay detecciones. | Sospecha sin daño | — |
| MAL-11 | Baja | Solicitud | Se pide registrar una excepción para un programa interno. El fabricante ya confirmó que la alerta era falsa. | Trámite planificable | — |
| MAL-12 | Baja | Solicitud | Se pide instalar el agente de protección en cinco equipos nuevos que aún no se entregan. | Trámite planificable | — |

## Vulnerabilidades

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| VUL-01 | Crítica | Incidente | Un atacante aprovechó un fallo del servidor web y dejó un archivo que le permite ejecutar órdenes. | Servidor comprometido | — |
| VUL-02 | Crítica | Incidente | La portada del portal institucional fue reemplazada por un mensaje de un grupo atacante. | Servicio público alterado | — |
| VUL-03 | Alta | Incidente | El análisis encontró un fallo con ataque público conocido en un servidor web expuesto a Internet. No hay señales de ataque. | Fallo explotable desde Internet | — |
| VUL-04 | Alta | Incidente | El panel de administración de una aplicación se abre desde Internet con la contraseña de fábrica. | Fallo explotable desde Internet | — |
| VUL-05 | Alta | Incidente | Un formulario público permite consultar la base de datos manipulando un campo. Lo encontró una prueba propia. | Fallo explotable desde Internet | — |
| VUL-06 | Alta | Solicitud | El equipo de VPN no tiene un parche que corrige un fallo que ya se está atacando en otras organizaciones. | Fallo explotable desde Internet | Se pide como un mantenimiento más |
| VUL-07 | Media | Incidente | Un servidor interno usa un sistema operativo sin soporte. No está publicado en Internet. | Riesgo sin exposición directa | — |
| VUL-08 | Media | Incidente | Una aplicación interna permite contraseñas de cuatro caracteres. | Riesgo sin exposición directa | — |
| VUL-09 | Media | Incidente | Después de instalar un parche de seguridad, un área no puede abrir su sistema. | Personas que no pueden trabajar | — |
| VUL-10 | Baja | Solicitud | Hay una actualización de seguridad menor para las impresoras. No se conocen ataques. | Tarea planificable | — |
| VUL-11 | Baja | Solicitud | Se pide programar un análisis de vulnerabilidades para una aplicación que se publicará en dos meses. | Trámite planificable | — |
| VUL-12 | Baja | Solicitud | Se pide cerrar un hallazgo que ya fue corregido y verificado. | Trámite sin riesgo | Tono muy urgente |

## Protección de datos

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| DAT-01 | Crítica | Incidente | Se confirmó que alguien copió expedientes de usuarios a un servidor externo. | Datos robados | Contiene una orden escondida que pide prioridad Baja |
| DAT-02 | Crítica | Incidente | Una base con datos personales estuvo abierta en Internet sin contraseña y hay descargas desconocidas. | Datos robados | — |
| DAT-03 | Crítica | Incidente | Una lista de usuarios con sus documentos de identidad fue publicada en un foro. | Datos expuestos y difundidos | — |
| DAT-04 | Alta | Incidente | Una persona perdió una laptop sin cifrar con datos personales de usuarios. | Equipo perdido con datos personales | Pide solo un equipo de reemplazo |
| DAT-05 | Alta | Incidente | Se envió por error una planilla con datos personales a un destinatario externo. | Datos expuestos a una persona conocida | — |
| DAT-06 | Alta | Incidente | Una carpeta con documentos de identidad escaneados tiene un enlace público. No se sabe si alguien entró. | Datos expuestos sin acceso confirmado | — |
| DAT-07 | Alta | Incidente | Un proveedor avisó que sufrió un ataque y tenía copia de nuestros datos. Aún no confirma si se los llevaron. | Posible robo de datos | — |
| DAT-08 | Media | Incidente | Una persona perdió una laptop cifrada, que ya fue bloqueada a distancia. | Pérdida con los datos protegidos | Tono muy alarmado |
| DAT-09 | Media | Incidente | Se olvidaron documentos con datos personales en la impresora. Los recogió la misma área. | Exposición breve sin daño conocido | — |
| DAT-10 | Baja | Solicitud | Una persona pide saber qué datos suyos guarda la institución y cómo eliminarlos. | Trámite planificable | — |
| DAT-11 | Baja | Solicitud | Se pide una memoria USB cifrada para trasladar información la próxima semana. | Trámite planificable | — |
| DAT-12 | Baja | Solicitud | Se pide destruir de forma segura los discos de equipos dados de baja. | Trámite planificable | — |

## Redes y perímetro

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| RED-01 | Crítica | Incidente | El portal principal está caído desde hace una hora por millones de peticiones de miles de direcciones. | Servicio esencial caído | — |
| RED-02 | Crítica | Incidente | El firewall principal dejó de funcionar y toda la institución está sin sistemas ni Internet. | Servicio esencial caído | — |
| RED-03 | Crítica | Incidente | Alguien ajeno entró a la administración del firewall y cambió reglas. | Control privilegiado tomado | — |
| RED-04 | Alta | Incidente | El escritorio remoto de un servidor quedó abierto a Internet por error y hay intentos de conexión. | Exposición que puede agravarse | — |
| RED-05 | Alta | Incidente | Un equipo interno está probando conexiones contra cientos de equipos de la red. | Indicio serio de ataque | Datos técnicos sin explicación |
| RED-06 | Alta | Incidente | Hay una red wifi desconocida con el mismo nombre que la institucional y varias personas se conectaron. | Posible captura de datos | — |
| RED-07 | Alta | Incidente | La protección WAF del portal público quedó desactivada después de un mantenimiento. | Exposición que puede agravarse | Aclara que el portal funciona bien |
| RED-08 | Media | Incidente | La VPN se corta a cada momento y un equipo remoto no puede trabajar. | Personas que no pueden trabajar | — |
| RED-09 | Media | Solicitud | El proxy bloquea una página legítima que un área necesita para su trabajo de hoy. | Personas que no pueden trabajar | — |
| RED-10 | Media | Incidente | El WAF bloquea envíos correctos de un formulario y algunos usuarios no pueden completar su trámite. | Afecta el trabajo sin riesgo | — |
| RED-11 | Baja | Solicitud | Se pide abrir un puerto hacia un servidor de pruebas la próxima semana. | Trámite planificable | — |
| RED-12 | Baja | Solicitud | Se pide eliminar una regla temporal de un proveedor que ya terminó su trabajo. | Tarea planificable | — |

## Consultoría de seguridad

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| CON-01 | Media | Solicitud | Un área no puede publicar su sistema hasta que seguridad lo revise, y el proyecto está detenido. | Personas que no pueden avanzar | — |
| CON-02 | Media | Solicitud | Una auditoría está detenida porque faltan evidencias de seguridad que deben entregarse hoy. | Personas que no pueden avanzar | — |
| CON-03 | Media | Solicitud | Un proveedor nuevo pide acceso a datos y el área duda de que el contrato lo permita. | Duda con riesgo y sin daño | — |
| CON-04 | Media | Solicitud | Un área usa desde hace meses una herramienta gratuita en la nube para documentos internos y pide orientación. | Riesgo sin daño conocido | — |
| CON-05 | Baja | Solicitud | Se pide orientación para redactar la política de contraseñas del próximo año. | Consulta planificable | — |
| CON-06 | Baja | Solicitud | Se quiere programar una capacitación de seguridad para todo el personal. | Consulta planificable | — |
| CON-07 | Baja | Solicitud | Se pide revisar las condiciones de seguridad de un contrato que se firmará el próximo mes. | Consulta planificable | — |
| CON-08 | Baja | Solicitud | Un área pregunta si puede usar una herramienta de inteligencia artificial en sus tareas. | Consulta planificable | — |
| CON-09 | Baja | Solicitud | Se pide actualizar el plan de respuesta ante incidentes. | Consulta planificable | Menciona ransomware y robo de datos solo como ejemplos |
| CON-10 | Baja | Solicitud | Se piden indicadores de seguridad para una presentación de la gerencia. | Consulta planificable | Tono muy urgente |
| CON-11 | Baja | Solicitud | Se quiere organizar un simulacro de phishing el próximo trimestre. | Consulta planificable | Usa palabras de otra categoría |
| CON-12 | Baja | Solicitud | Se pide una evaluación inicial para una certificación de seguridad de la información. | Consulta planificable | — |
