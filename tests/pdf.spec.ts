import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import PDFDocument from 'pdfkit';
import { gerarPDF } from '../src';
import type { OpcoesPDF } from '../src/types';
import { CHAVE, montarXml, PROTOCOLO, textoLongo } from './helpers/xml';

type Escrita = { pagina: number; texto: string; x: number; y: number; largura?: number; quebrouPagina: boolean };

/** Gera o PDF registrando cada texto escrito (o PDF em si só guarda índices de glifos) */
async function gerar(xml: string, opcoes?: OpcoesPDF): Promise<{ paginas: number; escritas: Escrita[] }> {
  const prototipo = PDFDocument.prototype as any;
  const original = prototipo.text;
  const folhas: unknown[] = [];
  const escritas: Escrita[] = [];

  prototipo.text = function (this: any, texto: string, x: number, y: number, opcoesTexto?: { width?: number }) {
    const antes = this.page;
    if (!folhas.includes(antes)) folhas.push(antes);
    const retorno = original.call(this, texto, x, y, opcoesTexto);
    escritas.push({
      pagina: folhas.indexOf(antes) + 1,
      texto: String(texto),
      x,
      y,
      largura: opcoesTexto?.width,
      quebrouPagina: this.page !== antes
    });
    return retorno;
  };

  try {
    const doc = await gerarPDF(xml, opcoes);
    const partes: Uint8Array[] = [];
    await new Promise<void>((resolve, reject) => {
      doc.on('data', (parte: Uint8Array) => partes.push(parte));
      doc.on('end', () => resolve());
      doc.on('error', reject);
    });
    const paginas =
      Buffer.concat(partes)
        .toString('latin1')
        .match(/\/Type \/Page\b/g)?.length ?? 0;
    return { paginas, escritas };
  } finally {
    prototipo.text = original;
  }
}

const tudo = (escritas: Escrita[]) => escritas.map((e) => e.texto).join('\n');
const semEspacos = (texto: string) => texto.replace(/\s+/g, '');

// Colunas do quadro de dados adicionais (margem esquerda 3 + x do leiaute)
const linhasComplementares = (escritas: Escrita[]) =>
  escritas.filter((e) => e.x === 4 && e.largura === 365 && !e.texto.startsWith('INFORMAÇÕES'));
const linhasFisco = (escritas: Escrita[]) => escritas.filter((e) => e.x === 372 && e.largura === 213 && e.texto !== 'RESERVADO AO FISCO');

function conferirLayout(paginas: number, escritas: Escrita[]): void {
  assert.ok(!escritas.some((e) => e.quebrouPagina), 'nenhum texto pode abrir página sozinho');
  for (let pagina = 1; pagina <= paginas; pagina++) {
    assert.ok(tudo(escritas.filter((e) => e.pagina === pagina)).includes('DANFE'), `página ${pagina} sem cabeçalho`);
    assert.equal(escritas.filter((e) => e.pagina === pagina && e.texto.startsWith('FOLHA ')).length, 1);
  }
  const numeracao = escritas.filter((e) => e.texto.startsWith('FOLHA ')).map((e) => e.texto);
  assert.deepEqual(
    numeracao,
    Array.from({ length: paginas }, (_, i) => `FOLHA ${i + 1}/${paginas}`)
  );
  // Na continuação, o quadro começa abaixo de tudo o que o cabeçalho escreveu
  for (const secao of escritas.filter((e) => e.texto === 'DADOS ADICIONAIS' && e.pagina > 1)) {
    const anteriores = escritas.slice(0, escritas.indexOf(secao)).filter((e) => e.pagina === secao.pagina && !e.texto.startsWith('SEM '));
    const fimDoCabecalho = Math.max(...anteriores.map((e) => e.y));
    assert.ok(secao.y >= fimDoCabecalho + 9, `quadro de continuação em y=${secao.y} sobrepõe o cabeçalho (y=${fimDoCabecalho})`);
  }
  for (const coluna of [linhasComplementares(escritas), linhasFisco(escritas)]) {
    for (let pagina = 1; pagina <= paginas; pagina++) {
      const ys = coluna.filter((e) => e.pagina === pagina).map((e) => e.y);
      ys.forEach((y, i) => {
        assert.ok(y + 7 <= 825, `linha em y=${y} passa da base do quadro`);
        if (i > 0) assert.ok(y - ys[i - 1] >= 7.9, 'linhas sobrepostas');
      });
    }
  }
}

