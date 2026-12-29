import path from 'path';

export function loadFonts(doc: PDFKit.PDFDocument): void {
  // Liberation Serif (OFL, licença junto aos arquivos): mesmas métricas da Times New Roman
  const diretorioDeFontes = path.join(__dirname, './../fontes/liberation-serif');
  const normal = path.join(diretorioDeFontes, 'LiberationSerif-Regular.ttf');
  const negrito = path.join(diretorioDeFontes, 'LiberationSerif-Bold.ttf');
  const italico = path.join(diretorioDeFontes, 'LiberationSerif-Italic.ttf');
  const negritoItalico = path.join(diretorioDeFontes, 'LiberationSerif-BoldItalic.ttf');

  doc.registerFont('normal', normal);
  doc.registerFont('negrito', negrito);
  doc.registerFont('italico', italico);
  doc.registerFont('negrito-italico', negritoItalico);
}

export function loadFontsNFCe(doc: PDFKit.PDFDocument): void {
  const diretorioDeFontes = path.join(__dirname, './../fontes/roboto-condensed');
  const normal = path.join(diretorioDeFontes, 'RobotoCondensed-Regular.ttf');
  const negrito = path.join(diretorioDeFontes, 'RobotoCondensed-Bold.ttf');
  const italico = path.join(diretorioDeFontes, 'RobotoCondensed-Italic.ttf');
  const negritoItalico = path.join(diretorioDeFontes, 'RobotoCondensed-BoldItalic.ttf');

  doc.registerFont('normal', normal);
  doc.registerFont('negrito', negrito);
  doc.registerFont('italico', italico);
  doc.registerFont('negrito-italico', negritoItalico);
}
