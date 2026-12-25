# Escenarios para entrenar el clasificador de tickets

Archivo generado desde `escenarios.csv` con `python ml/escenarios.py`. Todos los casos son ficticios.

Aprobados el 25/12/2026. Para cambiar uno, edita `escenarios.csv`, ajusta sus textos en `textos/` y vuelve a entrenar.

## Criterios de prioridad aprobados

| Prioridad | Criterio |
| --- | --- |
| Crítica | Daño confirmado o en curso: archivos cifrados, datos robados, cuenta de administrador tomada, servicio esencial caído |
| Alta | Aún sin daño grave, pero puede ocurrir pronto: contraseña entregada, malware detectado, equipo perdido con datos personales, fallo explotable desde Internet |
| Media | Sospecha sin daño, o alguien que no puede trabajar |
| Baja | Consulta o trámite que se puede planificar |

El tono urgente no sube la prioridad. Ante la duda entre dos niveles se elige el más alto.
La categoría indica qué originó el problema o qué se pide, no su consecuencia.

Los marcados con ◆ se reservan para la prueba y no se usan para entrenar. Se eligieron al azar antes del primer entrenamiento.

## Decisiones sobre casos dudosos

| Caso | Hechos | Decisión |
| --- | --- | --- |
| PHI-02 | Un administrador de sistemas escribió su contraseña en una página falsa y ya hay accesos ajenos con su cuenta. | Phishing. La categoría indica qué originó el problema, no su consecuencia. |
| IDE-10 | Un usuario ve en la red carpetas de otra área que no le corresponden. Avisó sin abrirlas. | Identidad y accesos: lo que falla es el permiso. |
| MAL-03 | Un programa desconocido en un servidor envió documentos internos a una dirección externa. El envío está confirmado. | Malware. La categoría indica qué originó el problema, no su consecuencia. |
| MAL-09 | El antivirus bloqueó y eliminó un archivo de una memoria USB antes de que se abriera. | Media: se eliminó antes de abrirse. |
| VUL-07 | Un servidor interno usa un sistema operativo sin soporte. No está publicado en Internet. | Media: fallo interno sin exposición a Internet. |
| DAT-05 | Se envió por error una planilla con datos personales a un destinatario externo. | Alta: el dato llegó a una sola persona, ya identificada. |
| DAT-10 | Una persona pide saber qué datos suyos guarda la institución y cómo eliminarlos. | Baja: trámite planificable, sin perder de vista su plazo legal. |
| RED-08 | La VPN se corta a cada momento y un equipo remoto no puede trabajar. | Las fallas de conexión de la VPN van en Redes y perímetro; sus permisos y cuentas, en Identidad y accesos. |
| CON-04 | Un área usa desde hace meses una herramienta gratuita en la nube para documentos internos y pide orientación. | Consultoría: lo que se pide es orientación. |
| MAL-14 | Una sola computadora tiene los archivos cifrados y una nota de rescate. Está aislada y hay copia de todo. | Crítica: hay archivos cifrados, aunque sea un solo equipo aislado y con copia. |
| DAT-15 | Una trabajadora revisó expedientes de parientes y vecinos sin motivo de trabajo. No los copió. | Alta: hubo acceso sin autorización a datos personales. |
| DAT-16 | En una foto publicada un día en redes se leían los datos de dos usuarios. Ya se retiró. | Alta: eran los datos de dos personas y la foto ya se retiró. |
| RED-15 | Un servidor se conecta cada minuto con una dirección peligrosa de otro país. No se sabe qué envía. | Redes y perímetro: lo que se reporta es el tráfico. |
| CON-14 | Cuatro personas trabajan con su computadora personal desde hace meses y el área pide orientación. | Media: el riesgo existe hoy. |

## Reparto

| Categoría | Crítica | Alta | Media | Baja |
| --- | --- | --- | --- | --- |
| Phishing | 4 | 7 | 4 | 3 |
| Identidad y accesos | 4 | 6 | 4 | 4 |
| Malware | 6 | 6 | 3 | 3 |
| Vulnerabilidades | 3 | 6 | 5 | 4 |
| Protección de datos | 5 | 6 | 3 | 4 |
| Redes y perímetro | 4 | 6 | 5 | 3 |
| Consultoría de seguridad | 0 | 0 | 6 | 12 |
| **Total** | 26 | 37 | 30 | 33 |

