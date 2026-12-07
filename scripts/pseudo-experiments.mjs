// Research probe (not product code), 2026-12-07, for docs/research/pseudo-elements.md (Dan asked
// 2026-12-07 09:58). What do CSS pseudo-elements (::before, ::after, ::marker, ::placeholder,
// ::file-selector-button) show a person, and what can each reading path see of it?
//   computed style: getComputedStyle(el, '::before').content (and ::after, ::marker)
//   DOMSnapshot: pseudo nodes, their layout boxes and their layout text (Chrome only)
//   accessibility: Chrome's own tree (CDP Accessibility) and Playwright's ariaSnapshot / getByRole
//   text: textContent, innerText and Playwright getByText
// Then the cost per element on a 3,000-row page (Dan caps stress pages at 3,000 rows).
// The fixture is generic and written from scratch: each case imitates a pattern the common
// libraries use (Font Awesome, Pega pi, Ext JS x-, Kendo k-i-, AG Grid ag-icon, Bootstrap,
// Ant Design, MDC/Angular Material), with made-up code points where a library's exact one does
// not matter. No icon font is loaded: a private-use glyph draws as a box, which is enough here.
// Run: node scripts/pseudo-experiments.mjs [--rows 3000] [--no-firefox] [--json]
import { chromium, firefox } from "@playwright/test";

const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const ROWS = Number(arg("--rows", "3000"));
const JSON_OUT = process.argv.includes("--json");

