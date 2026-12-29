/** cStat de uso denegado: a nota tem protocolo, mas não vale como documento fiscal */
const CSTAT_DENEGADA = ['110', '205', '301', '302', '303'];
/** cStat de cancelamento homologado (101, 151 fora do prazo e 155 fora do prazo na consulta) */
const CSTAT_CANCELADA = ['101', '151', '155'];

export function isDenegada(cStat: string | undefined): boolean {
  return CSTAT_DENEGADA.includes(cStat ?? '');
}

export function isCancelada(cStat: string | undefined): boolean {
  return CSTAT_CANCELADA.includes(cStat ?? '');
}
