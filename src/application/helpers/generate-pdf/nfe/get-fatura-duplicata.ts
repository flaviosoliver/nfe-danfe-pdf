import { format, parseISO } from 'date-fns';
import { formatNumber } from '../../../../domain/use-cases/utils';
import type { GeneratePdf, TNFeInfNFeCobr } from '../../../../types';
import { DEFAULT_NFE } from './default';
import { linhaHorizontal } from './linha-horizontal';
import { linhaVertical } from './linha-vertical';
import { secao } from './secao';

/** Linhas de 34pt que o quadro pode ter sem empurrar a tabela de itens sobre o fim da folha 1 */
const MAXIMO_DE_LINHAS = 6;
const LARGURA_MINIMA_DA_CELULA = 80;
const MARGEM_DAS_CELULAS = 1.5;

/** Células que cabem numa linha do quadro */
function colunasDoQuadro(larguraDoFormulario: number): number {
  return Math.floor((larguraDoFormulario - MARGEM_DAS_CELULAS * 2) / LARGURA_MINIMA_DA_CELULA);
}

const emReais = (valor: string | undefined) => {
  const formatado = formatNumber(valor, 2);
  return formatado ? `R$ ${formatado}` : '';
};

const vencimento = (data: string | undefined) => (data ? format(parseISO(data), 'dd/MM/yyyy') : '');

/** Quantas duplicatas cabem no quadro, descontada a célula da fatura */
function duplicatasNoQuadro(cobr: TNFeInfNFeCobr, larguraDoFormulario: number): number {
  return colunasDoQuadro(larguraDoFormulario) * MAXIMO_DE_LINHAS - (cobr.fat !== undefined ? 1 : 0);
}

/** Texto das duplicatas que não cabem no quadro, para os dados adicionais */
export function duplicatasExcedentes(cobr: TNFeInfNFeCobr | undefined, larguraDoFormulario: number): string {
  const excedentes = cobr?.dup?.slice(duplicatasNoQuadro(cobr, larguraDoFormulario)) ?? [];
  if (excedentes.length === 0) return '';

  return `Demais duplicatas: ${excedentes
    .map((dup) => [dup.nDup, vencimento(dup.dVenc), emReais(dup.vDup)].filter(Boolean).join(' '))
    .join('; ')}`;
}

