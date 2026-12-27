'use strict';

// Module 010. Each schematic keeps the signal names from its Verilog snippet.
(() => {
  designs.and_styles = {
    title: 'AND with assign and always',
    inputs: {a: 1, b: 0}, widths: {a: 1, b: 1}, height: 254,
    hint: 'Change either input. Do the two outputs ever differ?',
    values(q, {a, b}) {
      return {'assign y': a & b, 'always y': a & b};
    },
    draw(q, {a, b}) {
      band(8, 'SAME FUNCTION', 'Both modules receive the same inputs. Each module has its own output y.');
      const y = a & b;
      for (const [x, style] of [[20, 'assign'], [500, 'always']]) {
        box(x, 54, 440, 182, 'chip', 10);
        text(x+220, 78, 'and_gate_' + style, 'value');
        pin(x+22, 128, 76, 'a', a);
        pin(x+22, 168, 76, 'b', b);
        arrow(`M${x+98} 128H${x+166}`, a);
        arrow(`M${x+98} 168H${x+166}`, b);
        logicGate('and', x+166, 108, 100, 80, 'Both a and b must be high for y to be high.');
        arrow(`M${x+266} 148H${x+342}`, y);
        pin(x+342, 148, 76, 'y', y);
        text(x+220, 212, style === 'assign' ? 'assign y = a & b;' : 'always @(*) y = a & b;', 'operation');
      }
    }
  };

  function cascade(separate) {
    return {
      title: separate ? 'separate_always_blocks' : 'concurrent_blocks',
      inputs: {a: 1, b: 0, c: 0}, widths: {a: 1, b: 1, c: 1}, height: 266,
      hint: 'Set c to 1 and toggle b. Which output can still change?',
      values(q, {a, b, c}) {
        const x = a & b;
        return {x, y: x | c};
      },
      draw(q, i) {
        const {x, y} = this.values(q, i);
        band(8, separate ? 'TWO BLOCKS' : 'ONE BLOCK', separate
          ? 'The first block drives x. The other block reads x and c to drive y.'
          : 'Within one block, the blocking assignment to x takes effect before y reads x.');
        box(176, 84, separate ? 252 : 608, 168, 'chip', 10);
        if (separate) box(532, 84, 252, 168, 'chip', 10);
        text(302, 108, 'x = a & b', 'operation');
        text(658, 108, 'y = x | c', 'operation');
        pin(36, 154, 96, 'a', i.a);
        pin(36, 186, 96, 'b', i.b);
        pin(36, 230, 96, 'c', i.c);
        arrow('M132 154H252', i.a);
        arrow('M132 186H252', i.b);
        logicGate('and', 252, 138, 100, 64, 'The AND gate drives both the x port and one input of the OR gate.');
        arrow('M352 170H608', x);
        arrow('M480 170V61H828', x);
        dot(480, 170, x);
        pin(828, 61, 96, 'x', x);
        arrow('M132 230H508V210H608', i.c);
        logicGate('or', 608, 150, 100, 80, 'Either x or c can make y high.');
        arrow('M708 190H828', y);
        pin(828, 190, 96, 'y', y);
      }
    };
  }
  designs.one_block = cascade(false);
  designs.two_blocks = cascade(true);

  // Each row gives the vertical position of a data input and its select code.
  // The first data input of a priority mux is selected by 1, unlike mux_if.
  function mux(x, rows, name, value, active = true) {
    const top = rows[0][0] - 26, bottom = rows.at(-1)[0] + 26;
    const mid = (top + bottom) / 2, bits = Math.log2(rows.length);
    const code = bin(value, bits);
    probe(`${name} = ${code} connects the input marked ${code} to the output of this multiplexer.`);
    shape(`M${x} ${top}l124 18V${bottom-18}l-124 18Z`, 'mux');
    for (const [y, address] of rows) {
      const match = value === address;
      if (match) {
        box(x+9, y-13, 44, 26, active ? 'pin on' : 'pin');
        wire(`M${x+53} ${y}H${x+85}V${mid}H${x+124}`, active);
      }
      text(x+31, y, bin(address, bits), match ? 'value' : 'key');
    }
    end();
    arrow(`M${x+62} ${bottom+21}V${bottom-9}`, active);
    pin(x-3, bottom+33, 130, name, code, `${name} selects input ${code}.`, bits);
  }

  function selection(title, names, hint) {
    const bits = Math.log2(names.length);
    const inputs = {a: 1, b: 0}, widths = {a: 1, b: 1, sel: bits};
    if (names.includes('c')) {
      Object.assign(inputs, {c: 1, d: 0});
      Object.assign(widths, {c: 1, d: 1});
    }
    inputs.sel = names.includes('0') ? 2 : 0;
    const rows = names.map((_, n) => [88 + n * (bits === 1 ? 64 : 44), n]);
    const mid = (rows[0][0] + rows.at(-1)[0]) / 2;
    return {
      title, inputs, widths, hint, tableKey: 'sel',
      choices: bits === 2 ? {sel: ['00', '01', '10', '11']} : undefined,
      height: rows.at(-1)[0] + 91,
      values(q, i) {
        const source = names[i.sel];
        return {source, y: source === '0' ? 0 : i[source]};
      },
      draw(q, i) {
        const {source, y} = this.values(q, i);
        band(8, names.length + ' TO 1 MUX', 'The highlighted path carries the selected value, even when that value is 0.');
        for (const [cy, n] of rows) {
          const key = names[n];
          if (key === '0') pin(120, cy, 128, 'constant', 0, 'The default branch ties this input to zero.');
          else pin(120, cy, 128, key, i[key]);
          arrow(`M248 ${cy}H418`, n === i.sel);
        }
        mux(418, rows, 'sel', i.sel);
        arrow(`M542 ${mid}H712`, true);
        text(627, mid-21, 'y = ' + source, 'operation');
        pin(712, mid, 128, 'y', y);
      }
    };
  }
  designs.mux_if = selection('mux_if', ['a', 'b'], 'Change sel to route a or b to y. Try changing the unselected input.');
  designs.mux_case = selection('mux_case', ['a', 'b', 'c', 'd'], 'Select 10 and toggle c. Which input will 11 select?');
  designs.mux_default = selection('case with default', ['a', 'b', '0', '0'], 'Select 10 or 11. Can changing either input affect y?');

  // Test a proposed value. Iterating a zero-delay feedback loop would hang
  // the page and would imply a sequence of states that the RTL never defines.
  designs.loop = {
    title: 'Combinational feedback', status: 'Trial value',
    inputs: {trial: 7}, widths: {trial: 4}, tableKey: 'trial', height: 292,
    hint: 'Try 15. The four-bit sum wraps to 0. Can any trial match the feedback?',
    values(q, {trial}) {
      return {'count + 1': (trial + 1) & 15, stable: 'No'};
    },
    draw(q, i) {
      const sum = this.values(q, i)['count + 1'];
      band(8, 'FEEDBACK', 'Try a value for count. For the loop to settle, the adder would have to return that same value.');
      arrow('M694 166V73H160V134H384', true);
      dot(694, 166, true);
      text(427, 58, 'count [3:0]', 'operation');
      pin(206, 134, 126, 'trial', i.trial, 'This is a proposed value for count. The circuit has no input port for it.', 4);
      text(269, 109, bin(i.trial, 4), 'value');
      pin(206, 198, 126, 'constant', 1, 'We add one to the proposed count.', 4);
      arrow('M332 198H384');
      probe('Keep the low four bits of the sum. There is no register between the adder output and its input.');
      shape('M384 104l144 28v68l-144 28v-46l20 -16 -20 -16Z', 'gate');
      text(456, 158, '+', 'operator');
      text(456, 186, '4 bits', 'key');
      end();
      arrow('M528 166H750', true);
      text(610, 145, bin(sum, 4), 'value');
      pin(750, 166, 142, 'sum', sum, 'The sum feeds straight back to the first input.', 4);
      text(480, 260, `${i.trial} ≠ ${sum}   ·   No stable count`, 'value');
    }
  };

  designs.latch = {
    title: 'Inferred D latch',
    bitOutputs: ['en', 'y'],
    inputs: {a: 1, sel: 0}, widths: {a: 1, sel: 1}, tableKey: false, height: 270,
    hint: 'Set sel to 1 and toggle a. Lower sel to let y follow a again.',
    initial() { return {y: 1}; },
    settle(q, i) { return {y: i.sel ? q.y : i.a}; },
    values(q, i) { return {en: 1 - i.sel, y: q.y}; },
    draw(q, i) {
      const {en, y} = this.values(q, i);
      band(8, 'D LATCH', en ? 'The latch is transparent. Each change on a passes through to y.'
                            : 'The latch is closed. The output holds the last value that passed through.');
      pin(80, 116, 114, 'a', i.a);
      arrow('M194 116H408', en);
      pin(80, 220, 114, 'sel', i.sel);
      arrow('M194 220H252', i.sel);
      logicGate('not', 252, 196, 68, 48, 'The condition sel == 0 enables this latch. The inverter produces en = ~sel.');
      arrow('M320 220H508V180', en);
      text(404, 203, 'en = ' + en, 'operation');
      probe('When en is 1, Q follows D. When en is 0, Q holds its last value.');
      box(408, 66, 200, 114, 'storage', 8);
      text(508, 88, 'D latch', 'name');
      text(430, 116, 'D', 'key');
      text(508, 119, en ? 'Open' : 'Hold', 'value');
      text(586, 116, 'Q', 'key');
      text(508, 161, 'en', 'key');
      end();
      arrow('M608 116H766', y);
      pin(766, 116, 114, 'y', y);
    }
  };

  // Both gates are always computing. The caller draws either two competing
  // writes to x or one or more multiplexers with a single output driver.
  function pair(i, first, second, upper, lower) {
    const y1 = upper - 16, y2 = upper + 16;
    pin(24, y1, 108, 'a', i.a, '', 8);
    pin(24, y2, 108, 'b', i.b, '', 8);
    wire(`M132 ${y1}H162V${lower-16} M132 ${y2}H192V${lower+16}`, 0, true);
    dot(162, y1);
    dot(192, y2);
    for (const [op, cy] of [[first, upper], [second, lower]]) {
      arrow(`M162 ${cy-16}H238`);
      arrow(`M192 ${cy+16}H238`);
      const value = op === 'and' ? i.a & i.b : i.a | i.b;
      logicGate(op, 238, cy-32, 88, 64, `${op.toUpperCase()} operates on all eight pairs of bits in parallel.`);
      text(282, cy-46, op.toUpperCase(), 'name');
      text(392, cy-18, bin(value, 8), 'operation');
    }
  }

  designs.drivers = {
    title: 'Two writers for x', status: 'Two drivers',
    inputs: {a: 170, b: 204}, widths: {a: 8, b: 8}, height: 286,
    hint: 'Set b equal to a. The values agree, but both blocks still write x.',
    values(q, {a, b}) {
      const and = a & b, or = a | b;
      return {AND: and, OR: or, x: and === or ? and : 'Race'};
    },
    draw(q, i) {
      const {AND, OR, x} = this.values(q, i);
      band(8, 'TWO WRITERS', 'Each always block writes x. The source gives neither block priority.');
      pair(i, 'and', 'or', 104, 224);
      for (const [cy, value] of [[104, AND], [224, OR]]) {
        arrow(`M326 ${cy}H486`, true);
        pin(486, cy, 128, 'x', value, 'This is the value that one block tries to write to x.', 8);
        arrow(`M614 ${cy}H666`, true);
      }
      probe('When these writes disagree, the simulator can produce different results depending on which block runs last.');
      box(666, 70, 266, 188, 'mux', 9);
      text(799, 107, 'Two assignments to x', 'name');
      text(799, 152, x === 'Race' ? 'Conflicting writes' : 'Both write ' + x, 'value');
      text(799, 193, x === 'Race' ? 'Execution order can change x.' : 'The two writers remain.', 'sm');
      text(799, 223, 'Use one driver for x.', 'name');
      end();
    }
  };

  designs.driver_mux = {
    title: 'One driver for x',
    inputs: {a: 170, b: 204, sel: 1}, widths: {a: 8, b: 8, sel: 1}, tableKey: 'sel', height: 320,
    hint: 'Toggle sel to choose AND or OR. Only the mux drives x.',
    values(q, {a, b, sel}) {
      return {AND: a & b, OR: a | b, x: sel ? a & b : a | b};
    },
    draw(q, i) {
      const {x} = this.values(q, i);
      band(8, 'ONE DRIVER', 'The if branch selects AND. The else branch selects OR.');
      pair(i, 'and', 'or', 104, 222);
      arrow('M326 104H532', i.sel);
      arrow('M326 222H532', !i.sel);
      mux(532, [[104, 1], [222, 0]], 'sel', i.sel);
      arrow('M656 163H792', true);
      text(724, 142, bin(x, 8), 'operation');
      pin(792, 163, 126, 'x', x, '', 8);
    }
  };

  function priority(first, second) {
    const high = 'use_' + first, low = 'use_' + second;
    const label = first.toUpperCase();
    return {
      title: label + ' priority',
      inputs: {a: 170, b: 204, use_and: 1, use_or: 1},
      widths: {a: 8, b: 8, use_and: 1, use_or: 1},
      height: 382,
      hint: 'Turn both controls on, then turn both off. Follow the selected path to x.',
      values(q, i) {
        const result = {and: i.a & i.b, or: i.a | i.b};
        const fallback = i[low] ? result[second] : 0;
        return {AND: result.and, OR: result.or, x: i[high] ? result[first] : fallback};
      },
      draw(q, i) {
        const v = this.values(q, i);
        band(8, label + ' PRIORITY', `When both controls are high, ${high} takes priority. When both are low, x is zero.`);
        pair(i, first, second, 104, 212);
        pin(238, 288, 132, 'default', 0, 'This zero applies when both controls are low.', 8);
        arrow('M326 212H464', !i[high] && i[low]);
        arrow('M370 288H464', !i[high] && !i[low]);
        mux(464, [[212, 1], [288, 0]], low, i[low], !i[high]);
        arrow('M326 104H680', i[high]);
        arrow('M588 250H680', !i[high]);
        text(634, 232, i[low] ? v[second.toUpperCase()] : 0, 'operation');
        mux(680, [[104, 1], [250, 0]], high, i[high]);
        arrow('M804 177H856', true);
        text(884, 151, bin(v.x, 8), 'operation');
        pin(856, 177, 90, 'x', v.x, '', 8);
      }
    };
  }
  designs.or_priority = priority('or', 'and');
  designs.and_priority = priority('and', 'or');
})();
