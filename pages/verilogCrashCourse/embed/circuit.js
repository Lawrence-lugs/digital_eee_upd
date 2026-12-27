'use strict';

// The course models share the drawing conventions of the ASM hardware explorer.
// next(q, inputs) returns a new register snapshot. Drawing never clocks a model.
const designs = Object.create(null);
const bin = (n, width) => n.toString(2).padStart(width, '0');
const bit = (n, i) => (n >>> i) & 1;
const escapeSVG = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;');
let art = '';
function text(x,y,t,style='') {
  art += `<text x="${x}" y="${y}" class="${style}">${escapeSVG(t)}</text>`;
}
function shape(d,style='wire') {
  art += `<path d="${d}" class="${style}"/>`;
}
function box(x,y,w,h,style,r=5) {
  art += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${style}"/>`;
}
function wire(d,v,bus=false) {
  shape(d,'wire'+(bus?' bus':v?' hi':''));
}
function arrow(d,active=false) {
  art += `<path d="${d}" class="wire${active?' active-path':''}" marker-end="url(#${active?'active':'arrow'})"/>`;
}
function dot(x,y,active=false) {
  art += `<circle cx="${x}" cy="${y}" r="4" fill="${active?'#00806c':'#536980'}"/>`;
}
function probe(hint) {
  art += `<g tabindex="0" class="tap" role="img" aria-label="${escapeSVG(hint)}"><title>${escapeSVG(hint)}</title>`;
}
function end() { art += '</g>'; }
function pin(x,y,w,name,value,description='',bits=1) {
  const label = value === undefined ? name : name + (name.includes(' ')?' → ':' ') + value;
  probe(description || (Number.isInteger(value) ? name+' = '+value+' · '+bin(value,bits)+'₂' : label));
  box(x,y-12,w,24,'pin'+(value===1 && bits===1?' on':''),4);
  text(x+w/2,y,label,label.length*9>w-6?'compact':'pintext');
  end();
}
function band(y,label,subtitle) {
  box(12,y,936,30,'band',4);
  text(25,y+16,label,'section');
  text(210,y+16,subtitle,'sub');
}

// Input wires meet the left edge at quarter and three-quarter height.
function logicGate(kind,x,y,w,h,hint) {
  probe(hint || kind.toUpperCase());
  const mid = y + h/2;
  if (kind === 'and') {
    shape(`M${x} ${y}h${w/2}a${w/2} ${h/2} 0 0 1 0 ${h}h${-w/2}Z`, 'gate');
  } else if (kind === 'not') {
    const r = Math.min(h/9,w/10);
    shape(`M${x} ${y}L${x+w-2*r} ${mid}L${x} ${y+h}Z M${x+w-2*r} ${mid}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`, 'gate');
  } else {
    const offset = kind === 'xor' ? w*.1 : 0;
    const left = x + offset;
    const curve = `q${w*.32} ${h/2} 0 ${h}`;
    for (const dy of [.25,.75]) wire(`M${x} ${y+h*dy}h${offset+w*.12}`);
    if (offset) shape(`M${x} ${y}${curve}`);
    shape(`M${left} ${y}${curve}Q${x+w*.7} ${y+h} ${x+w} ${mid}Q${x+w*.7} ${y} ${left} ${y}Z`, 'gate');
  }
  end();
}

