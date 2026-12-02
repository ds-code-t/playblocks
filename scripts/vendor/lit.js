// Entry for the vendored Lit bundle (window.pbLit), used by the Workbench, chat, and dashboard pages.
import { css, html, LitElement, nothing, render, svg } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

window.pbLit = { LitElement, html, css, svg, nothing, render, repeat, classMap, styleMap, live };