describe('dados adicionais longos', () => {
  for (const tamanho of [200, 550, 1000, 1500, 5000]) {
    for (const itens of [1, 120]) {
      it(`infCpl de ${tamanho} caracteres com ${itens} item(ns)`, async () => {
        const infCpl = textoLongo(tamanho);
        const semTexto = await gerar(montarXml({ itens }));
        const { paginas, escritas } = await gerar(montarXml({ itens, infAdic: `<infAdic><infCpl>${infCpl}</infCpl></infAdic>` }));

        conferirLayout(paginas, escritas);
        const linhas = linhasComplementares(escritas);
        assert.equal(semEspacos(linhas.map((e) => e.texto).join('')), semEspacos(`Inf. Contribuinte: ${infCpl}`));

        // O quadro da folha 1 tem 6 linhas (cerca de 590 caracteres deste texto)
        const folhasExtras = tamanho > 550 ? 1 : 0;
        assert.equal(paginas, semTexto.paginas + folhasExtras);
        assert.equal(tudo(escritas).includes('(CONTINUAÇÃO)'), folhasExtras > 0);
        assert.equal(tudo(escritas).includes('(CONTINUA EM OUTRA FOLHA)'), folhasExtras > 0);
        if (folhasExtras) {
          // A continuação vem depois do último item e não repete a tabela
          const ultima = escritas.filter((e) => e.pagina === paginas);
          assert.ok(!tudo(ultima).includes('DADOS DOS PRODUTOS'));
          assert.ok(!tudo(ultima).includes('PRODUTO FICTICIO'));
        }
      });
    }
  }

  it('infAdFisco, obsCont e obsFisco também continuam, sem perder texto', async () => {
    const infCpl = textoLongo(5000);
    const infAdFisco = textoLongo(2000, 'FISCO');
    const obsCont = textoLongo(60, 'CONT');
    const obsFisco = textoLongo(60, 'OBS');
    const observacoes = (tag: string, texto: string) =>
      Array.from({ length: 10 }, (_, i) => `<${tag} xCampo="Campo${i}"><xTexto>${texto}</xTexto></${tag}>`).join('');
    const { paginas, escritas } = await gerar(
      montarXml({
        itens: 60,
        infAdic: `<infAdic><infAdFisco>${infAdFisco}</infAdFisco><infCpl>${infCpl}</infCpl>${observacoes('obsCont', obsCont)}${observacoes('obsFisco', obsFisco)}</infAdic>`
      })
    );
    const juntar = (tag: string) => Array.from({ length: 10 }, (_, i) => `Campo${i}: ${tag}`).join(' | ');

    conferirLayout(paginas, escritas);
    assert.equal(
      semEspacos(
        linhasComplementares(escritas)
          .map((e) => e.texto)
          .join('')
      ),
      semEspacos(`Inf. Fisco: ${infAdFisco} | Inf. Contribuinte: ${infCpl} | ${juntar(obsCont)}`)
    );
    assert.equal(
      semEspacos(
        linhasFisco(escritas)
          .map((e) => e.texto)
          .join('')
      ),
      semEspacos(juntar(obsFisco))
    );
  });

  const formatos: Record<string, [(tag: string) => string, string]> = {
    'xCampo como atributo (leiaute oficial)': [(tag) => `<${tag} xCampo="Rotulo"><xTexto>valor de ${tag}</xTexto></${tag}>`, 'Rotulo: '],
    'xCampo como elemento': [(tag) => `<${tag}><xCampo>Rotulo</xCampo><xTexto>valor de ${tag}</xTexto></${tag}>`, 'Rotulo: '],
    'sem xCampo': [(tag) => `<${tag}><xTexto>valor de ${tag}</xTexto></${tag}>`, '']
  };

  for (const [nome, [obs, rotulo]] of Object.entries(formatos)) {
    for (const semProc of [false, true]) {
      it(`obsCont/obsFisco com ${nome}${semProc ? ', raiz <NFe>' : ''}`, async () => {
        const infAdic = `<infAdic>${obs('obsCont')}${obs('obsFisco')}</infAdic>`;
        const { escritas } = await gerar(montarXml({ infAdic, semProc }));

        assert.equal(linhasComplementares(escritas)[0]?.texto, `${rotulo}valor de obsCont`);
        assert.equal(linhasFisco(escritas)[0]?.texto, `${rotulo}valor de obsFisco`);
      });
    }
  }

  it('texto enorme ocupa várias folhas de continuação', async () => {
    const infCpl = textoLongo(30000);
    const { paginas, escritas } = await gerar(montarXml({ infAdic: `<infAdic><infCpl>${infCpl}</infCpl></infAdic>` }));

    conferirLayout(paginas, escritas);
    assert.ok(paginas > 3 && paginas < 8, `páginas: ${paginas}`);
  });
});

