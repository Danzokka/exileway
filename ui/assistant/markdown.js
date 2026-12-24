/* minimal Markdown: the text is escaped first, and only https becomes a link */
const mdInline = t => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
const MD_BLOCK = /^(```|#{1,4}\s|\s*[-*]\s|\s*\d+[.)]\s|\s*\||\s*>\s?)/;

function markdown(source) {
  const out = [], lines = source.split('\n'); let i = 0;
  const take = test => { const got = []; while (i < lines.length && test(lines[i])) got.push(lines[i++]); return got; };
  const list = (tag, mark, attrs = '') => `<${tag}${attrs}>${take(x => mark.test(x)).map(x => `<li>${mdInline(x.replace(mark, ''))}</li>`).join('')}</${tag}>`;
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) { i++; out.push(`<pre>${esc(take(x => !/^```/.test(x)).join('\n'))}</pre>`); i++; }
    else if (/^\s*\|/.test(line)) {
      const rows = take(x => /^\s*\|/.test(x)).filter(r => !/^\s*\|[\s:|-]+\|?\s*$/.test(r)).map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => mdInline(c.trim())));
      if (rows.length) out.push(`<div class="tbl"><table><thead><tr>${rows[0].map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    }
    else if (/^#{1,4}\s/.test(line)) { out.push(`<h3>${mdInline(line.replace(/^#+\s/, ''))}</h3>`); i++; }
    else if (/^\s*[-*]\s/.test(line)) out.push(list('ul', /^\s*[-*]\s/));
    else if (/^\s*\d+[.)]\s/.test(line)) out.push(list('ol', /^\s*\d+[.)]\s/, ` start="${parseInt(line, 10)}"`));
    else if (/^\s*>/.test(line)) out.push(`<blockquote>${take(x => /^\s*>/.test(x)).map(x => mdInline(x.replace(/^\s*>\s?/, ''))).join('<br>')}</blockquote>`);
    else if (!line.trim()) i++;
    else { const text = take(x => x.trim() && !MD_BLOCK.test(x)); out.push(`<p>${mdInline(text.length ? text.join(' ') : lines[i++])}</p>`); }
  }
  return out.join('');
}

/* blocks end at a blank line outside a code fence, so finished ones are never drawn again */
function mdBlocks(text) {
  const blocks = []; let block = [], fenced = false;
  for (const line of text.split('\n')) {
    if (/^```/.test(line)) fenced = !fenced;
    if (!line.trim() && !fenced) { if (block.length) blocks.push(block.join('\n')); block = []; } else block.push(line);
  }
  if (block.length) blocks.push(block.join('\n'));
  return blocks;
}
/* closes what the agent is still writing, so half a mark never shows */
function mdTail(block) {
  if (/^```/.test(block)) return block;
  const text = block.replace(/\[([^\]]*)(\](\([^)]*)?)?$/, '$1').replace(/\*$/, m => (block.match(/\*\*/g) || []).length % 2 ? '' : m);
  return (text.match(/\*\*/g) || []).length % 2 ? `${text.trimEnd()}**`.replace(/\*\*\*\*$/, '') : text;
}
function paintText(box, text, open) {
  const blocks = mdBlocks(text);
  while (box.children.length > blocks.length) box.lastChild.remove();
  blocks.forEach((block, i) => {
    const source = open && i === blocks.length - 1 ? mdTail(block) : block, el = box.children[i] || box.appendChild(document.createElement('div'));
    if (el.source !== source) { el.source = source; el.innerHTML = markdown(source); }
  });
}
