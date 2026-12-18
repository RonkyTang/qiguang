// Exercise the actual UI event bridge with lightweight test doubles. No audio or browser required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const html = source('shell.html');
const entries = new Map();
class Element extends EventTarget {
  constructor() { super(); this.dataset = {}; this.style = {setProperty(){}}; this.children = []; this.className = ''; }
  append(child) {this.children.push(child); child.parent = this;}
  remove() {if(this.parent) this.parent.children = this.parent.children.filter(x=>x!==this);}
  replaceChildren() {this.children = [];}
  setAttribute(name, value) { this[name] = String(value); }
  querySelectorAll(selector) {
    assert.equal(selector, '.message:not(.question)');
    return this.children.filter(el=>el.className==='message');
  }
  focus() {}
}
for (const match of html.matchAll(/\bid="([\w-]+)"/g)) {
  assert(!entries.has('#'+match[1]), 'duplicate id '+match[1]);
  entries.set('#'+match[1],new Element());
}
entries.set('[data-tab="log"]',new Element());
function $(key) {
  if(key==='dialog[open]') return null;
  if(key==='#live') return $('#quick').innerHTML ? new Element() : null;
  assert(entries.has(key),`missing from shell: ${key}`);
  return entries.get(key);
}
const browser = new EventTarget(), document = new EventTarget();
document.createElement = () => new Element();
document.documentElement = new Element();
class Observer { observe() {} }
let current;
browser.SpeechRecognition = class {
  start() {current=this; this.onstart();}
  abort() {this.aborted=true; this.onend();}
  stop() {this.stopped=true;}
  result(transcript, isFinal) {this.onresult({results:[Object.assign([{transcript}],{isFinal})]});}
};
const frames = [];
const test = new Function('window','document','$','ResizeObserver','MutationObserver','requestAnimationFrame',
  [source('engine.js'),source('resident-queue.js'),source('speech.js'),source('assistant.js'),`
  const $$=()=>[], icon=t=>t, escapeHTML=t=>t, result=e=>'['+e.code+']', reduced=true;
  const lab=machine(), camera={curtainAmounts:[0,0,0]}, tour=null, review=null;
  function unlock(){} function renderCurtains(){} function exitReview(){}
  const assistant=createAssistant(), queue=createResidentQueue(lab,()=>assistant.sync());
  function say(t){assistant.dismiss(); lab.submit(t,queue,true); assistant.sync();}
  assistant.sync();
  return {lab,queue,assistant,camera};`].join('\n'))(browser, document, $, Observer, Observer, fn=>frames.push(fn));
const {lab,queue,assistant,camera}=test;
const tap=()=>$('#voiceToggle').onclick();
const items=()=>$('#stream').children;
const messages=()=>items().map(el=>el.innerHTML).join('\n');
function speak(t) {
  tap(); const session=current;
  session.result(t,true);session.result(t,true);session.onend();session.onend();
  assert.equal($('#voiceToggle').dataset.state,'idle');
}
tap(); current.result('关闭所有灯',false);
assert.equal($('#draft').textContent,'关闭所有灯');
assert.equal(lab.log.length,0);
$('#abortSpeech').onclick(); current.result('关闭所有灯',true);current.onend();
assert.equal(lab.log.length,0);
assert.equal($('#draft').textContent,'');
speak('关闭窗帘。');
assert.equal(lab.log.length,1);assert.equal(queue.jobs.length,0);
assert.match(messages(),/你想关闭哪里的窗帘？/);
assert.deepEqual([...messages().matchAll(/data-say="([^"]+)"/g)].map(m=>m[1]),['主卧','次卧','客厅','全部','取消']);
const ask=items().at(-1);
for(let i=0;i<50;i++)assistant.sync();
assert.equal(items().length,2);assert.equal(items().at(-1),ask);
speak('主卧');
assert(!items().includes(ask));assert.equal(queue.jobs.length,1);
const job=queue.jobs[0];queue.start(job);assert.deepEqual(lab.s.curtains,[false,false,false]);
queue.apply(job);assert.deepEqual(lab.s.curtains,[false,true,false]);
assert(!messages().includes('[done]'));assert.equal(frames.length,1);
camera.curtainAmounts[1]=1;frames.shift()();assistant.sync();assistant.sync();
assert.equal(messages().split('[done]').length-1,1);
speak('打开窗帘');speak('取消');assert.equal(queue.jobs.length,0);assert(!lab.s.ask);
speak('把灯打开');assert.match(messages(),/data-say="厨房"/);speak('次卧');assert.equal(queue.jobs.length,1);
queue.apply(queue.jobs[0]);assert(lab.s.dev[2]>0);
assert(items().length<=3);const n=lab.log.length;
tap();current.result('关灯',false);browser.dispatchEvent(new Event('pagehide'));current.result('关灯',true);current.onend();
assert.equal(lab.log.length,n);assert.equal($('#voiceToggle').dataset.state,'idle');
tap();current.onerror({error:'not-allowed'});assert.match(messages(),/麦克风权限/);assert.equal(lab.log.length,n);
tap();$('#rackToggle').onclick();assert(current.aborted);assert(!$('#rack').hidden);assert($('#form').hidden);
$('#keyboardToggle').onclick();assert($('#rack').hidden);assert(!$('#form').hidden);
$('#moreToggle').onclick();assert($('#form').hidden);assert(!$('#morePanel').hidden);
// A light switch shouldn't wait for the previous job's unfinished curtain animation.
speak('打开主卧窗帘');speak('关闭次卧顶灯');
assert.equal(queue.jobs.length,2);
queue.apply(queue.jobs[0]);queue.apply(queue.jobs[0]);
assert.equal(frames.length,1);
assert.match(items().at(-1).innerHTML,/次卧顶灯.*已关闭.*\[done\]/);
camera.curtainAmounts[1]=0;frames.shift()();
assert.match(items().at(-1).innerHTML,/主卧窗帘.*已打开.*\[done\]/);
console.log('PASS: single-submit voice, draft cancellation, curtain and light questions, queue contact, glide completion, deduplication, interruption, fallback, floating controls');
