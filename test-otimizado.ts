import fs from 'fs';
import path from 'path';
import { gerarPDF } from './src';
import type { OpcoesPDF } from './src/types';

async function gerarPDFTeste(
  arquivoXml: string,
  nomeArquivo: string,
  opcoes: OpcoesPDF = {}
): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const pathDoArquivoPdf = path.join(process.cwd(), nomeArquivo);
      const xmlContent = fs.readFileSync(arquivoXml, 'utf8');

      const pdf = await gerarPDF(xmlContent, opcoes);
      pdf.pipe(fs.createWriteStream(pathDoArquivoPdf));

      pdf.on('end', () => {
        console.log(`✅ ${nomeArquivo} gerado com sucesso!`);
        resolve();
      });
      pdf.on('error', reject);
    } catch (error) {
      reject(error);
    }
  });
}

async function testeOtimizado() {
  try {
    // Teste com XML que tem muito texto (múltiplos obsCont)
    await gerarPDFTeste('./test-multiplos-obsCont.xml', 'test-otimizado-quebra.pdf', {
      textoRodape: 'Teste de otimização de quebra de texto - Rodapé personalizado'
    });
    console.log('✅ PDF otimizado gerado: test-otimizado-quebra.pdf');

    // Teste com XML simples
    await gerarPDFTeste('./test-obsCont.xml', 'test-otimizado-simples.pdf', {
      textoRodape: 'Rodapé com espaçamento otimizado'
    });
    console.log('✅ PDF simples otimizado gerado: test-otimizado-simples.pdf');

    // Teste sem texto do rodapé para comparar
    await gerarPDFTeste('./test-multiplos-obsCont.xml', 'test-otimizado-sem-rodape.pdf', {});
    console.log('✅ PDF sem rodapé gerado: test-otimizado-sem-rodape.pdf');

  } catch (error) {
    console.error('❌ Erro:', error);
  }
}

testeOtimizado();