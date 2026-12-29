import OrDate from 'ordate';
import { formatNumber } from '../../../../domain/use-cases/utils';
import type { GeneratePdf, TNFeInfNFeDetProdRastro } from '../../../../types';
import { criaLayout } from './cria-layout';
import { DEFAULT_NFE } from './default';
import { fimDosItensFolha1 } from './get-iss';
import { linhaHorizontalTracejada } from './linha-horizontal-tracejada';
import { normal } from './normal';
import { optionsDocNFe } from './options-doc';

/**
 * Divide em linhas as palavras muito maiores que a coluna (sem espaços). O PDFKit também as quebra,
 * mas mede o que sobra a cada linha, e o tempo cresce com o quadrado do tamanho.
 */
function quebrarPalavrasGigantes(texto: string, larguraDaColuna: number, medir: (trecho: string) => number): string {
  return texto.replace(/\S{120,}/g, (palavra) => {
    const linhas: string[] = [];
    let inicio = 0;
    let tamanho = 40;

    while (inicio < palavra.length) {
      // Parte do tamanho da linha anterior, que costuma estar a poucos caracteres do certo
      while (tamanho > 1 && medir(palavra.slice(inicio, inicio + tamanho)) > larguraDaColuna) tamanho--;
      while (inicio + tamanho < palavra.length && medir(palavra.slice(inicio, inicio + tamanho + 1)) <= larguraDaColuna) tamanho++;
      linhas.push(palavra.slice(inicio, inicio + tamanho));
      inicio += tamanho;
    }

    return linhas.join('\n');
  });
}

/** Maior começo do texto, cortado entre palavras, que cabe na altura */
function prefixoQueCabe(texto: string, altura: number, medir: (trecho: string) => number): string {
  // Palavras muito longas (códigos sem espaço) também precisam poder ser cortadas
  const pedacos = texto.match(/\s+|\S{1,40}/g) ?? [];
  const cabe = (n: number) => medir(pedacos.slice(0, n).join('').trimEnd()) <= altura;

  // Dobra o trecho até não caber: medir de uma vez um texto muito maior que a folha custa tempo e memória demais
  let menor = 0;
  let teste = Math.min(16, pedacos.length);
  while (teste > menor && cabe(teste)) {
    menor = teste;
    teste = Math.min(teste * 2, pedacos.length);
  }
  let maior = teste > menor ? teste - 1 : menor;

  while (menor < maior) {
    const meio = Math.ceil((menor + maior) / 2);
    if (cabe(meio)) {
      menor = meio;
    } else {
      maior = meio - 1;
    }
  }

  return pedacos.slice(0, menor).join('');
}

