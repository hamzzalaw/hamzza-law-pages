// The document types the server accepts. The server is the authority: its
// refusal names exactly these five (PDF، JPG، PNG، DOC، DOCX). The UI keeps one
// list and derives both the input's `accept` attribute and the Arabic sentence
// next to the button from it, so a label can never promise less than the server
// takes — or more.
export const DOC_ACCEPT = ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx'] as const;

const DOC_WORD: Record<string, string> = {
  '.pdf': 'PDF',
  '.jpg': 'JPG',
  '.jpeg': 'JPG',
  '.png': 'PNG',
  '.doc': 'DOC',
  '.docx': 'DOCX',
};

export const DOC_ACCEPT_ATTR = DOC_ACCEPT.join(',');

export const DOC_ALLOWED_LABEL = Array.from(new Set(DOC_ACCEPT.map((e) => DOC_WORD[e] ?? e.toUpperCase()))).join('، ');