// Sample clock transitions and edits in the order they occur. Equal intervals
// represent events, so stepping slowly does not change the displayed waveform.
function liveTrace(model) {
  const pins = Object.keys(model.inputs).filter(k => !model.seeds?.includes(k));
  const selected = model.traceInputs || (i => Object.fromEntries(pins.map(k => [k,i[k]])));
  const inputs = Object.keys(selected(model.inputs));
  const outputs = Object.keys(model.values(model.initial(model.inputs),model.inputs));
  const names = [...(model.next ? ['CLK'] : []), ...inputs, ...outputs];
  const bits = new Set(['CLK', ...inputs.filter(k => model.widths[k] === 1), ...(model.bitOutputs || [])]);
  const samples = [];
  const height = model.height + 50 + 29*names.length;
  function sample(q,i,clk) {
    const next = {CLK:clk, ...selected(i), ...model.values(q,i)};
    if (samples.length && names.every(k => next[k] === samples.at(-1)[k])) return;
    samples.push(next);
    if (!model.next && samples.length > 18) samples.shift();
  }

  function draw() {
    const left = 134, right = 936, top = model.height+34, bottom = height-12;
    const view = samples.slice(-18);
    // Make room for multi-character states and groups of four register bytes.
    const longest = Math.max(...view.flatMap(s => names.map(k => String(s[k]).length)));
    const columns = Math.max(1,Math.floor((right-left)/(24+longest*9)));
    if (view.length > columns) view.splice(0,view.length-columns);
    const dx = (right-left)/view.length;
    band(model.height,'LIVE TRACE',model.next
      ? 'Each interval shows a clock or input change. Amber marks rising edges. Shading marks the latest values.'
      : 'Each change of a or sel adds an interval. The shaded interval shows the latest values.');
    box(left,top-1,right-left,bottom-top+2,'chip');
    box(right-dx,top,dx,bottom-top,'band',0);
    for (let i=1;i<view.length;i++) {
      const rise = !view[i-1].CLK && view[i].CLK;
      shape(`M${left+i*dx} ${top}V${bottom}`,rise?'rising':'tick');
    }
    names.forEach((key,row) => {
      const y = top+16+row*29;
      const bit = bits.has(key);
      const level = v => v ? y-8 : y+8;
      const delay = outputs.includes(key) ? 9 : 0;
      art += `<g data-trace="${escapeSVG(key)}">`;
      text(67,y,key,'pintext');
      let start = left;
      for (let i=1;i<=view.length;i++) {
        const value = view[i-1][key], next = view[i]?.[key];
        if (value === next) continue;
        const last = i === view.length;
        const x = last ? right : left+i*dx+delay;
        if (bit && value !== 'X') {
          shape(`M${start} ${level(value)}H${x}` + (last ? '' : `V${level(next)}`),'trace');
        } else {
          const a = start === left ? left : start+4;
          const b = last ? right : x-4;
          shape(`M${a} ${y-10}H${b} M${a} ${y+10}H${b}`,'trace');
          text((a+b)/2,y,value,'pintext');
          if (!last) {
            // A flip-flop can begin at X and resolve to a single bit.
            shape(bit ? `M${b} ${y-10}L${x} ${level(next)}L${b} ${y+10}`
                      : `M${b} ${y-10}l8 20m0 -20l-8 20`,'trace');
          }
        }
        start = x;
      }
      end();
    });
  }
  return {height, sample, draw, samples};
}