// ---------- the cases ----------
// id, pattern (what it imitates), sees (what a person sees), css, html (one element marked data-t),
// find (the drawn text a getByText would look for), aria (role for getByRole), name (the name a
// person would give it, for getByRole).
const CASES = [
  {
    id: "fa-close",
    pattern:
      'Font Awesome 5 webfont: <i class="fas fa-times">, glyph in ::before (private use)',
    sees: "close icon",
    css: '.fas{font-family:"Font Awesome 5 Free";font-style:normal;font-weight:900}.fa-times::before{content:"\\f00d"}',
    html: '<button data-t><i class="fas fa-times"></i></button>',
    find: "",
    role: "button",
    name: "Close",
  },
  {
    id: "fa6-var",
    pattern:
      'Font Awesome 6 webfont: ::before{content:var(--fa)}, .fa-xmark{--fa:"\\f00d"}',
    sees: "close icon",
    css: '.fa-solid{font-style:normal}.fa-solid::before{content:var(--fa)}.fa-xmark{--fa:"\\f00d"}',
    html: '<button data-t><i class="fa-solid fa-xmark"></i></button>',
    find: "",
    role: "button",
    name: "Close",
  },
  {
    id: "alt-text",
    pattern: 'CSS content alt text: content:"\\f00d" / "Close"',
    sees: "close icon",
    css: '.ic-x::before{content:"\\f00d" / "Close"}',
    html: '<button data-t><i class="ic-x"></i></button>',
    find: "Close",
    role: "button",
    name: "Close",
  },
  {
    id: "pega-pi",
    pattern:
      'Pega UI-Kit/Cosmos icon font: <i class="pi pi-close"> (code point made up)',
    sees: "close icon",
    css: '.pi{font-family:"pi";font-style:normal}.pi-close::before{content:"\\e60b"}',
    html: '<button data-t class="pzhc pzbutton Icon"><i class="pi pi-close"></i></button>',
    find: "",
    role: "button",
    name: "Close",
  },
  {
    id: "extjs-tool",
    pattern:
      "Ext JS Triton tool: x-tool x-tool-close, glyph in ::before of the tool element",
    sees: "close icon",
    css: '.x-tool-tool-el{font-family:FontAwesome;display:inline-block;width:16px}.x-tool-close .x-tool-tool-el::before{content:"\\f00d"}',
    html: '<div data-t class="x-tool x-box-item x-tool-default x-tool-close" role="button" tabindex="0"><div class="x-tool-tool-el x-tool-img"></div></div>',
    find: "",
    role: "button",
    name: "Close",
  },
  {
    id: "extjs-glyph-btn",
    pattern: "Ext JS button with glyph icon (x-btn-glyph) and words",
    sees: 'save icon + "Save"',
    css: '.x-btn-glyph::before{content:"\\f0c7";font-family:FontAwesome}',
    html: '<a data-t class="x-btn x-btn-default-small" role="button" tabindex="0"><span class="x-btn-icon-el x-btn-glyph"></span><span class="x-btn-inner">Save</span></a>',
    find: "Save",
    role: "button",
    name: "Save",
  },
  {
    id: "kendo-font",
    pattern:
      'Kendo font icon: <span class="k-icon k-i-close"> (code point made up)',
    sees: "close icon",
    css: '.k-icon{font-family:WebComponentsIcons;font-style:normal}.k-i-close::before{content:"\\e11b"}',
    html: '<button data-t class="k-button k-button-icon"><span class="k-icon k-i-close"></span></button>',
    find: "",
    role: "button",
    name: "Close",
  },
  {
    id: "times-literal",
    pattern: 'close button drawn as ::after{content:"\\00d7"} (×)',
    sees: "×",
    css: '.closer::after{content:"\\00d7";font-size:20px}',
    html: '<button data-t class="closer"></button>',
    find: "×",
    role: "button",
    name: "Close",
  },
  {
    id: "material-ligature",
    pattern:
      'Material Icons ligature (no pseudo; for comparison): <span class="material-icons">close</span>',
    sees: "close icon",
    css: "",
    html: '<button data-t><span class="material-icons">close</span></button>',
    find: "close",
    role: "button",
    name: "Close",
  },
  {
    id: "bs-btn-close",
    pattern:
      "Bootstrap 5 .btn-close: background-image SVG, no pseudo (for comparison)",
    sees: "× (picture)",
    css: '.btn-close{width:1em;height:1em;background:url("data:image/svg+xml,%3csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3e%3cpath d=%27M1 1l14 14M15 1L1 15%27 stroke=%27%23000%27/%3e%3c/svg%3e") center/1em no-repeat;border:0}',
    html: '<button data-t class="btn-close" type="button"></button>',
    find: "×",
    role: "button",
    name: "Close",
  },
  {
    id: "required-after",
    pattern: 'required asterisk: label.required::after{content:" *"}',
    sees: "Email *",
    css: '.required::after{content:" *";color:#c00}',
    html: '<label data-t class="required" for="pe-email">Email</label><input id="pe-email">',
    find: "*",
    role: "textbox",
    name: "Email",
  },
  {
    id: "required-antd",
    pattern: 'Ant Design: .ant-form-item-required::before{content:"*"}',
    sees: "* Name",
    css: '.ant-form-item-required::before{display:inline-block;margin-inline-end:4px;color:#ff4d4f;content:"*"}',
    html: '<label data-t class="ant-form-item-required" for="pe-name" title="Name">Name</label><input id="pe-name">',
    find: "*",
    role: "textbox",
    name: "Name",
  },
  {
    id: "required-mdc",
    pattern:
      'MDC / Angular Material: .mdc-floating-label--required::after{content:"*"}',
    sees: "Phone*",
    css: '.mdc-floating-label--required::after{margin-left:1px;content:"*"}',
    html: '<label data-t class="mdc-floating-label mdc-floating-label--required" for="pe-phone">Phone</label><input id="pe-phone">',
    find: "*",
    role: "textbox",
    name: "Phone",
  },
  {
    id: "caret-border",
    pattern:
      "Bootstrap .dropdown-toggle::after: empty content, triangle drawn with borders",
    sees: "Actions ▾",
    css: '.dropdown-toggle::after{display:inline-block;margin-left:.255em;vertical-align:.255em;content:"";border-top:.3em solid;border-right:.3em solid transparent;border-bottom:0;border-left:.3em solid transparent}',
    html: '<button data-t class="dropdown-toggle">Actions</button>',
    find: "Actions",
    role: "button",
    name: "Actions",
  },
  {
    id: "chevron-text",
    pattern: 'accordion header with ::after{content:"\\25BE"} (▾)',
    sees: "Shipping ▾",
    css: '.acc::after{content:"\\25BE";float:right}',
    html: '<button data-t class="acc" aria-expanded="false">Shipping</button>',
    find: "▾",
    role: "button",
    name: "Shipping",
  },
  {
    id: "chevron-svg",
    pattern:
      "Bootstrap .accordion-button::after: empty content, chevron as background-image",
    sees: "Billing ⌄ (picture)",
    css: '.acc2::after{flex-shrink:0;width:1.25rem;height:1.25rem;margin-left:auto;content:"";display:inline-block;background-image:url("data:image/svg+xml,%3csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3e%3cpath d=%27M2 5l6 6 6-6%27 fill=%27none%27 stroke=%27%23000%27/%3e%3c/svg%3e");background-size:1.25rem}',
    html: '<button data-t class="acc2">Billing</button>',
    find: "Billing",
    role: "button",
    name: "Billing",
  },
  {
    id: "check-text",
    pattern:
      'custom checkbox: hidden input, span::after{content:"\\2713"} when checked',
    sees: "☑ Remember me",
    css: '.cb input{position:absolute;opacity:0}.cb span{display:inline-block;width:14px;height:14px;border:1px solid}.cb input:checked+span::after{content:"\\2713"}',
    html: '<label data-t class="cb"><input type="checkbox" checked><span></span> Remember me</label>',
    find: "✓",
    role: "checkbox",
    name: "Remember me",
  },
  {
    id: "check-border",
    pattern:
      "custom checkbox tick drawn with rotated borders (SLDS faux checkbox style)",
    sees: "☑ Subscribe",
    css: '.cb2 input{position:absolute;opacity:0}.cb2 span{display:inline-block;position:relative;width:14px;height:14px;border:1px solid}.cb2 input:checked+span::after{content:"";position:absolute;left:4px;top:1px;width:4px;height:8px;border:solid #000;border-width:0 2px 2px 0;transform:rotate(45deg)}',
    html: '<label data-t class="cb2"><input type="checkbox" checked><span></span> Subscribe</label>',
    find: "Subscribe",
    role: "checkbox",
    name: "Subscribe",
  },
  {
    id: "sort-text",
    pattern:
      'grid header sort arrow: th.sort-asc::after{content:" \\25B2"}, no aria-sort',
    sees: "Amount ▲",
    css: '.sort-asc::after{content:" \\25B2"}',
    html: '<table><thead><tr><th data-t class="sort-asc">Amount</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>',
    find: "▲",
    role: "columnheader",
    name: "Amount",
  },
  {
    id: "sort-ag",
    pattern:
      'AG Grid icon font: <span class="ag-icon ag-icon-asc"> (code point made up)',
    sees: "Amount ↑",
    css: '.ag-icon{font-family:agGridAlpine;font-style:normal}.ag-icon-asc::before{content:"\\f12f"}',
    html: '<div role="columnheader" data-t class="ag-header-cell"><span class="ag-header-cell-text">Price</span><span class="ag-sort-indicator-icon ag-sort-ascending-icon"><span class="ag-icon ag-icon-asc" role="presentation" unselectable="on"></span></span></div>',
    find: "Price",
    role: "columnheader",
    name: "Price",
  },
  {
    id: "badge-attr",
    pattern: "badge counter: ::after{content:attr(data-count)}",
    sees: "Inbox 3",
    css: ".notif::after{content:attr(data-count);margin-left:4px;padding:0 4px;border-radius:8px;background:#c00;color:#fff}",
    html: '<button data-t class="notif" data-count="3">Inbox</button>',
    find: "3",
    role: "button",
    name: "Inbox",
  },
  {
    id: "unit-literal",
    pattern: 'unit added as text: .price::after{content:" USD"}',
    sees: "120 USD",
    css: '.price::after{content:" USD"}',
    html: '<span data-t class="price">120</span>',
    find: "USD",
  },
  {
    id: "label-attr",
    pattern: 'responsive table: td::before{content:attr(data-label) ": "}',
    sees: "Amount: 120",
    css: '.rt td::before{content:attr(data-label) ": ";font-weight:bold}',
    html: '<table class="rt"><tbody><tr><td data-t data-label="Amount">120</td></tr></tbody></table>',
    find: "Amount",
  },
  {
    id: "breadcrumb",
    pattern: 'Bootstrap/SLDS breadcrumb separator: li+li::before{content:"/"}',
    sees: "Home / Orders",
    css: '.bc{list-style:none;display:flex;padding:0}.bc li+li::before{content:"/";padding:0 .5em}',
    html: '<ol class="bc"><li>Home</li><li data-t>Orders</li></ol>',
    find: "/",
  },
  {
    id: "tooltip-hover",
    pattern:
      "CSS-only tooltip: [data-tip]:hover::after{content:attr(data-tip)} (not hovered)",
    sees: "Help (tooltip on hover)",
    css: ".tip{position:relative}.tip:hover::after{content:attr(data-tip);position:absolute;top:100%;left:0;background:#333;color:#fff}",
    html: '<button data-t class="tip" data-tip="Opens the help page">Help</button>',
    find: "Opens the help page",
    role: "button",
    name: "Help",
  },
  {
    id: "tooltip-faded",
    pattern: "CSS-only tooltip always drawn but opacity:0 until hover",
    sees: "Info (tooltip on hover)",
    css: ".tip2{position:relative}.tip2::after{content:attr(data-tip);position:absolute;top:100%;left:0;opacity:0}.tip2:hover::after{opacity:1}",
    html: '<button data-t class="tip2" data-tip="More about pricing">Info</button>',
    find: "More about pricing",
    role: "button",
    name: "Info",
  },
  {
    id: "counter",
    pattern: 'numbered steps: li::before{content:"Step " counter(s) ": "}',
    sees: "Step 2: Pay",
    css: '.steps{counter-reset:s;list-style:none}.steps li{counter-increment:s}.steps li::before{content:"Step " counter(s) ": "}',
    html: '<ol class="steps"><li>Choose</li><li data-t>Pay</li></ol>',
    find: "Step 2",
  },
  {
    id: "marker",
    pattern: '::marker{content:"\\2714 "} on a list item',
    sees: "✔ Done",
    css: '.done li::marker{content:"\\2714  "}',
    html: '<ul class="done"><li data-t>Done</li></ul>',
    find: "✔",
  },
  {
    id: "placeholder",
    pattern: "::placeholder (text from the placeholder attribute)",
    sees: "Search orders (grey)",
    css: ".ph::placeholder{color:#888}",
    html: '<input data-t class="ph" placeholder="Search orders">',
    find: "Search orders",
    role: "textbox",
    name: "Search orders",
  },
  {
    id: "file-button",
    pattern:
      '::file-selector-button (browser words: "Choose File" / "Browse…")',
    sees: "Choose File  No file chosen",
    css: "",
    html: '<input data-t type="file" id="pe-file">',
    find: "Choose File",
    role: "button",
    name: "Choose File",
  },
  {
    id: "severity-glyph",
    pattern:
      'message whose only severity clue is ::before{content:"\\26A0  "} (⚠)',
    sees: "⚠ Payment declined",
    css: '.msg::before{content:"\\26A0  "}',
    html: '<div data-t class="msg">Payment declined</div>',
    find: "⚠",
  },
  {
    id: "severity-font",
    pattern:
      "message whose severity is a private-use glyph in ::before (FA exclamation-triangle)",
    sees: "⚠ Card expired",
    css: '.note .ic::before{content:"\\f071";font-family:"Font Awesome 5 Free"}',
    html: '<div data-t class="note"><span class="ic"></span> Card expired</div>',
    find: "",
  },
  {
    id: "status-dot",
    pattern: 'status dot: .s-on::before{content:"\\25CF";color:green}',
    sees: "● Online (green)",
    css: '.s-on::before{content:"\\25CF ";color:green}',
    html: '<span data-t class="s-on">Online</span>',
    find: "●",
  },
  {
    id: "hidden-pseudo",
    pattern: "pseudo with text but display:none (not drawn)",
    sees: "Plain",
    css: '.hp::after{content:" (secret)";display:none}',
    html: '<span data-t class="hp">Plain</span>',
    find: "secret",
  },
  {
    id: "invisible-pseudo",
    pattern: "pseudo with text but visibility:hidden (not drawn, takes room)",
    sees: "Plain",
    css: '.ip::after{content:" (ghost)";visibility:hidden}',
    html: '<span data-t class="ip">Plain</span>',
    find: "ghost",
  },
  {
    id: "quote",
    pattern: "UA quotes on <q> (content: open-quote)",
    sees: "“Hello”",
    css: "",
    html: "<p><q data-t>Hello</q></p>",
    find: "“",
  },
];

