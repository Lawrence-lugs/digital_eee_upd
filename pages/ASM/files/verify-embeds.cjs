/**
 * Run with Node, Playwright and Chrome after building the lessons.
 * The server exposes only these self-contained pages on loopback.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const lessons = {
  declarations: [['Flag','S0',{outBit:1,A:0}],['stepSim','S1',{outBit:0,A:1}]],
  decision: [['stepSim','S1',{B:0}]],
  'active-path': [['stepSim','S1',{outBit:0,B:5}],['resetSim','S0',{B:5}],
                  ['Flag','S0',{B:5,outBit:1}],['stepSim','S2',{B:0,outBit:0}]],
  hold: [['stepSim','SET',{A:0,done:1}],['stepSim','S0',{A:5,done:0}],
         ['stepSim','SET',{A:5,done:1}],['resetSim','S0',{A:0,done:0}]],
  combinational: [['request','WAIT',{ready:1,grant:1}],['request','WAIT',{ready:1,grant:0}]],
  registered: [['request','WAIT',{ready:0,grant:0}],['stepSim','WAIT',{ready:1,grant:1}],
               ['request','WAIT',{grant:1}],['stepSim','WAIT',{grant:1}],['resetSim','WAIT',{grant:0,ready:0}]],
  enable: [['enable','RUN',{count:0}],['stepSim','RUN',{count:1}],
           ['enable','RUN',{count:1}],['stepSim','RUN',{count:1}]],
  swap: [['stepSim','DONE',{A:9,B:3}],['stepBack','SWAP',{A:3,B:9}]],
  'swap-reversed': [
         ['stepSim','DONE',{A:9,B:3}],['stepBack','SWAP',{A:3,B:9}]]
};

async function checkLessons(page,url) {
  for (const [name,steps] of Object.entries(lessons)) {
    await page.goto(url+name+'.html');
    assert(await page.evaluate(() => {
      const r=svgEl.getBBox(), v=svgEl.viewBox.baseVal;
      return document.body.classList.contains('light') && document.querySelector('#btnSynth').offsetWidth>0 && r.x>=v.x && r.y>=v.y &&
        r.x+r.width<=v.x+v.width && r.y+r.height<=v.y+v.height;
    }));
    for (const [act,state,vars] of steps) {
      if (act.startsWith('step') || act==='resetSim') await page.click(`button[onclick="${act}()"]`);
      else {
        const field=page.locator(`.var-int-input[data-key="${act}"]`);
        await field.fill((await field.inputValue())==='0'?'1':'0');
      }
      const v=await page.evaluate(()=>[blocks.find(b=>b.id===activeBlock).name,simVars]);
      assert.equal(v[0],state,name+' '+act);
      for (const k in vars) assert.equal(v[1][k],vars[k],name+' '+act+' '+k);
    }
    console.log(name,steps.length,'interaction checks passed');
  }
}

// Run the original ASM SimulatEEE compiler and the ROM hardware in distinct
// browsing contexts. Compare pre-edge outputs, pending state and every bank.
async function compare(page,url,name,bits) {
  await page.goto(url+name+(bits===8?'-eight':'')+'.html');
  await page.evaluate(async name=>{
    const frame=document.createElement('iframe');
    frame.id='hardware';
    frame.src='circuit.html?example='+name;
    const ready=new Promise(resolve=>frame.onload=resolve);
    document.body.append(frame);
    await ready;
  },name);
  const hw=page.frameLocator('#hardware');
  if (bits===8) await hw.locator('#inputs select').selectOption('8');
  // Exercise real controls and compare the user-visible signals at each step.
  await page.evaluate(name=>{
    const hw=document.getElementById('hardware').contentDocument;
    const click=selector=>hw.querySelector(selector).click();
    const change=key=>{
      const field=document.querySelector('.var-int-input[data-key="'+key+'"]');
      field.value=String(1-Number(field.value));
      field.dispatchEvent(new Event('input',{bubbles:true}));
      click('#in-'+key);
    };
    function check() {
      const state=blocks.find(b=>b.id===activeBlock).name;
      if (hw.getElementById('state').textContent.split(' →')[0]!==state) throw Error('state '+state);
      for (const el of hw.querySelectorAll('[data-signal]')) {
        const key=el.dataset.signal;
        const asm=document.querySelector('[data-varkey="'+key+'"]');
        if (Number(el.textContent)!==Number(asm.textContent)) throw Error(key+' at '+simStep);
      }
    }
    const step=()=>{ stepSim(); click('#step'); check(); };
    check();
    const banks=hw.querySelectorAll('#bank option').length;
    for (const selector of ['.data-mux','.unused','.feedback','.port.key-active']) {
      if (hw.querySelectorAll(selector).length!==banks) throw Error('expected one '+selector+' per register');
    }
    // The multiplier also has a separate 2:1 mux for its combinational result.
    if (hw.querySelectorAll('.mux').length!==banks+Number(name==='multiplier')) throw Error('unexpected mux count');
    if (name==='verilog') {
      change('request'); check(); step(); step(); change('request'); step(); change('request'); check();
      click('#in-reset'); check(); // Synchronous reset waits for the rising edge.
      resetSim(); click('#clock'); check();
      click('#in-reset'); click('#clock'); check(); step();
    } else if (name==='request') {
      change('start'); step(); change('start'); change('request'); check();
      stepSim(); click('#clock'); check(); // rising
      change('stop'); check(); click('#clock'); check(); // falling
      step(); change('start'); step(); check();
    } else {
      for(let i=0;i<8;i++) step();
    }
    stepBack(); click('#back'); check();
    resetSim(); click('#reset'); check();
    if (name!=='verilog') {
      click('[data-view="rom"]');
      if (!hw.querySelector('tr.current')) throw Error('missing ROM row');
      for (const row of hw.querySelectorAll('#romPanel tbody tr')) {
        if (!/^(00|01|10) /.test(row.cells[row.cells.length-2].textContent)) throw Error('invalid mux select');
      }
    }
    click('[data-view="gates"]');
    const labels=Array.from(hw.querySelectorAll('#drawing text'),node=>node.textContent);
    if (!labels.includes('D flip-flop')) throw Error('no flip-flop');
    if (labels.filter(t=>t==='AND').length!==3 || labels.filter(t=>t==='OR').length!==1)
      throw Error('expected three parallel mux terms and one OR');
  },name);
  // Exchange only snapshots and the step function between the two test frames.
  const frame=page.frames().find(f=>f.url().includes('circuit.html'));
  await frame.evaluate(()=>{
    window.testHardware={
      reset,inputs,settle,rise,
      state:s=>design.states[s],
      registers:()=>q
    };
  });
  const count=await page.evaluate(name=>{
    const model=compileAsmDesign();
    const circuit=document.getElementById('hardware').contentWindow.testHardware;
    let state,values,checks=0;
    const states=Object.fromEntries(blocks.map(b=>[b.id,b.name]));
    function init(data) {
      Object.assign(circuit.inputs,data);
      circuit.reset();
      state=startBlockId;
      values={...userVars,...regInitValues,...data};
    }
    function tick(data={}) {
      Object.assign(values,data);
      Object.assign(circuit.inputs,data);
      const {scope}=settleAsmState(model,state,values);
      const a=asmCycle(model,state,values);
      const c=circuit.settle();
      function same(key,left,right) {
        if (left!==right) throw Error(JSON.stringify({key,left,right,scope,state}));
      }
      if (![0,1,2].includes(c.c.sel)) throw Error('unconnected mux input selected');
      for (const row of c.rows) {
        same('feedback',row.ports[0],circuit.registers()[row.name]);
        same('mux output',row.ports[c.c.sel],c.next[row.name]);
      }
      same('state',states[state],circuit.state(circuit.registers().S));
      same('next',states[a.next],circuit.state(c.next.S));
      for (const k of model.comb) same(k,scope[k],c.out[k]);
      for (const k of model.registered) {
        same(k,values[k],circuit.registers()[k]);
        same(k+' next',a.values[k],c.next[k]);
      }
      circuit.rise();
      state=a.next;
      values=a.values;
      checks++;
    }
    if (name==='verilog') {
      init({request:0,reset:0});
      for (let i=0;i<260;i++) {
        tick({request:0}); tick({request:1});
      }
    } else if (name==='request') {
      const data=n=>({start:n&1,request:(n>>1)&1,stop:(n>>2)&1});
      for (let first=0;first<8;first++) for (let second=0;second<8;second++) {
        init(data(first)); tick(); tick(data(second)); tick(data(0));
      }
      init(data(1)); tick();
      for(let i=0;i<260;i++) tick(data(2));
      tick(data(6)); tick(data(1)); tick(data(0));
    } else if (name==='factorial') {
      for(let N=0;N<256;N++) {
        init({N});
        for(let i=0;i<(N||256)+3;i++) tick();
      }
    } else {
      for(let n=0;n<256;n++) {
        init({n,x:(n*79+78)&255});
        for(let i=0;i<n+3;i++) tick();
      }
      init({n:3,x:4}); tick(); tick({n:250}); tick({x:7}); tick({x:8}); tick(); tick();
    }
    return checks;
  },name);
  console.log(name,bits||'',count,'matching cycles');
}

async function run() {
  const server=http.createServer((request,response)=>{
    const file=new URL(request.url,'http://localhost').pathname;
    if (!/^\/[a-z-]+\.html$/.test(file)) return response.writeHead(404).end();
    const source=path.join(__dirname,'embeds',file);
    if (!fs.existsSync(source)) return response.writeHead(404).end();
    response.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});
    fs.createReadStream(source).pipe(response);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url=`http://127.0.0.1:${server.address().port}/`;
  console.log(url);
  let browser;
  try {
    browser=await chromium.launch({channel:'chrome'});
    const page=await browser.newPage({viewport:{width:930,height:560}});
    await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
    const errors=[];
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('dialog',d=>{ errors.push(d.message()); d.dismiss(); });
    await checkLessons(page,url);
    await compare(page,url,'factorial');
    await compare(page,url,'request');
    await compare(page,url,'multiplier',16);
    await compare(page,url,'multiplier',8);
    await compare(page,url,'verilog');
    assert.deepEqual(errors,[]);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}
run().catch(error=>{ console.error(error); process.exitCode=1; });
