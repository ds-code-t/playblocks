// A self-contained HTML report for one record.
import type { RunRecord } from '../records/index.ts';

const esc = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function recordHtml(r: RunRecord): string {
  const rows = (items: string[][]) =>
    items.map((c) => `<tr>${c.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('');
  const steps = rows(
    r.steps.map((s) => [esc(s.path), `${s.ms} ms`, s.ok ? 'ok' : `<b>failed</b> ${esc(s.err)}`]),
  );
  const errors = r.errors
    .map((e) => `<pre class="err">[${esc(e.scope)}] ${esc(e.loc ?? '')}\n${esc(e.msg)}</pre>`)
    .join('');
  const ents = rows(
    r.entities.map((e) => [esc(e.kind), esc(e.id), esc(e.step), esc(JSON.stringify(e.attrs ?? {}))]),
  );
  const logs = rows(r.logs.map((l) => [new Date(l.at).toISOString().slice(11, 23), esc(l.step), esc(l.msg)]));
  const shots = r.attachments
    .filter((a) => a.file && a.type.startsWith('image/'))
    .map(
      (a) =>
        `<figure><img src="${esc(a.file)}" alt="${esc(a.name)}"><figcaption>${esc(a.name)}</figcaption></figure>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.test.title)}</title>
<style>body{font:14px system-ui,sans-serif;margin:2rem;max-width:70rem;color:#1d2433}h1{font-size:1.4rem}
.s{display:inline-block;padding:.1rem .5rem;border-radius:4px;background:${r.ok ? '#d9f2e3' : '#fbe0e0'}}
table{border-collapse:collapse;width:100%;margin:.5rem 0 1.5rem}td{border-bottom:1px solid #e3e6ec;padding:.3rem .5rem;vertical-align:top}
pre.err{background:#fff4f4;padding:.6rem;white-space:pre-wrap}img{max-width:100%;border:1px solid #ccd}</style></head><body>
<h1>${esc(r.test.titlePath.join(' › '))}</h1>
<p><span class="s">${esc(r.status)}</span> ${r.ms} ms · retry ${r.retry} · ${esc(r.test.file)}:${r.test.line} · ${esc(r.startedAt)}</p>
<p>Record <code>${esc(r.id)}</code>${r.parent ? ` · branched from <code>${esc(r.parent)}</code>` : ''}${r.rerunOf ? ` · rerun of <code>${esc(r.rerunOf)}</code>` : ''}</p>
${r.trace ? `<p>Trace: <code>npx playwright show-trace ${esc(r.trace)}</code></p>` : ''}
<h2>Steps</h2><table>${steps || '<tr><td>none</td></tr>'}</table>
${errors ? `<h2>Errors</h2>${errors}` : ''}
<h2>Entities</h2><table>${ents || '<tr><td>none</td></tr>'}</table>
${logs ? `<h2>Logs</h2><table>${logs}</table>` : ''}${shots}
</body></html>`;
}