export function getFaturaDuplicata({
  y,
  doc,
  ajusteX,
  ajusteY,
  margemDireita,
  margemEsquerda,
  margemTopo,
  larguraDoFormulario,
  cobr
}: GeneratePdf.InputFaturaDuplicata): number {
  if (cobr !== undefined && Object.keys(cobr).length > 0) {
    const tituloDaSecao = duplicatasExcedentes(cobr, larguraDoFormulario)
      ? 'FATURA/DUPLICATA (DEMAIS DUPLICATAS EM DADOS ADICIONAIS)'
      : 'FATURA/DUPLICATA';
    secao({ doc, value: tituloDaSecao, x: 1.5, y: y + 12, largura: 0, ajusteX, ajusteY, margemEsquerda, margemTopo });

    // Criar layout em grid onde primeira célula é a fatura e demais são duplicatas
    // Calcular número de colunas baseado na largura disponível
    const margemInternaCelulas = MARGEM_DAS_CELULAS; // Margem igual às outras seções (titulo x: 1.5)
    const larguraDisponivel = larguraDoFormulario - MARGEM_DAS_CELULAS * 2; // Largura útil
    const colunas = colunasDoQuadro(larguraDoFormulario); // Colunas dinâmicas
    const larguraColuna = larguraDisponivel / colunas; // Largura exata para preenchimento completo
    const alturaLinha = 34; // Altura de cada célula
    let yAtual = y + 24;
    const xAtual = margemInternaCelulas; // Começar exatamente como outras seções (x: 1.5)
    let coluna = 0;

    // PRIMEIRA CÉLULA: Dados da Fatura
    if (cobr.fat !== undefined) {
      const xColuna = margemEsquerda + ajusteX + xAtual + coluna * larguraColuna;
      const yColuna = margemTopo + ajusteY + yAtual;

      // Desenhar bordas da célula da fatura com estilo elegante
      doc
        .lineWidth(0.5) // Linha mais fina para elegância
        .roundedRect(xColuna, yColuna, larguraColuna, alturaLinha, 3) // Cantos arredondados
        .stroke()
        .lineWidth(1); // Restaurar espessura padrão para outros elementos

      // Conteúdo da fatura na primeira célula
      doc
        .font('negrito')
        .fontSize(6)
        .fillColor(DEFAULT_NFE.corDoTitulo)
        .text('Número da Fatura:', xColuna + 2, yColuna + 2, {
          width: larguraColuna - 4,
          align: 'left'
        })
        .font('normal')
        .fontSize(6)
        .fillColor('black')
        .text(cobr.fat.nFat ?? '', xColuna + 2, yColuna + 8, {
          width: larguraColuna - 4,
          align: 'left'
        })
        .font('negrito')
        .fontSize(6)
        .fillColor(DEFAULT_NFE.corDoTitulo)
        .text(`Valor Original: ${emReais(cobr.fat.vOrig)}`, xColuna + 2, yColuna + 14, {
          width: larguraColuna - 4,
          align: 'left'
        })
        .font('normal')
        .fontSize(6)
        .fillColor('black')
        .text(`Desconto: ${emReais(cobr.fat.vDesc ?? '0')}`, xColuna + 2, yColuna + 20, {
          width: larguraColuna - 4,
          align: 'left'
        })
        .font('negrito')
        .fontSize(6)
        .fillColor(DEFAULT_NFE.corDoTitulo)
        .text(`Valor Líquido: ${emReais(cobr.fat.vLiq)}`, xColuna + 2, yColuna + 26, {
          width: larguraColuna - 4,
          align: 'left'
        });

      // Avança para próxima coluna após a fatura
      coluna++;
    }

    // CÉLULAS SEGUINTES: Duplicatas
    if (cobr.dup !== undefined) {
      cobr.dup.slice(0, duplicatasNoQuadro(cobr, larguraDoFormulario)).forEach((dup) => {
        // Calcular posição da célula com ajustes de margem
        const xColuna = margemEsquerda + ajusteX + xAtual + coluna * larguraColuna;
        const yColuna = margemTopo + ajusteY + yAtual;

        // Desenhar bordas da célula com estilo elegante
        doc
          .lineWidth(0.5) // Linha mais fina para elegância
          .roundedRect(xColuna, yColuna, larguraColuna, alturaLinha, 3) // Cantos arredondados
          .stroke()
          .lineWidth(1); // Restaurar espessura padrão para outros elementos

        // Adicionar conteúdo da duplicata na célula
        doc
          .font('negrito')
          .fontSize(6)
          .fillColor(DEFAULT_NFE.corDoTitulo)
          .text('Duplicata:', xColuna + 2, yColuna + 2, {
            width: larguraColuna - 4,
            align: 'left'
          })
          .font('normal')
          .fontSize(6)
          .fillColor('black')
          .text(dup.nDup ?? '', xColuna + 2, yColuna + 8, {
            width: larguraColuna - 4,
            align: 'left'
          })
          .font('negrito')
          .fontSize(6)
          .fillColor(DEFAULT_NFE.corDoTitulo)
          .text(emReais(dup.vDup), xColuna + 2, yColuna + 14, {
            width: larguraColuna - 4,
            align: 'left'
          })
          .font('normal')
          .fontSize(6)
          .fillColor('black')
          .text(vencimento(dup.dVenc), xColuna + 2, yColuna + 20, {
            width: larguraColuna - 4,
            align: 'left'
          });

        // Avançar para próxima coluna
        coluna++;

        // Se completou uma linha, vai para próxima
        if (coluna >= colunas) {
          coluna = 0;
          yAtual += alturaLinha;
        }
      });
    }

    // Ajustar posição Y final
    if (coluna > 0) {
      yAtual += alturaLinha; // Adicionar altura da última linha parcial
    }

    // Posicionar cursor após as células com margem consistente
    doc.text('', margemInternaCelulas, yAtual);
  }

  return doc.y;
}