document.addEventListener('DOMContentLoaded', () => {
  const $ = id => document.getElementById(id);
  const example = new URLSearchParams(location.search).get('example');
  const model = designs[example] || designs.logic;
  const clocked = !!model.next;
  const trace = clocked || model.settle ? liveTrace(model) : null;
  const drawingHeight = trace?.height ?? model.height;
  const inputs = {...model.inputs};
  const seeds = model.seeds || [];
  const tableKey = model.tableKey ?? Object.keys(model.choices || {})[0];
  const keys = tableKey ? [].concat(tableKey) : Object.keys(inputs).filter(k => model.widths[k] === 1);
  const hasTable = clocked || (tableKey !== false && !model.settle && keys.length > 0);
  const controls = new Map();
  const edges = [];
  let q, clk, zoom = 1;

  document.title = $('title').textContent = model.title;
  const frame = window.frameElement;
  if (window.self === window.top) {
    $('title').hidden = true;
    $('examples').hidden = false;
    for (const [key,design] of Object.entries(designs)) {
      $('examples').add(new Option(design.title,key,false,model === design));
    }
    $('examples').onchange = () => { location.search = '?example=' + $('examples').value; };
  } else {
    const main = document.querySelector('main');
    main.classList.add('embedded');
    if (frame?.classList.contains('compact')) main.classList.add('compact');
    if (frame && (trace || main.classList.contains('compact'))) {
      // Size the drawing independently of table rows and zoom. The controls
      // can wrap at any width, especially on the eight-lane register bank.
      const bars = [document.querySelector('header'), document.querySelector('.controls'),
                    document.querySelector('.strip'), document.querySelector('footer')];
      const resize = new ResizeObserver(() => {
        const height = bars.reduce((sum, el) => sum + el.getBoundingClientRect().height, 0);
        const drawing = Math.max(630, main.clientWidth) * drawingHeight / 960;
        frame.style.height = Math.ceil(height + drawing + 24) + 'px';
      });
      bars.forEach(el => resize.observe(el));
    }
  }
  $('drawing').setAttribute('viewBox', '0 0 960 ' + drawingHeight);
  $('explain').textContent = clocked ? 'One step advances one rising edge' : 'Inputs update the circuit immediately';
  $('table').textContent = clocked ? 'Clock history' : 'Function table';
  $('table').parentElement.hidden = !hasTable;
  $('inputs').hidden = !Object.keys(inputs).length;
  $('step').hidden = $('clock').hidden = $('back').hidden = !clocked;
  if (!clocked) $('reset').textContent = '↺ Reset inputs';

  for (const name of Object.keys(inputs)) {
    const width = model.widths[name];
    const choices = model.choices?.[name];
    const toggle = width === 1 && !choices;
    const el = document.createElement(toggle ? 'button' : choices ? 'select' : 'input');
    controls.set(name, el);
    el.id = 'input-' + name;
    if (toggle) {
      el.append(name, document.createElement('span'));
      el.onclick = () => {
        inputs[name] ^= 1;
        syncToggle(el,inputs[name]);
        applyInputs();
      };
      $('inputs').append(el);
    } else {
      const label = document.createElement('label');
      label.append(name,el);
      $('inputs').append(label);
      if (choices) {
        choices.forEach((choice,n) => el.add(new Option(choice,n)));
        el.onchange = () => { inputs[name] = Number(el.value); applyInputs(); };
      } else {
        el.type = 'number';
        el.min = 0;
        el.max = 2**width - 1;
        el.required = true;
        el.title = seeds.includes(name) ? 'Starting value at edge 0. Restart to change it.' : `${width} bits · 0 to ${el.max}`;
        el.oninput = () => {
          if (!el.validity.valid) return render();
          inputs[name] = el.valueAsNumber;
          if (seeds.includes(name)) trace.samples.length = 0;
          applyInputs();
        };
      }
    }
  }
  // Transparent latches and asynchronous clear react between clock edges.
  function applyInputs() {
    if (seeds.length && !edges.length) q = model.initial(inputs);
    if (model.settle) q = model.settle(q,inputs);
    trace?.sample(q,inputs,clk);
    render();
  }
  function syncToggle(el,value) {
    el.setAttribute('aria-pressed',String(!!value));
    el.querySelector('span').textContent = value;
  }
  function syncInputs() {
    for (const [name,el] of controls) {
      if (el.tagName === 'BUTTON') syncToggle(el,inputs[name]);
      else el.value = inputs[name];
    }
  }
  function toggleClock() {
    clk ^= 1;
    if (clk) {
      const next = model.next(q,inputs);
      edges.push({q, inputs:{...inputs}, values:model.values(next,inputs), samples:trace.samples.length});
      q = next;
    }
    trace.sample(q,inputs,clk);
  }
  function restart() {
    clk = 0;
    edges.length = 0;
    if (trace) trace.samples.length = 0;
    Object.assign(inputs,model.inputs);
    q = model.initial?.(inputs) ?? {};
    syncInputs();
    applyInputs();
  }
  $('reset').onclick = restart;
  $('clock').onclick = () => { toggleClock(); render(); };
  $('step').onclick = () => {
    if (clk) toggleClock();
    toggleClock();
    toggleClock();
    render();
  };
  $('back').onclick = () => {
    const previous = edges.pop();
    if (!previous) return;
    trace.samples.length = previous.samples;
    q = previous.q;
    clk = 0;
    Object.assign(inputs,previous.inputs);
    syncInputs();
    render();
  };

  // Display the sampled inputs beside the resulting values. Unclocked circuits
  // show every selector choice for the same operands, including the active one.
  function renderTable() {
    const table = $('trace');
    table.replaceChildren();
    const rows = [];
    let selected;
    if (clocked) {
      table.createCaption().textContent = 'Inputs at each rising edge and register values just after it. Most recent first.';
      const sampled = Object.keys(inputs).filter(name => !seeds.includes(name));
      for (let n=edges.length; n>0; n--) {
        const entry = edges[n-1];
        const pins = Object.fromEntries(sampled.map(k => [k,entry.inputs[k]]));
        rows.push({Edge:n,...pins,...entry.values});
      }
      const initialInputs = seeds.length ? inputs : model.inputs;
      rows.push({Edge:0,...Object.fromEntries(sampled.map(k=>[k,'—'])),...model.values(model.initial(initialInputs),initialInputs)});
      selected = 0;
    } else {
      table.createCaption().textContent = 'Compare the outputs for every setting of ' + keys.join(', ') + '.';
      const size = key => model.choices?.[key]?.length ?? 2**model.widths[key];
      const count = keys.reduce((n,key) => n * size(key),1);
      for (let n=0; n<count; n++) {
        const i = {...inputs};
        let index = n;
        for (let j=keys.length-1; j>=0; j--) {
          const key = keys[j];
          i[key] = index % size(key);
          index = Math.floor(index / size(key));
        }
        if (keys.every(key => i[key] === inputs[key])) selected = n;
        const row = {...i,...model.values(q,i)};
        for (const key in model.choices) row[key] = model.choices[key][i[key]];
        rows.push(row);
      }
    }
    const head = table.createTHead().insertRow();
    for (const name of Object.keys(rows[0])) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = name;
      head.append(th);
    }
    const body = table.createTBody();
    rows.forEach((data,n) => {
      const row = body.insertRow();
      if (n === selected) row.className = 'current';
      for (const value of Object.values(data)) row.insertCell().textContent = value;
    });
    const current = body.rows[selected];
    const viewport = $('viewport');
    if (current && !clocked) {
      const row = current.getBoundingClientRect(), view = viewport.getBoundingClientRect();
      if (row.top < view.top + table.tHead.offsetHeight || row.bottom > view.bottom) {
        viewport.scrollTop += row.top - view.top - (view.height - row.height)/2;
      }
    }
  }
  function render() {
    const bad = $('inputs').querySelector('input:invalid');
    for (const name of seeds) controls.get(name).disabled = !!edges.length;
    $('step').disabled = $('clock').disabled = !!bad;
    $('back').disabled = !edges.length;
    $('clock').setAttribute('aria-pressed',String(!!clk));
    $('clock').querySelector('span').textContent = clk;
    $('edge').textContent = clocked ? 'Edge ' + edges.length :
      model.status || (model.settle ? 'Level-sensitive' : 'Combinational');
    $('values').replaceChildren();
    for (const [key,value] of Object.entries(model.values(q,inputs))) {
      const span = document.createElement('span');
      const strong = document.createElement('strong');
      strong.dataset.signal = key;
      strong.textContent = value;
      span.append(key+' ',strong);
      $('values').append(span);
    }
    if ($('trace').hidden) {
      art = '';
      model.draw(q,inputs,clk);
      trace?.draw();
      $('schematic').innerHTML = art;
    } else renderTable();
    $('probe').textContent = bad ? `Enter a whole number from 0 to ${bad.max} for ${bad.id.slice(6)}. Showing the last valid value.` :
      $('trace').hidden ? model.hint : clocked ? 'Back undoes one rising edge. Restart restores the original inputs.' : 'The highlighted row shows the current inputs.';
  }
  function showTable(show) {
    $('drawing').toggleAttribute('hidden',show);
    $('zoom').hidden = show;
    $('trace').hidden = !show;
    $('table').setAttribute('aria-current',String(show));
    $('circuit').setAttribute('aria-current',String(!show));
    $('viewport').scrollTo(0,0);
    render();
  }
  $('circuit').onclick = () => showTable(false);
  $('table').onclick = () => showTable(true);
  for (const event of ['click','focusin','pointerover']) {
    $('drawing').addEventListener(event, e => {
      const item = e.target.closest('.tap');
      if (item && !$('inputs').querySelector('input:invalid')) $('probe').textContent = item.getAttribute('aria-label');
    });
  }
  function scale(factor) {
    zoom = Math.min(2.5,Math.max(.5,factor));
    $('drawing').style.width = `max(${zoom*100}%, ${630*zoom}px)`;
    $('minus').disabled = zoom <= .5;
    $('plus').disabled = zoom >= 2.5;
  }
  $('minus').onclick = () => scale(zoom-.25);
  $('plus').onclick = () => scale(zoom+.25);
  $('fit').onclick = () => {
    scale(Math.min(1,$('viewport').clientWidth/630));
    $('drawing').style.width = '100%';
    $('viewport').scrollTo(0,0);
  };
  restart();
});
