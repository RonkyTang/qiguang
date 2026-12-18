// Run after build.cjs. Speech events are simulated, no real microphone or network is used.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { DIST_HTML } = require('../paths.cjs');
const file = pathToFileURL(process.argv[2] || DIST_HTML).href;
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--no-first-run']});
 const errors=[];
 try {
  async function page(supported=true){
   const p=await browser.newPage({offline:true,locale:'zh-CN',viewport:{width:1440,height:900}});
   p.setDefaultTimeout(18000);
   p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(supported=>{
    window.SpeechRecognition=window.webkitSpeechRecognition=supported ? class {
     start(){window.mock=this;this.onstart()}
     abort(){this.aborted=true;this.onend()}
     stop(){this.stopped=true;}
     result(transcript,isFinal){this.onresult({results:[Object.assign([{transcript}],{isFinal})]});}
     finish(text){this.result(text,true);this.result(text,true);this.onend();this.onend();}
    } : undefined;
   },supported);
   await p.goto(file);await p.evaluate(()=>orbitReady);
   await p.evaluate(()=>{residentUI.prefs.mode='instant';residentUI.prefs.auto=false;});
   return p;
  }
  const p=await page(), click=selector=>p.click(selector);
  const shot=async (name)=>{if(process.env.SNAPSHOTS){await p.waitForTimeout(450);await p.screenshot({path:path.join(process.env.SNAPSHOTS,name+'.jpg'),quality:94})}};
  const finish=t=>p.evaluate(t=>mock.finish(t),t);
  const speak=async t=>{await click('#voiceToggle');await finish(t)};
  assert(await p.evaluate(()=>!!camera));
  await shot('栖光-沉浸全屏');
  for(const [width,height] of [[320,640],[375,812],[390,844],[430,932],[568,320],[667,375],[844,390],[768,1024],[1024,768],[1440,900]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(180);
   const issues=await p.evaluate(()=>{
    const issues=[];
    for(const sel of ['#scene','#orbitView']){
     const r=document.querySelector(sel).getBoundingClientRect();
     if(r.x||r.y||Math.abs(r.width-innerWidth)>1||Math.abs(r.height-innerHeight)>1) issues.push(sel+' inset '+JSON.stringify(r));
    }
    for(const sel of ['#voiceToggle','#keyboardToggle','#residentSettings','#rackToggle','#moreToggle','#weather','#map','#siteView','#catFind','#residentFind','#expand']){
     const el=document.querySelector(sel),r=el.getBoundingClientRect();
     if(!r.width||!r.height||r.left < -1||r.right > innerWidth+1||r.top<0||r.bottom>innerHeight+1||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))) issues.push(sel+' out of bounds or covered');
    }
    return issues;
   });
   assert.deepEqual(issues,[],`${width}x${height} ${JSON.stringify(issues)}`);
   await click('#rackToggle');await click('#voiceToggle');assert(!(await p.isVisible('#rack')));
   await p.keyboard.press('Escape');
   if(width===390)await shot('栖光-手机布局');
  }
  await click('#voiceToggle');await p.evaluate(()=>mock.result('打开窗',false));
  assert.equal(await p.innerText('#draft'),'打开窗');assert.equal(await p.locator('#privacy').count(),0);
  assert.equal(await p.evaluate(()=>lab.log.length),0);
  await finish('打开窗帘');
  assert.deepEqual(await p.evaluate(()=>[lab.log.length,lab.s.ask.device,document.querySelector('#voiceToggle').dataset.state]),[1,'curtain','idle']);
  assert.deepEqual(await p.locator('#stream [data-say]').allTextContents(),['主卧','次卧','客厅','全部','取消']);
  await p.evaluate(()=>{for(let i=0;i<10;i++)render()});
  assert.equal(await p.locator('#stream .message').count(),2);
  await shot('栖光-语音交互');
  await p.hover('#stream .bubble');
  assert.match(await p.locator('#stream .bubble').evaluate(el=>getComputedStyle(el).animationPlayState),/paused/);
  await p.mouse.move(50,300);await p.waitForFunction(()=>!document.querySelector('#stream .bubble'));
  assert(await p.isVisible('#stream .question'));
  await speak('主卧');assert.equal(await p.evaluate(()=>lab.log.at(-1).code),'same');
  await speak('关闭窗帘');await click('#stream [data-say="主卧"]');
  await p.waitForFunction(()=>camera.curtainAmounts[1]===1);
  assert.deepEqual(await p.evaluate(()=>lab.s.curtains),[false,true,false]);
  await click('#voiceToggle');await p.evaluate(()=>mock.result('打开所有灯',false));
  await p.keyboard.press('Escape');await finish('打开所有灯');assert.equal(await p.evaluate(()=>lab.log.length),4);
  await click('#voiceToggle');await p.evaluate(()=>mock.onerror({error:'not-allowed'}));
  assert.match(await p.innerText('#stream'),/麦克风权限/);await click('[data-type-in]');
  await p.fill('#input','打开窗帘');await p.press('#input','Enter');await click('#stream [data-say="取消"]');
  assert.equal(await p.evaluate(()=>lab.s.ask),null);assert(await p.locator('#stream .message').count()<=3);
  await p.close();
  const fallback=await page(false);await fallback.click('#voiceToggle');
  assert(await fallback.isVisible('#form'));assert.match(await fallback.innerText('#stream'),/不支持/);
  await fallback.close();assert.deepEqual(errors,[]);
  console.log('PASS: viewport, overlay hit tests, mock single-utterance speech, bubbles, curtain clarification and keyboard fallback');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
