/* Yugor Desk Markdown: offline, deliberately restricted, never executes user HTML. */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const href = raw => {
    try { const u = new URL(raw); return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname ? u.href : null; }
    catch { return null; }
  };
  function inline(s, depth=0) {
    s=String(s??'');
    if(depth>5)return esc(s);
    const token=/`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)|(\*\*|__)([^\n]+?)\4|(\*|_)([^*_\n]+?)\6|~~([^\n]+?)~~/g;
    let output='',from=0,m;
    while((m=token.exec(s))){
      // Backslash before a token escapes it; show the text, not markup.
      if(m.index>0 && s[m.index-1]==='\\')continue;
      output+=esc(s.slice(from,m.index));
      if(m[1]!==undefined)output+='<code>'+esc(m[1])+'</code>';
      else if(m[2]!==undefined){const url=href(m[3]);output+=url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${inline(m[2],depth+1)}</a>`:esc(m[0]);}
      else if(m[4]!==undefined)output+='<strong>'+inline(m[5],depth+1)+'</strong>';
      else if(m[6]!==undefined)output+='<em>'+inline(m[7],depth+1)+'</em>';
      else if(m[8]!==undefined)output+='<del>'+inline(m[8],depth+1)+'</del>';
      from=token.lastIndex;
    }
    return output+esc(s.slice(from));
  }
  const unordered = line => /^\s{0,3}[-*+]\s+(.+)$/.exec(line);
  const ordered = line => /^\s{0,3}\d+[.)]\s+(.+)$/.exec(line);
  const fenced = line => /^\s{0,3}(`{3,}|~{3,})([\w+-]*)\s*$/.exec(line);
  const special = line => /^\s{0,3}(#{1,6})\s+/.test(line)||/^\s{0,3}>\s?/.test(line)||unordered(line)||ordered(line)||fenced(line)||/^\s{0,3}(?:---+|\*\*\*+|___+)\s*$/.test(line);
  function render(markdown) {
    const lines=String(markdown??'').replace(/\r\n?/g,'\n').split('\n');
    const out=[];
    for(let i=0;i<lines.length;){
      const line=lines[i];
      if(!line.trim()){i++;continue;}
      const f=fenced(line);
      if(f){const marker=f[1][0],min=f[1].length,content=[];i++;while(i<lines.length&&!new RegExp('^\\s{0,3}'+(marker==='`'?'`':'~')+'{'+min+',}\\s*$').test(lines[i]))content.push(lines[i++]);if(i<lines.length)i++;out.push('<pre><code>'+esc(content.join('\n'))+'</code></pre>');continue;}
      const heading=/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
      if(heading){const size=heading[1].length;out.push(`<h${size}>${inline(heading[2])}</h${size}>`);i++;continue;}
      if(/^\s{0,3}(?:---+|\*\*\*+|___+)\s*$/.test(line)){out.push('<hr>');i++;continue;}
      if(/^\s{0,3}>\s?/.test(line)){const quote=[];while(i<lines.length&&/^\s{0,3}>\s?/.test(lines[i]))quote.push(lines[i++].replace(/^\s{0,3}>\s?/,''));out.push('<blockquote><p>'+quote.map(v=>inline(v)).join('<br>')+'</p></blockquote>');continue;}
      const li=unordered(line)||ordered(line);
      if(li){const order=!!ordered(line),items=[];while(i<lines.length){const m=order?ordered(lines[i]):unordered(lines[i]);if(!m)break;items.push('<li>'+inline(m[1])+'</li>');i++;}const tag=order?'ol':'ul';out.push(`<${tag}>${items.join('')}</${tag}>`);continue;}
      const para=[line];i++;while(i<lines.length&&lines[i].trim()&&!special(lines[i]))para.push(lines[i++]);out.push('<p>'+para.map(v=>inline(v)).join('<br>')+'</p>');
    }
    return out.join('') || '<p class="md-placeholder">Nothing to preview yet.</p>';
  }
  window.YugorMarkdown={render};
})();
