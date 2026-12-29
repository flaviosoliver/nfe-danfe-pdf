import { format, parseISO } from 'date-fns';
import PDFKit from 'pdfkit';
import QRCode from 'qrcode';
import { loadFontsNFCe } from '../../../application/helpers/generate-pdf/nfe/load-fontes';
import { negrito } from '../../../application/helpers/generate-pdf/nfe/negrito';
import { normal } from '../../../application/helpers/generate-pdf/nfe/normal';
import type { NFeProc } from '../../../types';
import { formatCnpj, formatCpf, formatNumber, formatPostalCode } from '../utils';

/** Altura de uma linha de 7pt com folga, para os pares rótulo/valor */
const ALTURA_PAR = 10;
const TAMANHO_QR_CODE = 90;

export async function pdfNFCe(nf: NFeProc, pathLogo?: string): Promise<PDFKit.PDFDocument> {
  const { NFe, protNFe, chaveAcesso } = nf;
  const infProt = protNFe?.infProt;
  const { ide, emit, det, total, pag, dest, infAdic } = NFe.infNFe;
  const larguraPagina = 201;
  const margemPadrao = 2.5;

  const doc = new PDFKit({
    size: [larguraPagina, 1000],
    // Permite voltar às folhas anteriores para marcar o documento sem protocolo
    bufferPages: !infProt,
    margins: {
      top: margemPadrao,
      bottom: 0,
      left: margemPadrao,
      right: margemPadrao
    }
  });
  loadFontsNFCe(doc);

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
    // A linha inteira precisa caber: se uma coluna quebrasse a folha sozinha, as demais abririam outras com o y antigo
    doc.font('normal').fontSize(6);
    const colunas: [string, number][] = [
      [element.prod.cProd.padStart(9, '0').substring(0, 9), 28],
      [element.prod.uCom, 15],
      [formatNumber(element.prod.qCom, 3), 20],
      [formatNumber(element.prod.vUnCom, 2), 27],
      [formatNumber(element.prod.vProd, 2), larguraPagina - 167]
    ];
    garantirEspaco(doc, Math.max(...colunas.map(([valor, largura]) => doc.heightOfString(valor, { width: largura }))));
    posicao = doc.y;
    normal({
      doc,
      value: element.prod.cProd.padStart(9, '0').substring(0, 9),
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
      value: ajusteTamanhoTexto(doc, ide.tpAmb === '1' ? element.prod.xProd.substring(0, 26) : 'NOTA FISCAL EMITIDA EM AMB', 73.5),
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
  });
  doc.y += 2;
  garantirEspaco(doc, ALTURA_PAR);
  normal({
    doc,
    value: 'Quantidade Total de Itens',
    x: margemPadrao,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  doc.y -= 7;
  normal({
    doc,
    value: String(det.length),
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'right'
  });
  garantirEspaco(doc, ALTURA_PAR);
  normal({
    doc,
    value: 'Valor Total',
    x: margemPadrao,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  doc.y -= 7;
  normal({
    doc,
    value: formatNumber(total.ICMSTot.vProd, 2),
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'right'
  });
  garantirEspaco(doc, ALTURA_PAR);
  normal({
    doc,
    value: 'Desconto',
    x: margemPadrao,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  doc.y -= 7;
  normal({
    doc,
    value: formatNumber(total.ICMSTot.vDesc, 2),
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'right'
  });
  garantirEspaco(doc, ALTURA_PAR);
  normal({
    doc,
    value: 'Adicional/Frete/Seguro',
    x: margemPadrao,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  doc.y -= 7;
  normal({
    doc,
    value: formatNumber(total.ICMSTot.vFrete, 2),
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'right'
  });
  garantirEspaco(doc, ALTURA_PAR);
  normal({
    doc,
    value: 'Valor a Pagar',
    x: margemPadrao,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  doc.y -= 7;
  normal({
    doc,
    value: formatNumber(total.ICMSTot.vNF, 2),
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'right'
  });
  doc.y += 5;
  garantirEspaco(doc, ALTURA_PAR);
  normal({
    doc,
    value: 'FORMA DE PAGAMENTO',
    x: margemPadrao,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  doc.y -= 7;
  normal({
    doc,
    value: 'VALOR PAGO',
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'right'
  });
  pag.detPag.forEach((element) => {
    garantirEspaco(doc, ALTURA_PAR);
    normal({
      doc,
      value: getPagName(element.tPag),
      x: margemPadrao,
      y: doc.y,
      largura: larguraPagina,
      tamanho: 7,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'left'
    });
    doc.y -= 7;
    normal({
      doc,
      value: formatNumber(element.vPag, 2),
      x: 0,
      y: doc.y,
      largura: larguraPagina - margemPadrao,
      tamanho: 7,
      ajusteX: 0,
      ajusteY: 0,
      margemEsquerda: 0,
      margemTopo: 0,
      alinhamento: 'right'
    });
  });
  garantirEspaco(doc, ALTURA_PAR);
  normal({
    doc,
    value: 'TROCO',
    x: margemPadrao,
    y: doc.y,
    largura: larguraPagina,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'left'
  });
  doc.y -= 7;
  normal({
    doc,
    value: formatNumber(pag.vTroco ?? 0, 2),
    x: 0,
    y: doc.y,
    largura: larguraPagina - margemPadrao,
    tamanho: 7,
    ajusteX: 0,
    ajusteY: 0,
    margemEsquerda: 0,
    margemTopo: 0,
    alinhamento: 'right'
  });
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
    value: infProt ? `Protocolo de Autorização: ${infProt.nProt}` : 'Sem protocolo de autorização - SEM VALOR FISCAL',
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
    value: infProt?.dhRecbto ? `Data Autorização: ${format(parseISO(infProt.dhRecbto), 'dd/MM/yyyy HH:mm:ss')}` : '',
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
    value: infAdic?.infCpl ?? '',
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
  if (NFe.infNFeSupl?.qrCode) {
    const qrImage = await QRCode.toDataURL(NFe.infNFeSupl.qrCode);
    // Imagem com posição explícita não quebra a folha sozinha e sairia cortada
    garantirEspaco(doc, TAMANHO_QR_CODE);
    doc.image(qrImage, larguraPagina / 2 - TAMANHO_QR_CODE / 2, doc.y, { fit: [TAMANHO_QR_CODE, TAMANHO_QR_CODE], align: 'center' });
  }
  if (!infProt) {
    marcarSemValorFiscal(doc, larguraPagina);
  }
  doc.end();
  return doc;
}

function garantirEspaco(doc: PDFKit.PDFDocument, altura: number): void {
  if (doc.y + altura > doc.page.maxY()) {
    doc.addPage();
  }
}

/** Marca d'água em todas as folhas, inclusive as abertas pela quebra automática do texto */
function marcarSemValorFiscal(doc: PDFKit.PDFDocument, larguraPagina: number): void {
  const { start, count } = doc.bufferedPageRange();
  for (let pagina = start; pagina < start + count; pagina++) {
    doc.switchToPage(pagina);
    doc.save().font('negrito').fontSize(18).fillColor('gray').fillOpacity(0.35);
    for (const y of [200, 500, 800]) {
      doc.text('SEM VALOR FISCAL', 0, y, { width: larguraPagina, align: 'center', lineBreak: false });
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