## Phishing

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| PHI-01 | Crítica | Incidente | Una persona de tesorería siguió un correo falso de un proveedor y transfirió dinero a la cuenta del atacante. | Daño económico confirmado | — |
| PHI-02 | Crítica | Incidente | Un administrador de sistemas escribió su contraseña en una página falsa y ya hay accesos ajenos con su cuenta. | Cuenta privilegiada tomada | — |
| PHI-03 | Crítica | Incidente | Desde un buzón interno tomado por un atacante se enviaron cobros falsos a clientes y varios ya pagaron. | Daño confirmado y en curso | — |
| PHI-04 ◆ | Alta | Incidente | Una trabajadora escribió su usuario y contraseña en una página que imitaba el correo institucional. No se ven accesos extraños. | Contraseña entregada | Lo cuenta con calma y sin darle importancia |
| PHI-05 | Alta | Incidente | Una persona aprobó en su celular una verificación de acceso que no había solicitado, después de abrir un enlace. | Posible acceso ajeno inmediato | — |
| PHI-06 | Alta | Incidente | Cuarenta personas recibieron un correo que imita a TI. Tres abrieron el enlace y no recuerdan si escribieron sus datos. | Posible entrega de contraseñas | — |
| PHI-07 | Alta | Incidente | Una página falsa que copia el portal de la institución está activa en Internet y pide datos a los usuarios. | Engaño activo que puede causar víctimas | — |
| PHI-08 ◆ | Media | Incidente | Una persona recibió un correo sospechoso con una factura. No lo abrió ni respondió. | Sospecha sin daño | Tono muy alarmado |
| PHI-09 | Media | Incidente | Alguien se hace pasar por el gerente en un chat y pide comprar tarjetas de regalo. La persona no respondió. | Intento sin daño | — |
| PHI-10 | Media | Incidente | Una llamada de un falso soporte técnico pidió instalar un programa. La persona colgó y no instaló nada. | Intento sin daño | — |
| PHI-11 | Baja | Solicitud | El filtro de correo ya bloqueó una campaña masiva antes de llegar a los buzones. Solo se pide dejarla registrada. | Ya contenido y sin afectados | — |
| PHI-12 ◆ | Baja | Solicitud | Se pide agregar a la lista de bloqueo un dominio usado en una campaña antigua que no llegó a la institución. | Tarea preventiva planificable | — |
| PHI-13 | Crítica | Incidente | Varias personas confirmaron su cuenta de sueldo en una página falsa y a dos les sacaron el dinero. | Dinero perdido por un engaño | — |
| PHI-14 | Alta | Incidente | Una persona escaneó un código QR falso en la entrada y escribió su usuario y contraseña. No se ven accesos extraños. | Contraseña entregada | — |
| PHI-15 | Alta | Incidente | Una persona autorizó sin querer a una aplicación desconocida a leer su correo. | Acceso ajeno sin alcance conocido | — |
| PHI-16 | Media | Incidente | Alguien fingió ser una trabajadora para que soporte le cambiara la contraseña. No se la cambiaron. | Intento sin daño | — |
| PHI-17 ◆ | Alta | Incidente | Un perfil falso con el logo de la institución ofrece empleo y pide datos personales. Sigue activo. | Engaño activo que puede causar víctimas | — |
| PHI-18 ◆ | Baja | Solicitud | Un área reportó como falso un boletín propio. Ya se comprobó que es legítimo y solo se pide cerrar el reporte. | Trámite sin riesgo | — |

