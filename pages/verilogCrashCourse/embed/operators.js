'use strict';

// Module 001. The controls take decimal inputs. The labels on each bus also
// show the exact bits that reach the next gate, including truncated results.
(() => {
  function port(x, y, width, name, value, bits = 4) {
    const binary = bin(value, bits);
    probe(`${name} = ${bits}'b${binary} (${value} unsigned).`);
    box(x, y - 29, width, 58, 'pin');
    text(x + width / 2, y - 11, `${name} [${bits-1}:0]`, 'operation');
    text(x + width / 2, y + 11, `${binary} · ${value}`, 'value');
    end();
  }

  function scalar(x, y, name, value) {
    probe(`${name} carries a single bit. Its value is ${value}.`);
    box(x, y - 17, 114, 34, value ? 'pin on' : 'pin');
    text(x + 57, y, `${name} = ${value}`, 'value');
    end();
  }

  function andCircuit(chain) {
    const title = chain ? 'concurrency_example' : 'simple_and';
    return {
      title, height: 242, inputs: {a:1,b:0}, widths: {a:1,b:1},
      hint: chain ? 'Follow the wire from x into the inverter. Its output y is always the opposite of x.'
                  : 'Toggle a and b. Which input combination turns y on?',
      values(q, {a,b}) {
        const x = a & b;
        return chain ? {x, y:1-x} : {y:x};
      },
      draw(q, {a,b}) {
        const x = a & b;
        band(8, chain ? 'TWO ASSIGNS' : 'ONE ASSIGN', chain
          ? 'The AND gate drives x. The inverter reads x continuously.'
          : 'Green wires carry a 1. Gray wires carry a 0.');
        box(232, 52, 496, 174, 'chip');
        text(480, 73, title, 'value');
        const left = chain ? 300 : 424;
        scalar(44, 118, 'a', a);
        scalar(44, 162, 'b', b);
        arrow(`M158 118H${left}`, a);
        arrow(`M158 162H${left}`, b);
        logicGate('and', left, 96, 112, 88, 'The AND output is high only when both inputs are high.');
        if (chain) {
          scalar(435, 140, 'x', x);
          arrow('M412 140H435', x);
          arrow('M549 140H583', x);
          logicGate('not', 583, 102, 90, 76, 'The circle at the output indicates inversion.');
        }
        const y = chain ? 1-x : x;
        arrow(`M${chain ? 673 : 536} 140H802`, y);
        scalar(802, 140, 'y', y);
      }
    };
  }
  designs['simple-and'] = andCircuit(false);

  // One row per continuous assignment. A small gap marks a wire crossing
  // without a connection. A dot marks a tap on a shared input bus.
  const arithmetic = [
    ['sum', '+', (a,b) => a + b],
    ['diff', '−', (a,b) => a - b],
    ['twice', '×', a => a * 2]
  ];
  const bitwise = [
    ['and_bits', 'and', (a,b) => a & b],
    ['or_bits', 'or', (a,b) => a | b],
    ['xor_bits', 'xor', (a,b) => a ^ b],
    ['not_a', 'not', a => a ^ 15]
  ];

  function parallel(ops) {
    const gates = ops === bitwise;
    const row = n => 95 + n * (gates ? 82 : 92);
    return {
      title: gates ? 'Bitwise operators' : 'Arithmetic operators',
      height: gates ? 388 : 332, inputs: gates ? {a:12,b:10} : {a:7,b:3},
      widths: {a:4,b:4}, tableKey: 'a',
      hint: gates ? 'Change b. Can you find the one gate that only reads a?'
                  : 'Try a = 12 and b = 5. Which results need more than four bits?',
      values(q, {a,b}) {
        return Object.fromEntries(ops.map(([name,,fn]) => [name, fn(a,b) & 15]));
      },
      draw(q, {a,b}) {
        band(8, gates ? 'BITWISE' : 'ARITHMETIC', gates
          ? 'Each gate represents four gates, one per bit. Read the binary digits in the same column.'
          : 'Each output keeps only bits [3:0]. The calculation beside each operator shows the full result.');
        const top = row(0) - 15, bottom = row(ops.length - 1);
        const bStart = row(0) + 15, bEnd = row(ops.length - 2) + 15;
        port(20, top, 136, 'a', a);
        port(20, bEnd, 136, 'b', b);
        wire(`M156 ${top}H196V${bottom - (gates ? 0 : 15)}`, a, !a);
        wire(`M156 ${bEnd}H190 M202 ${bEnd}H252V${bStart}`, b, !b);
        dot(252, bEnd, b);
        ops.forEach(([name,op,fn], n) => {
          const y = row(n), unary = op === 'not';
          const ay = unary ? y : y - 15, by = y + 15;
          const raw = fn(a,b), result = raw & 15;
          const crossed = ay > bStart && ay < bEnd;
          arrow(`M196 ${ay}${crossed ? 'H246 M258 ' + ay : ''}H336`, a !== 0);
          if (n < ops.length - 1) dot(196, ay, a);
          if (op === '×') {
            pin(173, by, 102, "4'd2", undefined, 'The second input of this multiplier is fixed at two.');
            arrow(`M275 ${by}H336`);
          } else if (!unary) {
            arrow(`M252 ${by}H336`, b !== 0);
            if (by !== bEnd) dot(252, by, b);
          }
          if (gates) {
            logicGate(op, 336, y - 30, 82, 60, `${op.toUpperCase()} produces ${bin(result,4)} on ${name}.`);
          } else {
            probe(raw === result ? `${raw} fits in four unsigned bits.`
              : `The low four bits of ${raw} are ${bin(result,4)}, which is ${result} unsigned.`);
            box(336, y - 30, 82, 60, 'gate');
            text(377, y, op, 'operator');
            end();
          }
          arrow(`M418 ${y}H721`, result !== 0);
          const note = gates ? op.toUpperCase() : `${a} ${op} ${op === '×' ? 2 : b} = ${raw}`;
          text(570, y - 17, note, 'value');
          if (raw !== result) text(570, y + 18, 'Low four bits only', 'selected');
          port(721, y, 213, name, result);
        });
      }
    };
  }
  designs.arithmetic = parallel(arithmetic);
  designs.bitwise = parallel(bitwise);

  function bitCell(x, y, name, n, value) {
    const v = bit(value,n);
    probe(`${name}[${n}] = ${v}.`);
    box(x-49, y, 98, 58, v ? 'pin on' : 'pin');
    text(x, y+16, `${name}[${n}]`, 'key');
    text(x, y+40, v, 'value');
    end();
  }

  designs.shifts = {
    title: 'Logical shifts', height: 304, inputs: {a:10}, widths: {a:4}, tableKey: 'a',
    hint: 'Try a = 15. Follow each 1 to its new position. Which bits have no outgoing wire?',
    values: (q, {a}) => ({left_shift:(a << 1) & 15, right_shift:a >> 2}),
    draw(q, {a}) {
      band(8, 'FIXED SHIFTS', 'A diagonal wire moves a bit to its new position. A constant 0 fills each empty position.');
      for (const offset of [1,-2]) {
        const left = offset === 1;
        const x = j => (left ? 90 : 564) + (3-j)*102;
        const name = left ? 'left_shift' : 'right_shift';
        const result = left ? (a << 1) & 15 : a >> 2;
        text(x(1.5), 61, left ? 'a << 1' : 'a >> 2', 'value');
        for (let j=3; j>=0; j--) {
          const from = j - offset;
          bitCell(x(j), 81, 'a', j, a);
          if (from < 0 || from > 3) {
            pin(x(j)-34, 178, 68, "1'b0", undefined, 'Logical shifts fill this position with zero.');
            arrow(`M${x(j)} 190V211`);
          } else {
            arrow(`M${x(from)} 139L${x(j)} 163V211`, bit(a,from));
          }
          // Label long output names once beneath the four result bits.
          probe(`${name}[${j}] receives ${from < 0 || from > 3 ? 'zero' : 'a[' + from + ']' }.`);
          box(x(j)-46, 211, 92, 42, bit(result,j) ? 'pin on' : 'pin');
          text(x(j), 232, bit(result,j), 'value');
          end();
        }
        text(x(1.5), 271, `${name} = ${bin(result,4)}`, 'value');
      }
    }
  };

  function mux(sel, top, bottom, hint) {
    const y = (top+bottom)/2;
    probe(hint);
    shape(`M610 ${top-32}l102 18V${bottom+14}l-102 18Z`, 'mux');
    for (const [value, cy] of [[1,top],[0,bottom]]) {
      if (sel === value) {
        box(621, cy-14, 32, 28, 'pin on');
        shape(`M653 ${cy}H682V${y}H712`, 'wire active-path');
      }
      text(637, cy, value, 'value');
    }
    end();
    arrow(`M712 ${y}H776`, true);
  }

  designs.maximum = {
    title: 'Select the larger operand', height: 312,
    inputs: {a:9,b:6}, widths: {a:4,b:4}, tableKey: 'a',
    hint: 'Make the two inputs equal. Which input does the multiplexer select?',
    values: (q, {a,b}) => ({'a > b':+(a>b), max:a>b?a:b}),
    draw(q, {a,b}) {
      const sel = +(a>b);
      band(8, 'CONDITIONAL', 'The comparator drives the select input. The top wire carries a and the bottom wire carries b.');
      port(36, 86, 156, 'a', a);
      port(36, 181, 156, 'b', b);
      arrow('M192 86H610', sel);
      arrow('M192 181H610', !sel);
      dot(242, 86);
      dot(275, 181);
      arrow('M242 86V175 M242 187V241H345');
      arrow('M275 181V235 M275 247V277H345');
      probe(`${a} > ${b} is ${sel ? 'true' : 'false'}. The selector takes the value ${sel}.`);
      box(345, 225, 150, 68, 'gate');
      text(420, 259, 'a > b', 'operator');
      end();
      text(567, 242, 'sel = ' + sel, 'value');
      arrow('M495 259H661V204', sel);
      mux(sel, 86, 181, `The comparison selects ${sel ? 'a' : 'b'}.`);
      port(776, 133.5, 156, 'max', sel ? a : b);
    }
  };

  function selectedValue(q, {a,b,op}) {
    const and8 = a & b, or8 = a | b;
    return {and8, or8, y:op ? and8 : or8};
  }
  designs['declaration-select'] = {
    title: 'example_block', height: 304,
    inputs: {a:170,b:204,op:1}, widths: {a:8,b:8,op:1}, tableKey: 'op',
    hint: 'Toggle op. The multiplexer selects a different bus while both gate outputs stay the same.',
    values: selectedValue,
    draw(q, i) {
      const {and8,or8,y} = selectedValue(q,i);
      band(8, 'WIRE ASSIGNMENT', 'The two declarations connect the AND and OR gates to the two inputs of a multiplexer.');
      port(16, 86, 165, 'a', i.a, 8);
      port(16, 196, 165, 'b', i.b, 8);
      wire('M181 86H222V178 M181 196H255V122 M255 196V214', false, true);
      dot(222, 86);
      dot(255, 196);
      for (const [cy,kind,result,selected] of [[104,'and',and8,i.op],[196,'or',or8,!i.op]]) {
        const name = kind + '8';
        arrow(`M222 ${cy-18}${cy === 196 ? 'H249 M261 178' : ''}H310`);
        arrow(`M255 ${cy+18}H310`);
        logicGate(kind, 310, cy-36, 88, 72, `${name} = ${bin(result,8)}. Each pair of input bits feeds one gate.`);
        arrow(`M398 ${cy}H425`, selected);
        port(425, cy, 158, name, result, 8);
        arrow(`M583 ${cy}H610`, selected);
      }
      mux(i.op, 104, 196, `op = ${i.op} connects ${i.op ? 'and8' : 'or8'} to y.`);
      scalar(16, 267, 'op', i.op);
      arrow('M130 267H661V219', i.op);
      port(776, 150, 168, 'y', y, 8);
    }
  };

  // Each column maps one source bit to one destination bit. Sign extension
  // also fans bit 3 out to the four positions at the left of the byte.
  const x = n => 480 + (3.5 - n) * 112;
  function nibblePairs(source, output, splitting) {
    const high = splitting ? 'upper' : 'nibble1';
    const low = splitting ? 'lower' : 'nibble2';
    const name = splitting ? 'data' : 'byte';
    const full = splitting ? source.data : output.byte;
    const halves = splitting ? output : source;
    const fullY = splitting ? 90 : 212;
    const halfY = splitting ? 212 : 90;
    const fullLabel = splitting ? 66 : 293;
    const halfLabel = splitting ? 293 : 66;
    text(480, fullLabel, `${name} = ${bin(full,8)}`, 'value');
    text(x(5.5), halfLabel, `${high} = ${bin(halves[high],4)}`, 'value');
    text(x(1.5), halfLabel, `${low} = ${bin(halves[low],4)}`, 'value');
    for (let n=7; n>=0; n--) {
      const part = n > 3 ? high : low;
      bitCell(x(n), fullY, name, n, full);
      bitCell(x(n), halfY, part, n % 4, halves[part]);
      arrow(`M${x(n)} 148V212`, bit(full,n));
    }
  }

  function concat(q, {nibble1,nibble2}) {
    return {byte:(nibble1 << 4) | nibble2};
  }
  designs.concat = {
    title: 'Concatenation', height: 320, inputs: {nibble1:10,nibble2:12},
    widths: {nibble1:4,nibble2:4}, tableKey: 'nibble1',
    hint: 'Change just nibble1. Which four bits of byte stay the same?',
    values: concat,
    draw(q,i) {
      band(8, 'CONCATENATION', 'The left operand fills byte[7:4]. The right operand fills byte[3:0].');
      nibblePairs(i, concat(q,i), false);
    }
  };

  function replicate(q, {neg1_4b}) {
    const sign_4b = bit(neg1_4b,3) ? 15 : 0;
    const neg1_8b = (sign_4b << 4) | neg1_4b;
    return {sign_4b, neg1_8b, signed:neg1_8b - (sign_4b ? 256 : 0)};
  }
  designs.replicate = {
    title: 'Sign extension', height: 328,
    inputs: {neg1_4b:15}, widths: {neg1_4b:4}, tableKey: 'neg1_4b',
    hint: 'Enter a four-bit pattern as a number from 0 to 15. Compare 7 and 8 to see the sign bit flip.',
    values: replicate,
    draw(q,i) {
      const v = replicate(q,i);
      const sign = bit(i.neg1_4b,3);
      band(8, 'SIGN EXTENSION', 'Only bit 3 fans out. Every original bit also keeps its position in the lower half.');
      text(x(5.5), 91, `sign_4b = ${bin(v.sign_4b,4)}`, 'value');
      text(x(5.5), 122, '{4{neg1_4b[3]}}', 'operation');
      text(x(1.5), 66, `neg1_4b = ${bin(i.neg1_4b,4)}`, 'value');
      wire(`M${x(7)} 175H${x(3)}`, sign);
      for (let n=7; n>=0; n--) {
        if (n < 4) bitCell(x(n), 90, 'neg1_4b', n, i.neg1_4b);
        bitCell(x(n), 212, 'neg1_8b', n, v.neg1_8b);
        arrow(`M${x(n)} ${n>3 ? 175 : 148}V212`, bit(v.neg1_8b,n));
        if (n >= 3 && n < 7) dot(x(n), 175, sign);
      }
      text(480, 297, `neg1_8b = ${bin(v.neg1_8b,8)}    ·    Signed value = ${v.signed}`, 'value');
    }
  };

  function slice(q, {data}) {
    return {upper:data >> 4, lower:data & 15};
  }
  designs.slice = {
    title: 'Bit slicing', height: 320, inputs: {data:218}, widths: {data:8},
    hint: 'Change data from 218 to 219. Which slice contains the bit that changed?',
    values: slice,
    draw(q,i) {
      band(8, 'BIT SLICING', 'Follow each bit from data into its new position in upper or lower.');
      nibblePairs(i, slice(q,i), true);
    }
  };

  designs['assign-chain'] = andCircuit(true);
})();
