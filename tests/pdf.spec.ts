import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import PDFDocument from 'pdfkit';
import { gerarPDF } from '../src';
import { cleanInfoComplementar } from '../src/domain/use-cases/utils/clean-html-entities';
import { formatNumber } from '../src/domain/use-cases/utils/format-number';
import type { OpcoesPDF } from '../src/types';
import { CHAVE, montarXml, PROTOCOLO, textoLongo } from './helpers/xml';

type Escrita = { pagina: number; texto: string; x: number; y: number; largura?: number; fim: number; quebrouPagina: boolean };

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
      fim: this.y,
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

const LOGO = path.join(__dirname, 'arquivos', 'logo.png');
const porPagina = (escritas: Escrita[], pagina: number) => tudo(escritas.filter((e) => e.pagina === pagina));

/** Registra onde cada imagem foi desenhada enquanto o PDF é gerado */
async function gerarComImagens(xml: string, opcoes?: OpcoesPDF) {
  const prototipo = PDFDocument.prototype as any;
  const original = prototipo.image;
  const imagens: { origem: unknown; y: number; altura: number }[] = [];
  prototipo.image = function (this: any, origem: unknown, x: number, y: number, opcoesImagem?: { fit?: number[] }) {
    imagens.push({ origem, y, altura: opcoesImagem?.fit?.[1] ?? 0 });
    return original.call(this, origem, x, y, opcoesImagem);
  };
  try {
    return { ...(await gerar(xml, opcoes)), imagens };
  } finally {
    prototipo.image = original;
  }
}

describe('campos numéricos ausentes', () => {
  it('PIS, COFINS e cobrança incompleta não imprimem NaN nem undefined', async () => {
    const cobr = '<cobr><fat><vOrig>10.00</vOrig></fat><dup><vDup>10.00</vDup></dup></cobr>';
    const texto = tudo((await gerar(montarXml({ pag: cobr }))).escritas);

    assert.match(texto, /VALOR DO PIS/);
    assert.doesNotMatch(texto, /NaN|undefined/);
  });
});

describe('nota denegada e cancelada', () => {
  for (const modelo of ['55', '65'] as const) {
    for (const cStat of ['110', '205', '301', '302', '303']) {
      it(`modelo ${modelo}: cStat ${cStat} marca como denegada`, async () => {
        const texto = tudo((await gerar(montarXml({ modelo, cStat }))).escritas);

        assert.match(texto, /DENEGADA/);
        assert.match(texto, /USO DENEGADO - SEM VALOR FISCAL/);
        assert.match(texto, /Protocolo de Denegação|PROTOCOLO DE DENEGAÇÃO DE USO/i);
        assert.doesNotMatch(texto, /Protocolo de Autorização|PROTOCOLO DE AUTORIZAÇÃO/i);
      });
    }

    for (const cStat of ['101', '151']) {
      it(`modelo ${modelo}: cStat ${cStat} marca como cancelada sem a opção`, async () => {
        const { paginas, escritas } = await gerar(montarXml({ modelo, cStat, itens: modelo === '55' ? 120 : 2 }));

        for (let pagina = 1; pagina <= paginas; pagina++) {
          assert.match(porPagina(escritas, pagina), /CANCELADA/, `página ${pagina}`);
        }
      });
    }

    it(`modelo ${modelo}: opção cancelada`, async () => {
      assert.match(tudo((await gerar(montarXml({ modelo }), { cancelada: true })).escritas), /CANCELADA/);
    });

    it(`modelo ${modelo}: nota autorizada não recebe marca`, async () => {
      assert.doesNotMatch(tudo((await gerar(montarXml({ modelo }))).escritas), /CANCELADA|DENEGAD/);
    });
  }
});

describe('NFC-e com logo e rodapé', () => {
  it('logo no topo e rodapé abaixo do QR Code', async () => {
    const opcoes = { pathLogo: LOGO, textoRodape: 'RODAPE DE TESTE' };
    const { escritas, imagens } = await gerarComImagens(montarXml({ modelo: '65', qrCode: true }), opcoes);
    const [logo, qr] = imagens;

    assert.equal(imagens.length, 2);
    assert.equal(logo!.origem, LOGO);
    assert.ok(escritas[0]!.y >= logo!.y + logo!.altura, 'texto sobre o logo');
    assert.ok(escritas.find((e) => e.texto === opcoes.textoRodape)!.y >= qr!.y + qr!.altura, 'rodapé sobre o QR Code');
  });
});

