import type { GeneratePdf } from '../../../../types';
import { DEFAULT_NFE } from './default';

/** Marca d'água de documento sem protocolo de autorização em produção */
export function getSemProtocolo({
  doc,
  ajusteX,
  ajusteY,
  margemEsquerda,
  margemTopo,
  larguraDoFormulario
}: GeneratePdf.InputNotaCancelada): void {
  const x = margemEsquerda + ajusteX;
  const y = margemTopo + ajusteY + DEFAULT_NFE.ajusteYDaHomologacao;

  doc
    .font('normal')
    .fillColor(DEFAULT_NFE.corDoTitulo)
    .fillOpacity(DEFAULT_NFE.opacidadeDaHomologacao)
    .fontSize(50)
    .text('SEM VALOR FISCAL', x, y + 90, { width: larguraDoFormulario, align: 'center' })
    .fontSize(25)
    .text('SEM PROTOCOLO DE AUTORIZAÇÃO', x, y + 145, { width: larguraDoFormulario, align: 'center' });

  doc.fillOpacity(1);
}