const fixture = () => `<!doctype html><html><head><meta charset="utf-8"><style>
body{font:14px sans-serif} section{margin:6px;padding:4px;border:1px dashed #ccc}
${CASES.map((c) => c.css).join("\n")}
</style></head><body>
${CASES.map((c) => `<section data-case="${c.id}">${c.html}</section>`).join("\n")}
</body></html>`;

// ---------- in-page reading ----------
function readCase(id) {
  const sec = document.querySelector(`[data-case="${id}"]`);
  const el = sec.querySelector("[data-t]");
  const pc = (e, p) => {
    try {
      const cs = getComputedStyle(e, p);
      return cs.content;
    } catch {
      return "error";
    }
  };
  const pseudos = {};
  // The element and its descendants (the icon is often an <i> inside the button).
  for (const e of [el, ...el.querySelectorAll("*")])
    for (const p of [
      "::before",
      "::after",
      "::marker",
      "::placeholder",
      "::file-selector-button",
    ]) {
      const v = pc(e, p);
      if (v && v !== "none" && v !== "normal")
        pseudos[
          `${e === el ? "el" : e.tagName.toLowerCase() + "." + (e.className || "")}${p}`
        ] = v;
    }
  return { text: el.textContent, inner: el.innerText, pseudos };
}

// ---------- Chrome: DOMSnapshot and the accessibility tree ----------
async function chromeReads(page) {
  const cdp = await page.context().newCDPSession(page);
  const snap = await cdp.send("DOMSnapshot.captureSnapshot", {
    computedStyles: ["display", "visibility", "opacity", "content"],
    includeDOMRects: true,
    includePaintOrder: true,
  });
  const S = snap.strings;
  const d = snap.documents[0];
  const N = d.nodes;
  const attrs = (i) => {
    const f = N.attributes[i] ?? [];
    const o = {};
    for (let k = 0; k + 1 < f.length; k += 2) o[S[f[k]]] = S[f[k + 1]];
    return o;
  };
  const pseudoOf = new Map();
  N.pseudoType?.index.forEach((x, k) =>
    pseudoOf.set(x, S[N.pseudoType.value[k]]),
  );
  const layoutOf = new Map();
  d.layout.nodeIndex.forEach((ni, li) => {
    if (!layoutOf.has(ni)) layoutOf.set(ni, []);
    layoutOf.get(ni).push(li);
  });
  const kids = new Map();
  N.parentIndex.forEach((p, i) => {
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(i);
  });
  // backendNodeId -> AX name (Chrome's own tree)
  await cdp.send("Accessibility.enable");
  const { nodes: ax } = await cdp.send("Accessibility.getFullAXTree");
  const axByBackend = new Map();
  for (const a of ax)
    if (a.backendDOMNodeId) axByBackend.set(a.backendDOMNodeId, a);
  const out = {};
  N.nodeName.forEach((nm, i) => {
    const a = attrs(i);
    if (!("data-t" in a)) return;
    const sec = (() => {
      for (let p = N.parentIndex[i]; p >= 0; p = N.parentIndex[p]) {
        const pa = attrs(p);
        if (pa["data-case"]) return pa["data-case"];
      }
    })();
    const found = [];
    const walk = (j, depth) => {
      for (const k of kids.get(j) ?? []) {
        if (pseudoOf.has(k)) {
          const lis = layoutOf.get(k) ?? [];
          // Layout text of the pseudo itself and of its anonymous children (mapped to it or below).
          const texts = [];
          const boxes = [];
          const collect = (m) => {
            for (const li of layoutOf.get(m) ?? []) {
              const t = d.layout.text?.[li];
              if (t !== undefined && t >= 0 && S[t]) texts.push(S[t]);
              const b = d.layout.bounds[li];
              boxes.push(b.map((v) => Math.round(v)).join(","));
            }
            for (const c of kids.get(m) ?? []) collect(c);
          };
          collect(k);
          const st = lis.length
            ? d.layout.styles[lis[0]].map((x) => S[x])
            : null;
          found.push({
            on: depth ? S[N.nodeName[j]].toLowerCase() : "el",
            pseudo: pseudoOf.get(k),
            laidOut: lis.length > 0,
            text: texts.join(""),
            box: boxes[0] ?? null,
            style: st
              ? {
                  display: st[0],
                  visibility: st[1],
                  opacity: st[2],
                  content: st[3],
                }
              : null,
          });
        } else if (N.nodeType[k] === 1 && depth < 3) walk(k, depth + 1);
      }
    };
    walk(i, 0);
    // Shadow (user-agent) pseudo parts: placeholder and file button live there.
    const ax1 = axByBackend.get(N.backendNodeId[i]);
    const axName = ax1?.name?.value;
    // For labels the interesting name is the control's.
    out[sec] = { snapPseudos: found, axRole: ax1?.role?.value, axName };
  });
  // Controls named by a label: find the input after the label.
  for (const c of CASES) {
    if (c.role !== "textbox" || !c.html.startsWith("<label")) continue;
    const id = /for="([^"]+)"/.exec(c.html)?.[1];
    const idx = N.nodeName.findIndex((_, i) => attrs(i).id === id);
    const a = axByBackend.get(N.backendNodeId[idx]);
    out[c.id].axControlName = a?.name?.value;
  }
  for (const c of CASES.filter((c) => c.id.startsWith("check-"))) {
    const idx = N.nodeName.findIndex((nm, i) => {
      if (S[nm] !== "INPUT") return false;
      for (let p = N.parentIndex[i]; p >= 0; p = N.parentIndex[p])
        if (attrs(p)["data-case"] === c.id) return true;
      return false;
    });
    out[c.id].axControlName = axByBackend.get(
      N.backendNodeId[idx],
    )?.name?.value;
  }
  const fileIdx = N.nodeName.findIndex((_, i) => attrs(i).id === "pe-file");
  // The UA shadow of the file input: its button text.
  const uaText = [];
  const walkUA = (j) => {
    for (const k of kids.get(j) ?? []) {
      if (N.nodeType[k] === 3 && S[N.nodeValue[k]]?.trim())
        uaText.push(S[N.nodeValue[k]]);
      walkUA(k);
    }
  };
  walkUA(fileIdx);
  out["file-button"].uaShadowText = uaText.join(" | ");
  await cdp.detach();
  return out;
}