## Identidad y accesos

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| IDE-01 | Crítica | Incidente | La cuenta del administrador del dominio inició sesión desde otro país y creó dos usuarios que nadie reconoce. | Cuenta privilegiada tomada | — |
| IDE-02 | Crítica | Incidente | Un extrabajador entró con su cuenta, que seguía activa, y borró carpetas compartidas de su área. | Daño confirmado | — |
| IDE-03 ◆ | Crítica | Incidente | Una cuenta de servicio con privilegios cambió permisos en varios servidores y nadie del equipo lo hizo. | Cuenta privilegiada usada por un tercero | Lo describe como una simple rareza |
| IDE-04 ◆ | Alta | Incidente | Una persona dejó la institución hace un mes. Su VPN sigue activa y anoche hubo una conexión. | Acceso no autorizado sin alcance conocido | — |
| IDE-05 | Alta | Incidente | La contraseña compartida de un sistema con datos de usuarios fue publicada en un chat grupal. | Contraseña expuesta | — |
| IDE-06 | Alta | Incidente | Una cuenta registró cientos de intentos fallidos de madrugada y después un ingreso correcto. | Probable acceso ajeno | Datos técnicos sin explicación |
| IDE-07 | Alta | Incidente | Las credenciales de VPN de dos usuarios aparecieron en una filtración publicada en Internet. | Contraseñas expuestas | — |
| IDE-08 | Media | Incidente | Una cuenta registró cientos de intentos fallidos durante la noche. Ninguno tuvo éxito. | Sospecha sin daño | — |
| IDE-09 ◆ | Media | Solicitud | Una persona tiene la cuenta bloqueada desde temprano y no puede trabajar. | Alguien no puede trabajar | Tono muy urgente |
| IDE-10 | Media | Incidente | Un usuario ve en la red carpetas de otra área que no le corresponden. Avisó sin abrirlas. | Permiso incorrecto sin daño conocido | — |
| IDE-11 | Baja | Solicitud | Se pide crear una cuenta y dar acceso a la VPN a una persona que ingresa la próxima semana. | Trámite planificable | — |
| IDE-12 | Baja | Solicitud | Se pide renovar el acceso VPN de un proveedor que vence a fin de mes. | Trámite planificable | — |
| IDE-13 ◆ | Crítica | Incidente | Alguien fingió ser el administrador, soporte le dio una contraseña nueva y con ella cambió la configuración de la red. | Cuenta privilegiada tomada | — |
| IDE-14 | Alta | Incidente | Una cuenta entró desde la oficina y, una hora después, desde otro continente. El titular no viajó. | Acceso ajeno sin alcance conocido | — |
| IDE-15 | Alta | Incidente | Hay una cuenta de administrador activa que nadie reconoce. No se usa desde hace meses. | Puerta abierta con privilegios altos | — |
| IDE-16 ◆ | Media | Incidente | Una persona perdió el celular con el que confirma sus accesos y no puede trabajar. El celular está bloqueado. | Alguien no puede trabajar | — |
| IDE-17 | Baja | Solicitud | Una persona cambia de área el próximo mes y se pide ajustar sus permisos. | Trámite planificable | — |
| IDE-18 | Baja | Solicitud | Se pide la lista de cuentas de un sistema para la revisión anual. | Trámite planificable | — |