describe('informações complementares com < e >', () => {
  it('só as tags HTML conhecidas são removidas', () => {
    assert.equal(
      cleanInfoComplementar('peso &lt; 10 e &gt; 5 &lt;PEDIDO 123&gt; &lt;a definir&gt;'),
      'peso < 10 e > 5 <PEDIDO 123> <a definir>'
    );
    assert.equal(cleanInfoComplementar('um&lt;br/&gt;dois &lt;P class="x"&gt;&lt;b&gt;tres&lt;/b&gt;&lt;/p&gt;'), 'um dois tres');
  });

  it('o texto aparece no DANFE', async () => {
    const infAdic = '<infAdic><infCpl>peso &lt; 10 e &gt; 5 &lt;PEDIDO 123&gt;</infCpl></infAdic>';
    const texto = tudo((await gerar(montarXml({ infAdic }))).escritas);

    assert.match(texto, /peso < 10 e > 5 <PEDIDO 123>/);
  });
});

// Descrições dos itens: coluna de 178 de largura, sem o título da tabela
const descricoes = (escritas: Escrita[]) => escritas.filter((e) => e.largura === 178 && !e.texto.startsWith('DESCRIÇÃO'));
const secao = (escritas: Escrita[], titulo: string) => escritas.find((e) => e.pagina === 1 && e.texto === titulo)!;

describe('quadro de ISSQN', () => {
  for (const itens of [1, 120]) {
    it(`${itens} item(ns): fica entre a tabela e os dados adicionais`, async () => {
      const infAdic = `<infAdic><infCpl>${textoLongo(1500)}</infCpl></infAdic>`;
      const { paginas, escritas } = await gerar(montarXml({ itens, issqn: true, infAdic }));
      const issqn = secao(escritas, 'CÁLCULO DO ISSQN');
      const itensDaFolha1 = descricoes(escritas).filter((e) => e.pagina === 1);

      conferirLayout(paginas, escritas);
      assert.ok(secao(escritas, 'DADOS DOS PRODUTOS / SERVIÇOS').y < issqn.y);
      assert.ok(issqn.y + 28 <= secao(escritas, 'DADOS ADICIONAIS').y);
      assert.ok(itensDaFolha1.length > 0);
      assert.ok(Math.max(...itensDaFolha1.map((e) => e.fim)) <= issqn.y);
      assert.equal(descricoes(escritas).length, itens);
    });
  }
});

describe('descrição de item muito longa', () => {
  for (const tamanho of [3000, 12000, 30000]) {
    for (const issqn of [false, true]) {
      it(`infAdProd de ${tamanho} caracteres${issqn ? ' com ISSQN' : ''}`, async () => {
        const infAdProd = textoLongo(tamanho, 'DESC');
        const { paginas, escritas } = await gerar(montarXml({ itens: 3, issqn, infAdProd }));
        const limiteDaFolha1 = secao(escritas, issqn ? 'CÁLCULO DO ISSQN' : 'DADOS ADICIONAIS').y;

        conferirLayout(paginas, escritas);
        for (const linha of descricoes(escritas)) {
          assert.ok(linha.fim <= (linha.pagina === 1 ? limiteDaFolha1 : 825), `descrição termina em y=${linha.fim}`);
        }
        const texto = descricoes(escritas)
          .map((e) => e.texto)
          .join(' ');
        assert.equal(semEspacos(texto), semEspacos(`PRODUTO FICTICIO 1 ${infAdProd} PRODUTO FICTICIO 2 PRODUTO FICTICIO 3`));
      });
    }
  }
});