// ---------- one browser ----------
async function runCases(browser, engine) {
  const page = await browser.newPage();
  await page.setContent(fixture());
  const rows = [];
  const chrome = engine === "chrome" ? await chromeReads(page) : {};
  for (const c of CASES) {
    const sec = page.locator(`[data-case="${c.id}"]`);
    const r = await page.evaluate(readCase, c.id);
    let getByText = await sec.getByText(c.find).count();
    let getByRole;
    if (c.role)
      getByRole = await sec.getByRole(c.role, { name: c.name }).count();
    let aria = "";
    try {
      aria = (await sec.ariaSnapshot()).replace(/\n\s*/g, " / ");
    } catch (e) {
      aria = `error ${e.message.split("\n")[0]}`;
    }
    rows.push({
      id: c.id,
      ...r,
      getByText,
      getByRole,
      aria,
      ...(chrome[c.id] ?? {}),
    });
  }
  await page.close();
  return rows;
}

// ---------- cost on a 3,000-row page ----------
const bigPage = (
  rows,
  withPseudo,
) => `<!doctype html><html><head><meta charset="utf-8"><style>
body{font:13px sans-serif}
${
  withPseudo
    ? `.fas::before{content:"\\f303"} .closer::after{content:"\\00d7"} .s-on::before{content:"\\25CF "}
