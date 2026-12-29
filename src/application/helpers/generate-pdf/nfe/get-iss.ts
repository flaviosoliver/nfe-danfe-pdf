import { formatNumber } from '../../../../domain/use-cases/utils';
import type { GeneratePdf, TNFeInfNFeTotal } from '../../../../types';
import { campo } from './campo';
import { DEFAULT_NFE } from './default';
import { linhaHorizontal } from './linha-horizontal';
import { linhaVertical } from './linha-vertical';
import { secao } from './secao';
import { titulo } from './titulo';

function temIssqn(total: TNFeInfNFeTotal): boolean {
  return total.ISSQNtot?.vServ !== undefined || total.ISSQNtot?.vBC !== undefined || total.ISSQNtot?.vISS !== undefined;
}

/** Posição em que a tabela de itens da folha 1 termina */
export function fimDosItensFolha1(total: TNFeInfNFeTotal): number {
  return DEFAULT_NFE.finalTamanhoDet1 - (temIssqn(total) ? DEFAULT_NFE.alturaDoQuadroISSQN : 0);
}

export function getIss({
  doc,
  ajusteX,
  ajusteY,
  margemDireita,
  margemEsquerda,
  margemTopo,
  larguraDoFormulario,
  emit,
  total
}: GeneratePdf.InputISS): void {
  if (temIssqn(total)) {
    linhaHorizontal({ x1: 0, x2: 0, y: 731.2, doc, ajusteX, ajusteY, margemDireita, margemEsquerda, margemTopo });
    linhaHorizontal({ x1: 0, x2: 0, y: 751.2, doc, ajusteX, ajusteY, margemDireita, margemEsquerda, margemTopo });
    linhaVertical({ y1: 731.2, y2: 751.2, x: 0, doc, ajusteX, ajusteY, margemEsquerda, margemTopo });
    linhaVertical({ y1: 731.2, y2: 751.2, x: 136.1, doc, ajusteX, ajusteY, margemEsquerda, margemTopo });
    linhaVertical({ y1: 731.2, y2: 751.2, x: 136.1 * 2 - 0.1, doc, ajusteX, ajusteY, margemEsquerda, margemTopo });
    linhaVertical({ y1: 731.2, y2: 751.2, x: 136.1 * 3 - 0.1, doc, ajusteX, ajusteY, margemEsquerda, margemTopo });
    linhaVertical({ y1: 731.2, y2: 751.2, x: larguraDoFormulario, doc, ajusteX, ajusteY, margemEsquerda, margemTopo });

    secao({ doc, value: 'CÁLCULO DO ISSQN', x: 1.5, y: 723.5, largura: 0, ajusteX, ajusteY, margemEsquerda, margemTopo });

    titulo({ value: 'INSCRIÇÃO MUNICIPAL', x: 1.5, y: 732, largura: 132.5, ajusteX, ajusteY, doc, margemEsquerda, margemTopo });
    campo({
      value: emit?.IM ?? '',
      x: 1.5,
      y: 740,
      largura: 132.5,
      alinhamento: 'left',
      ajusteX,
      ajusteY,
      doc,
      margemEsquerda,
      margemTopo
    });

    titulo({ value: 'VALOR TOTAL DOS SERVIÇOS', x: 137.5, y: 732, largura: 132.5, ajusteX, ajusteY, doc, margemEsquerda, margemTopo });
    campo({
      value: formatNumber(total.ISSQNtot?.vServ, 2),
      x: 137.5,
      y: 740,
      largura: 132.5,
      alinhamento: 'right',
      ajusteX,
      ajusteY,
      doc,
      margemEsquerda,
      margemTopo
    });

    titulo({ value: 'BASE DE CÁLCULO DO ISSQN', x: 273.5, y: 732, largura: 132.5, ajusteX, ajusteY, doc, margemEsquerda, margemTopo });
    campo({
      value: formatNumber(total.ISSQNtot?.vBC, 2),
      x: 273.5,
      y: 740,
      largura: 132.5,
      alinhamento: 'right',
      ajusteX,
      ajusteY,
      doc,
      margemEsquerda,
      margemTopo
    });

    titulo({ value: 'VALOR TOTAL DO ISSQN', x: 409.5, y: 732, largura: 175.5, ajusteX, ajusteY, doc, margemEsquerda, margemTopo });
    campo({
      value: formatNumber(total.ISSQNtot?.vISS, 2),
      x: 409.5,
      y: 740,
      largura: 175.5,
      alinhamento: 'right',
      ajusteX,
      ajusteY,
      doc,
      margemEsquerda,
      margemTopo
    });
  }
}