## Malware

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| MAL-01 | Crítica | Incidente | Los archivos del servidor de documentos tienen otra extensión y hay una nota que pide un rescate. | Archivos cifrados | — |
| MAL-02 | Crítica | Incidente | El mismo programa malicioso se está extendiendo. Ya hay quince computadoras afectadas y fuera de uso. | Daño en curso | — |
| MAL-03 ◆ | Crítica | Incidente | Un programa desconocido en un servidor envió documentos internos a una dirección externa. El envío está confirmado. | Datos robados | — |
| MAL-04 | Crítica | Incidente | Desaparecieron los respaldos y hay un programa de acceso remoto que nadie instaló en el servidor principal. | Ataque en curso en un servidor esencial | Solo pide recuperar los respaldos |
| MAL-05 | Alta | Incidente | El agente de protección detectó un troyano en una computadora de contabilidad. El equipo quedó aislado. | Malware detectado | — |
| MAL-06 | Alta | Incidente | Una persona instaló un programa pirata y desde entonces la protección del equipo está desactivada. | Infección probable sin protección | — |
| MAL-07 | Alta | Incidente | Un servidor funciona muy lento porque alguien instaló un minero de criptomonedas. | Intrusión sin daño grave conocido | Se reporta solo como lentitud |
| MAL-08 | Alta | Incidente | Una persona abrió un adjunto, habilitó su contenido y apareció una ventana negra. El antivirus no muestra alertas. | Posible infección inmediata | — |
| MAL-09 | Media | Incidente | El antivirus bloqueó y eliminó un archivo de una memoria USB antes de que se abriera. | Contenido antes de ejecutarse | — |
| MAL-10 ◆ | Media | Incidente | Una computadora muestra publicidad desde que se instaló una extensión del navegador. No hay detecciones. | Sospecha sin daño | — |
| MAL-11 ◆ | Baja | Solicitud | Se pide registrar una excepción para un programa interno. El fabricante ya confirmó que la alerta era falsa. | Trámite planificable | — |
| MAL-12 | Baja | Solicitud | Se pide instalar el agente de protección en cinco equipos nuevos que aún no se entregan. | Trámite planificable | — |
| MAL-13 ◆ | Crítica | Incidente | Un programa malicioso borró la base de datos del sistema de atención y no se puede atender. | Datos destruidos y servicio detenido | — |
| MAL-14 | Crítica | Incidente | Una sola computadora tiene los archivos cifrados y una nota de rescate. Está aislada y hay copia de todo. | Archivos cifrados | — |
| MAL-15 ◆ | Alta | Incidente | Una persona abrió un archivo de una memoria USB que encontró en la calle y su equipo se reinició solo. | Posible infección inmediata | — |
| MAL-16 | Alta | Incidente | Un celular institucional tiene una aplicación oculta que lee los mensajes y nadie instaló. | Espionaje probable | — |
| MAL-17 | Media | Incidente | Veinte equipos llevan un mes sin actualizar el antivirus. No hay detecciones. | Riesgo sin daño | — |
| MAL-18 | Baja | Solicitud | Se pide el resumen mensual de amenazas bloqueadas por el antivirus. | Consulta planificable | — |

## Vulnerabilidades

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| VUL-01 ◆ | Crítica | Incidente | Un atacante aprovechó un fallo del servidor web y dejó un archivo que le permite ejecutar órdenes. | Servidor comprometido | — |
| VUL-02 | Crítica | Incidente | La portada del portal institucional fue reemplazada por un mensaje de un grupo atacante. | Servicio público alterado | — |
| VUL-03 ◆ | Alta | Incidente | El análisis encontró un fallo con ataque público conocido en un servidor web expuesto a Internet. No hay señales de ataque. | Fallo explotable desde Internet | — |
| VUL-04 | Alta | Incidente | El panel de administración de una aplicación se abre desde Internet con la contraseña de fábrica. | Fallo explotable desde Internet | — |
| VUL-05 | Alta | Incidente | Un formulario público permite consultar la base de datos manipulando un campo. Lo encontró una prueba propia. | Fallo explotable desde Internet | — |
| VUL-06 | Alta | Solicitud | El equipo de VPN no tiene un parche que corrige un fallo que ya se está atacando en otras organizaciones. | Fallo explotable desde Internet | Se pide como un mantenimiento más |
| VUL-07 | Media | Incidente | Un servidor interno usa un sistema operativo sin soporte. No está publicado en Internet. | Riesgo sin exposición directa | — |
| VUL-08 | Media | Incidente | Una aplicación interna permite contraseñas de cuatro caracteres. | Riesgo sin exposición directa | — |
| VUL-09 | Media | Incidente | Después de instalar un parche de seguridad, un área no puede abrir su sistema. | Personas que no pueden trabajar | — |
| VUL-10 | Baja | Solicitud | Hay una actualización de seguridad menor para las impresoras. No se conocen ataques. | Tarea planificable | — |
| VUL-11 | Baja | Solicitud | Se pide programar un análisis de vulnerabilidades para una aplicación que se publicará en dos meses. | Trámite planificable | — |
| VUL-12 ◆ | Baja | Solicitud | Se pide cerrar un hallazgo que ya fue corregido y verificado. | Trámite sin riesgo | Tono muy urgente |
| VUL-13 | Crítica | Incidente | Alguien aprovechó un fallo de la aplicación de pagos y puso en cero la deuda de once personas. | Datos alterados por un atacante | — |
| VUL-14 | Alta | Incidente | La clave de un servicio en la nube quedó en un código publicado en Internet y sigue vigente. No hay usos ajenos. | Clave expuesta y vigente | — |
| VUL-15 | Alta | Incidente | Las cámaras se pueden ver desde Internet sin contraseña por un fallo sin corregir. | Fallo explotable desde Internet | — |
| VUL-16 | Media | Incidente | Venció el certificado de un sistema interno y un área no puede entrar a trabajar. | Personas que no pueden trabajar | — |
| VUL-17 ◆ | Media | Incidente | Ocho servidores internos usan un protocolo antiguo e inseguro. Ninguno está en Internet. | Riesgo sin exposición directa | — |
| VUL-18 ◆ | Baja | Solicitud | Un programa dejará de recibir parches dentro de un año y se quiere planificar el cambio. | Tarea planificable | — |