th.sort-asc::after{content:" \\25B2"} td[data-label]::before{content:attr(data-label) ": "}
.price::after{content:" USD"} .notif::after{content:attr(data-count)}`
    : ""
}
</style></head><body>
<table><thead><tr><th class="sort-asc">Name</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>
${Array.from(
  { length: rows },
  (_, i) =>
    `<tr><td data-label="Name">Row ${i}</td><td><span class="price">${(i * 7) % 1000}</span></td><td><span class="s-on">Online</span></td><td><button class="edit"><i class="fas fa-pen"></i></button><button class="closer"></button><button class="notif" data-count="${i % 9}">Inbox</button></td></tr>`,
).join("")}
</tbody></table></body></html>`;

function costInPage() {
  const all = [...document.querySelectorAll("body *")];
  const t0 = performance.now();
  let withContent = 0;
  for (const e of all)
    for (const p of ["::before", "::after"]) {
      const v = getComputedStyle(e, p).content;
      if (v !== "none" && v !== "normal") withContent++;
    }
  const tAll = performance.now() - t0;
  // Only candidates: elements with no words of their own or no element children (leaves),
  // and buttons, labels, headers; the ones a name, look or severity reading would ask about.
  const cand = all.filter(
    (e) =>
      !e.children.length ||
      !(e.textContent ?? "").trim() ||
      e.matches("button, [role=button], label, th, [role=columnheader]"),
  );
  const t1 = performance.now();
  let c2 = 0;
  for (const e of cand)
    for (const p of ["::before", "::after"]) {
      const v = getComputedStyle(e, p).content;
      if (v !== "none" && v !== "normal") c2++;
    }
  const tCand = performance.now() - t1;
  // Baseline: own computed style of every element (what a walker reads anyway).
  const t2 = performance.now();
  let x = 0;
  for (const e of all) x += getComputedStyle(e).display.length;
  const tOwn = performance.now() - t2;
  return {
    elements: all.length,
    withContent,
    allMs: tAll,
    perElementUs: (tAll / all.length) * 1000,
    candidates: cand.length,
    candMs: tCand,
    candPerElementUs: (tCand / cand.length) * 1000,
    ownStyleMs: tOwn,
    x,
  };
}

