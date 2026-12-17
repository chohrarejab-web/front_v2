const ALLOWED_TAGS = new Set([
  'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S',
  'H1', 'H2', 'H3', 'UL', 'OL', 'LI',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
  'BLOCKQUOTE', 'HR', 'SPAN', 'DIV'
]);

const ALLOWED_ATTRS = new Set(['colspan', 'rowspan', 'dir', 'style']);

export function isHtmlContent(val) {
  if (!val || typeof val !== 'string') return false;
  return /<(p|h[1-6]|ul|ol|li|strong|em|u|table|tr|td|th|br|div)\b/i.test(val);
}

/**
 * Sanitizes rich clinical HTML strictly to safe formatting tags & alignment styles.
 */
export function sanitizeClinicalHtml(raw) {
  if (!raw || typeof raw !== 'string') return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return raw.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(raw, 'text/html');

  const cleanNode = (node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === 1) {
        const tag = child.tagName.toUpperCase();
        if (!ALLOWED_TAGS.has(tag)) {
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT') {
            child.remove();
          } else {
            // Unwrap disallowed tag while keeping safe children
            cleanNode(child);
            while (child.firstChild) {
              node.insertBefore(child.firstChild, child);
            }
            child.remove();
          }
          continue;
        }
        // Strip unsafe attributes
        for (const attr of Array.from(child.attributes)) {
          const name = attr.name.toLowerCase();
          if (!ALLOWED_ATTRS.has(name)) {
            child.removeAttribute(attr.name);
          } else if (name === 'style') {
            // Allow only text-align
            const m = String(attr.value || '').match(/text-align\s*:\s*(left|right|center|justify)/i);
            if (m) {
              child.setAttribute('style', `text-align: ${m[1].toLowerCase()}`);
            } else {
              child.removeAttribute('style');
            }
          }
        }
        cleanNode(child);
      }
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}

/**
 * Converts rich clinical HTML into clean readable plain text (for .txt export / summaries).
 */
export function clinicalHtmlToPlainText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  if (!isHtmlContent(raw)) return raw;
  return raw
    .replace(/<\/(p|h[1-6]|div|tr|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