describe('grupos obrigatórios ausentes', () => {
  const sem = (xml: string, tag: string) => xml.replace(new RegExp(`<${tag}>[\\s\\S]*</${tag}>`), '');

  for (const tag of ['dest', 'transp', 'ICMSTot']) {
    it(`NF-e sem <${tag}>`, async () => {
      await assert.rejects(gerarPDF(sem(montarXml(), tag)), (erro: Error) => {
        assert.match(erro.message, /^XML inválido: grupo obrigatório ausente/);
        assert.ok(erro.message.includes(`<${tag}>`));
        return true;
      });
    });
  }

  it('NF-e sem <total>', async () => {
    await assert.rejects(gerarPDF(sem(montarXml(), 'total')), /XML inválido: grupo obrigatório ausente/);
  });

  it('NFC-e sem <dest> e sem <transp> é aceita', async () => {
    const xml = sem(sem(montarXml({ modelo: '65' }), 'dest'), 'transp');

    assert.match(tudo((await gerar(xml)).escritas), /CONSUMIDOR NAO IDENTIFICADO/);
  });
});

/** Base de cada linha horizontal de ponta a ponta, por folha */
async function linhasHorizontais(xml: string): Promise<{ pagina: number; y: number }[]> {
  const prototipo = PDFDocument.prototype as any;
  const { moveTo, lineTo } = prototipo;
  const folhas: unknown[] = [];
  const linhas: { pagina: number; y: number }[] = [];
  let inicio = [0, 0];
  prototipo.moveTo = function (this: any, x: number, y: number) {
    inicio = [x, y];
    return moveTo.call(this, x, y);
  };
  prototipo.lineTo = function (this: any, x: number, y: number) {
    if (!folhas.includes(this.page)) folhas.push(this.page);
    if (inicio[1] === y && x - inicio[0]! > 500) linhas.push({ pagina: folhas.indexOf(this.page) + 1, y });
    return lineTo.call(this, x, y);
  };
  try {
    await gerar(xml);
    return linhas;
  } finally {
    prototipo.moveTo = moveTo;
    prototipo.lineTo = lineTo;
  }
}

describe('NFC-e com valores ausentes', () => {
  const xml = montarXml({ modelo: '65', itens: 2 });
  const rotulos = /^(PRODUTO FICTICIO \d|Valor Total|Desconto|Adicional.*|Valor a Pagar|FORMA DE PAGAMENTO|Dinheiro|TROCO)$/;
  const posicoes = async (entrada: string) =>
    (await gerar(entrada)).escritas.filter((e) => rotulos.test(e.texto)).map((e) => `${e.texto}@${e.y.toFixed(1)}`);

  for (const [nome, regex] of [
    ['item sem vProd', /<vProd>10.00<\/vProd>(?=<\/prod>)/g],
    ['totais sem vDesc e vFrete', /<(vDesc|vFrete)>0.00<\/\1>/g],
    ['totais sem vProd e vNF', /<vNF>10.00<\/vNF>|<vProd>10.00<\/vProd>(?=<vFrete>)/g]
  ] as const) {
    it(`${nome}: as linhas não se sobrepõem`, async () => {
      assert.notEqual(xml.replace(regex, ''), xml);
      assert.deepEqual(await posicoes(xml.replace(regex, '')), await posicoes(xml));
    });
  }
});

describe("marca d'água e QR Code na NFC-e", () => {
  it('nenhuma marca cruza o QR Code e a folha dele continua marcada', async () => {
    for (let itens = 1; itens <= 150; itens += 3) {
      const xml = montarXml({ modelo: '65', itens, qrCode: true, cStat: '302' });
      const { escritas, imagens } = await gerarComImagens(xml, { cancelada: true });
      const qr = imagens[0]!;
      const paginaDoQr = escritas.find((e) => e.texto.startsWith('NFC-e Série'))!.pagina;
      const marcas = escritas.filter((e) => ['CANCELADA', 'DENEGADA', 'SEM VALOR FISCAL'].includes(e.texto) && e.largura === 201);
      // As marcas d'água são escritas depois de todo o conteúdo
      const dagua = marcas.slice(marcas.findIndex((e) => e.texto === 'DENEGADA'));

      assert.ok(dagua.length >= 6, `${itens} itens: folha sem marca`);
      for (const marca of dagua.filter((e) => e.pagina >= paginaDoQr)) {
        assert.ok(marca.y + 22 <= qr.y || marca.y >= qr.y + qr.altura, `${itens} itens: marca em ${marca.y}, QR em ${qr.y}`);
      }
    }
  });
});

