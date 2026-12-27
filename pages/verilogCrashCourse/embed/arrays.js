'use strict';

// Extra 01. The two overrides and both generate loops use the parameters in the lesson.
(() => {
  function tick(count, max, {rst, en}) {
    if (rst) return [0, 0];
    if (!en) return [count, 0];
    return count === max ? [0, 1] : [count + 1, 0];
  }

  designs.counters = {
    title: 'top · flex_counter',
    bitOutputs: ['t16', 't4'],
    inputs: {en:1, rst:0}, widths: {en:1, rst:1},
    height: 414,
    hint: 'Step three times to see both terminal counts. Raise rst and step to start both at zero.',
    // Start just before both rollovers, after 49,998 enabled edges from reset.
    initial: () => ({c16:49998, t16:0, c4:8, t4:0}),
    next(q, i) {
      const [c16,t16] = tick(q.c16, 50000, i);
      const [c4,t4] = tick(q.c4, 9, i);
      return {c16,t16,c4,t4};
    },
    values: q => q,
    draw(q, i, clk) {
      const d = this.next(q,i);
      band(8, 'TWO COUNTERS', 'Both instances sample the same three signals. Their parameter values are fixed when you build the circuit.');
      // Fan each top-level control out to the corresponding port on each instance.
      for (const [n,[name,v]] of [['clk',clk],['rst',i.rst],['en',i.en]].entries()) {
        const y = 91 + 44*n, x = 158 + 33*n;
        pin(18,y,100,name,v);
        wire(`M118 ${y}H${x}v181`,v);
        dot(x,y,v);
        arrow(`M${x} ${y}H267`,v);
        arrow(`M${x} ${y+181}H267`,v);
      }
      for (const [n,[width,max]] of [[16,50000],[4,9]].entries()) {
        const cy = 135 + 181*n, c = 'c'+width, t = 't'+width;
        probe(`u_cnt${width} counts from 0 through ${max}. With en high, ${t} pulses every ${max+1} rising edges.`);
        box(267,cy-76,430,152,'chip');
        text(483,cy-56,'u_cnt'+width+'   ·   flex_counter','name');
        text(483,cy-31,`WIDTH = ${width}     MAX = ${max}`,'operation');
        for (const [k,label] of ['clk','reset','enable'].entries()) {
          text(311,cy-44+44*k,label,'pintext');
        }
        wire(`M267 ${cy-51}l10 7l-10 7`,clk);
        box(366,cy-10,232,69,'storage');
        text(482,cy+10,i.rst ? 'Reset' : !i.en ? 'Hold count' : d[t] ? 'Wrap and pulse' : 'Increment','name');
        text(482,cy+36,`Next   ${c} = ${d[c]}   ${t} = ${d[t]}`,'key');
        text(657,cy-18,'count','pintext');
        text(657,cy+36,'tick','pintext');
        end();
        arrow(`M697 ${cy-18}H773`,!i.rst && i.en);
        text(735,cy-33,width+' bits','sm');
        arrow(`M697 ${cy+36}H773`,q[t]);
        pin(773,cy-18,166,c,q[c],'',width);
        pin(773,cy+36,166,t,q[t],`${t} goes high on the edge that takes ${c} from ${max} to 0 with en high and rst low.`);
      }
    }
  };

  const index = i => 5*i.row + i.col;
  designs.matrix = {
    title: 'matrix_3x5',
    inputs: {row:1, col:2, data_in:42, we:1, reset:0},
    widths: {row:2, col:3, data_in:8, we:1, reset:1},
    choices: {row:[0,1,2], col:[0,1,2,3,4]},
    height: 417,
    hint: 'Step once to write a byte. Lower we and step again to read it back. X marks an unwritten byte.',
    initial: () => ({mat:Array(15).fill('X'), data_out:0}),
    next(q, i) {
      if (i.reset) return {mat:q.mat, data_out:0};
      const p = index(i);
      const mat = q.mat.slice();
      if (i.we) mat[p] = i.data_in;
      // Both nonblocking assignments sample the previous state on the same edge.
      return {mat, data_out:q.mat[p]};
    },
    values: (q, i) => ({'mat[row][col]':q.mat[index(i)], data_out:q.data_out}),
    draw(q, i, clk) {
      const write = i.we && !i.reset, x = 260 + 99*i.col, y = 159 + 88*i.row;
      band(8, '3 × 5 BYTE ARRAY', 'The highlighted cell supplies its old byte to the output register, even during a write.');
      pin(19,85,82,'row',i.row,'Select one of three rows.',2);
      pin(112,85,82,'col',i.col,'Select one of five columns.',3);
      arrow('M60 97V130',!i.reset);
      arrow('M153 97V130',!i.reset);
      probe(`Only mat[${i.row}][${i.col}] can be written. The decoder checks both indices and the write enable.`);
      box(19,130,175,132,'chip');
      text(106,154,'Address decoder','name');
      text(106,183,`mat[${i.row}][${i.col}]`,'value');
      text(106,215,i.reset ? 'No access' : write ? 'Read and write' : 'Read only','key');
      text(61,245,'we','port');
      text(147,245,'reset','port');
      end();
      pin(19,297,81,'we',i.we);
      pin(104,297,90,'reset',i.reset,'Reset clears data_out on the next edge and leaves all 15 cells intact.');
      arrow('M60 285V262',i.we);
      arrow('M148 285V262',i.reset);
      pin(19,365,175,'data_in',i.data_in,'The write port accepts one byte, from 0 to 255.',8);
      // Route the selected read and write paths through the gaps between rows.
      arrow(`M194 177H206V${y-41}H${x-18}v13`,!i.reset);
      arrow(`M194 365H217V${y+44}H${x-18}v-16`,write);
      for (let c=0; c<5; c++) {
        text(260+99*c,87,'col '+c,c===i.col?'key key-active':'key');
      }
      for (let r=0; r<3; r++) {
        for (let c=0; c<5; c++) {
          const cx = 260+99*c, cy = 159+88*r, v = q.mat[5*r+c];
          const selected = r===i.row && c===i.col;
          probe(`mat[${r}][${c}] ${v==='X' ? 'has not been written.' : 'holds '+v+' · '+bin(v,8)+'₂.'}` +
            (selected && write ? ' The next edge writes '+i.data_in+'.' : ''));
          box(cx-40,cy-28,80,56,selected?'gate':'storage');
          text(cx,cy-12,`[${r}][${c}]`,'pintext');
          text(cx,cy+11,v,'value');
          wire(`M${cx-40} ${cy+6}l8 6l-8 6`,clk);
          end();
        }
      }
      arrow(`M${x+18} ${y+28}v10H717V181H748`,!i.reset);
      pin(751,85,86,'clk',clk,'Every cell and the output register share this clock.');
      pin(846,85,95,'reset',i.reset);
      arrow('M794 97V133',clk);
      arrow('M894 97V133',i.reset);
      const next = i.reset ? 0 : q.mat[index(i)];
      probe('The read port is registered. Changing the address changes D immediately. Q waits for the clock.');
      box(748,133,195,128,'storage');
      wire('M787 133l7 10l7 -10',clk);
      text(894,151,'reset','port');
      text(846,180,'D = '+next,'value');
      text(846,209,'Output register','name');
      text(846,239,'Q = '+q.data_out,'value');
      end();
      arrow('M846 261V299',true);
      pin(748,311,195,'data_out',q.data_out,'The output holds the byte captured on the last rising edge.',8);
      text(846,357,'Next edge','name');
      text(846,381,i.reset ? 'Clear data_out' : write ? `Read ${next}, write ${i.data_in}` : `Read ${next}`,'operation');
    }
  };

  const ports = (name, values) => Object.fromEntries(values.map((value,n) => [`${name}[${n}]`,value]));
  const bytes = (name, size) => ports(name, Array(size).fill(8));
  const sum = (i,k) => i[`a[${k}]`] + i[`b[${k}]`];

  designs.lanes = {
    title: 'vector_add',
    inputs: {...ports('a',[12,250,63,128]), ...ports('b',[5,10,1,127])},
    widths: {...bytes('a',4), ...bytes('b',4)},
    height: 378,
    tableKey: false,
    hint: 'Change a[1] and watch y[1]. Each adder keeps the low eight bits of its own sum.',
    values: (q, i) => ports('y',Array.from({length:4}, (_,k) => sum(i,k) & 255)),
    draw(q, i) {
      band(8, 'FOUR ADDERS', 'Each gen_lane[k] contains one lane_adder. A carry out of bit 7 stays out of the other lanes.');
      for (let k=0; k<4; k++) {
        const x = 132+232*k, a = `a[${k}]`, b = `b[${k}]`, total = sum(i,k), y = total & 255;
        pin(x-104,78,98,a,i[a],'',8);
        pin(x+6,78,98,b,i[b],'',8);
        arrow(`M${x-55} 90V132`,true);
        arrow(`M${x+55} 90V132`,true);
        probe(`gen_lane[${k}].u_add computes ${i[a]} + ${i[b]} = ${total}. Bits [7:0] give ${y}.`);
        box(x-104,132,208,152,'chip');
        text(x,153,`gen_lane[${k}].u_add`,'name');
        shape(`M${x-77} 174h64l13 11l13 -11h64l-22 39h-110Z`,'gate');
        text(x,198,'+','operator');
        text(x,233,`${i[a]} + ${i[b]} = ${total}`,'value');
        text(x,263,total>255 ? 'Drop the carry bit' : 'Fits in 8 bits', total>255 ? 'selected':'key');
        end();
        arrow(`M${x} 284V319`,true);
        pin(x-77,331,154,`y[${k}]`,y,'',8);
        text(x,359,bin(y,8),'operation');
      }
    }
  };

  const slices = [0,1,2,3,4,5,6,7];
  designs.bank = {
    title: 'reg_bank',
    traceInputs(i) {
      const bytes = slices.map(k => i[`din[${k}]`]);
      return {load_all:i.load_all, reset:i.reset,
              'din[0:3]':bytes.slice(0,4).join(' '), 'din[4:7]':bytes.slice(4).join(' ')};
    },
    inputs: {load_all:1, reset:0, ...ports('din',[2,4,8,16,32,64,128,255])},
    widths: {load_all:1, reset:1, ...bytes('din',8)},
    height: 430,
    hint: 'Load eight bytes together, then lower load_all. Edit any input and step again to see what the registers hold.',
    initial: () => Array(8).fill(0),
    next(q, i) {
      if (i.reset) return Array(8).fill(0);
      return i.load_all ? slices.map(k => i[`din[${k}]`]) : q;
    },
    values: q => ({'dout[0:3]':q.slice(0,4).join(' '), 'dout[4:7]':q.slice(4).join(' ')}),
    draw(q, i, clk) {
      const d = this.next(q,i), load = i.load_all && !i.reset;
      const action = i.reset ? 'clear all eight registers' : load ? 'load all eight input bytes' : 'hold the stored bytes';
      band(8, 'REGISTER BANK', `The next rising edge will ${action}. Each gen_bank[i] contains a reg_slice.`);
      // Shared controls enter the top of each register. Only dots mark connections.
      const rails = [['reset',i.reset],['load_all',i.load_all],['clk',clk]];
      for (const [n,[name,v]] of rails.entries()) {
        const y = 134+34*n;
        pin(12,y,98,name,v);
        wire(`M110 ${y}H${863+n*22}`,v);
      }
      for (const k of slices) {
        const x = 154 + k*106, name = `din[${k}]`;
        pin(x-48,78,96,name,i[name],'',8);
        arrow(`M${x} 90v16h33V239`,load);
        for (const [n,[,v]] of rails.entries()) {
          const rail = x - 33 + 22*n, y = 134+34*n;
          if (k<7) dot(rail,y,v);
          arrow(`M${rail} ${y}V239`,v);
        }
        probe(`gen_bank[${k}].u_rs holds ${q[k]}. On the next edge it will ${i.reset?'clear to 0':load?'load '+d[k]:'keep '+q[k]}.`);
        box(x-48,239,96,111,'storage');
        text(x-33,256,'R','port');
        text(x-11,256,'EN','port');
        wire(`M${x+4} 239l7 10l7 -10`,clk);
        text(x+33,256,'D','port');
        text(x,283,`Slice ${k}`,'name');
        text(x,306,'Next '+d[k],'operation');
        text(x,331,'Q '+q[k],'value');
        end();
        arrow(`M${x} 350V380`,!!q[k]);
        pin(x-48,392,96,`dout[${k}]`,q[k],'',8);
      }
      text(53,256,'R = reset','port');
      text(53,279,'EN = load_all','port');
    }
  };
})();
