// Pull box geometry out of a viewer HTML file without printing the screenshot.
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync(process.argv[2], 'utf8');
const stage = /#stage\{[^}]*width:(\d+)px;height:(\d+)px/.exec(html);
const boxes = [...html.matchAll(/style="left:([\d.]+)px;top:([\d.]+)px;width:([\d.]+)px;height:([\d.]+)px" data-i="([^"]*)"/g)].map(
  (m) => {
    const i = JSON.parse(m[5].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
    return {
      ref: i.ref,
      role: i.role,
      name: i.name,
      level: i.level,
      states: i.states,
      x: Number(m[1]),
      y: Number(m[2]),
      w: Number(m[3]),
      h: Number(m[4]),
    };
  },
);
const out = {
  stage: stage ? { w: Number(stage[1]), h: Number(stage[2]) } : null,
  boxCount: boxes.length,
  negative: boxes.filter((b) => b.x < 0 || b.y < 0).map((b) => b.ref),
  boxes,
};
const dest = process.argv[3];
if (dest) writeFileSync(dest, JSON.stringify(out, null, 2));
const interesting = boxes.filter(
  (b) =>
    (b.role === 'menuitem' && ['File', 'Edit', 'View'].includes(b.name)) ||
    (b.role === 'textbox' && /editor/i.test(b.name)) ||
    (b.role === 'button' && ['Minimize', 'Maximize', 'Close'].includes(b.name)),
);
console.log(JSON.stringify({ stage: out.stage, boxCount: out.boxCount, negative: out.negative.length, interesting }, null, 2));