describe('item sem descrição', () => {
  it('continua no DANFE', async () => {
    const { escritas } = await gerar(montarXml({ itens: 3 }).replace('PRODUTO FICTICIO 2', ''));

    assert.ok(escritas.some((e) => e.texto === 'P2'));
  });
});

describe('separador no fim da tabela', () => {
  for (const [tamanho, limite] of [
    [4128, 723.8],
    [11448, 824.8]
  ] as const) {
    it(`texto rente à base (${tamanho} caracteres): nenhum traço fora da tabela`, async () => {
      const xml = montarXml({ issqn: tamanho % 2 === 0, infAdProd: textoLongo(tamanho, 'D') });
      const fora = (await linhasHorizontais(xml)).filter((l) => l.y > limite + 0.3 && l.y < limite + 6);

      assert.deepEqual(fora, []);
    });
  }
});

describe('palavra gigante sem espaços', () => {
  for (const [nome, palavra] of [
    ['repetida', 'W'.repeat(20000)],
    ['variada', Array.from({ length: 3000 }, (_, i) => `X${i}`).join('')]
  ] as const) {
    it(`${nome}: termina em poucos segundos, sem perder texto`, async () => {
      const inicio = Date.now();
      const { paginas, escritas } = await gerar(montarXml({ infAdProd: palavra }));

      assert.ok(Date.now() - inicio < 10000, `levou ${Date.now() - inicio}ms`);
      assert.ok(paginas <= 7, `páginas: ${paginas}`);
      assert.equal(
        semEspacos(
          descricoes(escritas)
            .map((e) => e.texto)
            .join('')
        ),
        semEspacos(`PRODUTO FICTICIO 1${palavra}`)
      );
    });
  }
});

describe('muitas duplicatas', () => {
  for (const issqn of [false, true]) {
    it(`90 duplicatas${issqn ? ' com ISSQN' : ''}: a tabela não é empurrada e nenhuma some`, async () => {
      const dups = Array.from({ length: 90 }, (_, i) => `<dup><nDup>D${i + 1}</nDup><dVenc>2024-02-01</dVenc><vDup>10.00</vDup></dup>`);
      const cobr = `<cobr><fat><nFat>1</nFat><vOrig>900.00</vOrig></fat>${dups.join('')}</cobr>`;
      const { paginas, escritas } = await gerar(montarXml({ issqn, pag: cobr }));
      const texto = tudo(escritas).replace(/\n/g, ' ');

      conferirLayout(paginas, escritas);
      assert.ok(secao(escritas, 'DADOS DOS PRODUTOS / SERVIÇOS').y <= 625);
      for (let i = 1; i <= 90; i++) assert.match(texto, new RegExp(`\\bD${i}\\b`), `duplicata D${i}`);
    });
  }
});

describe('ajustes da revisão', () => {
  for (const modelo of ['55', '65'] as const) {
    it(`modelo ${modelo}: cStat 155 marca como cancelada`, async () => {
      assert.match(tudo((await gerar(montarXml({ modelo, cStat: '155' }))).escritas), /CANCELADA/);
    });
  }

  it('valores do ISSQN saem formatados', async () => {
    const texto = tudo((await gerar(montarXml({ issqn: true }))).escritas);

    assert.match(texto, /100,00/);
    assert.doesNotMatch(texto, /100\.00/);
  });

  it('texto só com espaços não vira zero', () => {
    assert.equal(formatNumber('  ', 2), '');
  });

  it('fatura sem valores não imprime "R$" sozinho', async () => {
    const texto = tudo((await gerar(montarXml({ pag: '<cobr><fat><nFat>1</nFat></fat><dup><nDup>1</nDup></dup></cobr>' }))).escritas);

    assert.doesNotMatch(texto, /R\$ *(\n|$)/);
  });

  it('comentários HTML somem das informações complementares', () => {
    assert.equal(cleanInfoComplementar('um &lt;!-- interno &gt; x --&gt;dois'), 'um dois');
  });
});

