/** XML sintético com dados fictícios, só para os testes */
export const CHAVE = '35240111222333000181550010000000011000000017';
export const PROTOCOLO = '135240000000001';

export type OpcoesXml = {
  modelo?: '55' | '65';
  tpAmb?: '1' | '2';
  itens?: number;
  infAdic?: string;
  semProtocolo?: boolean;
  semProc?: boolean;
  /** Inclui <infNFeSupl>, de onde a NFC-e tira o QR Code */
  qrCode?: boolean;
  /** Bloco de pagamento; por padrão o do leiaute 4.00 */
  pag?: string;
  /** cStat do protocolo; 100 (autorizada) por padrão */
  cStat?: string;
  /** Inclui <ISSQNtot> nos totais */
  issqn?: boolean;
  /** infAdProd do primeiro item */
  infAdProd?: string;
};

const PAG_PADRAO = '<pag><detPag><tPag>01</tPag><vPag>10.00</vPag></detPag></pag>';

function item(n: number, infAdProd = ''): string {
  return `<det nItem="${n}">${infAdProd ? `<infAdProd>${infAdProd}</infAdProd>` : ''}<prod><cProd>P${n}</cProd><xProd>PRODUTO FICTICIO ${n}</xProd><NCM>00000000</NCM>
    <CFOP>5102</CFOP><uCom>UN</uCom><qCom>1</qCom><vUnCom>10.00</vUnCom><vProd>10.00</vProd></prod>
    <imposto><ICMS><ICMS00><orig>0</orig><CST>00</CST><vBC>10.00</vBC><pICMS>18.00</pICMS><vICMS>1.80</vICMS></ICMS00></ICMS></imposto></det>`;
}

export function montarXml(opcoes: OpcoesXml = {}): string {
  const {
    modelo = '55',
    tpAmb = '1',
    itens = 1,
    infAdic = '',
    semProtocolo,
    semProc,
    qrCode,
    pag = PAG_PADRAO,
    cStat = '100',
    issqn,
    infAdProd
  } = opcoes;

  const nfe = `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe Id="NFe${CHAVE}" versao="4.00">
    <ide><natOp>VENDA</natOp><mod>${modelo}</mod><serie>1</serie><nNF>1</nNF><dhEmi>2024-01-15T10:00:00-03:00</dhEmi>
      <tpNF>1</tpNF><tpAmb>${tpAmb}</tpAmb></ide>
    <emit><CNPJ>11222333000181</CNPJ><xNome>EMITENTE FICTICIO LTDA</xNome>
      <enderEmit><xLgr>RUA DOS TESTES</xLgr><nro>1</nro><xBairro>CENTRO</xBairro><xMun>CIDADE FICTICIA</xMun><UF>SP</UF><CEP>01000000</CEP></enderEmit>
      <IE>111111111111</IE></emit>
    <dest><CNPJ>99888777000166</CNPJ><xNome>DESTINATARIO FICTICIO SA</xNome>
      <enderDest><xLgr>AVENIDA IMAGINARIA</xLgr><nro>2</nro><xBairro>BAIRRO</xBairro><xMun>OUTRA CIDADE</xMun><UF>SP</UF><CEP>02000000</CEP></enderDest></dest>
    ${Array.from({ length: itens }, (_, i) => item(i + 1, i === 0 ? infAdProd : '')).join('')}
    <total><ICMSTot><vBC>10.00</vBC><vICMS>1.80</vICMS><vBCST>0.00</vBCST><vST>0.00</vST><vProd>10.00</vProd><vFrete>0.00</vFrete>
      <vSeg>0.00</vSeg><vDesc>0.00</vDesc><vIPI>0.00</vIPI><vOutro>0.00</vOutro><vNF>10.00</vNF></ICMSTot>${issqn ? '<ISSQNtot><vServ>100.00</vServ><vBC>100.00</vBC><vISS>5.00</vISS></ISSQNtot>' : ''}</total>
    <transp><modFrete>9</modFrete></transp>
    ${pag}
    ${infAdic}
  </infNFe>${qrCode ? '<infNFeSupl><qrCode>https://exemplo.invalid/qr?p=1</qrCode><urlChave>https://exemplo.invalid</urlChave></infNFeSupl>' : ''}</NFe>`;

  if (semProc) return `<?xml version="1.0" encoding="UTF-8"?>${nfe}`;

  const protocolo = semProtocolo
    ? ''
    : `<protNFe versao="4.00"><infProt><chNFe>${CHAVE}</chNFe><dhRecbto>2024-01-15T10:01:00-03:00</dhRecbto><nProt>${PROTOCOLO}</nProt><cStat>${cStat}</cStat></infProt></protNFe>`;

  return `<?xml version="1.0" encoding="UTF-8"?><nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">${nfe}${protocolo}</nfeProc>`;
}

/** Texto fictício com palavras numeradas, para detectar perda, repetição ou troca de ordem */
export function textoLongo(tamanho: number, prefixo = 'PALAVRA'): string {
  let texto = '';
  for (let i = 1; texto.length < tamanho; i++) texto += `${prefixo}${i} `;
  return texto.slice(0, tamanho).trim();
}
