# Verilog hardware explorer

## 2026-12-13 · Interactive examples throughout the lessons

The baseline is the seven-model [explorer](circuit.html) captured immediately before this change. Six lessons still used 41 PNG schematics in 50 places. The new examples share controls for related arithmetic, bitwise, shift and AND-gate comparisons. They add 34 models in 43 lesson locations. Repeated examples use the same model with independent inputs.

### Lesson integration

Module 011 previously used a static flip-flop.

```markdown
![dff](images/dff.png){width=30%}
```

It now opens the corresponding interactive circuit. The compact frame measures the controls and drawing separately so students have room to edit inputs when controls wrap. Its height stays independent of zoom and table length.

```html
<iframe class="asm-frame hardware compact" src="embed/circuit.html?example=dff" title="A D flip-flop interactive circuit" loading="lazy"></iframe>
```

Previously the example scripts in `circuit.html` ended here.

```html
<script defer src="testbench.js"></script>
</head>
```

The new scripts use the same drawing helpers, signal probes and history controls. A shared gate symbol helper draws the introductory circuits.

```html
<script defer src="testbench.js"></script>
<script defer src="fundamentals.js"></script>
<script defer src="operators.js"></script>
<script defer src="combinational.js"></script>
<script defer src="sequential.js"></script>
<script defer src="arrays.js"></script>
</head>
```

### Behavior between clock edges

Previously a toggle updated the input and redrew the diagram.

```js
inputs[name] ^= 1;
syncToggle(el,inputs[name]);
render();
```

Now changes pass through `applyInputs` in [circuit.js](circuit.js). The latch can track data while open, and the active-low clear acts immediately. The swap and up/down examples let students choose starting values at edge zero. Clock history keeps those initial conditions separate from input ports.

```js
function applyInputs() {
  if (seeds.length && !edges.length) q = model.initial(inputs);
  if (model.settle) q = model.settle(q,inputs);
  render();
}
```

### Function tables

Previously each table varied one selector.

```js
const key = model.choices ? Object.keys(model.choices)[0] : 'sel';
```

Each model can now choose which inputs to vary. Small gates default to all one-bit combinations. The table keeps its headings visible as it scrolls to the selected row. The eight-input examples use two columns on narrow screens.

```js
const tableKey = model.tableKey ?? Object.keys(model.choices || {})[0];
const keys = tableKey ? [].concat(tableKey) : Object.keys(inputs).filter(k => model.widths[k] === 1);
const hasTable = clocked || (tableKey !== false && !model.settle && keys.length > 0);
```

### Verification and limits

- Rendered all 13 pages. Checked the 50 hardware embeds, five ASM embeds, ten waveform references and course search links.
- Exercised all 34 new models at `http://127.0.0.1:8791/pages/verilogCrashCourse/`. Rechecked the reset wiring, function-table scrolling and 390-pixel register bank at `http://127.0.0.1:8792/pages/verilogCrashCourse/`. Both preview servers have been stopped.
- Node tests checked operator widths, mux selection, latch transitions, counter rollover, register swaps, memory read-before-write and independent lanes. The browser reported a MutationObserver error during navigation away from iframe pages, including the unchanged ASM lesson. No control failures were observed.
- Follow-up on the `MutationObserver` error. The preview browser also reproduced it with three plain iframes on a script-free page. Both courses now use [the shared frame loader](../../ASM/files/embeds/asm-frames.html) to start nearby simulators one at a time. All 55 Verilog and 16 ASM embeds loaded without console errors or warnings in the local preview.
- These are JavaScript models. For invalid feedback, students can try a candidate value and see why it cannot settle. The two-writer example flags a race when the values disagree. Neither demonstration predicts physical timing.