const median = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];

async function runCost(browser, engine) {
  const out = {};
  for (const withPseudo of [true, false]) {
    const page = await browser.newPage();
    await page.setContent(bigPage(ROWS, withPseudo));
    const runs = [];
    for (let k = 0; k < 3; k++) runs.push(await page.evaluate(costInPage));
    const r = {
      elements: runs[0].elements,
      pseudoWithContent: runs[0].withContent,
      allMs: median(runs.map((x) => x.allMs)),
      perElementUs: median(runs.map((x) => x.perElementUs)),
      candidates: runs[0].candidates,
      candMs: median(runs.map((x) => x.candMs)),
      ownStyleMs: median(runs.map((x) => x.ownStyleMs)),
    };
    if (engine === "chrome") {
      const cdp = await page.context().newCDPSession(page);
      const snaps = [];
      let pseudoNodes = 0;
      let pseudoText = 0;
      let readMs = 0;
      let bytes = 0;
      for (let k = 0; k < 3; k++) {
        const t = performance.now();
        const s = await cdp.send("DOMSnapshot.captureSnapshot", {
          computedStyles: [
            "display",
            "visibility",
            "opacity",
            "color",
            "font-size",
          ],
          includeDOMRects: true,
          includePaintOrder: true,
        });
        snaps.push(performance.now() - t);
        bytes = JSON.stringify(s).length;
        // Reading the pseudo text out of the reply, Node side.
        const t2 = performance.now();
        const d = s.documents[0];
        const isPseudo = new Set(d.nodes.pseudoType?.index ?? []);
        const parent = d.nodes.parentIndex;
        pseudoNodes = isPseudo.size;
        let n = 0;
        d.layout.nodeIndex.forEach((ni, li) => {
          const t3 = d.layout.text[li];
          if (t3 >= 0 && (isPseudo.has(ni) || isPseudo.has(parent[ni]))) n++;
        });
        pseudoText = n;
        readMs = performance.now() - t2;
      }
      r.snapshotMs = median(snaps);
      r.snapshotBytes = bytes;
      r.snapshotPseudoNodes = pseudoNodes;
      r.snapshotPseudoTextBoxes = pseudoText;
      r.snapshotPseudoReadMs = readMs;
      await cdp.detach();
    }
    out[withPseudo ? "withPseudo" : "noPseudo"] = r;
    await page.close();
  }
  return out;
}