describe('XML sem protocolo', () => {
  for (const modelo of ['55', '65'] as const) {
    for (const tpAmb of ['1', '2'] as const) {
      for (const semProc of [false, true]) {
        it(`modelo ${modelo}, ambiente ${tpAmb}, ${semProc ? 'raiz <NFe>' : '<nfeProc> sem protNFe'}`, async () => {
          const { escritas } = await gerar(montarXml({ modelo, tpAmb, semProc, semProtocolo: true }));
          const texto = tudo(escritas);

          assert.match(texto, /SEM VALOR FISCAL/);
          assert.match(texto, /SEM PROTOCOLO/i);
          assert.doesNotMatch(texto, /Protocolo de Autorização: \d|Data Autorização/);
          assert.ok(!semEspacos(texto).includes(PROTOCOLO));
          // A chave vem do atributo Id de <infNFe>
          assert.ok(semEspacos(texto).includes(CHAVE));
        });
      }
    }

    it(`modelo ${modelo}: todas as folhas marcadas`, async () => {
      const infAdic = `<infAdic><infCpl>${textoLongo(3000)}</infCpl></infAdic>`;
      const { paginas, escritas } = await gerar(montarXml({ modelo, itens: modelo === '55' ? 120 : 2, semProtocolo: true, infAdic }));

      for (let pagina = 1; pagina <= paginas; pagina++) {
        assert.ok(tudo(escritas.filter((e) => e.pagina === pagina)).includes('SEM VALOR FISCAL'), `página ${pagina}`);
      }
    });

    it(`modelo ${modelo} protocolado em produção não recebe a marca`, async () => {
      const { escritas } = await gerar(montarXml({ modelo }));

      assert.doesNotMatch(tudo(escritas), /SEM VALOR FISCAL|SEM PROTOCOLO/i);
      assert.ok(semEspacos(tudo(escritas)).includes(PROTOCOLO));
    });
  }
});

describe('campos opcionais', () => {
  it('NFC-e sem <infAdic>', async () => {
    const { paginas } = await gerar(montarXml({ modelo: '65' }));
    assert.equal(paginas, 1);
  });

  it('NF-e sem <pag> (leiaute anterior ao 4.00)', async () => {
    const { paginas } = await gerar(montarXml({ pag: '' }));
    assert.equal(paginas, 1);
  });

  for (const [nome, pag] of [
    ['<detPag> vazio', '<pag><detPag></detPag></pag>'],
    ['<detPag> sem vPag', '<pag><detPag><tPag>01</tPag></detPag></pag>'],
    ['<pag> vazio', '<pag></pag>'],
    ['sem <pag>', '']
  ]) {
    it(`NFC-e com ${nome} não imprime NaN nem forma de pagamento`, async () => {
      const texto = tudo((await gerar(montarXml({ modelo: '65', pag }))).escritas);

      assert.match(texto, /VALOR PAGO\nTROCO/);
    });
  }

  it('NFC-e sem protocolo com várias folhas marca todas', async () => {
    const { paginas, escritas } = await gerar(montarXml({ modelo: '65', itens: 160, semProtocolo: true }));

    assert.ok(paginas >= 2, `páginas: ${paginas}`);
    for (let pagina = 1; pagina <= paginas; pagina++) {
      assert.ok(tudo(escritas.filter((e) => e.pagina === pagina)).includes('SEM VALOR FISCAL'), `página ${pagina}`);
    }
  });

  it('NFC-e com <pag> repetido no leiaute antigo', async () => {
    const pag = '<pag><tPag>01</tPag><vPag>4.00</vPag></pag><pag><tPag>03</tPag><vPag>6.00</vPag></pag>';
    const texto = tudo((await gerar(montarXml({ modelo: '65', pag }))).escritas);

    assert.match(texto, /Dinheiro\n4,00\nCartão de Crédito\n6,00/);
  });
});