export async function gerarItens({
  nf,
  ajusteX,
  ajusteY,
  doc,
  margemEsquerda,
  margemTopo,
  margemDireita,
  larguraDoFormulario,
  pathLogo,
  cancelada,
  textoRodape
}: GeneratePdf.InputCriaMargem): Promise<void> {
  let folha = 0;
  let pendentes = await criaLayout({
    ajusteX,
    ajusteY,
    nf,
    doc,
    larguraDoFormulario,
    margemDireita,
    margemEsquerda,
    margemTopo,
    pathLogo,
    folha,
    cancelada,
    textoRodape
  });

  let maiorY = doc.y;
  let folhaTemItem = false;
  const fimDaFolha1 = fimDosItensFolha1(nf.NFe.infNFe.total);

  async function novaFolha(): Promise<void> {
    doc.addPage(optionsDocNFe);
    doc.y = 0;
    folha++;
    await criaLayout({
      ajusteX,
      ajusteY,
      nf,
      doc,
      larguraDoFormulario,
      margemDireita,
      margemEsquerda,
      margemTopo,
      pathLogo,
      folha,
      cancelada,
      textoRodape
    });
    maiorY = doc.y;
    folhaTemItem = false;
  }

  /** Altura que o texto ocupará numa coluna da tabela, com a mesma formatação de `normal` */
  function alturaNaColuna(texto: string, largura: number): number {
    return doc
      .font('normal')
      .fontSize(DEFAULT_NFE.tamanhoDaFonteDosItens)
      .heightOfString(texto, { width: largura, align: 'justify', lineGap: -1.5 });
  }

  const fimDaTabela = () => (folha === 0 ? fimDaFolha1 : DEFAULT_NFE.finalTamanhoDetDemais);

  function separar(): void {
    // Item que termina rente à base: a borda da tabela já separa, e o traço sairia para fora dela
    if (maiorY - 1 >= fimDaTabela()) return;
    linhaHorizontalTracejada({ x1: 0, x2: 0, y: maiorY - 1, doc, ajusteX, ajusteY, margemDireita, margemEsquerda, margemTopo });
  }

  for (let i = 0; i < nf.NFe.infNFe.det.length; i++) {
    const item = nf.NFe.infNFe.det[i];
    const rastroInfo = item.prod.rastro || item.rastro;
    const formatRastro = (rast: TNFeInfNFeDetProdRastro) =>
      `Lote:${rast.nLote} ${rast.dVal ? `Val:${OrDate.toUTC(rast.dVal).toLocaleDateString()}` : ''} ${
        rast.qLote ? `Qnt:${rast.qLote}` : ''
      }`.trim();
    const rastroOutput = Array.isArray(rastroInfo)
      ? rastroInfo.length > 0
        ? `\n${rastroInfo.map(formatRastro).join('\n')}`
        : ''
      : rastroInfo?.nLote
        ? `\n${formatRastro(rastroInfo)}`
        : '';

    function renderizarLinha(pdf: any, descricao: string, comColunas: boolean): number {
      const y = maiorY + 2;
      if (!comColunas) {
        escreverDescricao(y);
        return pdf.y + 2;
      }

      function escreverDescricao(yDaLinha: number): void {
        normal({
          doc,
          value: descricao,
          x: 55.5,
          y: yDaLinha,
          largura: 178,
          alinhamento: 'justify',
          tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
          ajusteX,
          ajusteY,
          margemEsquerda,
          margemTopo
        });
      }

      normal({
        doc,
        value: item.prod.cProd,
        x: 1.5,
        y,
        largura: 51,
        alinhamento: 'center',
        tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
        ajusteX,
        ajusteY,
        margemEsquerda,
        margemTopo
      });
      escreverDescricao(y);
      maiorY = Math.max(maiorY, pdf.y);
      normal({
        doc,
        value: item.prod.NCM,
        x: 235.5,
        y,
        largura: 32.5,
        alinhamento: 'center',
        tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
        ajusteX,
        ajusteY,
        margemEsquerda,
        margemTopo
      });
      maiorY = Math.max(maiorY, pdf.y);
      normal({
        doc,
        value: item.prod.CFOP,
        x: 293.5,
        y,
        largura: 21,
        alinhamento: 'center',
        tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
        ajusteX,
        ajusteY,
        margemEsquerda,
        margemTopo
      });
      maiorY = Math.max(maiorY, pdf.y);
      normal({
        doc,
        value: item.prod.uCom,
        x: 315.5,
        y,
        largura: 16.5,
        alinhamento: 'center',
        tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
        ajusteX,
        ajusteY,
        margemEsquerda,
        margemTopo
      });
      maiorY = Math.max(maiorY, pdf.y);
      normal({
        doc,
        value: formatNumber(item.prod.qCom, 4),
        x: 335,
        y,
        largura: 37,
        alinhamento: 'center',
        tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
        ajusteX,
        ajusteY,
        margemEsquerda,
        margemTopo
      });
      maiorY = Math.max(maiorY, pdf.y);
      normal({
        doc,
        value: formatNumber(item.prod.vUnCom, 2),
        x: 375,
        y,
        largura: 32.5,
        alinhamento: 'center',
        tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
        ajusteX,
        ajusteY,
        margemEsquerda,
        margemTopo
      });
      maiorY = Math.max(maiorY, pdf.y);
      normal({
        doc,
        value: formatNumber(item.prod.vProd, 2),
        x: 409.5,
        y,
        largura: 31,
        alinhamento: 'center',
        tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
        ajusteX,
        ajusteY,
        margemEsquerda,
        margemTopo
      });
      maiorY = Math.max(maiorY, pdf.y);

      const imposto: any = item.imposto ?? {};
      const keys = Object.keys(imposto);
      for (let i = 0; i < keys.length; i++) {
        if (keys[i].includes('ICMS') && !keys[i].includes('UFDest')) {
          const newKeys = Object.keys(imposto[keys[i]!]);
          // Grupo de ICMS vazio ou incompleto: as colunas do imposto ficam em branco
          const icms = imposto[keys[i]!][newKeys[0]!] ?? {};
          normal({
            doc,
            value: icms.CST ? `${icms.orig}/${icms.CST}` : '',
            x: 270,
            y,
            largura: 21,
            alinhamento: 'center',
            tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
            ajusteX,
            ajusteY,
            margemEsquerda,
            margemTopo
          });
          normal({
            doc,
            value: icms.CSOSN ? `${icms.orig}/${icms.CSOSN}` : '',
            x: 270,
            y,
            largura: 21,
            alinhamento: 'center',
            tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
            ajusteX,
            ajusteY,
            margemEsquerda,
            margemTopo
          });
          maiorY = Math.max(maiorY, pdf.y);
          normal({
            doc,
            value: formatNumber(icms.vBC ?? 0, 2),
            x: 443,
            y,
            largura: 32.5,
            alinhamento: 'center',
            tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
            ajusteX,
            ajusteY,
            margemEsquerda,
            margemTopo
          });
          maiorY = Math.max(maiorY, pdf.y);
          normal({
            doc,
            value: formatNumber(icms.vICMS ?? 0, 2),
            x: 476,
            y,
            largura: 32,
            alinhamento: 'center',
            tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
            ajusteX,
            ajusteY,
            margemEsquerda,
            margemTopo
          });
          maiorY = Math.max(maiorY, pdf.y);
          normal({
            doc,
            value: formatNumber(icms.pICMS ?? 0, 2),
            x: 532,
            y: y + 0.65,
            largura: 28,
            alinhamento: 'center',
            tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
            ajusteX,
            ajusteY,
            margemEsquerda,
            margemTopo
          });
          maiorY = Math.max(maiorY, pdf.y);
        }
      }

      normal({
        doc,
        value: formatNumber(imposto.IPI?.IPITrib?.vIPI ?? 0, 2),
        x: 507.5,
        y,
        largura: 26,
        alinhamento: 'center',
        tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
        ajusteX,
        ajusteY,
        margemEsquerda,
        margemTopo
      });
      maiorY = Math.max(maiorY, pdf.y);
      normal({
        doc,
        value: formatNumber(imposto.IPI?.IPITrib?.pIPI ?? 0, 2),
        x: 557.75,
        y,
        largura: 29,
        alinhamento: 'center',
        tamanho: DEFAULT_NFE.tamanhoDaFonteDosItens,
        ajusteX,
        ajusteY,
        margemEsquerda,
        margemTopo
      });
      maiorY = Math.max(maiorY, pdf.y);
      return Number(maiorY) + 2;
    }

    const descricaoCompleta = `${item.prod.xProd ?? ''}${item.infAdProd ? `\n${item.infAdProd}` : ''}${rastroOutput}`;
    doc.font('normal').fontSize(DEFAULT_NFE.tamanhoDaFonteDosItens);
    let resto = quebrarPalavrasGigantes(descricaoCompleta, 172, (trecho) => doc.widthOfString(trecho));
    const alturaDoCodigo = alturaNaColuna(item.prod.cProd, 51);
    const inicioQueCabe = (altura: number) => prefixoQueCabe(resto, altura, (texto) => alturaNaColuna(texto, 178));
    const cabeInteiro = (altura: number) => alturaDoCodigo <= altura && inicioQueCabe(altura).length === resto.length;

    if (folhaTemItem) {
      const limite = folha === 0 ? fimDaFolha1 - 26 : 800;
      if (doc.y > limite || !cabeInteiro(fimDaTabela() - (maiorY + 2))) {
        await novaFolha();
      } else {
        separar();
      }
    }

    let comColunas = true;
    // Ao menos uma passada: item sem descrição também entra na tabela
    while (comColunas || resto) {
      const disponivel = fimDaTabela() - (maiorY + 2);
      let parte = resto;

      const codigoNaoCabe = comColunas && alturaDoCodigo > disponivel;
      const inicio = codigoNaoCabe ? '' : inicioQueCabe(disponivel);

      if (codigoNaoCabe || inicio.length < resto.length) {
        // O item é mais alto que o espaço de uma folha inteira: entra o que couber e o resto segue na próxima
        const cabe = inicio;
        if (!cabe && (folha === 0 || folhaTemItem)) {
          await novaFolha();
          continue;
        }
        // Numa folha de continuação vazia sempre há espaço; o "|| resto" só impede laço infinito
        parte = cabe || resto;
      }

      maiorY = renderizarLinha(doc, parte.trimEnd(), comColunas);
      folhaTemItem = true;
      comColunas = false;
      resto = resto.slice(parte.length).trimStart();
      if (resto) await novaFolha();
    }
  }

  if (folhaTemItem && DEFAULT_NFE.separadorDeItens) {
    separar();
  }

  // Folhas de continuação dos dados adicionais, sempre depois do último item
  while (pendentes.complementares.length > 0 || pendentes.fisco.length > 0) {
    doc.addPage(optionsDocNFe);
    doc.y = 0;
    folha++;
    pendentes = await criaLayout({
      ajusteX,
      ajusteY,
      nf,
      doc,
      larguraDoFormulario,
      margemDireita,
      margemEsquerda,
      margemTopo,
      pathLogo,
      folha,
      cancelada,
      textoRodape,
      continuacao: pendentes
    });
  }
}
