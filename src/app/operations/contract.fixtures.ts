import { ContractRecord, Supplier } from './contract.model';
const event = { id:'contract-demo-event', at:'2026-10-28T15:00:00Z', actor:'Revisor de ejemplo', action:'Contrato registrado', reason:'Escenario sintético para revisar entregables y documentos. No corresponde a un proveedor real.', source:'Laboratorio sintético' };
export function createContractExamples(): { suppliers: Supplier[]; contracts: ContractRecord[] } {
  return {
    suppliers: [
      {id:'supplier-1',name:'Proveedor Demo · Monitoreo',reference:'PROV-DEMO-001',contact:'Coordinación de servicio de ejemplo',email:'servicio@proveedor.example',service:'Monitoreo de seguridad y respuesta',events:[]},
      {id:'supplier-2',name:'Proveedor Demo · Evaluaciones',reference:'PROV-DEMO-002',contact:'Contacto técnico de ejemplo',email:'evaluacion@proveedor.example',service:'Evaluaciones de vulnerabilidades',events:[]},
    ],
    contracts: [
      {id:'contract-1',reference:'CTR-DEMO-001',title:'Servicio de monitoreo de seguridad',supplierId:'supplier-1',service:'Monitoreo y atención de alertas',scope:'Ejemplo: seguimiento de alertas, informe de ejecución y reunión de revisión. Las obligaciones reales deberán registrarse según el contrato.',owner:'Responsable interno de ejemplo',signedAt:'2026-09-25',startsAt:'2026-10-01',endsAt:'2027-09-30',status:'Vigente',
        deliverables:[
          {id:'delivery-1',name:'Informe mensual de ejecución · octubre',description:'Informe de actividades y evidencia del servicio según el alcance de ejemplo.',owner:'Coordinación del proveedor de ejemplo',dueAt:'2026-11-03',receivedAt:'2026-11-02',status:'Observado',reviewer:'Revisor de ejemplo',acceptedAt:'',observations:'Falta detallar las acciones de seguimiento. Solicitar una nueva versión de ejemplo.'},
          {id:'delivery-2',name:'Acta de inicio del servicio',description:'Acta y responsables del servicio.',owner:'Coordinación del proveedor de ejemplo',dueAt:'2026-10-02',receivedAt:'2026-10-02',status:'Conforme',reviewer:'Revisor de ejemplo',acceptedAt:'2026-10-03',observations:'Conformidad sintética registrada; no implica aprobación contractual real.'},
          {id:'delivery-3',name:'Plan de mejora del servicio',description:'Plan propuesto pendiente de presentación.',owner:'Coordinación del proveedor de ejemplo',dueAt:'2026-10-30',receivedAt:'',status:'Pendiente',reviewer:'',acceptedAt:'',observations:''},
        ],
        reports:[{id:'execution-1',reference:'INF-DEMO-OCT',title:'Ejecución del servicio · octubre',from:'2026-10-01',to:'2026-10-31',issuedAt:'2026-11-01',author:'Equipo del proveedor de ejemplo',summary:'Contenido sintético para revisar actividades y su relación con el entregable. No contiene métricas de un servicio real.',deliverableId:'delivery-1'}],
        documents:[
          {id:'contract-doc-1',title:'Contrato de servicio de ejemplo',kind:'Contrato',version:'1',supersedesId:'',reference:'DOC-DEMO-CONTRATO · referencia sintética',issuedAt:'2026-09-25',author:'Registro de ejemplo',deliverableId:'',reportId:'',fileName:'',bytes:null,mime:''},
          {id:'contract-doc-2',title:'Informe de octubre',kind:'Informe de ejecución',version:'1',supersedesId:'',reference:'DOC-DEMO-INFORME · sin archivo real adjunto',issuedAt:'2026-11-01',author:'Equipo del proveedor de ejemplo',deliverableId:'delivery-1',reportId:'execution-1',fileName:'',bytes:null,mime:''},
        ],events:[{...event}, { ...event,id:'contract-demo-review',at:'2026-11-02T15:00:00Z',action:'Entregable observado',reason:'Informe de octubre recibido y observado en el escenario de ejemplo.' }]},
      {id:'contract-2',reference:'CTR-DEMO-002',title:'Evaluación de aplicaciones · propuesta',supplierId:'supplier-2',service:'Análisis de vulnerabilidades',scope:'Alcance de ejemplo pendiente de definición.',owner:'Responsable técnico de ejemplo',signedAt:'',startsAt:'',endsAt:'',status:'Borrador',deliverables:[],reports:[],documents:[],events:[{...event,id:'contract-demo-draft',action:'Borrador registrado'}]},
    ],
  };
}
