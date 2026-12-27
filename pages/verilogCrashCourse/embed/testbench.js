'use strict';

(() => {
  const initial = () => ({state:'IDLE',counter:0,result:0,done:0});
  function next(q,i) {
    if (i.reset) return initial();
    switch (q.state) {
      case 'IDLE': return {...q,done:0,state:i.start ? 'LOAD' : 'IDLE'};
      case 'LOAD': return {...q,counter:i.b,result:0,state:'ADD'};
      case 'ADD': return q.counter
        ? {...q,result:(q.result+i.a)&255,counter:q.counter-1}
        : {...q,state:'DONE'};
      case 'DONE': return {...q,done:1,state:'IDLE'};
    }
  }

  function register(x,y,w,name,bits,now,after,hint,active) {
    probe(hint);
    box(x,y,w,78,'storage');
    text(x+w/2,y+19,name+' ['+bits+']','name');
    text(x+w/2,y+41,'D = '+after,'operation');
    text(x+w/2,y+62,'Q = '+now,'value');
    shape(`M${x} ${y+49}l10 7 -10 7`,active?'wire hi':'wire');
    end();
  }

  function draw(q,i,clk) {
    const d = next(q,i);
    const load = !i.reset && q.state === 'LOAD';
    const add = !i.reset && q.state === 'ADD' && q.counter > 0;
    band(10,'TESTBENCH','tb_multiplier drives the inputs. The device under test drives result and done.');
    box(20,65,151,286,'chip');
    text(95,87,'Stimulus','name');
    const lines = [['clk',clk,118],['reset',i.reset,170],['start',i.start,222],['b',i.b,274],['a',i.a,326]];
    const help = [
      'Only a rising edge updates the state and data registers.',
      'A high reset clears all registers on the next rising edge.',
      'The controller samples start in IDLE.',
      'LOAD copies b into the four-bit counter.',
      'Each addition uses the live value of a. Hold it steady for a multiplication.'
    ];
    lines.forEach(([name,value,y],n) => {
      pin(36,y,119,name,value,help[n],n<3?1:4);
      arrow(`M155 ${y}H260`,n<3 ? value : n===3 ? load : add);
      if (n>2) text(208,y-12,'4 bits','sm');
    });

    // Controller and datapath inside uut. The zero test uses the current Q.
    box(260,65,530,286,'band',9);
    text(525,87,'uut   ·   multiplier_fsm','name');
    probe('The FSM checks the current counter before it decides whether to add again.');
    box(275,104,198,139,'chip');
    text(374,126,'Controller','name');
    text(374,155,q.state+' → '+d.state,'value');
    text(374,185,'counter == 0  ·  '+Number(!q.counter),'operation');
    text(374,216,i.reset ? 'Reset' : load ? 'Load' : add ? 'Add and decrement' : q.state==='DONE' ? 'Assert done' : 'Hold data','key');
    end();
    for (const y of [118,170,222]) wire(`M260 ${y}H275`,lines.find(row=>row[2]===y)[1]);

    arrow('M473 133H628',d.done);
    register(628,103,129,'done',1,q.done,d.done,'DONE sets done as the controller returns to IDLE. IDLE clears it on the next edge.',clk);
    arrow('M757 137H826',q.done);
    pin(826,137,116,'done',q.done,'Look for one high cycle after the final ADD check.');

    arrow('M260 274H324',load);
    arrow('M260 326H324',add);
    probe('LOAD sets the counter to b and the sum to zero. ADD subtracts one and adds a while the counter is positive.');
    box(324,255,149,87,'gate');
    text(399,274,'Next values','name');
    text(399,297, i.reset ? '0' : load ? 'b' : add ? 'counter − 1' : 'counter','operation');
    text(399,321, i.reset || load ? '0' : add ? 'result + a' : 'result','operation');
    end();
    arrow('M399 243V255',add||load);
    arrow('M473 297H510V223H548',load||add||i.reset);
    arrow('M473 321H600V306H628',load||add||i.reset);
    register(548,190,145,'counter',4,q.counter,d.counter,'After the last decrement, the next edge moves the FSM to DONE.',clk);
    register(628,271,129,'result',8,q.result,d.result,'Each successful ADD stores the new sum. LOAD clears it for the next operation.',clk);
    arrow('M693 227H720V184H473',!q.counter);
    arrow('M757 306H826',add||q.done);
    pin(826,306,116,'result',q.result,'The testbench reads the eight-bit result when done rises.',8);

    band(372,'RISING EDGE','The selected state is active now. D is the value waiting for the next edge.');
    const stages = [
      ['IDLE','Check start'],['LOAD','Clear sum, load b'],
      ['ADD','Test counter'],['DONE','Raise done']
    ];
    stages.forEach(([state,label],n) => {
      const x = 27 + n*236;
      if (n<3) arrow(`M${x+196} 448h40`,!i.reset && state===q.state && d.state!==state);
      box(x,418,196,59,q.state===state?'pin on':'chip');
      text(x+98,436,state,q.state===state?'key-active':'key');
      text(x+98,459,label,'sm');
    });
  }

  designs.testbench = {
    title:'Multiplier testbench', height:495,
    bitOutputs:['done'],
    inputs:{reset:0,start:1,a:3,b:5}, widths:{reset:1,start:1,a:4,b:4},
    initial, next, values:q=>q, draw,
    hint:'Pulse start for one rising edge. Hold a and b steady until done goes high.'
  };
})();
