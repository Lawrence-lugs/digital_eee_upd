'use strict';

// The four introductory datapaths use the signal names and widths of the RTL.
(() => {
  const byte = value => value & 255;
  const signal = (name, value) => `${name} = ${value} · ${bin(value, 8)}₂`;

  function bytePort(x, y, w, name, value) {
    probe(signal(name, value));
    box(x, y - 35, w, 70, 'pin');
    text(x + w / 2, y - 19, name + ' [7:0]', 'pintext');
    text(x + w / 2, y + 1, value, 'value');
    text(x + w / 2, y + 21, bin(value, 8), 'key');
    end();
  }

  // Conventional gate symbols, centred vertically on the output wire.
  function gate(x, y, operation) {
    if (operation === 'AND') {
      shape(`M${x} ${y-16}h20a16 16 0 0 1 0 32h-20Z`, 'gate');
    } else if (operation === 'NOT') {
      shape(`M${x} ${y-16}l30 16l-30 16Z M${x+30} ${y}a4 4 0 1 0 8 0a4 4 0 1 0 -8 0`, 'gate');
    } else {
      if (operation === 'XOR') shape(`M${x-5} ${y-16}q12 16 0 32`);
      shape(`M${x} ${y-16}q27 -2 40 16q-13 18 -40 16q12 -16 0 -32Z`, 'gate');
    }
  }

  function logicValues(q, {input1, input2, sel}) {
    const and_bus = input1 & input2, or_bus = input1 | input2;
    return {and_bus, or_bus, y: sel ? or_bus : and_bus};
  }

  designs.logic = {
    title: 'simple_logic_unit',
    inputs: {input1: 170, input2: 204, sel: 0},
    widths: {input1: 8, input2: 8, sel: 1},
    height: 432,
    hint: 'Toggle sel to change which bus reaches y. Both gates keep computing.',
    values: logicValues,
    draw(q, i) {
      const {and_bus, or_bus, y} = logicValues(q, i);
      band(8, 'LOGIC UNIT', 'Each 8-bit input feeds both submodules. The highlighted bus passes through local_mux.');
      bytePort(18, 98, 126, 'input1', i.input1);
      bytePort(18, 180, 126, 'input2', i.input2);
      wire('M144 98H176V254 M144 180H208V336', 0, true);
      dot(176, 98);
      dot(208, 180);
      for (const [index, result] of [and_bus, or_bus].entries()) {
        const selected = index === i.sel;
        const cy = 139 + 156 * index;
        const op = index ? 'or' : 'and';
        const bus = op + '_bus';
        arrow(`M176 ${cy-41}H244`);
        arrow(`M208 ${cy+41}H244`);
        probe(`local_${op} is connected by ${index ? 'name' : 'position'}. Each pair of input bits goes through an ${op.toUpperCase()} gate.`);
        box(244, cy - 64, 192, 128, selected ? 'gate' : 'chip');
        text(340, cy - 42, 'local_' + op, 'name');
        text(259, cy - 41, 'a', 'port');
        text(259, cy + 41, 'b', 'port');
        text(421, cy, 'y', 'port');
        gate(321, cy, op.toUpperCase());
        text(340, cy + 42, 'bitwise_' + op, 'operation');
        end();
        arrow(`M436 ${cy}H606`, selected);
        probe(signal(bus, result) + `. Drives d${index} on local_mux.`);
        box(459, cy - 32, 124, 64, selected ? 'pin on' : 'pin');
        text(521, cy - 17, bus, 'pintext');
        text(521, cy + 1, result, 'value');
        text(521, cy + 19, bin(result, 8), 'key');
        end();
      }
      probe(`sel = ${i.sel} connects d${i.sel} to y. The other bus is still driven.`);
      box(606, 75, 154, 284, 'mux');
      text(683, 100, 'local_mux', 'name');
      text(683, 217, 'mux2', 'operation');
      text(744, 217, 'y', 'port');
      for (let n = 0; n < 2; n++) {
        const cy = 139 + 156 * n;
        if (i.sel === n) {
          box(612, cy - 12, 30, 24, 'pin on');
          shape(`M642 ${cy}H712V217H730`, 'wire active-path');
        }
        text(627, cy, 'd' + n, i.sel === n ? 'key key-active' : 'key');
      }
      text(683, 338, 'sel', 'port');
      end();
      arrow('M760 217H818', true);
      bytePort(818, 217, 124, 'y', y);
      pin(18, 391, 126, 'sel', i.sel);
      arrow('M144 391H683V359', true);
    }
  };

  const parallel = [
    ['add8', 'a + b', (a,b) => a + b],
    ['and8', 'a & b', (a,b) => a & b, 'AND'],
    ['xor8', 'a ^ b', (a,b) => a ^ b, 'XOR'],
    ['or8', 'a | b', (a,b) => a | b, 'OR'],
    ['nota', '~a', a => ~a, 'NOT'],
    ['shl1', 'a << 1', a => a << 1],
    ['shr1', 'a >> 1', a => a >> 1],
    ['max', 'a > b ? a : b', (a,b) => a > b ? a : b]
  ];
  const nested = [
    ['a left', 'a << 1', a => a << 1],
    ['b left', 'b << 1', (a,b) => b << 1],
    ['a right', 'a >> 1', a => a >> 1],
    ['b right', 'b >> 1', (a,b) => b >> 1],
    parallel[0],
    ['sub8', 'a - b', (a,b) => a - b],
    parallel[1], parallel[3]
  ];

  // Align each binary address with its input. Each four-way bank still
  // selects its own value when the other bank drives the final output.
  function selector(x, ys, index, control, active = true) {
    const lo = ys[0] - 24, hi = ys.at(-1) + 24;
    const bits = Math.log2(ys.length);
    probe(`${control} = ${bin(index, bits)} selects input ${index} of the ${ys.length}-to-1 multiplexer.`);
    shape(`M${x} ${lo}l86 16V${hi-16}l-86 16Z`, 'mux');
    ys.forEach((y, n) => {
      const selected = n === index;
      if (selected) box(x + 5, y - 11, 35, 22, active ? 'pin on' : 'pin');
      text(x + 22, y, bin(n, bits), selected ? 'port key-active' : 'port inactive');
    });
    text(x + 62, (lo + hi) / 2, ys.length + '∶1', 'name');
    end();
    arrow(`M${x+43} ${hi+14}V${hi-8}`, active);
    pin(x - 12, hi + 26, 110, control, bits === 1 ? index : bin(index, bits), `${control} supplies the address ${bin(index,bits)}.`, bits);
  }

  function alu(operations, initial, conditional) {
    const evaluate = ({a,b}) => operations.map(([, , fn]) => byte(fn(a,b)));
    const rows = operations.map((_, n) => 80 + 50 * n + (conditional && n >= 4 ? 46 : 0));
    return {
      title: conditional ? 'alu_demo_conditional' : 'alu_demo',
      inputs: initial, widths: {a: 8, b: 8, op: 3},
      choices: {op: operations.map(([, expression], n) => bin(n,3) + ' · ' + expression)},
      height: conditional ? 548 : 510,
      hint: conditional ? 'Change op[2] to switch banks. The two low bits select the row within each bank.'
                        : 'Choose an opcode to route a result to y. Each of the eight operations runs in parallel.',
      values(q, i) {
        const y = evaluate(i)[i.op];
        return conditional ? {'op[2]': bit(i.op,2), 'op[1:0]': bin(i.op & 3,2), y}
                           : {add9: i.a+i.b, carry_add: bit(i.a+i.b,8), y};
      },
      draw(q, i) {
        const results = evaluate(i);
        const x = conditional ? 530 : 630;
        band(8, conditional ? 'NESTED CASE' : 'PARALLEL ALU',
          conditional ? 'Both banks select a row with op[1:0]. The final selector uses op[2].'
                      : 'The adder retains nine bits. Only the low eight bits reach the output selector.');
        bytePort(16, 94, 112, 'a', i.a);
        bytePort(16, 188, 112, 'b', i.b);
        const last = rows.at(-1);
        const bStart = conditional ? rows[1] : rows[0] + 9;
        wire(`M128 94H150 M150 ${conditional ? rows[0] : rows[0]-9}V${last-9} M128 188H178 M178 ${bStart}V${last+9}`, 0, true);
        dot(150, 94);
        dot(178, 188);
        operations.forEach(([name, expr, fn, glyph], n) => {
          const y = rows[n], active = n === i.op, v = results[n];
          const unary = conditional ? n < 4 : n >= 4 && n < 7;
          const from = unary ? [conditional && n % 2 ? 178 : 150] : [150,178];
          from.forEach((rail, k) => {
            const cy = unary ? y : y + (k ? 9 : -9);
            dot(rail, cy, active);
            arrow(`M${rail} ${cy}H210`, active);
          });
          const raw = fn(i.a, i.b);
          let note = `${expr} gives ${v} · ${bin(v,8)}₂.`;
          if (raw !== v && glyph !== 'NOT') note = `${expr} gives ${raw}. Keeping bits [7:0] yields ${v}.`;
          if (!conditional && n === 0) note = `Zero-extend both operands before adding. add9 = ${bin(raw,9)}₂. Bit 8 is carry_add.`;
          if (!conditional && n === 7) note = `a > b is ${+(i.a > i.b)}. The comparison selects ${i.a > i.b ? 'a' : 'b'} = ${v}.`;
          probe(note);
          const w = conditional ? 138 : 186;
          box(210, y - 20, w, 40, active ? 'gate' : 'chip');
          if (glyph) gate(224, y, glyph);
          text(210 + w/2 + (glyph ? 28 : 0), y, !conditional && n === 0 ? 'add9 = a + b' : expr, 'operation');
          end();
          arrow(`M${210+w} ${y}H${x}`, active);
          const cx = (210 + w + x) / 2;
          probe(`${expr} drives input ${bin(n,3)}. ${signal('Value',v)}.`);
          box(cx-66,y-19,132,38,active ? 'pin on' : 'pin');
          text(cx,y-8,conditional ? `op ${bin(n,3)}` : n === 0 ? 'add8 = add9[7:0]' : name,'key');
          text(cx,y+9,`${v} · ${bin(v,8)}`,active ? 'key key-active' : 'key');
          end();
        });
        if (conditional) {
          const group = bit(i.op,2), row = i.op & 3;
          const centers = [rows[0]+75,rows[4]+75];
          for (let k = 0; k < 2; k++) {
            selector(x,rows.slice(k*4,k*4+4),row,'op[1:0]',group === k);
            arrow(`M${x+86} ${centers[k]}H710`,group === k);
            text(663,centers[k]-14,results[k*4+row],'value');
          }
          selector(710,centers,group,'op[2]');
        } else {
          selector(x,rows,i.op,'op');
          const add9 = i.a + i.b;
          dot(420,80,bit(add9,8));
          arrow('M420 80V48H842V60',bit(add9,8));
          probe('add9[8] is the internal carry bit. It is independent of the selected opcode.');
          box(745,60,194,100,'chip');
          text(842,83,'9-bit sum','name');
          text(842,108,'add9 = ' + bin(add9,9),'operation');
          text(842,135,'carry_add = ' + bit(add9,8),'value');
          end();
        }
        const cy = (rows[0]+last)/2;
        arrow(`M${conditional ? 796 : 716} ${cy}H830`,true);
        bytePort(830,cy,112,'y',results[i.op]);
      }
    };
  }
  designs.alu = alu(parallel, {a:173,b:110,op:0}, false);
  designs.conditional = alu(nested, {a:45,b:83,op:5}, true);

  // Every combinational stage reads the same snapshot. Stage 3 feeds p
  // directly through its adder, so there is no separate s4 register.
  const cleared = () => ({
    a0:0, a1:0, a2:0, a3:0, b0:0, b1:0, b2:0, b3:0,
    s0:0, s1:0, s2:0, s3:0, p:0
  });
  function stage(q, j) {
    const a = q['a'+j], b = q['b'+j], s = q['s'+j];
    const sel = b & 1, pp = sel ? a : 0;
    return {sel, pp, sum:byte(s+pp), left:byte(a<<1), right:b>>1};
  }
  function register(x, y, name, value, width, clk, detail) {
    probe(`${name} holds ${value} · ${bin(value,width)}₂. ${detail}`);
    box(x, y-30, 64, 60, 'storage');
    text(x+32, y-14, name, 'name');
    text(x+32, y+8, value, 'value');
    wire(`M${x} ${y+11}l9 6l-9 6`,clk);
    end();
  }
  designs.pipeline = {
    title: 'pipelined_mult4',
    inputs: {a:13, b:11, rst:0}, widths: {a:4, b:4, rst:1},
    height: 488,
    hint: 'Step once to capture a and b. Change the inputs and keep stepping to follow both products.',
    initial: cleared,
    next(q, i) {
      if (i.rst) return cleared();
      const next = {a0:i.a, b0:i.b, s0:0};
      for (let j = 0; j < 4; j++) {
        const {left,right,sum} = stage(q,j);
        if (j === 3) next.p = sum;
        else {
          next['a'+(j+1)] = left;
          next['b'+(j+1)] = right;
          next['s'+(j+1)] = sum;
        }
      }
      return next;
    },
    values: ({s1,s2,s3,p}) => ({s1,s2,s3,p}),
    draw(q, i, clk) {
      band(8, 'MULTIPLIER', 'Each stage checks one bit of b. A 1 adds the shifted multiplicand to the running sum.');
      pin(12,115,60,'a',i.a,'The upper four bits are padded with zeroes as a enters a0.',4);
      pin(12,206,60,'b',i.b,'Stage 0 takes the four multiplier bits on the next rising edge.',4);
      pin(12,388,60,'0',undefined,'Every new multiplication starts with a sum of zero.');
      for (const y of [115,206,388]) arrow(`M72 ${y}H96`,!i.rst);
      for (let j = 0; j < 4; j++) {
        const x = 96 + 198*j, k = j + 1;
        const {sel, pp, sum, left, right} = stage(q,j);
        text(x+32,60,'Stage '+j,'name');
        register(x,115,'a'+j,q['a'+j],8,clk,`The multiplicand has shifted left by ${j} bit${j===1?'':'s'}.`);
        register(x,206,'b'+j,q['b'+j],4,clk,`The low bit selects ${sel?'a'+j:'zero'} for pp${j}.`);
        register(x,388,'s'+j,q['s'+j],8,clk,`The running sum before adding pp${j}.`);
        if (j < 3) {
          for (const [y,name,op,v] of [[115,'a','<< 1',left],[206,'b','>> 1',right]]) {
            wire(`M${x+64} ${y}h42`,0,true);
            probe(`${name}${k}_n = ${name}${j} ${op} = ${v}. The shifted value feeds ${name}${k}.`);
            box(x+106,y-23,68,46,'chip');
            text(x+140,y-10,op,'operation');
            text(x+140,y+10,v,'value');
            end();
            arrow(`M${x+174} ${y}h24`,!i.rst);
          }
          dot(x+78,115,sel);
          dot(x+92,206);
        } else {
          wire(`M${x+64} 115h14 M${x+64} 206h28`,0,true);
        }
        // Break the vertical a wire where it crosses b without a junction.
        arrow(`M${x+78} 115V201 M${x+78} 211V276h26`,sel);
        arrow(`M${x+92} 206V241h39V260`,sel);
        text(x+164,242,`b${j}[0]=${sel}`,'port');
        text(x+72,311,'0','key');
        arrow(`M${x+81} 311h23`,!sel);
        probe(`pp${j} = b${j}[0] ? a${j} : 0. The low bit is ${sel}, so the adder receives ${pp}.`);
        shape(`M${x+104} 255l54 10V322l-54 10Z`,'mux');
        text(x+116,276,'1',sel?'key key-active':'key');
        text(x+116,311,'0',sel?'key':'key key-active');
        shape(`M${x+126} ${sel?276:311}L${x+148} 294h10`,'wire active-path');
        text(x+109,348,`pp${j} = ${pp}`,'key');
        end();
        arrow(`M${x+158} 294h6V370`,true);
        arrow(`M${x+64} 388h82`,true);
        const sumName = j === 3 ? 'p_n' : `s${k}_n`;
        probe(`s${k}_n = s${j} + pp${j} = ${q['s'+j]} + ${pp} = ${sum}.` + (j === 3 ? ' This final sum drives p_n.' : ''));
        box(x+146,370,36,36,'gate',18);
        text(x+164,388,'+','operator');
        text(x+130,424,`${sumName} = ${sum}`,'key');
        end();
        arrow(`M${x+182} 388h16`,!i.rst);
      }
      register(888,388,'p',q.p,8,clk,'The product arrives four rising edges after its inputs enter stage 0.');
      pin(12,460,78,'clk',clk,'All blue registers sample on the same rising edge.');
      pin(101,460,78,'rst',i.rst,'Synchronous reset clears every register on a rising edge.');
      text(202,460,i.rst ? 'The next rising edge clears every register, including p.'
                         : 'On the next rising edge, all blue registers capture their inputs together.','sub');
    }
  };
})();
