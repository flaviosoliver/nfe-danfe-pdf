/**
 * Retorna o valor formatado de acordo com  <number>  e <decimals> especificados..
 *
 * @param      {number | string}  number
 * @param      {number}  decimals
 * @return     {string}  vazio quando o valor não veio no XML ou não é numérico
 */
export function formatNumber(number: number | string | undefined, decimals: number): string {
  if (number === undefined || number === null || String(number).trim() === '' || Number.isNaN(Number(number))) return '';

  return Intl.NumberFormat('pt-BR', { minimumFractionDigits: decimals }).format(Number(number));
}
