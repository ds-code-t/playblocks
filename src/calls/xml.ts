// Small XML reader for SOAP and other XML responses: elements become objects,
// repeated elements become arrays, attributes are "@name", text is "#text" when
// mixed. Namespace prefixes are dropped from names. No DTDs or entities beyond
// the five predefined ones and numeric references.
import { PbError } from '../registry/index.ts';

type XNode = { name: string; attrs: Record<string, string>; children: (XNode | string)[] };

const ENT: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === '#')
      return String.fromCodePoint(
        e[1] === 'x' || e[1] === 'X' ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1)),
      );
    return ENT[e] ?? m;
  });
const local = (n: string) => n.slice(n.indexOf(':') + 1);

export function parseXmlTree(xml: string): XNode {
  const root: XNode = { name: '#root', attrs: {}, children: [] };
  const stack: XNode[] = [root];
  let i = 0;
  while (i < xml.length) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) {
      stack.at(-1)!.children.push(decode(xml.slice(i)));
      break;
    }
    if (lt > i) stack.at(-1)!.children.push(decode(xml.slice(i, lt)));
    if (xml.startsWith('<!--', lt)) {
      i = xml.indexOf('-->', lt) + 3;
    } else if (xml.startsWith('<![CDATA[', lt)) {
      const end = xml.indexOf(']]>', lt);
      stack.at(-1)!.children.push(xml.slice(lt + 9, end));
      i = end + 3;
    } else if (xml.startsWith('<?', lt) || xml.startsWith('<!', lt)) {
      i = xml.indexOf('>', lt) + 1;
    } else if (xml.startsWith('</', lt)) {
      const end = xml.indexOf('>', lt);
      const name = xml.slice(lt + 2, end).trim();
      const open = stack.pop();
      if (!open || open.name !== name) throw new PbError('E_INPUT', `XML: unexpected </${name}>`);
      i = end + 1;
    } else {
      const end = xml.indexOf('>', lt);
      if (end < 0) throw new PbError('E_INPUT', 'XML: unclosed tag');
      let tag = xml.slice(lt + 1, end);
      const selfClose = tag.endsWith('/');
      if (selfClose) tag = tag.slice(0, -1);
      const m = /^([^\s/>]+)/.exec(tag)!;
      const node: XNode = { name: m[1], attrs: {}, children: [] };
      for (const a of tag.slice(m[1].length).matchAll(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
        node.attrs[a[1]] = decode(a[3] ?? a[4]);
      }
      stack.at(-1)!.children.push(node);
      if (!selfClose) stack.push(node);
      i = end + 1;
    }
  }
  if (stack.length !== 1) throw new PbError('E_INPUT', `XML: <${stack.at(-1)!.name}> is not closed`);
  return root;
}

function toValue(n: XNode): unknown {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(n.attrs)) if (!k.startsWith('xmlns')) out[`@${local(k)}`] = v;
  const elems = n.children.filter((c): c is XNode => typeof c !== 'string');
  const text = n.children
    .filter((c): c is string => typeof c === 'string')
    .join('')
    .trim();
  if (!elems.length && !Object.keys(out).length) return text;
  for (const e of elems) {
    const k = local(e.name);
    const v = toValue(e);
    if (k in out) out[k] = Array.isArray(out[k]) ? [...(out[k] as unknown[]), v] : [out[k], v];
    else out[k] = v;
  }
  if (text) out['#text'] = text;
  return out;
}

/** Parse XML into a plain object keyed by local element names. */
export function parseXml(xml: string): Record<string, unknown> {
  const root = parseXmlTree(xml);
  const top = root.children.find((c): c is XNode => typeof c !== 'string');
  if (!top) throw new PbError('E_INPUT', 'XML: no root element');
  return { [local(top.name)]: toValue(top) };
}

export function escapeXml(s: string): string {
  return s.replace(
    /[<>&"']/g,
    (c) => `&${{ '<': 'lt', '>': 'gt', '&': 'amp', '"': 'quot', "'": 'apos' }[c]};`,
  );
}