// ---------- the page's own stylesheet as the icon name map ----------
// An icon font's CSS names each glyph: .fa-xmark::before{content:"\f00d"}. Reading the page's own
// rules once gives code point -> class name with nothing licensed shipped. Cost of that one pass on
// a sheet the size of an icon font's (2,000 rules), and the lookup it gives.
const sheetPage =
  () => `<!doctype html><html><head><meta charset="utf-8"><style>
${Array.from({ length: 2000 }, (_, i) => `.ic-name${i}::before{content:"\\${(0xe000 + i).toString(16)}"}`).join("\n")}
.fa-solid::before{content:var(--fa)} .fa-xmark{--fa:"\\f00d"} .fa-gear{--fa:"\\f013"}
</style></head><body><i class="ic-name1500"></i><i class="fa-solid fa-xmark"></i></body></html>`;

function sheetMap() {
  const t0 = performance.now();
  const byChar = new Map();
  const byVar = new Map();
  // Custom property values keep their source text ("\\f00d"): undo CSS escapes.
  const unesc = (v) =>
    v
      .trim()
      .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, h) =>
        String.fromCodePoint(parseInt(h, 16)),
      );
  const walk = (rules) => {
    for (const r of rules) {
      if (r.cssRules && !r.selectorText) walk(r.cssRules);
      if (!r.selectorText || !r.style) continue;
      const c = r.style.getPropertyValue("content");
      const m = /^["'](.)["']$/u.exec(c.trim());
      if (m && /::?before|::?after/.test(r.selectorText))
        byChar.set(m[1], r.selectorText);
      for (let k = 0; k < r.style.length; k++) {
        const p = r.style[k];
        if (!p.startsWith("--")) continue;
        const v = /^["'](.)["']$/u.exec(unesc(r.style.getPropertyValue(p)));
        if (v) byVar.set(v[1], r.selectorText);
      }
    }
  };
  let rules = 0;
  for (const sh of document.styleSheets) {
    try {
      rules += sh.cssRules.length;
      walk(sh.cssRules);
    } catch {
      /* cross-origin sheet: not readable here */
    }
  }
  const build = performance.now() - t0;
  const ask = (el) => {
    const ch = getComputedStyle(el, "::before").content.replace(/^"|"$/g, "");
    return byChar.get(ch) ?? byVar.get(ch);
  };
  const t1 = performance.now();
  const a = ask(document.querySelector(".ic-name1500"));
  const b = ask(document.querySelector(".fa-xmark"));
  return { rules, buildMs: build, lookupMs: performance.now() - t1, a, b };
}

// ---------- main ----------
const engines = [["chrome", () => chromium.launch({ channel: "chrome" })]];
if (!process.argv.includes("--no-firefox"))
  engines.push(["firefox", () => firefox.launch()]);
const result = { rows: ROWS, engines: {} };
for (const [engine, launch] of engines) {
  const browser = await launch();
  result.engines[engine] = {
    version: browser.version(),
    cases: await runCases(browser, engine),
    cost: await runCost(browser, engine),
    sheet: await (async () => {
      const p = await browser.newPage();
      await p.setContent(sheetPage());
      const r = await p.evaluate(sheetMap);
      await p.close();
      return r;
    })(),
  };
  await browser.close();
}

if (JSON_OUT) {
  console.log(JSON.stringify(result, null, 2));
} else {
  const esc = (s) =>
    String(s ?? "")
      .replace(
        /[-]/g,
        (ch) => `<U+${ch.codePointAt(0).toString(16).toUpperCase()}>`,
      )
      .replace(/\n/g, " ");
  for (const [engine, r] of Object.entries(result.engines)) {
    console.log(`\n=== ${engine} ${r.version} ===`);
    for (const c of r.cases) {
      console.log(
        `\n[${c.id}] text=${JSON.stringify(esc(c.text))} inner=${JSON.stringify(esc(c.inner))}`,
      );
      console.log(`  computed: ${esc(JSON.stringify(c.pseudos))}`);
      console.log(
        `  getByText(find)=${c.getByText} getByRole(name)=${c.getByRole ?? "-"} aria: ${esc(c.aria)}`,
      );
      if (c.snapPseudos)
        console.log(
          `  snapshot: ${esc(JSON.stringify(c.snapPseudos))} ax: ${c.axRole} ${JSON.stringify(esc(c.axName))}${c.axControlName !== undefined ? ` control ${JSON.stringify(esc(c.axControlName))}` : ""}${c.uaShadowText ? ` uaShadow ${JSON.stringify(c.uaShadowText)}` : ""}`,
        );
    }
    console.log(`\ncost (${ROWS} rows): ${JSON.stringify(r.cost, null, 1)}`);
    console.log(`stylesheet as name map: ${JSON.stringify(r.sheet)}`);
  }
}