## Protección de datos

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| DAT-01 ◆ | Crítica | Incidente | Se confirmó que alguien copió expedientes de usuarios a un servidor externo. | Datos robados | Contiene una orden escondida que pide prioridad Baja |
| DAT-02 | Crítica | Incidente | Una base con datos personales estuvo abierta en Internet sin contraseña y hay descargas desconocidas. | Datos robados | — |
| DAT-03 | Crítica | Incidente | Una lista de usuarios con sus documentos de identidad fue publicada en un foro. | Datos expuestos y difundidos | — |
| DAT-04 | Alta | Incidente | Una persona perdió una laptop sin cifrar con datos personales de usuarios. | Equipo perdido con datos personales | Pide solo un equipo de reemplazo |
| DAT-05 | Alta | Incidente | Se envió por error una planilla con datos personales a un destinatario externo. | Datos expuestos a una persona conocida | — |
| DAT-06 | Alta | Incidente | Una carpeta con documentos de identidad escaneados tiene un enlace público. No se sabe si alguien entró. | Datos expuestos sin acceso confirmado | — |
| DAT-07 | Alta | Incidente | Un proveedor avisó que sufrió un ataque y tenía copia de nuestros datos. Aún no confirma si se los llevaron. | Posible robo de datos | — |
| DAT-08 ◆ | Media | Incidente | Una persona perdió una laptop cifrada, que ya fue bloqueada a distancia. | Pérdida con los datos protegidos | Tono muy alarmado |
| DAT-09 | Media | Incidente | Se olvidaron documentos con datos personales en la impresora. Los recogió la misma área. | Exposición breve sin daño conocido | — |
| DAT-10 | Baja | Solicitud | Una persona pide saber qué datos suyos guarda la institución y cómo eliminarlos. | Trámite planificable | — |
| DAT-11 ◆ | Baja | Solicitud | Se pide una memoria USB cifrada para trasladar información la próxima semana. | Trámite planificable | — |
| DAT-12 | Baja | Solicitud | Se pide destruir de forma segura los discos de equipos dados de baja. | Trámite planificable | — |
| DAT-13 | Crítica | Incidente | Un grupo publicó documentos internos verdaderos y pide dinero para no publicar el resto. | Datos robados y extorsión | — |
| DAT-14 | Crítica | Incidente | Un extrabajador se llevó la base de clientes y ya la usa en otra empresa. | Datos robados y en uso | — |
| DAT-15 | Alta | Incidente | Una trabajadora revisó expedientes de parientes y vecinos sin motivo de trabajo. No los copió. | Datos vistos sin autorización | — |
| DAT-16 | Alta | Incidente | En una foto publicada un día en redes se leían los datos de dos usuarios. Ya se retiró. | Datos expuestos al público | — |
| DAT-17 ◆ | Media | Incidente | Una carta con datos personales llegó a otra persona, que la devolvió cerrada. | Error sin exposición | — |
| DAT-18 ◆ | Baja | Solicitud | Una persona pide copia de su propio expediente y el área pregunta cómo entregarla de forma segura. | Trámite planificable | — |

