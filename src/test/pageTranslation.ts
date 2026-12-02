/**
 * Test double for in-page machine translation (Chrome / Google Translate).
 *
 * Translators replace every visible Text node with
 * `<font><font>translated</font></font>`, detaching the original Text node that
 * React still owns. If React later removes that node itself, or inserts a
 * sibling before it, the browser throws `NotFoundError: Failed to execute
 * 'removeChild' on 'Node'` (Sentry CHRONDLE-E). Call this between interactions
 * to model the translator catching up with React's latest commit.
 */
export function translatePage(root: Node = document.body): number {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);

  let translated = 0;
  for (const node of textNodes) {
    const parent = node.parentNode;
    if (!parent || !node.nodeValue?.trim() || parent.nodeName === "FONT") continue;
    const outer = document.createElement("font");
    const inner = document.createElement("font");
    inner.textContent = node.nodeValue;
    outer.appendChild(inner);
    parent.replaceChild(outer, node);
    translated += 1;
  }
  return translated;
}
