import { EndpointRecord, normalizeKey, TraceEvent } from './operation.model';
export interface XdrEquipmentSnapshot { key: string; assetId: string; source: string; hostnames: string[]; platforms: string[]; agentIds: string[]; }
export interface XdrMonthRecord {
  id: string; month: string; installedCount: number; mode: 'reported-total'|'inventory-selection';
  source: string; reportDate: string; notes: string; equipment: XdrEquipmentSnapshot[]; events: TraceEvent[];
}
export const validMonth = (month: string) => /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month);
export function monthLabel(month: string, short = false): string {
  if (!validMonth(month)) return 'Mes no válido';
  const [year,number] = month.split('-').map(Number);
  const date = new Date(0); date.setUTCFullYear(year,number-1,15);
  return date.toLocaleDateString('es-PE',{timeZone:'UTC',month:short ? 'short' : 'long',...(short ? {} : {year:'numeric'})});
}
// Only explicit source + asset IDs establish a shared device. Hostnames and IPs do not.
export function equipmentGroups(endpoints: EndpointRecord[]): XdrEquipmentSnapshot[] {
  const groups = new Map<string,{assetId:string;source:string;hostnames:Set<string>;platforms:Set<string>;agentIds:Set<string>}>();
  for (const e of endpoints) {
    if (!e.assetId.trim() || !e.source.trim()) continue;
    const key = JSON.stringify([normalizeKey(e.source),e.assetId.trim()]);
    const group = groups.get(key) || {assetId:e.assetId,source:e.source,hostnames:new Set<string>(),platforms:new Set<string>(),agentIds:new Set<string>()};
    group.hostnames.add(e.hostname); group.platforms.add(e.platform || 'No informado'); group.agentIds.add(e.agentId); groups.set(key,group);
  }
  return [...groups].map(([key,g]) => ({key,assetId:g.assetId,source:g.source,hostnames:[...g.hostnames],platforms:[...g.platforms],agentIds:[...g.agentIds]}));
}
export function yearMonths(year: string, records: XdrMonthRecord[]) {
  const byMonth = new Map(records.map(r => [r.month,r]));
  return Array.from({length:12},(_,i) => { const month = `${year}-${String(i+1).padStart(2,'0')}`; const record = byMonth.get(month); return {month,label:monthLabel(month,true),count:record?.installedCount ?? null,record}; });
}
export function createXdrMonthExamples(): XdrMonthRecord[] {
  return [['2026-09',4],['2026-10',6],['2026-11',5]].map(([month,count]) => ({
    id:'xdr-month-'+month,month:String(month),installedCount:Number(count),mode:'reported-total',source:'Reporte mensual ficticio · laboratorio sintético',reportDate:'',notes:'Conteo de ejemplo para revisar las gráficas. No representa una consola real ni se deduce del inventario de agentes.',equipment:[],events:[{id:'monthly-example-'+month,at:'2026-11-04T15:00:00Z',actor:'Revisor de ejemplo',action:'Conteo mensual de ejemplo',reason:'Escenario sintético para comparar períodos independientes.',source:'Laboratorio sintético'}],
  }));
}
