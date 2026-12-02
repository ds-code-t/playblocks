// Entry for the vendored CodeMirror bundle (window.pbCodeMirror).
import { EditorView, basicSetup } from 'codemirror';
import { EditorState } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { xml } from '@codemirror/lang-xml';
import { yaml } from '@codemirror/lang-yaml';

const langs = { code: () => javascript({ typescript: true }), json, xml, yaml };

/** Put an editor in place of a textarea; the textarea keeps the value (and stays the source of truth). */
function attach(textarea, lang = 'code') {
  textarea.hidden = true;
  const host = document.createElement('div');
  host.className = 'cm-host';
  textarea.after(host);
  const view = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: textarea.value,
      extensions: [
        basicSetup,
        (langs[lang] ?? langs.code)(),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) textarea.value = u.state.doc.toString();
        }),
      ],
    }),
  });
  return {
    view,
    set(text, nextLang) {
      if (nextLang && nextLang !== lang) {
        lang = nextLang;
        view.setState(
          EditorState.create({
            doc: text,
            extensions: [
              basicSetup,
              (langs[lang] ?? langs.code)(),
              EditorView.updateListener.of((u) => {
                if (u.docChanged) textarea.value = u.state.doc.toString();
              }),
            ],
          }),
        );
      } else view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
      textarea.value = text;
    },
  };
}

window.pbCodeMirror = { attach };