describe('defeitos antigos', () => {
  it('imposto de importação usa vII, e o total do IPI continua com vIPI', async () => {
    const xml = montarXml().replace('<vIPI>0.00</vIPI>', '<vII>7.77</vII><vIPI>3.33</vIPI>');
    const { escritas } = await gerar(xml);
    const valor = (x: number, deslocamento: number) => {
      const titulo = escritas.find((e) => e.texto === 'VALOR IMP. IMPORTAÇÃO')!;
      return escritas.find((e) => Math.abs(e.x - titulo.x - x) < 0.1 && Math.abs(e.y - titulo.y - deslocamento) < 0.1)?.texto;
    };

    assert.equal(valor(0, 9), '7,77');
    assert.equal(valor(0, 29), '3,33');
  });

  it('rastro único começa em linha própria', async () => {
    const xml = montarXml().replace('</vProd></prod>', '</vProd><rastro><nLote>L1</nLote><qLote>2</qLote></rastro></prod>');

    assert.match(tudo((await gerar(xml)).escritas), /PRODUTO FICTICIO 1\nLote:L1/);
  });

  it('NFC-e com item sem <xProd> gera o PDF', async () => {
    const xml = montarXml({ modelo: '65' }).replace('<xProd>PRODUTO FICTICIO 1</xProd>', '');

    assert.ok((await gerar(xml)).escritas.some((e) => e.texto === 'UN'));
  });

  it('NFC-e limpa HTML e entidades do infCpl', async () => {
    const infAdic = '<infAdic><infCpl>um&lt;br&gt;dois &amp;amp; tres &lt;b&gt;quatro&lt;/b&gt;</infCpl></infAdic>';
    const { escritas } = await gerar(montarXml({ modelo: '65', infAdic }));

    assert.ok(escritas.some((e) => e.texto === 'um dois & tres quatro'));
  });

  for (const modFrete of ['0', '1', '2', '3', '4', '9']) {
    it(`modFrete ${modFrete} cabe em uma linha dentro do quadro`, async () => {
      const { escritas } = await gerar(montarXml().replace('<modFrete>9<', `<modFrete>${modFrete}<`));
      const valor = escritas.find((e) => new RegExp(`^${modFrete} - (Por conta|Sem Ocorr)`).test(e.texto))!;
      const tamanho = valor.fim - valor.y;

      assert.ok(valor.x >= 170 && valor.x + valor.largura! <= 258 + 3, `quadro: ${valor.x}+${valor.largura}`);
      assert.ok(tamanho < 14, `altura: ${tamanho}`);
    });
  }
});

describe('item com campos ausentes', () => {
  const semTag = (xml: string, tag: string) => xml.replace(new RegExp(`<${tag}>(?:(?!</${tag}>)[\\s\\S])*</${tag}>`), '');

  for (const modelo of ['55', '65'] as const) {
    const xml = montarXml({ modelo, itens: 2 });

    for (const tag of ['cProd', 'xProd', 'NCM', 'CFOP', 'uCom', 'qCom', 'vUnCom', 'vProd', 'imposto', 'ICMS', 'ICMS00']) {
      it(`modelo ${modelo} sem <${tag}>: gera o PDF com os dois itens`, async () => {
        for (const entrada of [semTag(xml, tag), xml.replace(new RegExp(`<${tag}>(?:(?!</${tag}>)[\\s\\S])*</${tag}>`), `<${tag}/>`)]) {
          assert.notEqual(entrada, xml);
          const texto = tudo((await gerar(entrada)).escritas);

          assert.match(texto, /PRODUTO FICTICIO 2/);
          assert.doesNotMatch(texto, /NaN|undefined/);
        }
      });
    }

    for (const [nome, entrada] of [
      ['item sem <prod>', semTag(xml, 'prod')],
      ['<det> vazio', xml.replace('</det>', '</det><det/>')]
    ] as const) {
      it(`modelo ${modelo} com ${nome}: erro de XML inválido`, async () => {
        await assert.rejects(gerar(entrada), /XML inválido: grupo obrigatório ausente \(<det><prod>\)/);
      });
    }
  }

  it('NFC-e sem <cProd> não inventa um código', async () => {
    const xml = semTag(montarXml({ modelo: '65' }), 'cProd');

    assert.doesNotMatch(tudo((await gerar(xml)).escritas), /000000000(?!\d)/);
  });
});
