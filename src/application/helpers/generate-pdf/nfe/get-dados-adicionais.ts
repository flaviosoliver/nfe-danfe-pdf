import type { GeneratePdf } from '../../../../types';
import { MoneyMaskBR } from '../../../../utils';
import { cleanInfoComplementar } from '../../../../domain/use-cases/utils';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { italico } from './italico';
import { DEFAULT_NFE } from './default';
import { linhaVertical } from './linha-vertical';
import { normal } from './normal';
import { secao } from './secao';
import { titulo } from './titulo';

// MOC Z02/Z03: larguras das colunas (12,95 cm e 7,62 cm) e posição da coluna do fisco
const LARGURA_COMPLEMENTARES = 365;
const LARGURA_FISCO = 213;
const X_FISCO = 369;
const ALTURA_LINHA = 8;
// Base fixa do quadro na folha 1: abaixo dela ficam o rodapé e o fim da página
const BASE_QUADRO_FOLHA_1 = 821.8;

/**
 * Quebra texto baseado na largura REAL da célula (não em caracteres estimados)
 * Usa doc.widthOfString() para precisão absoluta
 */
function quebrarTextoPorLargura(doc: PDFKit.PDFDocument, texto: string, larguraMaxima: number, tamanhoFonte: number = 6): string[] {
  const linhas: string[] = [];
  let textoRestante = texto.trim();

  // Aplicar fonte temporariamente para medição precisa
  doc.font('normal').fontSize(tamanhoFonte);

  while (textoRestante.length > 0) {
    // Verificar se texto completo cabe na largura disponível
    const larguraCompleta = doc.widthOfString(textoRestante);

    if (larguraCompleta <= larguraMaxima) {
      linhas.push(textoRestante);
      break;
    }

    // Busca binária para encontrar máximo de texto que cabe
    let inicio = 1;
    let fim = textoRestante.length;
    let melhorCorte = 1;

    while (inicio <= fim) {
      const meio = Math.floor((inicio + fim) / 2);
      const textoTeste = textoRestante.substring(0, meio);
      const larguraTeste = doc.widthOfString(textoTeste);

      if (larguraTeste <= larguraMaxima) {
        melhorCorte = meio;
        inicio = meio + 1;
      } else {
        fim = meio - 1;
      }
    }

    // Aplicar quebra inteligente próximo ao ponto ideal
    let pontoCorte = melhorCorte;
    const textoParaCorte = textoRestante.substring(0, melhorCorte);
    const separadores = [' | ', ' - ', ': ', ' ', ',', '.', ';'];

    for (const separador of separadores) {
      const ultimaPosicao = textoParaCorte.lastIndexOf(separador);
      if (ultimaPosicao > melhorCorte * 0.7) {
        pontoCorte = ultimaPosicao + separador.length;
        break;
      }
    }

    // Garantir que não fica vazio
    if (pontoCorte === 0) {
      pontoCorte = Math.max(1, melhorCorte);
    }

    linhas.push(textoRestante.substring(0, pontoCorte).trim());
    textoRestante = textoRestante.substring(pontoCorte).trim();
  }

  return linhas;
}

/** Quantas linhas cabem entre o topo da primeira linha e a base do quadro */
function capacidadeDeLinhas(yPrimeiraLinha: number, baseQuadro: number): number {
  return Math.floor((baseQuadro - yPrimeiraLinha) / ALTURA_LINHA);
}

function escreverLinhas(
  input: Pick<GeneratePdf.InputContinuacaoDadosAdicionais, 'doc' | 'ajusteX' | 'ajusteY' | 'margemEsquerda' | 'margemTopo'>,
  linhas: string[],
  x: number,
  y: number,
  largura: number
): void {
  linhas.forEach((linha, index) => {
    normal({ ...input, value: linha, x, y: y + index * ALTURA_LINHA, largura, alinhamento: 'left', tamanho: 6 });
  });
}

/** Contorno, divisória, títulos das colunas e título da seção */
function desenharQuadro(
  input: Omit<GeneratePdf.InputContinuacaoDadosAdicionais, 'pendentes'>,
  base: number,
  tituloComplementares: string
): void {
  const { doc, ajusteX, ajusteY, margemEsquerda, margemTopo, larguraDoFormulario, y } = input;
  const comum = { doc, ajusteX, ajusteY, margemEsquerda, margemTopo };

  // Desenhar bordas da seção com cantos arredondados
  doc
    .lineWidth(0.5)
    .roundedRect(margemEsquerda + ajusteX, margemTopo + ajusteY + y + 8, larguraDoFormulario, base - (y + 8), 3)
    .stroke()
    .lineWidth(1); // Restaurar espessura padrão

  // Manter apenas divisória interna vertical
  linhaVertical({ ...comum, y1: y + 8, y2: base, x: 367 }); // MOC Z02: 12,95 cm

  secao({ ...comum, value: 'DADOS ADICIONAIS', x: 1.5, y, largura: 0 });
  titulo({ ...comum, value: tituloComplementares, x: 1.5, y: y + 10, largura: 365.5 });
  titulo({ ...comum, value: 'RESERVADO AO FISCO', x: X_FISCO, y: y + 10, largura: LARGURA_FISCO });
}

function formatarObservacoes(observacoes: unknown): string[] {
  // Normalizar para sempre ser um array
  return [observacoes ?? []]
    .flat()
    .filter((obs: any) => obs.xTexto)
    .map((obs: any) => `${obs.xCampo ? `${obs.xCampo}: ` : ''}${cleanInfoComplementar(obs.xTexto)}`);
}

