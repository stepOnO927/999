const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');const ctx=vm.createContext({console,setTimeout(){}});const run=s=>vm.runInContext(s,ctx);
run("const Save={data:{lab:{},settings:{autoAim:true,shake:0}}};const Sound={sfx:new Proxy({},{get:()=>()=>{}}),setIntensity(){}};const UI={showUpgrade(){},hideAll(){},showEnd(){}};const Input={keys:{},stick:{active:true,dx:0,dy:0},mx:0,my:0,touchMode:false,dashPressed:false,syncPressed:false};");
for(const f of ['util','data','game'])run(fs.readFileSync(path.join(__dirname,'..','js',f+'.js'),'utf8'));
run(`for(const seed of [11]){newRun({core:'pulse',entropy:0,seed});let max=0;let n=0;
 for(let f=0;f<40000 && G.state!=='over'&&G.state!=='win';f++){
 if(G.state==='upgrade'){const priorities={multi:12,dmg:11,rate:10,homing:9,eamp:8,slot:8,mirror:8,infinite:11,paradox:6,patch:G.player.hp<=3?20:0,hp:G.player.hp<=3?13:5,orb:7,leech:8};chooseUpgrade(G.choices.map((u,i)=>[i,priorities[u.id]||3]).sort((a,b)=>b[1]-a[1])[0][0]);}
 const p=G.player; let best=-Infinity,ax=0,ay=0;
 for(let i=0;i<16;i++){let a=i*TAU/16,dx=Math.cos(a),dy=Math.sin(a);const x=p.x+dx*70,y=p.y+dy*70;let val=0;
 if(x<AR.x0+40||x>AR.x1-40||y<AR.y0+40||y>AR.y1-40)val-=300;
 for(const e of G.enemies){if(e.dead)continue;const dd=Math.hypot(x-e.x-e.vx*.18,y-e.y-e.vy*.18);if(dd<180)val-=300*(180-dd)/180;if(dd<e.r+25)val-=300;}
 for(const b of G.ebullets){if(b.dead)continue;const dd=Math.hypot(x-b.x-b.vx*.25,y-b.y-b.vy*.25);if(dd<60)val-=130*(60-dd)/60;}
 for(const e of G.echoes){const dd=Math.hypot(x-e.x,y-e.y);if(dd< G.stats.resRadius*1.5)val+=22*(1-dd/(G.stats.resRadius*1.5));}
 for(const o of G.pickups){const dd=Math.hypot(x-o.x,y-o.y);if(dd<180)val+=(o.kind==='heart'?70:5)*(1-dd/180);}
 val-=Math.hypot(x-ACX,y-ACY)*.025; if(val>best){best=val;ax=dx;ay=dy;}}
 Input.stick.dx=ax;Input.stick.dy=ay;Input.dashPressed=best<-140&&p.dashCd<=0;Input.syncPressed=G.sync>=100;step();
 if(G.loop!==max){max=G.loop;n++;}
 }
 if(G.state!=='win'||G.bossKills!==4)throw Error('Full campaign did not finish'); console.log(seed,'loop',G.loop,'bosses',G.bossKills,'hp',G.player.hp,'score',Math.floor(G.score),'state',G.state,'echo',G.echoes.length);
}`);