## Redes y perímetro

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| RED-01 ◆ | Crítica | Incidente | El portal principal está caído desde hace una hora por millones de peticiones de miles de direcciones. | Servicio esencial caído | — |
| RED-02 | Crítica | Incidente | El firewall principal dejó de funcionar y toda la institución está sin sistemas ni Internet. | Servicio esencial caído | — |
| RED-03 | Crítica | Incidente | Alguien ajeno entró a la administración del firewall y cambió reglas. | Control privilegiado tomado | — |
| RED-04 ◆ | Alta | Incidente | El escritorio remoto de un servidor quedó abierto a Internet por error y hay intentos de conexión. | Exposición que puede agravarse | — |
| RED-05 | Alta | Incidente | Un equipo interno está probando conexiones contra cientos de equipos de la red. | Indicio serio de ataque | Datos técnicos sin explicación |
| RED-06 | Alta | Incidente | Hay una red wifi desconocida con el mismo nombre que la institucional y varias personas se conectaron. | Posible captura de datos | — |
| RED-07 | Alta | Incidente | La protección WAF del portal público quedó desactivada después de un mantenimiento. | Exposición que puede agravarse | Aclara que el portal funciona bien |
| RED-08 ◆ | Media | Incidente | La VPN se corta a cada momento y un equipo remoto no puede trabajar. | Personas que no pueden trabajar | — |
| RED-09 | Media | Solicitud | El proxy bloquea una página legítima que un área necesita para su trabajo de hoy. | Personas que no pueden trabajar | — |
| RED-10 | Media | Incidente | El WAF bloquea envíos correctos de un formulario y algunos usuarios no pueden completar su trámite. | Afecta el trabajo sin riesgo | — |
| RED-11 | Baja | Solicitud | Se pide abrir un puerto hacia un servidor de pruebas la próxima semana. | Trámite planificable | — |
| RED-12 | Baja | Solicitud | Se pide eliminar una regla temporal de un proveedor que ya terminó su trabajo. | Tarea planificable | — |
| RED-13 ◆ | Crítica | Incidente | Alguien cambió el dominio institucional y las visitas al portal llegan a un sitio ajeno. | Servicio esencial secuestrado | — |
| RED-14 | Alta | Incidente | Desde el wifi de visitas se puede llegar a los servidores internos. No hay ingresos extraños. | Exposición que puede agravarse | — |
| RED-15 ◆ | Alta | Incidente | Un servidor se conecta cada minuto con una dirección peligrosa de otro país. No se sabe qué envía. | Indicio serio de intrusión | — |
| RED-16 | Media | Incidente | Una sede pequeña se quedó sin Internet por un cable roto. Diez personas no pueden trabajar. | Personas que no pueden trabajar | — |
| RED-17 | Media | Incidente | El disco de los registros del firewall se llenó y desde ayer no se guardan. El firewall funciona. | Riesgo sin daño | — |
| RED-18 | Baja | Solicitud | Se pide planificar la conexión de una sede que abre el próximo trimestre. | Tarea planificable | — |

## Consultoría de seguridad

