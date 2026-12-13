'use strict';
// Dependency-free headless simulation of the same scripts shipped to browsers.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
let passed = 0;
const nodes = new Map();
const node = id => { if (!nodes.has(id)) nodes.set(id, { innerHTML:'', textContent:'', style:{}, classList:{toggle(){}}, value:'', checked:false }); return nodes.get(id); };
const store = new Map();
const ctx = vm.createContext({ console, HTMLElement: class {}, document:{ querySelector:node, querySelectorAll:()=>[], body:{classList:{toggle(){}}} }, localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}, setTimeout:f=>f() });
const run = s => vm.runInContext(s,ctx);
run(`const Sound={sfx:new Proxy({}, {get:()=>()=>{}}),setIntensity(){},setVolumes(){},init(){},startMusic(){}}; const Input={keys:{},stick:{active:false},mx:640,my:360,touchMode:false,dashPressed:false,syncPressed:false};`);
for(const f of ['util','data','game','ui']) run(fs.readFileSync(path.join(__dirname,'..','js',f+'.js'),'utf8'));
run('Save.load();');
function test(name, body){body();console.log('PASS '+name);passed++;}
function eq(code, expected){assert.equal(run(code),expected);}
function yes(code){assert.ok(run(code),code);}
const reset = `Save.data=Save.defaults(); newRun({core:'pulse',seed:1984});`;
test('corrupt and legacy saves migrate without losing valid values',()=>{
 run(`localStorage.setItem(Save.key, JSON.stringify({shards:123,unlocked:['scatter','nonsense'],maxEntropy:999,lab:{hp:999,choice:-3},settings:{sfx:2}})); Save.load()`);
 eq('Save.data.shards',123);eq('Save.data.maxEntropy',5);eq('Save.data.lab.hp',2);eq('Save.data.lab.choice',0);eq('Save.data.settings.sfx',1);yes("Save.data.unlocked.includes('pulse') && Save.data.unlocked.includes('scatter') && !Save.data.unlocked.includes('nonsense')");
 run(`localStorage.setItem(Save.key,'null');Save.load()`);eq('Save.data.shards',0);
});
test('900 logical frames record a valid echo and next loop restarts it',()=>{
 run(reset+`G.plan=[];Input.keys={KeyD:true};for(let i=0;i<900;i++)step();`);
 eq('G.state','upgrade');eq('G.loop',2);eq('G.echoes.length',1);eq('G.echoes[0].rec.length',2700);yes('G.echoes[0].rec.every(Number.isFinite)');
 run('chooseUpgrade(0);step()');eq('G.loopFrame',1);yes('G.echoes[0].x===G.echoes[0].rec[0]');
});
test('daily deterministic despite lab levels and previous runs',()=>{
 const snapshot=`newRun({core:'pulse',seed:42,entropy:1,daily:true,dailyDate:'2026-12-13'}); G.player.inv=100; Input.keys={}; for(let i=0;i<900;i++)step(); JSON.stringify({stats:G.stats,plan:G.plan,score:G.score,kills:G.kills,rec:Array.from(G.echoes[0].rec),choices:G.choices.map(x=>x.id),enemy:G.enemies.map(e=>[e.id,e.x,e.y,e.hp]),shards:G.shards})`;
 run('Save.data.lab={hp:2,slot:1,choice:1,reroll:3,gain:3}');const a=run(snapshot);run('Save.data.lab={}');const b=run(snapshot);assert.equal(a,b);eq('G.choices.length',3);eq('G.freeRerolls',0);eq('G.stats.maxHp',6);
});
test('bosses are queued, never skipped even after the scheduled wave',()=>{
 run(reset+`G.loop=5;startLoop();spawnBoss(0);G.warns=[];G.loop=10;startLoop();`);
 eq('G.boss.bossId','metronome');eq('G.bossQueue[0]',1);
 run(`G.loop=15;startLoop();G.loop=20;startLoop();`);eq('G.bossQueue.join(",")','1,2,3');
 run(`killEnemy(G.boss);G.loop=21;startLoop()`);eq('G.warns.find(w=>w.type==="boss").bossIdx',1);
});
test('final boss on last frame wins without opening an upgrade screen',()=>{
 run(reset+`G.loop=20; G.loopFrame=899; G.bossKills=3;spawnBoss(3);killEnemy(G.boss);G.hitstop=0;for(let i=0;i<150;i++)step();`);
 eq('G.state','win');eq('G.bossKills',4);eq('G.loop',20);eq('Save.data.wins',1);eq('Save.data.maxEntropy',1);yes('Save.data.shards>0');
});
test('endless reward pays only the additional earnings; no duplicated wins or runs',()=>{
 const paid=run('Save.data.shards');run('UI.showEnd(true)');eq('Save.data.shards',paid);
 run(`G.endless=true;G.state='over';G.loop=26;G.shards+=200;G.bossKills++;UI.showEnd(false)`);
 yes('Save.data.shards>'+paid);eq('Save.data.wins',1);eq('Save.data.runs',1);eq('Save.data.bestLoop',26);
 const later=run('Save.data.shards');run('UI.showEnd(false)');eq('Save.data.shards',later);
});
test('sync requires charge, activates once, boosts and clears bullets',()=>{
 run(reset+`G.plan=[];Input.syncPressed=true;step();`);eq('G.surges',0);
 run('G.sync=100;G.ebullets.push({x:G.player.x+30,y:G.player.y,vx:0,vy:0,r:5,life:5});Input.syncPressed=true;step()');eq('G.surges',1);yes('G.surge>2.9');eq('G.sync',0);yes('G.ebullets.every(b=>b.dead)');
 run('Input.syncPressed=true;step()');eq('G.surges',1);
});
test('swept collision catches fast projectiles crossing small enemies',()=>{
 run(reset+`G.enemies=[];const target=spawnEnemy('mini',200,200,false); target.spawnT=0;G.bullets=[{x:150,y:200,vx:6000,vy:0,life:2,dmg:99,crit:false,pierce:0,bounce:0,hits:[],r:1,color:'#fff'}];updateBullets()`);yes('target.dead');
});
test('echo protection requires sustained contact',()=>{
 run(reset+`G.stats.echoGuard=1;let rr=new Float32Array(2700);for(let i=0;i<900;i++){rr[i*3]=200;rr[i*3+1]=200;}makeEcho(rr,false);G.echoes[0].spawnT=0;let hunter=spawnEnemy('eraser',200,200,false);hunter.spawnT=0;for(let i=0;i<40;i++)updateEnemies()`);eq('G.echoes.length',1);
 run('for(let i=0;i<50;i++)updateEnemies()');eq('G.echoes.length',0);
});
test('reroll costs and boss rare guarantee survive repeated rolls',()=>{
 run(reset+`G.state='upgrade';G.bossReward=true;G.shards=100;G.choices=rollChoices();`);yes('G.choices[0].r>=2');yes('reroll()');eq('G.shards',90);eq('G.rerollCost',20);yes('G.choices[0].r>=2');run('chooseUpgrade(0)');eq('G.bossReward',false);
});
test('all five cores and all six entropy levels: 32,400 iterations of live simulation',()=>{
 for(let i=0;i<6;i++){
  run(`Save.data=Save.defaults();newRun({core:CORES[${i%5}].id,entropy:${i},seed:${900+i}});Input.keys={};`);
  // Controlled durability only for soak-testing; enemies, collisions, upgrades and bosses still execute normally.
  run(`for(let f=0;f<5400;f++){if(G.state==='upgrade')chooseUpgrade(0);if(G.state!=='play')break;G.player.inv=2;const a=Math.floor(f/180)%4;Input.keys={[['KeyD','KeyS','KeyA','KeyW'][a]]:true};if(f%100===0)Input.dashPressed=true;step();if(!Number.isFinite(G.player.x)||!Number.isFinite(G.score))throw Error('NaN');if(G.enemies.length>150||G.bullets.length>1400)throw Error('unbounded entities');}`);
  yes('G.loop>=6');
 }
});
console.log(`${passed} regression scenarios passed.`);