function quebrarBlocos(doc: PDFKit.PDFDocument, blocos: string[], largura: number): string[] {
  return quebrarTextoPorLargura(doc, blocos.join(' | ').replace(/\s+/g, ' '), largura);
}

/** Desenha o quadro da folha 1 e devolve as linhas que não couberam nele */
export function getDadosAdicionais({
  doc,
  ajusteX,
  ajusteY,
  margemEsquerda,
  margemTopo,
  larguraDoFormulario,
  infAdic,
  extra,
  finalEspacoDet,
  textoRodape
}: GeneratePdf.InputDadosAdicionais): GeneratePdf.LinhasAdicionais {
  const informacoesComplementares: string[] = [];

  // Z02 - infAdFisco: Informações Adicionais de Interesse do Fisco
  if (infAdic?.infAdFisco) {
    informacoesComplementares.push(`Inf. Fisco: ${cleanInfoComplementar(infAdic.infAdFisco)}`);
  }

  // Z03 - infCpl: Informações Complementares de Interesse do Contribuinte
  if (infAdic?.infCpl) {
    informacoesComplementares.push(`Inf. Contribuinte: ${cleanInfoComplementar(infAdic.infCpl)}`);
  }

  // Z04-Z06 - obsCont: Campos de uso livre do contribuinte (0-10 ocorrências)
  informacoesComplementares.push(...formatarObservacoes(infAdic?.obsCont));

  // Duplicatas que não couberam no quadro de fatura
  if (extra?.duplicatas) {
    informacoesComplementares.push(extra.duplicatas);
  }

  // Valor aproximado dos tributos (se disponível)
  if (extra?.vTotTrib) {
    informacoesComplementares.push(`Valor Aproximado dos Tributos: ${MoneyMaskBR(Number(extra.vTotTrib ?? '0'))}`);
  }

  // Email do destinatário (informação adicional, não especificada no manual)
  if (extra?.emailDest) {
    informacoesComplementares.push(`Email do Destinatário: ${extra.emailDest}`);
  }

  const linhas = quebrarBlocos(doc, informacoesComplementares, LARGURA_COMPLEMENTARES);
  // Z07-Z09 - obsFisco: Campos de uso livre do Fisco na seção "RESERVADO AO FISCO"
  const linhasFisco = quebrarBlocos(doc, formatarObservacoes(infAdic?.obsFisco), LARGURA_FISCO);

  const yTexto = finalEspacoDet + 17.5;
  const capacidade = capacidadeDeLinhas(yTexto, BASE_QUADRO_FOLHA_1);
  const pendentes = { complementares: linhas.slice(capacidade), fisco: linhasFisco.slice(capacidade) };
  const continua = pendentes.complementares.length > 0 || pendentes.fisco.length > 0;

  const comum = { doc, ajusteX, ajusteY, margemEsquerda, margemTopo };

  desenharQuadro(
    { ...comum, larguraDoFormulario, y: finalEspacoDet },
    BASE_QUADRO_FOLHA_1,
    continua ? 'INFORMAÇÕES COMPLEMENTARES (CONTINUA EM OUTRA FOLHA)' : 'INFORMAÇÕES COMPLEMENTARES'
  );
  escreverLinhas(comum, linhas.slice(0, capacidade), 1, yTexto, LARGURA_COMPLEMENTARES);
  escreverLinhas(comum, linhasFisco.slice(0, capacidade), X_FISCO, yTexto, LARGURA_FISCO);

  // Rodapé: Data/hora de geração e texto personalizado
  const alturaRodape = 8; // Valor ORIGINAL
  const yRodape = finalEspacoDet + 61.5 + alturaRodape; // Posicionamento ORIGINAL

  // Data e hora atual da geração do DANFE (lado esquerdo)
  const dataHoraAtual = format(new Date(), "dd/MM/yyyy 'às' HH:mm:ss", { locale: ptBR });
  italico({
    doc,
    value: `Impresso em ${dataHoraAtual}`,
    x: 1.5,
    y: yRodape,
    largura: 280,
    alinhamento: 'left',
    tamanho: 6,
    ajusteX,
    ajusteY,
    margemEsquerda,
    margemTopo
  });

  // Texto personalizado (lado direito)
  if (textoRodape) {
    italico({
      doc,
      value: textoRodape,
      x: 285,
      y: yRodape,
      largura: 295,
      alinhamento: 'right',
      tamanho: 6,
      ajusteX,
      ajusteY,
      margemEsquerda,
      margemTopo
    });
  }

  return pendentes;
}

/**
 * Desenha um quadro de continuação a partir de `y`, ocupando o restante da folha,
 * e devolve as linhas que ainda ficaram pendentes.
 */
export function getContinuacaoDadosAdicionais(input: GeneratePdf.InputContinuacaoDadosAdicionais): GeneratePdf.LinhasAdicionais {
  const { y, pendentes } = input;
  const base = DEFAULT_NFE.finalTamanhoDetDemais;
  const yTexto = y + 17.5;
  const capacidade = capacidadeDeLinhas(yTexto, base);

  desenharQuadro(input, base, 'INFORMAÇÕES COMPLEMENTARES (CONTINUAÇÃO)');
  escreverLinhas(input, pendentes.complementares.slice(0, capacidade), 1, yTexto, LARGURA_COMPLEMENTARES);
  escreverLinhas(input, pendentes.fisco.slice(0, capacidade), X_FISCO, yTexto, LARGURA_FISCO);

  return { complementares: pendentes.complementares.slice(capacidade), fisco: pendentes.fisco.slice(capacidade) };
}
