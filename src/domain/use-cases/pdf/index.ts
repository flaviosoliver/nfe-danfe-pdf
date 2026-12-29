import { deserializeXml } from '../../../application/helpers/xml';
import type { NFeProc, OpcoesPDF } from '../../../types';
import { isCancelada } from '../utils/status-protocolo';
import { pdfNFCe } from './pdf-NFCe';
import { pdfNFe } from './pdf-NFe';

const ERRO_XML_INVALIDO = 'XML inválido: o conteúdo não é uma NF-e (modelo 55) nem uma NFC-e (modelo 65)';

export async function gerarPDF(xmlNFe: string, opcoes?: OpcoesPDF): Promise<PDFKit.PDFDocument> {
  const nfeProc = await lerNota(xmlNFe);
  const { infNFe } = nfeProc.NFe;

  if (!(infNFe.det instanceof Array)) {
    infNFe.det = [infNFe.det];
  }

  if (infNFe.cobr?.dup !== undefined && !(infNFe.cobr?.dup instanceof Array)) {
    infNFe.cobr.dup = [infNFe.cobr?.dup];
  }

  // O protocolo de cancelamento marca a nota mesmo sem a opção `cancelada`
  const opcoesDaNota: OpcoesPDF = { ...opcoes, cancelada: opcoes?.cancelada || isCancelada(nfeProc.protNFe?.infProt.cStat) };

  if (infNFe.ide.mod === '55') {
    return await pdfNFe(nfeProc, opcoesDaNota);
  }

  normalizarPagamento(infNFe);
  return await pdfNFCe(nfeProc, opcoesDaNota);
}

/**
 * Aceita a nota processada (<nfeProc>/<nfceProc>) ou somente a raiz <NFe>.
 * `protNFe` só é mantido quando há número de protocolo.
 */
async function lerNota(xml: string): Promise<NFeProc> {
  let nf: any;
  try {
    nf = await deserializeXml(xml);
  } catch (error) {
    throw new Error(`${ERRO_XML_INVALIDO} (XML malformado: ${(error as Error).message})`);
  }

  const proc = nf?.nfeProc ?? nf?.nfceProc;
  const NFe = proc !== undefined ? proc.NFe : nf?.NFe;
  const infNFe = NFe?.infNFe;

  if (!infNFe?.ide || !infNFe.emit || !infNFe.det || !['55', '65'].includes(infNFe.ide.mod)) {
    throw new Error(ERRO_XML_INVALIDO);
  }

  validarGrupos(infNFe);

  const protNFe = proc?.protNFe?.infProt?.nProt ? proc.protNFe : undefined;
  const comAtributos = await lerInfNFeComAtributos(xml);
  restaurarObservacoes(infNFe.infAdic, comAtributos?.infAdic);
  const chaveAcesso: string | undefined = proc?.protNFe?.infProt?.chNFe || /^NFe(\d{44})$/.exec(comAtributos?.$?.Id ?? '')?.[1];

  if (!chaveAcesso) {
    throw new Error('XML inválido: chave de acesso ausente (atributo Id de <infNFe>)');
  }

  return { ...proc, NFe, protNFe, chaveAcesso };
}

/** Grupos que o leiaute lê sem alternativa. A NFC-e pode sair sem <dest> (consumidor não identificado) */
function validarGrupos(infNFe: any): void {
  const nfe = infNFe.ide.mod === '55';
  const ausentes = [
    nfe && !infNFe.dest && '<dest>',
    nfe && !infNFe.transp && '<transp>',
    !infNFe.total?.ICMSTot && '<total><ICMSTot>',
    [infNFe.det].flat().some((det: any) => det?.prod === undefined) && '<det><prod>'
  ].filter(Boolean);

  if (ausentes.length > 0) {
    throw new Error(`XML inválido: grupo obrigatório ausente (${ausentes.join(', ')})`);
  }
}

/** Os atributos (Id, xCampo) são descartados na leitura principal, por isso a releitura */
async function lerInfNFeComAtributos(xml: string): Promise<any> {
  const nf = await deserializeXml(xml, { explicitArray: false });
  return ((nf.nfeProc ?? nf.nfceProc)?.NFe ?? nf.NFe)?.infNFe;
}

/** No leiaute oficial `xCampo` é atributo de obsCont/obsFisco; há emissores que o enviam como elemento */
function restaurarObservacoes(infAdic: any, comAtributos: any): void {
  for (const tag of ['obsCont', 'obsFisco']) {
    if (comAtributos?.[tag] !== undefined) {
      infAdic[tag] = [comAtributos[tag]].flat().map((obs: any) => ({
        xCampo: textoDe(obs.xCampo ?? obs.$?.xCampo),
        xTexto: textoDe(obs.xTexto)
      }));
    }
  }
}

/** Elemento com atributo (ex.: xml:space="preserve") é lido como objeto, com o texto em `_` */
function textoDe(valor: any): string | undefined {
  return typeof valor === 'object' ? valor?._ : valor;
}

/** NFC-e sempre lê `pag.detPag`; antes do leiaute 4.00 o <pag> trazia tPag/vPag direto e podia se repetir */
function normalizarPagamento(infNFe: NFeProc['NFe']['infNFe']): void {
  const pagamentos: any[] = [infNFe.pag ?? []].flat();
  // Um <detPag> vazio ou incompleto sairia como "NaN" no valor pago
  const detPag = pagamentos.flatMap((pag) => pag.detPag ?? pag).filter((item: any) => item?.tPag && item?.vPag);

  infNFe.pag = { ...pagamentos[0], detPag };
}
