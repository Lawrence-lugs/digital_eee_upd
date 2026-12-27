'use strict';

(() => {
  // The clock triangle marks the sampling edge. D is the next input, Q is
  // the stored value. Reset, if present, has priority over D.
  function register(x,y,w,d,q,clk,name) {
    const cx = x + w/2;
    probe(name + ' holds ' + q + '. On a rising edge it samples D unless reset is asserted.');
    box(x,y-55,w,110,'storage',8);
    text(cx,y-33,name,'name');
    text(x+32,y,'D '+d,'value');
    text(x+w-32,y,'Q '+q,'value');
    shape(`M${cx-12} ${y+55}l12 -16 12 16`,clk?'wire hi':'wire');
    end();
  }
  function clockPin(x,y,top,level) {
    pin(x-48,y,96,'clk',level,'Toggle CLK twice for one complete cycle. Only a rising edge changes the registers.');
    arrow(`M${x} ${y-12}V${top}`,level);
  }
  function mux(x,y,sel,signal) {
    probe(signal+' = '+sel+' selects the '+(sel?'lower':'upper')+' input.');
    shape(`M${x} ${y-64}l102 22v84l-102 22Z`, 'mux');
    for (const n of [0,1]) {
      const cy = y-34+n*68;
      text(x+20,cy,n,sel===n?'value':'operation');
      if (sel===n) shape(`M${x+38} ${cy}H${x+63}V${y}H${x+102}`, 'wire active-path');
    }
    end();
    arrow(`M${x+51} ${y+104}V${y+53}`,sel);
    pin(x-1,y+116,104,signal,sel);
  }

  function flipFlop(enabled) {
    const data = (q,i) => enabled && !i.enable ? q.q : i.d;
    return {
      title:enabled?'D flip-flop with enable':'D flip-flop',
      inputs:enabled?{d:1,enable:1}:{d:1},
      widths:enabled?{d:1,enable:1}:{d:1}, height:enabled?324:264,
      initial:() => ({q:'X'}),
      bitOutputs:['q'],
      next:(q,i) => ({q:data(q,i)}),
      values:q => ({q:q.q}),
      hint:enabled?'Capture d once. Lower enable and change d. The mux now sends Q back to D.':
        'Change d while CLK is low, then raise CLK. X means the register has yet to capture a bit.',
      draw(q,i,clk) {
        const d = data(q,i), y = enabled?166:118;
        const x = enabled?524:374;
        band(8,enabled?'REGISTER HOLD':'RISING EDGE',enabled?
          'With enable low, the feedback path returns the stored bit to D.':'Q keeps its value between rising edges, even when d changes.');
        register(x,y,212,d,q.q,clk,'D flip-flop');
        clockPin(x+106,y+116,y+55,clk);
        arrow(`M${x+212} ${y}H811`,q.q===1);
        pin(811,y,108,'q',q.q,q.q==='X'?'q is unknown before the first enabled rising edge.':'q is the stored bit.');
        if (enabled) {
          pin(28,200,108,'d',i.d);
          arrow('M136 200H262',i.enable);
          arrow('M776 166V68H188V132H262',!i.enable);
          dot(776,166,q.q===1);
          text(478,52,'q = '+q.q,'operation');
          mux(262,y,i.enable,'enable');
          arrow('M364 166H524',true);
          text(444,146,'D = '+d,'operation');
        } else {
          pin(41,y,108,'d',i.d);
          arrow(`M149 ${y}H${x}`,i.d);
          text(256,y-21,'Data in','name');
          text(700,y-21,'Stored bit','name');
        }
      }
    };
  }
  designs.dff = flipFlop(false);
  designs.enabled = flipFlop(true);

  function counter(mode) {
    const asyncClear = mode === 'async';
    const upDown = mode !== 'sync';
    const inputs = asyncClear ? {up:1,nrst:1} : upDown ? {start:0,up:1} : {reset:0};
    const initial = (i=inputs) => ({count:upDown ? (i.start ?? 0) : 6});
    const clear = i => asyncClear ? !i.nrst : !!i.reset;
    const next = ({count},i) => ({count:clear(i) ? 0 : (count + (i.up===0?-1:1)) & 15});
    return {
      title:asyncClear?'Up/down · asynchronous clear':upDown?'Up/down counter':'Counter · synchronous reset',
      inputs, widths:asyncClear?{up:1,nrst:1}:upDown?{start:4,up:1}:{reset:1},
      seeds:mode==='plain'?['start']:[], height:342,
      initial, next,
      settle:asyncClear ? (q,i) => i.nrst ? q : {count:0} : undefined,
      values:q => ({count:q.count, bits:bin(q.count,4)}),
      hint:asyncClear?'Lower nrst between edges. The count clears at once. Release nrst to resume counting.':
        upDown?'Set the starting count at edge 0. Try counting down from 0. What fits in four bits?':
        'Raise reset while the clock is low. The count clears only on the next rising edge.',
      draw(q,i,clk) {
        const n = q.count, d = next(q,i).count;
        const inc = (n+1)&15, dec = (n-1)&15;
        band(8,'4-BIT COUNTER',asyncClear?'A low nrst overrides the clock. A high nrst lets the counter run.':
          upDown?'The selected result feeds D. Only a rising edge changes the count.':
          'The reset input selects zero or the sum for the next rising edge.');
        const ctrl = upDown?'up':'reset', sel = i[ctrl];
        const holdReset = asyncClear && !i.nrst;
        arrow('M801 169V65H72V135H123',true);
        dot(801,169,true);
        text(431,51,'count = '+bin(n,4),'operation');
        if (upDown) {
          dot(72,135,true);
          arrow('M72 135V203H123',true);
        }
        const paths = upDown ? [['− 1',dec],['+ 1',inc]] : [['+ 1',inc],['0',0]];
        for (const [index,[op,result]] of paths.entries()) {
          const y = 135+index*68;
          const active = sel===index && !holdReset;
          probe(op==='0'?'Synchronous reset selects zero.':n+' '+op+' gives '+result+' in four bits.');
          box(123,y-25,140,50, op==='0'?'pin':'gate');
          text(193,y,op==='0'?'0000':n+' '+op,'operator');
          end();
          arrow(`M263 ${y}H381`,active);
          text(322,y-18,bin(result,4),'operation');
        }
        mux(381,169,sel,ctrl);
        arrow('M483 169H591',!holdReset);
        const muxOut = paths[sel][1];
        text(535,149,bin(muxOut,4),'operation');
        register(591,169,174,muxOut,n,clk,'count [3:0]');
        clockPin(678,285,224,clk);
        if (asyncClear) {
          pin(502,285,104,'nrst',i.nrst,'Active-low asynchronous reset clears count without a clock edge.');
          arrow('M554 273V205H585',holdReset);
          shape('M585 205a3 3 0 1 0 6 0a3 3 0 1 0 -6 0','pin');
          text(616,205,'CLR','key');
        }
        arrow('M765 169H846',true);
        pin(846,169,100,'count',n,'Current count = '+n+' · '+bin(n,4)+'₂',4);
        text(868,219,'Next Q = '+d,'value');
      }
    };
  }
  designs.updown = counter('plain');
  designs.updown_reset = counter('async');
  designs.increment = counter('sync');

  designs.swap = {
    title:'Two registers · swap',inputs:{a0:10,b0:5}, widths:{a0:4,b0:4}, seeds:['a0','b0'], height:320,
    initial:({a0=10,b0=5}={}) => ({a:a0,b:b0}),
    next:({a,b}) => ({a:b,b:a}),
    values:({a,b}) => ({a:bin(a,4),b:bin(b,4)}),
    hint:'Choose the starting values at edge 0. Both registers capture the other register’s old value on the same edge.',
    draw({a,b},i,clk) {
      band(8,'REGISTER SWAP','The same clock reaches both registers. Follow the two Q outputs back to D.');
      register(176,152,198,b,a,clk,'a [3:0]');
      register(586,152,198,a,b,clk,'b [3:0]');
      arrow('M374 152H586',true);
      pin(417,152,126,'a',bin(a,4),'a holds '+a+' and feeds the D input of b.',4);
      arrow('M784 152H855V66H106V152H176',true);
      pin(417,66,126,'b',bin(b,4),'b holds '+b+' and feeds the D input of a.',4);
      arrow('M480 249H275V207',clk);
      arrow('M480 249H685V207',clk);
      wire('M480 277V249',clk);
      dot(480,249,clk);
      pin(426,289,108,'clk',clk);
    }
  };
})();
