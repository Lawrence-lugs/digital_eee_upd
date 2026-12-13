'use strict';

(() => {
  // The empty module in the first listing has an undriven output net.
  const bodies = ['No assignment', 'assign c = a & b;', 'assign c = a ^ b;'];
  const output = ({a,b,body}) => ['Z', a & b, a ^ b][body];
  designs.ports = {
    title: 'my_first_module', inputs: {a:1, b:0, body:0}, widths: {a:1, b:1, body:2},
    choices: {body:bodies}, tableKey:['a','b'], height:256,
    hint: 'Try both inputs, then choose an assignment for the module body. Z means high impedance.',
    values(q,i) { return {c:output(i)}; },
    draw(q,i) {
      const c = output(i);
      band(8,'MODULE PORTS','a and b enter the module. The wire c leaves it.');
      box(214,56,532,182,'chip',10);
      text(480,79,'my_first_module','name');
      text(480,213,bodies[i.body],'operation');
      for (const [name,y] of [['a',121],['b',163]]) {
        pin(42,y,100,name,i[name]);
        arrow(`M142 ${y}H214`,i[name]);
        text(240,y,name,'value');
        wire(`M266 ${y}H${i.body?424:323}`,i[name]);
      }
      if (i.body) {
        logicGate(i.body===1?'and':'xor',424,100,112,84,bodies[i.body]);
        wire('M536 142H696',c);
      } else {
        probe('The module declares ports but has no logic driving its output.');
        box(340,115,280,54,'band');
        text(480,142,'// Design will go here','operation');
        end();
        wire('M640 142H696',false);
      }
      text(720,142,'c','value');
      arrow('M746 142H811',c===1);
      pin(811,142,100,'c',c,c==='Z'?'Nothing inside this module drives c.':'The assignment drives c to '+c+'.');
      text(91,203,'Inputs','name');
      text(862,182,'Output','name');
    }
  };

  designs.instances = {
    title:'top · two adder instances', inputs:{x:1,y:0,ports:0}, widths:{x:1,y:1,ports:1},
    choices:{ports:['Ordered','Named']}, tableKey:['x','y'], height:364,
    hint:'Switch between ordered and named connections. Both copies share x and y, but each drives its own output.',
    values(q,{x,y}) { return {sum1:x^y, sum2:x^y}; },
    draw(q,{x,y,ports}) {
      const sum = x^y;
      band(8,'INSTANTIATION','Each instance computes the one-bit sum a ^ b. There is no carry output.');
      box(147,53,608,298,'chip',9);
      text(177,73,'top','name');
      pin(23,106,88,'x',x);
      pin(23,138,88,'y',y);
      wire('M111 106H197V250',x);
      wire('M111 138H239V282',y);
      dot(197,106,x);
      dot(239,138,y);
      for (const [n,name] of ['my_adder','my_extra_adder'].entries()) {
        const cy = 122 + 144*n;
        const dest = 'sum'+(n+1);
        const bindings = ports ? `.a(x), .b(y), .sum(${dest})` : `x, y, ${dest}`;
        arrow(`M197 ${cy-16}H292`,x);
        arrow(`M239 ${cy+16}H292`,y);
        box(292,cy-58,420,130,'storage',8);
        text(502,cy-44,name,'name');
        text(314,cy-16,'a','value');
        text(314,cy+16,'b','value');
        wire(`M335 ${cy-16}H461`,x);
        wire(`M335 ${cy+16}H461`,y);
        logicGate('xor',461,cy-32,82,64,'XOR gives 1 when exactly one input is 1.');
        wire(`M543 ${cy}H650`,sum);
        text(678,cy,'sum','key');
        text(502,cy+51,'('+bindings+')','operation');
        arrow(`M712 ${cy}H824`,sum);
        pin(824,cy,110,dest,sum,name+' drives '+dest+' through its sum port.');
      }
    }
  };
})();
