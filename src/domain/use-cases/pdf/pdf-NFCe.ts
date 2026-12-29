import { format, parseISO } from 'date-fns';
import PDFKit from 'pdfkit';
import QRCode from 'qrcode';
import { italico } from '../../../application/helpers/generate-pdf/nfe/italico';
import { loadFontsNFCe } from '../../../application/helpers/generate-pdf/nfe/load-fontes';
import { negrito } from '../../../application/helpers/generate-pdf/nfe/negrito';
import { normal } from '../../../application/helpers/generate-pdf/nfe/normal';
import type { NFeProc, OpcoesPDF } from '../../../types';
import { cleanInfoComplementar, formatCnpj, formatCpf, formatNumber, formatPostalCode } from '../utils';
import { isDenegada } from '../utils/status-protocolo';

/** Altura de uma linha de 7pt com folga, para os pares rótulo/valor */
const ALTURA_PAR = 10;
const TAMANHO_QR_CODE = 90;
const TAMANHO_LOGO = 60;

export async function pdfNFCe(nf: NFeProc, opcoes?: OpcoesPDF): Promise<PDFKit.PDFDocument> {
  const { NFe, protNFe, chaveAcesso } = nf;
  const infProt = protNFe?.infProt;
  const { ide, emit, det, total, pag, dest, infAdic } = NFe.infNFe;
  const larguraPagina = 201;
  const margemPadrao = 2.5;
  const denegada = isDenegada(infProt?.cStat);
  // Situações que viram marca d'água em todas as folhas
  const marcas = [opcoes?.cancelada && 'CANCELADA', denegada && 'DENEGADA', (!infProt || denegada) && 'SEM VALOR FISCAL'].filter(
    (marca): marca is string => Boolean(marca)
  );

  const doc = new PDFKit({
    size: [larguraPagina, 1000],
    // Permite voltar às folhas anteriores para aplicar as marcas d'água
    bufferPages: marcas.length > 0,
    margins: {
      top: margemPadrao,
      bottom: 0,
      left: margemPadrao,
      right: margemPadrao
    }
  });
  loadFontsNFCe(doc);

  if (opcoes?.pathLogo) {
    doc.image(opcoes.pathLogo, larguraPagina / 2 - TAMANHO_LOGO / 2, margemPadrao, {
      fit: [TAMANHO_LOGO, TAMANHO_LOGO],
      align: 'center',
      valign: 'center'
    });
    doc.y = margemPadrao + TAMANHO_LOGO + 3;
  }

  negrito({
    doc,
    value: emit.xNome,
    x: 0,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 10,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0
  });
  negrito({
    doc,
    value: formatCnpj(emit.CNPJ),
    x: 0,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 10,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0
  });
  normal({
    doc,
    value: `${emit.enderEmit.xLgr}, ${emit.enderEmit.nro}${emit.enderEmit.xCpl !== undefined ? ' ' + emit.enderEmit.xCpl : ''}. ${
      emit.enderEmit.xBairro
    }, ${emit.enderEmit.xMun}-${emit.enderEmit.UF}. ${formatPostalCode(emit.enderEmit.CEP ?? '')}`,
    x: 0,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 8,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0
  });
  doc.y += 5;
  negrito({
    doc,
    value: 'Documento Auxiliar da Nota Fiscal de Consumidor Eletronica',
    x: 0,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 8,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0
  });
  doc.y += 5;
  for (const aviso of [opcoes?.cancelada && 'CANCELADA', denegada && 'USO DENEGADO - SEM VALOR FISCAL']) {
    if (aviso) {
      negrito({
        doc,
        value: aviso,
        x: 0,
        y: doc.y,
        largura: larguraPagina,
        tamanho: aviso === 'CANCELADA' ? 16 : 10,
        ajusteX: 0,
        ajusteY: 0,
        margemEsquerda: 0,
        margemTopo: 0
      });
      doc.y += 5;
    }
  }
  if (!infProt) {
    negrito({
      doc,
      value: 'SEM VALOR FISCAL',
      x: 0,
      y: doc.y,
      largura: larguraPagina,
      tamanho: 16,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0
    });
    negrito({
      doc,
      value: 'SEM PROTOCOLO DE AUTORIZAÇÃO',
      x: 0,
      y: doc.y,
      largura: larguraPagina,
      tamanho: 8,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0
    });
    doc.y += 5;
  }
  let posicao = doc.y;
  negrito({
    doc,
    value: 'CODIGO',
    x: 0,
    y: posicao,
    largura: 26.5,
    tamanho: 8,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: margemPadrao,
    margemTopo: 0,
    alinhamento: 'left'
  });
  negrito({
    doc,
    value: 'DESCRICAO',
    x: 31,
    y: posicao,
    largura: 74.5,
    tamanho: 8,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  negrito({
    doc,
    value: 'UN',
    x: 105,
    y: posicao,
    largura: 15,
    tamanho: 8,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  negrito({
    doc,
    value: 'QTD',
    x: 120,
    y: posicao,
    largura: 20,
    tamanho: 8,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  negrito({
    doc,
    value: 'VL UN',
    x: 140,
    y: posicao,
    largura: 27,
    tamanho: 8,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  negrito({
    doc,
    value: 'VL TOTAL',
    x: 167,
    y: posicao,
    largura: larguraPagina - 167,
    tamanho: 8,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  det.forEach((element) => {
    // Sem <cProd> a coluna fica em branco, em vez de um código "000000000" que não existe na nota
    const codigo = element.prod.cProd ? element.prod.cProd.padStart(9, '0').substring(0, 9) : '';
    // A linha inteira precisa caber: se uma coluna quebrasse a folha sozinha, as demais abririam outras com o y antigo
    doc.font('normal').fontSize(6);
    const colunas: [string, number][] = [
      [codigo, 28],
      [element.prod.uCom, 15],
      [formatNumber(element.prod.qCom, 3), 20],
      [formatNumber(element.prod.vUnCom, 2), 27],
      [formatNumber(element.prod.vProd, 2), larguraPagina - 167]
    ];
    garantirEspaco(doc, Math.max(...colunas.map(([valor, largura]) => doc.heightOfString(valor, { width: largura }))));
    posicao = doc.y;
    // Medida antes de escrever: coluna vazia não move o cursor, e a linha seguinte sairia por cima desta
    const alturaDaLinha = Math.max(
      ...colunas.map(([valor, largura]) => doc.heightOfString(valor || '0', { width: largura, lineGap: -1.5 }))
    );
    normal({
      doc,
      value: codigo,
      x: 0 + margemPadrao,
      y: posicao,
      largura: 28,
      tamanho: 6,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'left'
    });
    normal({
      doc,
      value: ajusteTamanhoTexto(doc, ide.tpAmb === '1' ? (element.prod.xProd ?? '').substring(0, 26) : 'NOTA FISCAL EMITIDA EM AMB', 73.5),
      x: 31,
      y: posicao,
      largura: 73.5,
      tamanho: 6,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'left'
    });
    normal({
      doc,
      value: element.prod.uCom,
      x: 105,
      y: posicao,
      largura: 15,
      tamanho: 6,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'center'
    });
    normal({
      doc,
      value: formatNumber(element.prod.qCom, 3),
      x: 120,
      y: posicao,
      largura: 20,
      tamanho: 6,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'center'
    });
    normal({
      doc,
      value: formatNumber(element.prod.vUnCom, 2),
      x: 140,
      y: posicao,
      largura: 27,
      tamanho: 6,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'center'
    });
    normal({
      doc,
      value: formatNumber(element.prod.vProd, 2),
      x: 167,
      y: posicao,
      largura: larguraPagina - 167,
      tamanho: 6,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'center'
    });
    doc.y = posicao + alturaDaLinha;
  });
  doc.y += 2;
  escreverPar(doc, 'Quantidade Total de Itens', String(det.length), larguraPagina, margemPadrao);
  escreverPar(doc, 'Valor Total', formatNumber(total.ICMSTot.vProd, 2), larguraPagina, margemPadrao);
  escreverPar(doc, 'Desconto', formatNumber(total.ICMSTot.vDesc, 2), larguraPagina, margemPadrao);
  escreverPar(doc, 'Adicional/Frete/Seguro', formatNumber(total.ICMSTot.vFrete, 2), larguraPagina, margemPadrao);
  escreverPar(doc, 'Valor a Pagar', formatNumber(total.ICMSTot.vNF, 2), larguraPagina, margemPadrao);
  doc.y += 5;
  escreverPar(doc, 'FORMA DE PAGAMENTO', 'VALOR PAGO', larguraPagina, margemPadrao);
  pag.detPag.forEach((element) => {
    escreverPar(doc, getPagName(element.tPag), formatNumber(element.vPag, 2), larguraPagina, margemPadrao);
  });
  escreverPar(doc, 'TROCO', formatNumber(pag.vTroco ?? 0, 2), larguraPagina, margemPadrao);
  doc.y += 7;
  negrito({
    doc,
    value: 'Consulte pela chave de acesso em',
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao * 2,
    tamanho: 8,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  normal({
    doc,
    value: NFe.infNFeSupl?.urlChave ?? '',
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  doc.y += 7;
  normal({
    doc,
    value: chaveAcesso.replace(/(.{4})(?=.)/g, '$1 '),
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  doc.y += 7;
  normal({
    doc,
    value: dest?.xNome !== undefined ? dest.xNome : 'CONSUMIDOR NAO IDENTIFICADO',
    x: margemPadrao,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'justify'
  });
  if (dest?.CNPJ !== undefined) {
    normal({
      doc,
      value: 'CNPJ: ' + formatCnpj(dest.CNPJ),
      x: doc.x,
      y: doc.y,
      largura: 112,
      tamanho: 7,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'left'
    });
  } else if (dest?.CPF !== undefined) {
    normal({
      doc,
      value: 'CPF: ' + formatCpf(dest.CPF),
      x: doc.x,
      y: doc.y,
      largura: 112,
      tamanho: 7,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'left'
    });
  }
  doc.y += 7;
  normal({
    doc,
    value: `NFC-e Série ${ide.serie} Nº ${ide.nNF} Data Emissão: ${format(parseISO(ide.dhEmi), 'dd/MM/yyyy HH:mm:ss')}`,
    x: doc.x,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  // Sem QR Code (infNFeSupl ausente) não há o que anunciar
  if (NFe.infNFeSupl?.qrCode) {
    normal({
      doc,
      value: 'Consulta via Leitor QR Code',
      x: margemPadrao,
      y: doc.y,
      largura: larguraPagina - margemPadrao,
      tamanho: 7,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'center'
    });
  }
  normal({
    doc,
    value: infProt
      ? `Protocolo de ${denegada ? 'Denegação' : 'Autorização'}: ${infProt.nProt}`
      : 'Sem protocolo de autorização - SEM VALOR FISCAL',
    x: doc.x,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  normal({
    doc,
    value: infProt?.dhRecbto
      ? `Data ${denegada ? 'Denegação' : 'Autorização'}: ${format(parseISO(infProt.dhRecbto), 'dd/MM/yyyy HH:mm:ss')}`
      : '',
    x: doc.x,
    y: doc.y,
    largura: 112,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  doc.y += 7;
  normal({
    doc,
    value: 'Informacoes de interesse do contribuinte:',
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  normal({
    doc,
    value: cleanInfoComplementar(infAdic?.infCpl ?? ''),
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'center'
  });
  // O QR Code vem em infNFeSupl, que pode faltar em XML ainda não transmitido
  let qrCode: { pagina: number; y: number } | undefined;
  if (NFe.infNFeSupl?.qrCode) {
    const qrImage = await QRCode.toDataURL(NFe.infNFeSupl.qrCode);
    // Imagem com posição explícita não quebra a folha sozinha e sairia cortada
    garantirEspaco(doc, TAMANHO_QR_CODE);
    // Só há folhas em memória (bufferPages) quando há marcas
    const { start, count } = doc.bufferedPageRange();
    qrCode = { pagina: start + count - 1, y: doc.y };
    doc.image(qrImage, larguraPagina / 2 - TAMANHO_QR_CODE / 2, doc.y, { fit: [TAMANHO_QR_CODE, TAMANHO_QR_CODE], align: 'center' });
    doc.y += TAMANHO_QR_CODE;
  }
  if (opcoes?.textoRodape) {
    doc.y += 5;
    doc.font('italico').fontSize(6);
    garantirEspaco(doc, doc.heightOfString(opcoes.textoRodape, { width: larguraPagina - margemPadrao * 2 }));
    italico({
      doc,
      value: opcoes.textoRodape,
      x: margemPadrao,
      y: doc.y,
      largura: larguraPagina - margemPadrao * 2,
      tamanho: 6,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'center'
    });
  }
  if (marcas.length > 0) {
    aplicarMarcas(doc, larguraPagina, marcas, qrCode);
  }
  doc.end();
  return doc;
}

function garantirEspaco(doc: PDFKit.PDFDocument, altura: number): void {
  if (doc.y + altura > doc.page.maxY()) {
    doc.addPage();
  }
}

/** Rótulo à esquerda e valor à direita; o cursor avança mesmo que o valor venha vazio */
function escreverPar(doc: PDFKit.PDFDocument, rotulo: string, valor: string, larguraPagina: number, margem: number): void {
  garantirEspaco(doc, ALTURA_PAR);
  const comum = { doc, tamanho: 7, ajusteX: 0, ajusteY: 0, margemEsquerda: 0, margemTopo: 0 };
  normal({ ...comum, value: rotulo, x: margem, y: doc.y, largura: larguraPagina, alinhamento: 'left' });
  const yValor = doc.y - 7;
  normal({ ...comum, value: valor, x: 0, y: yValor, largura: larguraPagina - margem, alinhamento: 'right' });
  doc.y = Math.max(doc.y, yValor + doc.heightOfString('0', { lineGap: -1.5 }));
}

/** Marca d'água em todas as folhas, inclusive as abertas pela quebra automática do texto */
function aplicarMarcas(doc: PDFKit.PDFDocument, larguraPagina: number, marcas: string[], qrCode?: { pagina: number; y: number }): void {
  const alturaDasMarcas = marcas.length * 24;
  const { start, count } = doc.bufferedPageRange();
  for (let pagina = start; pagina < start + count; pagina++) {
    doc.switchToPage(pagina);
    doc.save().font('negrito').fontSize(18).fillColor('gray').fillOpacity(0.35);
    for (let y of [200, 500, 800]) {
      // Marca sobre o QR Code impediria a leitura: sobe para antes dele ou, se não houver espaço, desce
      if (qrCode?.pagina === pagina && y < qrCode.y + TAMANHO_QR_CODE && y + alturaDasMarcas > qrCode.y) {
        y = qrCode.y >= alturaDasMarcas ? qrCode.y - alturaDasMarcas : qrCode.y + TAMANHO_QR_CODE;
      }
      marcas.forEach((marca, i) => {
        doc.text(marca, 0, y + i * 24, { width: larguraPagina, align: 'center', lineBreak: false });
      });
    }
    doc.restore();
  }
}

function ajusteTamanhoTexto(doc: PDFKit.PDFDocument, value: string, tamanho: number) {
  while (doc.widthOfString(value) > tamanho) {
    value = value.substring(0, value.length - 1);
  }
  return value;
}

function getPagName(value: string) {
  if (value === '01') {
    return 'Dinheiro';
  }
  if (value === '02') {
    return 'Cheque';
  }
  if (value === '03') {
    return 'Cartão de Crédito';
  }
  if (value === '04') {
    return 'Cartão de Débito';
  }
  if (value === '05') {
    return 'Crédito Loja';
  }
  if (value === '10') {
    return 'Vale Alimentação';
  }
  if (value === '11') {
    return 'Vale Refeição';
  }
  if (value === '12') {
    return 'Vale Presente';
  }
  if (value === '13') {
    return 'Vale Combustível';
  }
  if (value === '14') {
    return 'Duplicata Mercantil';
  }
  if (value === '15') {
    return 'Boleto Bancário';
  }
  if (value === '16') {
    return 'Depósito Bancário';
  }
  if (value === '17') {
    return 'Pagamento Instantâneo (PIX)';
  }
  if (value === '18') {
    return 'Transferência bancária, Carteira Digital';
  }
  if (value === '19') {
    return 'Programa de fidelidade, CashBack, Crédito Virtual';
  }
  if (value === '90') {
    return 'Sem pagamento';
  }
  return 'Outros';
}