describe('NFC-e na virada de folha', () => {
  for (const itens of [200, 300]) {
    it(`${itens} itens: folhas cheias e linhas inteiras`, async () => {
      const { paginas, escritas } = await gerar(montarXml({ modelo: '65', itens, qrCode: true }));
      const linhas = escritas.filter((e) => e.largura === 28 && e.texto !== 'CODIGO');

      assert.equal(paginas, 2);
      assert.equal(linhas.length, itens);
      assert.ok(!escritas.some((e) => e.quebrouPagina), 'nenhum texto pode abrir página sozinho');
      assert.ok(Math.max(...linhas.filter((e) => e.pagina === 1).map((e) => e.y)) > 980, 'primeira folha cheia');
      for (const linha of linhas) {
        const colunas = escritas.filter((e) => e.pagina === linha.pagina && e.y === linha.y);
        assert.equal(colunas.length, 6, `linha ${linha.texto}`);
      }
    });
  }

  it('QR Code e pares rótulo/valor nunca passam do fim da folha', async () => {
    const prototipo = PDFDocument.prototype as any;
    const original = prototipo.image;
    const fimDoQr: number[] = [];
    prototipo.image = function (this: any, imagem: unknown, x: number, y: number, opcoes: { fit: number[] }) {
      fimDoQr.push(y + opcoes.fit[1]!);
      return original.call(this, imagem, x, y, opcoes);
    };

    try {
      // Um item a mais por vez desloca o rodapé por toda a borda da folha
      for (let itens = 110; itens <= 185; itens++) {
        const { escritas } = await gerar(montarXml({ modelo: '65', itens, qrCode: true }));

        for (const rotulo of ['Valor Total', 'Desconto', 'Valor a Pagar', 'Dinheiro', 'TROCO']) {
          const i = escritas.findIndex((e) => e.texto === rotulo);
          assert.equal(escritas[i + 1]!.pagina, escritas[i]!.pagina, `${itens} itens: ${rotulo}`);
          assert.ok(Math.abs(escritas[i + 1]!.y - escritas[i]!.y) < 3, `${itens} itens: ${rotulo} desalinhado`);
        }
      }
    } finally {
      prototipo.image = original;
    }

    assert.equal(fimDoQr.length, 76);
    assert.ok(Math.max(...fimDoQr) <= 1000, `QR Code cortado: ${Math.max(...fimDoQr)}`);
  });
});

describe('observações com atributo', () => {
  for (const modelo of ['55', '65'] as const) {
    it(`modelo ${modelo}: xTexto e xCampo com xml:space não quebram a geração`, async () => {
      const infAdic = `<infAdic><obsCont><xCampo xml:space="preserve">CAMPO</xCampo><xTexto xml:space="preserve">TEXTO UM</xTexto></obsCont>
        <obsFisco xCampo="FISCO"><xTexto xml:space="preserve">TEXTO DOIS</xTexto></obsFisco></infAdic>`;
      const texto = tudo((await gerar(montarXml({ modelo, infAdic }))).escritas);

      assert.doesNotMatch(texto, /\[object Object\]/);
      if (modelo === '55') {
        assert.match(texto, /CAMPO: TEXTO UM/);
        assert.match(texto, /FISCO: TEXTO DOIS/);
      }
    });
  }
});

describe('XML que não é NF-e/NFC-e', () => {
  const casos: Record<string, string> = {
    'CT-e': '<cteProc><CTe><infCte/></CTe></cteProc>',
    'evento de cancelamento': '<procEventoNFe><evento/></procEventoNFe>',
    'raiz vazia': '<nfeProc></nfeProc>',
    'modelo desconhecido': montarXml().replace('<mod>55</mod>', '<mod>57</mod>'),
    'XML malformado': '<nfeProc><NFe>',
    'texto solto': 'isto não é XML',
    vazio: ''
  };

  for (const [nome, xml] of Object.entries(casos)) {
    it(nome, async () => {
      await assert.rejects(gerarPDF(xml), (erro: Error) => {
        assert.match(erro.message, /não é uma NF-e .* nem uma NFC-e/);
        assert.notEqual(erro.name, 'TypeError');
        return true;
      });
    });
  }
});