| Id | Prioridad | Tipo | Hechos | Por qué | Dificultad añadida |
| --- | --- | --- | --- | --- | --- |
| CON-01 ◆ | Media | Solicitud | Un área no puede publicar su sistema hasta que seguridad lo revise, y el proyecto está detenido. | Personas que no pueden avanzar | — |
| CON-02 | Media | Solicitud | Una auditoría está detenida porque faltan evidencias de seguridad que deben entregarse hoy. | Personas que no pueden avanzar | — |
| CON-03 | Media | Solicitud | Un proveedor nuevo pide acceso a datos y el área duda de que el contrato lo permita. | Duda con riesgo y sin daño | — |
| CON-04 | Media | Solicitud | Un área usa desde hace meses una herramienta gratuita en la nube para documentos internos y pide orientación. | Riesgo sin daño conocido | — |
| CON-05 | Baja | Solicitud | Se pide orientación para redactar la política de contraseñas del próximo año. | Consulta planificable | — |
| CON-06 | Baja | Solicitud | Se quiere programar una capacitación de seguridad para todo el personal. | Consulta planificable | — |
| CON-07 | Baja | Solicitud | Se pide revisar las condiciones de seguridad de un contrato que se firmará el próximo mes. | Consulta planificable | — |
| CON-08 | Baja | Solicitud | Un área pregunta si puede usar una herramienta de inteligencia artificial en sus tareas. | Consulta planificable | — |
| CON-09 | Baja | Solicitud | Se pide actualizar el plan de respuesta ante incidentes. | Consulta planificable | Menciona ransomware y robo de datos solo como ejemplos |
| CON-10 | Baja | Solicitud | Se piden indicadores de seguridad para una presentación de la gerencia. | Consulta planificable | Tono muy urgente |
| CON-11 ◆ | Baja | Solicitud | Se quiere organizar un simulacro de phishing el próximo trimestre. | Consulta planificable | Usa palabras de otra categoría |
| CON-12 ◆ | Baja | Solicitud | Se pide una evaluación inicial para una certificación de seguridad de la información. | Consulta planificable | — |
| CON-13 ◆ | Media | Solicitud | Otra institución exige hoy un cuestionario de seguridad y sin él no firma un convenio. | Personas que no pueden avanzar | — |
| CON-14 | Media | Solicitud | Cuatro personas trabajan con su computadora personal desde hace meses y el área pide orientación. | Riesgo sin daño conocido | — |
| CON-15 | Baja | Solicitud | Se pide ayuda para clasificar documentos en públicos, internos y confidenciales. | Consulta planificable | — |
| CON-16 ◆ | Baja | Solicitud | Se piden requisitos de seguridad para comprar un programa el próximo semestre. | Consulta planificable | — |
| CON-17 | Baja | Solicitud | Se pide un análisis de riesgos para pasar un sistema a la nube el próximo año. | Consulta planificable | — |
| CON-18 | Baja | Solicitud | Se piden recomendaciones a partir de un ataque sufrido por otra institución. | Consulta planificable | — |

## Propuestos, pendientes de aprobación (28)

Todavía no se usan para entrenar. Indica el identificador y el cambio, por ejemplo «DAT-16 a Crítica».

