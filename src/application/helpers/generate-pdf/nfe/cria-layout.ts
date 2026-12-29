import { isDenegada } from '../../../../domain/use-cases/utils/status-protocolo';
import type { GeneratePdf } from '../../../../types';
import { DEFAULT_NFE } from './default';
import { getContinuacaoDadosAdicionais, getDadosAdicionais } from './get-dados-adicionais';
import { getDadosEmitente } from './get-dados-emitente';
import { getDestinatarioRemetente } from './get-destinatario-remetente';
import { duplicatasExcedentes, getFaturaDuplicata } from './get-fatura-duplicata';
import { getHomologacao } from './get-homologacao';
import { getImposto } from './get-imposto';
import { fimDosItensFolha1, getIss } from './get-iss';
import { getMenuItens } from './get-menu-itens';
import { getNotaCancelada } from './get-nota-cancelada';
import { getNotaDenegada } from './get-nota-denegada';
import { getSemProtocolo } from './get-sem-protocolo';
import { getRecibo } from './get-recibo';
import { getTransporte } from './get-transporte';

export async function criaLayout({
  pathLogo,
  nf,
  ajusteX,
  ajusteY,
  doc,
  margemEsquerda,
  margemTopo,
  larguraDoFormulario,
  margemDireita,
  folha,
  cancelada,
  textoRodape,
  continuacao
}: GeneratePdf.InputCriaLayout): Promise<GeneratePdf.LinhasAdicionais> {
  const { dest, emit, ide, infAdic, total, transp, cobr } = nf.NFe.infNFe;
  let y = 0;
  let pendentes: GeneratePdf.LinhasAdicionais = { complementares: [], fisco: [] };

  if (ide.tpAmb === '2') {
    getHomologacao({
      ajusteX,
      ajusteY,
      doc,
      margemEsquerda,
      margemTopo,
      larguraDoFormulario,
      protNFe: nf.protNFe,
      cancelada
    });
  } else {
    if (nf.protNFe === undefined) {
      getSemProtocolo({ ajusteX, ajusteY, doc, margemEsquerda, margemTopo, larguraDoFormulario });
    }
    if (cancelada) {
      getNotaCancelada({ ajusteX, ajusteY, doc, margemEsquerda, margemTopo, larguraDoFormulario });
    }
  }

  if (isDenegada(nf.protNFe?.infProt.cStat)) {
    getNotaDenegada({ ajusteX, ajusteY, doc, margemEsquerda, margemTopo, larguraDoFormulario });
  }

  if (folha === 0) {
    y = getRecibo({
      y,
      ajusteX,
      ajusteY,
      dest,
      doc,
      emit,
      larguraDoFormulario,
      margemDireita,
      margemEsquerda,
      margemTopo,
      total,
      ide
    });
  }

  await getDadosEmitente({
    ajusteX,
    ajusteY,
    doc,
    emit,
    larguraDoFormulario,
    margemDireita,
    margemEsquerda,
    margemTopo,
    protNFe: nf.protNFe,
    chaveAcesso: nf.chaveAcesso,
    y,
    pathLogo,
    ide,
    folha
  });

  y = getDestinatarioRemetente({
    ajusteX,
    ajusteY,
    dest,
    doc,
    larguraDoFormulario,
    margemDireita,
    margemEsquerda,
    margemTopo,
    y: doc.y,
    ide
  });

  if (folha === 0) {
    y = getFaturaDuplicata({
      ajusteX,
      ajusteY,
      doc,
      larguraDoFormulario,
      margemDireita,
      margemEsquerda,
      margemTopo,
      cobr,
      y
    });

    y = getImposto({
      ajusteX,
      ajusteY,
      doc,
      larguraDoFormulario,
      margemDireita,
      margemEsquerda,
      margemTopo,
      total,
      y
    });

    y = getTransporte({
      ajusteX,
      ajusteY,
      doc,
      larguraDoFormulario,
      margemDireita,
      margemEsquerda,
      margemTopo,
      transp,
      y
    });

    getIss({
      ajusteX,
      ajusteY,
      doc,
      emit,
      larguraDoFormulario,
      margemDireita,
      margemEsquerda,
      margemTopo,
      total
    });

    pendentes = getDadosAdicionais({
      ajusteX,
      ajusteY,
      doc,
      infAdic,
      larguraDoFormulario,
      margemDireita,
      margemEsquerda,
      margemTopo,
      finalEspacoDet: DEFAULT_NFE.finalTamanhoDet1,
      extra: {
        vTotTrib: total.ICMSTot.vTotTrib,
        emailDest: dest.email,
        duplicatas: duplicatasExcedentes(cobr, larguraDoFormulario)
      },
      textoRodape
    });
  }

  // Folha de continuação: os dados adicionais ocupam o lugar da tabela de itens
  if (continuacao) {
    return getContinuacaoDadosAdicionais({
      ajusteX,
      ajusteY,
      doc,
      larguraDoFormulario,
      margemEsquerda,
      margemTopo,
      y: y + 8, // mesmo afastamento do título da tabela de itens
      pendentes: continuacao
    });
  }

  getMenuItens({
    ajusteX,
    ajusteY,
    doc,
    margemEsquerda,
    margemTopo,
    y,
    margemDireita,
    finalEspacoDet: folha === 0 ? fimDosItensFolha1(total) : DEFAULT_NFE.finalTamanhoDetDemais,
    larguraDoFormulario
  });

  return pendentes;
}
