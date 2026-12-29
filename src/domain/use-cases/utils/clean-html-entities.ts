/** Tags removidas; as de bloco viram espaço. Qualquer outro "<...>" é conteúdo da nota e fica no texto */
const TAGS_DE_BLOCO = 'br|p|div|li|ul|ol|table|thead|tbody|tr|td|th|h[1-6]|hr|center|blockquote|pre';
const TAGS_EM_LINHA = 'span|b|i|u|s|em|strong|small|big|sub|sup|font|a|img|html|head|body|meta|style';

/** Exige atributos no formato nome=valor, para "<a definir>" não ser lido como tag */
const ATRIBUTOS = `(?:\\s+[\\w:-]+\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'<>]+))*\\s*/?>`;
const REGEX_TAG_DE_BLOCO = new RegExp(`</?(?:${TAGS_DE_BLOCO})${ATRIBUTOS}`, 'gi');
const REGEX_TAG_EM_LINHA = new RegExp(`</?(?:${TAGS_EM_LINHA})${ATRIBUTOS}`, 'gi');

/**
 * Decodifica entidades HTML e limpa tags HTML do texto
 * @param text Texto com entidades HTML codificadas
 * @returns Texto limpo e decodificado
 */
export function decodeHtmlEntities(text: string): string {
  if (!text) return text;

  // Mapeamento das entidades HTML mais comuns
  const htmlEntities: Record<string, string> = {
    '&lt;': '<',
    '&gt;': '>',
    '&amp;': '&',
    '&quot;': '"',
    '&apos;': "'",
    '&nbsp;': ' ',
    '&#39;': "'",
    '&#x27;': "'",
    '&#x2F;': '/',
    '&#x60;': '`',
    '&#x3D;': '='
  };

  let decodedText = text;

  // Substituir entidades HTML
  Object.keys(htmlEntities).forEach((entity) => {
    const regex = new RegExp(entity, 'gi');
    decodedText = decodedText.replace(regex, htmlEntities[entity]);
  });

  // Remover tags HTML comuns (br, p, div, etc.) e substituir por espaços ou quebras
  decodedText = decodedText
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(REGEX_TAG_DE_BLOCO, ' ')
    .replace(REGEX_TAG_EM_LINHA, '')
    .replace(/\s+/g, ' ') // Remove espaços múltiplos
    .trim(); // Remove espaços no início e fim

  return decodedText;
}

/**
 * Limpa e formata texto de informações complementares
 * Especificamente para uso no DANFE
 */
export function cleanInfoComplementar(text: string): string {
  if (!text) return text;

  const cleaned = decodeHtmlEntities(text);

  // Limpezas específicas para textos de NFe
  return cleaned
    .replace(/\s*\.\s*$/, '') // Remove ponto final isolado
    .replace(/\s{2,}/g, ' ') // Remove espaços duplos
    .trim();
}
