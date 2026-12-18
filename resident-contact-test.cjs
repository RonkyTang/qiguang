// Measure the same matrices used by all WebGL passes, without a graphics context.
const assert=require('node:assert/strict');
const read=name=>require('node:fs').readFileSync(require('node:path').join(__dirname,name),'utf8');
const src=read('human-render.js').replace('  context();\n  return {','  return { mesh,palette,get pinch(){return pinch;},');
const actor=new Function(src+'\nreturn createHumanRenderer(null)')();
const {mesh,palette}=actor;
assert(mesh.vertices.length/13<65536);
const pt=(j,x=0,y=0,z=0)=>[0,1,2].map(k=>{let b=16*j+k;return palette[b+12]+x*palette[b]+y*palette[b+4]+z*palette[b+8]});
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
let minClear=Infinity, lowest=Infinity,minBowl=Infinity,minCuff=Infinity;
const d=Number(read('resident-life.js').match(/const playDistance = ([.\d]+)/)[1])+.08;
for(let side of [-1,1]){
  const [first,count]=mesh.batches['pinch'+(side>0?1:0)];
  // Palms/fingers and sticks use the same rigid grip throughout the bite.
  for(let i=first;i<first+count;i++){
    const start=mesh.indices[i]*13;
    assert.equal(mesh.vertices[start+9],25);
    const [x,y,z]=mesh.vertices.subarray(start,start+3);
    if(x>-.086) minClear=Math.min(minClear,Math.hypot(Math.abs(y)-(.012-.009*(x+.086)/.222),z));
  }
  for(let i=0;i<2400;i++){
    const age=i/60, common={t:age,age,weight:1,side};
    actor.pose({...common,action:'play',cat:[d,0,0]});
    assert(dist(pt(24,.47),pt(25))<1e-5);
    // Conservative box for the cat's ears, back and reaching forepaw.
    for(let j=0;j<=42;j++){
      const [x,y,z]=pt(25,j*.01);
      lowest=Math.min(lowest,z);
      assert(x<d-.33||z>.51||Math.abs(y)>.21,`teaser at ${age}: ${x},${y},${z}`);
    }
    actor.pose({...common,action:'eat',seat:[0,0,.513]});
    assert.equal(actor.pinch,side>0?1:0);
    const wrist=pt(side===1?21:15);
    for(let j=0;j<22;j++)minCuff=Math.min(minCuff,dist(wrist,pt(25,-.086+j*.01)));
    minBowl=Math.min(minBowl,pt(24)[2]-.043);
    assert(pt(25,.136)[2]>pt(24)[2]+.038);
  }
}
console.log({minClear,minCuff,minBowl,lowest});
assert(lowest>.15 && minBowl>.928 && minCuff>.068 && minClear>.002);
