/**
 * Test double for in-page machine translation (Chrome / Google Translate).
 *
 * Translators replace every visible Text node with
 * `<font><font>translated</font></font>`, detaching the original Text node that
 * React still owns. If React later removes that node itself, or inserts a
 * sibling before it, the browser throws `NotFoundError: Failed to execute
 * 'removeChild' on 'Node'` (Sentry CHRONDLE-E). Like real translators, text
 * inside `translate="no"` / `.notranslate` is left alone.
 */

const SKIP_SELECTOR = '[translate="no"], .notranslate, script, style, font';

function translatableTextNodes(root: Node): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.nodeValue?.trim() && !node.parentElement?.closest(SKIP_SELECTOR)) nodes.push(node);
  }
  return nodes;
}

function replaceWithTranslation(node: Text, text: string): boolean {
  const parent = node.parentNode;
  if (!parent) return false;
  const outer = document.createElement("font");
  const inner = document.createElement("font");
  inner.textContent = text;
  outer.appendChild(inner);
  parent.replaceChild(outer, node);
  return true;
}

/**
 * Translate the page synchronously: models the translator catching up with
 * React's latest commit. Returns how many Text nodes were replaced.
 */
export function translatePage(root: Node = document.body): number {
  return translatableTextNodes(root).filter((node) => replaceWithTranslation(node, node.nodeValue!))
    .length;
}

/**
 * Start an asynchronous translation: reads the page now, writes later. Real
 * translators fetch translations over the network, so by the time `land()`
 * runs React may have moved on; the translation still paints the text it read
 * when it started (a stale value). Returns how many nodes were replaced.
 */
export function beginPageTranslation(root: Node = document.body): { land: () => number } {
  const snapshot = translatableTextNodes(root).map((node) => ({ node, text: node.nodeValue! }));
  return {
    land: () => snapshot.filter(({ node, text }) => replaceWithTranslation(node, text)).length,
  };
}