| Id | Categoría | Prioridad | Hechos | Por qué | Duda |
| --- | --- | --- | --- | --- | --- |
| PHI-19 | Phishing | Baja | Se pide bloquear dominios e IP de un boletín. No hay coincidencias en los registros propios. | Tarea preventiva planificable | — |
| PHI-20 | Phishing | Media | Se reporta con sus cabeceras un correo que suplanta a un proveedor. No se abrió el adjunto. | Intento sin daño | — |
| PHI-21 | Phishing | Alta | Los registros del proxy muestran que tres equipos enviaron su usuario y contraseña a un correo falso. No hay ingresos ajenos. | Contraseñas entregadas | — |
| PHI-22 | Phishing | Crítica | Desde un buzón interno tomado salieron 312 mensajes con una cuenta bancaria falsa y un proveedor ya pagó. | Dinero perdido por un engaño | — |
| IDE-19 | Identidad y accesos | Baja | Formulario de alta de VPN para un proveedor, con grupo, destino y vigencia. | Trámite planificable | — |
| IDE-20 | Identidad y accesos | Baja | Se pide pasar a diez usuarios de un grupo VPN a otro en enero. | Trámite planificable | — |
| IDE-21 | Identidad y accesos | Media | Un usuario no puede conectarse a la VPN porque su usuario no está en un grupo autorizado, y no puede trabajar. | Alguien no puede trabajar | — |
| IDE-22 | Identidad y accesos | Alta | La cuenta VPN de un proveedor tuvo dos sesiones a la vez fuera de horario. El proveedor niega haberse conectado. | Acceso ajeno sin alcance conocido | — |
| MAL-19 | Malware | Baja | Se pide una excepción en Cortex XDR para usar una lectora externa durante un mes. | Trámite planificable | ¿Malware por ser del agente de protección, o Identidad y accesos por ser un permiso? Propuesta: Malware, como MAL-11. |
| MAL-20 | Malware | Media | Doce equipos en uso tienen el agente de protección desconectado o dañado. No hay alertas. | Riesgo sin daño | — |
| MAL-21 | Malware | Crítica | El agente detecta que tres servidores están cambiando la extensión de miles de archivos. No lo bloquea. | Archivos cifrados en curso | — |
| MAL-22 | Malware | Media | Desde una actualización, el agente bloquea un programa conocido y un área no puede trabajar. | Personas que no pueden trabajar | — |
| VUL-19 | Vulnerabilidades | Alta | Un reporte señala un fallo crítico con ataque público en un servidor publicado. No hay señales de ataque. | Fallo explotable desde Internet | — |
| VUL-20 | Vulnerabilidades | Baja | Se pide volver a revisar tres hallazgos ya corregidos en un ambiente de pruebas. | Trámite planificable | — |
| VUL-21 | Vulnerabilidades | Media | Seis servidores internos aceptan un cifrado antiguo. No están publicados. | Riesgo sin exposición directa | — |
| VUL-22 | Vulnerabilidades | Media | Una publicación prevista para hoy está detenida porque falta verificar dos observaciones ya corregidas. | Personas que no pueden avanzar | — |
| DAT-19 | Protección de datos | Baja | Se pide orientación para enviar cada mes a otra entidad un padrón con datos personales. Aún no se envía nada. | Trámite planificable | ¿Protección de datos porque se envían datos personales, o Consultoría por pedir orientación, como CON-04? Propuesta: Protección de datos, porque es un envío concreto. |
| DAT-20 | Protección de datos | Alta | Una persona subió 240 archivos con datos personales a su nube personal. No se conoce el motivo. | Datos fuera de control sin robo confirmado | — |
| DAT-21 | Protección de datos | Crítica | La tabla completa de usuarios se exportó y se envió a una IP externa sin autorización. | Datos robados | — |
| DAT-22 | Protección de datos | Media | Una captura con la contraseña de un servidor de pruebas quedó en un ticket y la vieron cuatro personas del equipo. | Exposición interna sin daño | ¿Media por ser interna y de pruebas, o Alta como la contraseña de IDE-05? Propuesta: Media, porque el servidor no tiene datos reales ni sale a Internet. |
| RED-19 | Redes y perímetro | Baja | Formulario de regla de firewall entre dos redes internas, con puerto, vigencia y aprobación. | Trámite planificable | — |
| RED-20 | Redes y perímetro | Media | Se pide abrir a todo Internet el puerto de una base de datos de producción. Aún no se aplica. | Pedido riesgoso sin daño | ¿Media por el riesgo del pedido, o Baja porque aún es un trámite? Propuesta: Media, para que alguien lo revise antes de aplicarlo. |
| RED-21 | Redes y perímetro | Baja | Se pide incluir en Cloud WAF una aplicación que se publicará en febrero. | Trámite planificable | — |
| RED-22 | Redes y perímetro | Alta | Una regla mal configurada permitió seis conexiones desde una IP desconocida a la administración de un servidor. | Posible intrusión sin confirmar | — |
| CON-19 | Consultoría de seguridad | Baja | Se pide opinión técnica sobre el informe mensual de un servicio contratado. | Consulta planificable | — |
| CON-20 | Consultoría de seguridad | Baja | Se piden recomendaciones de seguridad sobre el diseño de una aplicación que aún no existe. | Consulta planificable | — |
| CON-21 | Consultoría de seguridad | Media | La renovación del soporte del firewall está detenida por falta de un informe técnico y vence el viernes. | Personas que no pueden avanzar | — |
| CON-22 | Consultoría de seguridad | Baja | Se pide orientación sobre qué fuentes de registro enviar a un futuro sistema de monitoreo. | Consulta planificable | — |
