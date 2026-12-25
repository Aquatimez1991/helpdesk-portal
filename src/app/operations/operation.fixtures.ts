import { PrototypeData, TraceEvent } from './operation.model';
import { createContractExamples } from './contract.fixtures';
import { createXdrMonthExamples } from './xdr-month.model';
import { createServiceExamples } from './service.model';
const source = 'Laboratorio sintético';
const event = (action: string, reason: string, at = '2026-10-28T15:00:00Z'): TraceEvent => ({ id: action + reason, at, actor: 'Revisor de ejemplo', action, reason, source });
export function createPrototypeData(): PrototypeData {
  return {
    services:createServiceExamples(),
    xdrMonths: createXdrMonthExamples(),
    ...createContractExamples(),
    identities: [
      { id: 'person-1', sourceId: '001', source, name: 'Persona Demo', username: 'pdemo', domain: 'laboratorio.example', email: 'pdemo@laboratorio.example' },
      { id: 'person-2', sourceId: '002', source, name: 'Persona Demo', username: 'pdemo2', domain: 'laboratorio.example', email: 'pdemo2@laboratorio.example' },
      { id: 'person-3', sourceId: '003', source, name: 'Alex Ejemplo', username: 'aejemplo', domain: 'laboratorio.example', email: 'aejemplo@laboratorio.example' },
    ],
    groups: [
      { id: 'vpn-1', sourceId: 'GRP-001', name: 'VPN · Operaciones', description: 'Acceso registrado de ejemplo para operaciones.' },
      { id: 'vpn-2', sourceId: 'GRP-002', name: 'VPN · Proveedores', description: 'Agrupación de terceros para revisar membresías.' },
    ],
    access: [
      { id: 'acc-1', kind: 'VPN', name: 'Membresía · Operaciones', subjects: [{ type: 'Identidad', value: 'pdemo · laboratorio.example', ref: 'person-1' }], groupId: 'vpn-1', owner: 'Operador VPN de ejemplo', scope: 'VPN', resource: 'Servicio VPN de laboratorio', policy: 'VPN-DEMO-01', justification: 'Soporte del servicio de pruebas', status: 'Registrado', approval: 'Aprobación registrada de ejemplo', effective: 'No comprobado', source, observedAt: '2026-10-28T15:00:00Z', events: [event('Membresía registrada', 'Lista sintética VPN-DEMO-01')] },
      { id: 'acc-2', kind: 'VPN', name: 'Membresía · Proveedores', subjects: [{ type: 'Identidad', value: 'pdemo · laboratorio.example', ref: 'person-1' }], groupId: 'vpn-2', owner: 'Operador VPN de ejemplo', scope: 'VPN', resource: 'Servicio VPN de laboratorio', policy: 'VPN-DEMO-02', justification: 'Revisión de pertenencia a varios grupos', status: 'Registrado', approval: 'No informada', effective: 'No comprobado', source, observedAt: '2026-10-29T15:00:00Z', events: [event('Membresía registrada', 'Segunda agrupación, misma identidad')] },
      ...['USB', 'Lectora (tipo pendiente)', 'Ejecución permitida'].map((type, i) => ({ id: 'acc-' + (i + 3), kind: 'Cortex' as const, name: type + ' · excepción de ejemplo', subjects: [{ type: 'Host' as const, value: 'HOST-DEMO-01', ref: 'endpoint-1' }], groupId: '', owner: 'Revisor XDR de ejemplo', scope: type, resource: i === 2 ? 'Ejecutable de laboratorio · identificador no disponible' : 'Dispositivo de laboratorio · identificador pendiente', policy: 'POL-DEMO-' + i, justification: 'Caso visual para revisión del permiso', status: 'Registrado' as const, approval: 'No informada', effective: 'No comprobado', source, observedAt: '2026-10-28T15:00:00Z', events: [event('Excepción registrada', 'Permiso sintético; no ejecutado en Cortex')] })),
      { id: 'acc-6', kind: 'Firewall', name: 'Salida de Internet · Portal de ejemplo', subjects: [{ type: 'IP/CIDR', value: '192.0.2.10' }, { type: 'IP/CIDR', value: '192.0.2.20' }, { type: 'Aplicación', value: 'Portal de ejemplo', ref: 'app-1' }, { type: 'Entidad', value: 'Unidad de laboratorio' }], groupId: '', owner: 'Operador de red de ejemplo', scope: 'Internet', resource: 'Origen: objetos de laboratorio → destino: Internet · TCP/443 · permitir (registrado)', policy: 'FW-DEMO-001', justification: 'Caso de múltiples sujetos para una regla', status: 'Registrado', approval: 'No informada', effective: 'No comprobado', source, observedAt: '2026-10-28T15:00:00Z', events: [event('Regla registrada', 'No aplicada en un firewall real')] },
      { id: 'acc-7', kind: 'Firewall', name: 'Publicación externa · ejemplo', subjects: [{ type: 'Aplicación', value: 'Portal de ejemplo', ref: 'app-1' }], groupId: '', owner: 'Operador de red de ejemplo', scope: 'Externo', resource: 'Destino: aplicación de laboratorio · TCP/443 · acción registrada: permitir', policy: 'FW-DEMO-002', justification: 'Ámbito externo propuesto; nomenclatura por validar', status: 'Solicitado', approval: 'Pendiente', effective: 'No comprobado', source, observedAt: '', events: [event('Solicitud registrada', 'Pendiente de revisión')] },
    ],
    servers: [{ id: 'srv-1', name: 'SRV-DEMO-WEB', owner: 'Responsable de infraestructura de ejemplo', ip: '192.0.2.30', source }, { id: 'srv-2', name: 'SRV-DEMO-APP', owner: 'Equipo de plataforma de ejemplo', ip: '192.0.2.31', source }],
    applications: [
      { id: 'app-1', name: 'Portal de ejemplo', description: 'Aplicación sintética con publicaciones separadas y dos análisis del mismo alcance.', owner: 'Responsable funcional de ejemplo', technicalOwner: 'Equipo de desarrollo de ejemplo', environment: 'Producción (ejemplo)', status: 'Registrada', serverIds: ['srv-1', 'srv-2'], publications: [
        { id: 'pub-1', scope: 'Interna', location: 'portal.interno.example', protection: 'WAF', publishedAt: '2026-08-01', wafAt: '2026-08-05', retiredAt: '', status: 'Registrada', source },
        { id: 'pub-2', scope: 'Internet', location: 'portal.example', protection: 'Cloud WAF', publishedAt: '2026-09-01', wafAt: '2026-09-03', retiredAt: '', status: 'Registrada', source },
      ], reports: [
        { id: 'report-2', reference: 'REPORTE-DEMO-02', analyzedAt: '2026-10-25T15:00:00Z', analyst: 'Analista de laboratorio B', scope: 'Producción · versión de ejemplo 2', findings: [{ id: 'F-02', title: 'Configuración de cabeceras por revisar', severity: 'Media', evidence: 'Evidencia sintética; no representa un análisis real.' }] },
        { id: 'report-1', reference: 'REPORTE-DEMO-01', analyzedAt: '2026-10-10T15:00:00Z', analyst: 'Analista de laboratorio A', scope: 'Producción · versión de ejemplo 2', findings: [{ id: 'F-01', title: 'Control de autorización por revisar', severity: 'Alta', evidence: 'Hallazgo de ejemplo. Su ausencia en otro reporte no acredita remediación.' }, { id: 'F-02', title: 'Configuración de cabeceras por revisar', severity: 'Media', evidence: 'Dato sintético.' }] },
      ], events: [event('Aplicación registrada', 'Alta de inventario sintético'), event('Publicación de Internet registrada', 'Referencia Cloud WAF de ejemplo')] },
      { id: 'app-2', name: 'Gestor interno de ejemplo', description: 'Caso con información incompleta: sin reporte de vulnerabilidades.', owner: 'Responsable de negocio de ejemplo', technicalOwner: '', environment: 'Pruebas (ejemplo)', status: 'Registrada', serverIds: ['srv-2'], publications: [{ id: 'pub-3', scope: 'Interna', location: 'gestor.interno.example', protection: 'No informado', publishedAt: '', wafAt: '', retiredAt: '', status: 'Registrada', source }], reports: [], events: [event('Aplicación registrada', 'Reporte pendiente; no implica cero vulnerabilidades')] },
    ],
    endpoints: [
      { id: 'endpoint-1', agentId: 'AG-DEMO-001', assetId: 'ACTIVO-DEMO-01', source, hostname: 'HOST-DEMO-01', domain: 'laboratorio.example', user: 'pdemo', platform: 'Windows 11', version: '8.9.0', connection: 'Conectado', health: 'No determinado', installed: 'Registro en consola', lastSeen: '2026-10-29T15:00:00Z', observedAt: '2026-10-29T15:00:00Z', decision: 'Pendiente', observations: [
        { id: 'ip-1', agentId: 'AG-DEMO-001', ip: '192.0.2.10', observedAt: '2026-10-28T15:00:00Z', receivedAt: '2026-10-28T16:00:00Z', user: 'pdemo', context: 'No informado', source, batchId: 'DEMO-T1', original: '192.0.2.10' },
        { id: 'ip-2', agentId: 'AG-DEMO-001', ip: '192.0.2.20', observedAt: '2026-10-29T15:00:00Z', receivedAt: '2026-10-29T16:00:00Z', user: 'aejemplo', context: 'No informado', source, batchId: 'DEMO-T2', original: '192.0.2.20' },
      ], events: [event('Registro de consola observado', 'Salud no informada; no asumir protección operativa')] },
      { id: 'endpoint-2', agentId: 'AG-DEMO-ANT', assetId: 'ACTIVO-DEMO-01', source, hostname: 'HOST-DEMO-01', domain: 'laboratorio.example', user: 'pdemo', platform: 'Windows 11', version: '8.8.0', connection: 'Desconectado', health: 'No determinado', installed: 'Registro en consola', lastSeen: '2026-10-10T15:00:00Z', observedAt: '2026-10-29T15:00:00Z', decision: 'Pendiente', observations: [], events: [event('Candidato a duplicado', 'Mismo hostname; revisar reinstalación y evidencia antes de decidir')] },
      ...['Windows 7', 'Windows 8', 'Windows 10', 'Windows Server 2008 R2', 'Windows Server 2012 R2', 'Windows Server 2016', 'Windows Server 2019', 'Windows Server 2022', 'macOS 14', 'Android 14'].map((platform, i) => ({ id: 'endpoint-os-' + i, agentId: 'AG-OS-' + i, assetId: 'ACTIVO-OS-' + i, source, hostname: 'HOST-PLATAFORMA-' + (i + 1), domain: 'laboratorio.example', user: '', platform, version: '', connection: 'No informado', health: i === 2 ? 'Posible daño · revisión de ejemplo' : 'No determinado', installed: 'Registro de inventario; instalación sin verificar', lastSeen: '', observedAt: '', decision: 'Pendiente', observations: [], events: [event('Inventario sintético', 'No afirma disponibilidad o compatibilidad de Cortex en esta plataforma')] })),
    ],
  };
}
