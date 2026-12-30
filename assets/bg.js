
(function(){
"use strict";
var MODES={
 petal:{hint:"右上角可切换 花瓣 / 星空 / 雪花 · 红梅在卡片背后",kicker:"PETAL · PLUM BEHIND GLASS · EMBROIDERED",title:"花瓣落下，红梅在侧",
  desc:"晚霞色天空下花瓣缓缓飘落，右侧一枝红梅退到卡片背后，透过液态玻璃隐约透出来。自动收集 GitHub Trending，也记录自己做的软件和生活。"},
 star:{hint:"右上角可切换 花瓣 / 星空 / 雪花 · 找找那颗会走的星",kicker:"STARRY · AURORA · WANDERING STAR",title:"星星会走，夜空守望",
  desc:"紫色极光下星星闪烁，流星偶尔成组划过，还有一颗星会自己慢慢走到新位置停下——小时候看见的那种。星空模式只留纯净夜空。"},
 snow:{hint:"右上角可切换 花瓣 / 星空 / 雪花 · 右侧红梅压雪，雪落无声",kicker:"SNOW · PLUM BEHIND GLASS · EMBROIDERED",title:"雪落无声，红梅压雪",
  desc:"浅色天空里雪花缓缓飘落，右侧红梅压着薄雪，退在卡片背后。玻璃刺绣卡片在雪光里更透，字依然清楚。",}
};
var mode="petal";
try{var q=new URLSearchParams(location.search).get("mode");
 if(q&&MODES[q])mode=q;else{var saved=localStorage.getItem("golove-bg-mode");if(saved&&MODES[saved])mode=saved;}}catch(e){}
var canvas=document.getElementById("bg"),ctx=canvas.getContext("2d");
var front=document.getElementById("bg-front"),fctx2=front?front.getContext("2d"):null;
var W=0,H=0,sky=[],meteors=[],running=true,raf=0,start=performance.now();
var reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function seedRand(s){s=s>>>0;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
function build(){
 var rand=seedRand(20261230);sky.length=0;
 /* 天空粒子：星/雪/瓣共用池，按模式画不同形态 */
 var n=Math.max(90,Math.min(260,Math.round(W*H/9000)));
 for(var j=0;j<n;j++)sky.push({x:rand(),y:rand(),r:.6+rand()*1.9,ph:rand()*6.28,
   fall:.008+rand()*.02,sway:.4+rand()*1.2,rot:rand()*6.28,vr:(rand()-.5)*.02,depth:.35+rand()*.65});
 /* 花瓣景深分层：约两成近景花瓣飘在卡片前，其余在卡片后 */
 for(var k=0;k<sky.length;k++)sky[k].front=sky[k].depth>.86;
}
var DPRG=1;function resize(){var DPR=Math.min(devicePixelRatio||1,1.25);DPRG=DPR;W=innerWidth;H=innerHeight;
 canvas.width=W*DPR;canvas.height=H*DPR;ctx.setTransform(DPR,0,0,DPR,0,0);if(front){front.width=W*DPR;front.height=H*DPR;fctx2.setTransform(DPR,0,0,DPR,0,0);}fg.width=W*DPR;fg.height=H*DPR;fctx.setTransform(DPR,0,0,DPR,0,0);build();
 if(reduced)draw(performance.now()+3000);}
/* 会走的星：偶尔慢慢移到新位置停下 */
var walker={x:.72,y:.16,tx:.72,ty:.16,next:6,moving:false};
function drawSky(t,dt){
 var P=MODES[mode],i,s,x,y;
 if(mode==="star"){
  for(i=0;i<sky.length;i++){s=sky[i];x=s.x*W;y=s.y*H*.72;
   var tw=.35+.65*Math.abs(Math.sin(t*1.4+s.ph));
   ctx.globalAlpha=tw*s.depth;ctx.fillStyle=s.ph>5?"#ffe3a8":"#ffffff";
   ctx.beginPath();ctx.arc(x,y,s.r,0,6.29);ctx.fill();
   if(s.r>2.1){ctx.globalAlpha=tw*.5;ctx.fillRect(x-s.r*3,y-.5,s.r*6,1);ctx.fillRect(x-.5,y-s.r*3,1,s.r*6);}}
  /* 会走的星 */
  if(!walker.moving&&t>walker.next){walker.tx=.12+Math.random()*.76;walker.ty=.06+Math.random()*.3;walker.moving=true;}
  if(walker.moving){var dx=walker.tx-walker.x,dy=walker.ty-walker.y,d=Math.hypot(dx,dy);
   if(d<.002){walker.moving=false;walker.next=t+7+Math.random()*9;}
   else{var sp=Math.min(d,.00045*dt*60);walker.x+=dx/d*sp;walker.y+=dy/d*sp;}}
  var wx=walker.x*W,wy=walker.y*H;
  ctx.globalAlpha=.95;ctx.fillStyle="#fff6d9";ctx.beginPath();ctx.arc(wx,wy,2.6,0,6.29);ctx.fill();
  ctx.globalAlpha=.55;ctx.fillRect(wx-11,wy-.6,22,1.2);ctx.fillRect(wx-.6,wy-11,1.2,22);
  /* 流星：偶尔 1-3 颗成组 */
  if(Math.random()<.004&&meteors.length<3){var g=1+Math.floor(Math.random()*3);
   for(i=0;i<g;i++)meteors.push({x:.25+Math.random()*.7,y:Math.random()*.25,life:0,delay:i*.22});}
  for(i=meteors.length-1;i>=0;i--){var m=meteors[i];m.life+=dt;
   if(m.life<m.delay)continue;var age=m.life-m.delay;
   if(age>1.1){meteors.splice(i,1);continue;}
   var mx=(m.x-age*.34)*W,my=(m.y+age*.2)*H,a=Math.sin(Math.PI*age/1.1);
   var grad=ctx.createLinearGradient(mx,my,mx+130,my-76);
   grad.addColorStop(0,"rgba(255,255,255,"+(.95*a)+")");grad.addColorStop(1,"rgba(255,185,217,0)");
   ctx.globalAlpha=1;ctx.strokeStyle=grad;ctx.lineWidth=2.2;ctx.beginPath();
   ctx.moveTo(mx,my);ctx.lineTo(mx+130,my-76);ctx.stroke();}
 }else if(mode==="snow"){
  for(i=0;i<sky.length;i++){s=sky[i];
   s.y+=s.fall*dt*.55;s.x+=Math.sin(t*.7+s.ph)*.00012;
   if(s.y>1.02){s.y=-.02;s.x=Math.random();}
   x=s.x*W+Math.sin(t*s.sway+s.ph)*14*s.depth;y=s.y*H;
   ctx.globalAlpha=.55+.45*s.depth;ctx.fillStyle="#ffffff";
   ctx.beginPath();ctx.arc(x,y,s.r*1.9*s.depth+.8,0,6.29);ctx.fill();
   ctx.globalAlpha=.28*s.depth;ctx.strokeStyle="#8fb0d4";ctx.lineWidth=1;ctx.stroke();}
 }else{ /* petal：博客花瓣形状（尖头瓣+叶脉），风力阵风横飞 */
  var gust=Math.sin(t*.23)*.5+Math.sin(t*.071)*.5;
  for(i=0;i<sky.length;i++){s=sky[i];
   s.y+=s.fall*dt*.8;s.x+=(gust*.0009+.0002)*s.depth+Math.sin(t*s.sway+s.ph)*.0002;s.rot+=s.vr;
   if(s.y>1.04){s.y=-.04;s.x=Math.random();}
   if(s.x>1.05)s.x=-.05;if(s.x<-.05)s.x=1.05;
   x=s.x*W;y=s.y*H;var c=(s.front&&fctx2)?fctx2:ctx;
   var L=(13*s.depth+6)*(s.front?1.45:1.05),sq=Math.abs(Math.sin(t*1.6+s.ph))*.7+.3;
   c.save();c.translate(x,y);c.rotate(s.rot);c.scale(sq,1);
   c.globalAlpha=s.front?.62+.3*s.depth:.58+.38*s.depth;
   var pg=c.createLinearGradient(0,-L/2,0,L/2);
   pg.addColorStop(0,"#ffc9dd");pg.addColorStop(1,"#ec8ab0");
   c.fillStyle=pg;c.beginPath();
   c.moveTo(0,-L/2);c.bezierCurveTo(L*.34,-L*.28,L*.3,L*.22,0,L/2);
   c.bezierCurveTo(-L*.3,L*.22,-L*.34,-L*.28,0,-L/2);c.fill();
   c.globalAlpha*=.55;c.strokeStyle="#d97ba6";c.lineWidth=1;
   c.beginPath();c.moveTo(0,-L/2+2);c.lineTo(0,L/2-2);c.stroke();
   c.restore();}
 }
 ctx.globalAlpha=1;if(fctx2)fctx2.globalAlpha=1;
}

var fg=document.getElementById("fg"),fctx=fg.getContext("2d");
/* H: 红梅水墨枝——只从右侧伸入（参考图），粗枝虬曲、细梢散开、红梅成簇 */
function inkBranch(c,pts,w0,rand){
 var i,j,t,x,y;
 /* 干笔多遍：主干多条偏移细线叠出水墨枯笔感 */
 for(j=0;j<5;j++){
  c.strokeStyle=j===0?"rgba(38,18,22,.96)":"rgba(58,30,34,"+(.34-j*.05)+")";
  c.lineCap="round";c.lineJoin="round";
  for(i=0;i<pts.length-1;i++){
   t=i/(pts.length-1);
   var off=(rand()-.5)*w0*.34*(1-t*.6);
   c.lineWidth=Math.max(.7,w0*(1-t*.82)*(j===0?1:.42));
   c.beginPath();
   c.moveTo(pts[i][0],pts[i][1]+off);
   c.quadraticCurveTo(pts[i][0]+(pts[i+1][0]-pts[i][0])*.45,
     pts[i][1]+(pts[i+1][1]-pts[i][1])*.45+off+(rand()-.5)*4,
     pts[i+1][0],pts[i+1][1]+off*.6);
   c.stroke();
  }
 }
 /* 枝节疙瘩 */
 for(i=1;i<pts.length-1;i++){
  c.fillStyle="rgba(42,20,24,.9)";
  c.beginPath();c.ellipse(pts[i][0],pts[i][1],w0*.30,w0*.20,i*.7,0,6.29);c.fill();
 }
}
function plumCluster(c,cx,cy,scale,rand,snow){
 var n=9+Math.floor(rand()*9),i,a,d,r,x,y;
 var cols=snow?["#c2183f","#e6395f","#ff7d9c","#a4133c","#ffb3c6"]
              :["#d90429","#ef476f","#ff8fa3","#a4133c","#ffc2d1"];
 for(i=0;i<n;i++){
  a=rand()*6.283;d=Math.pow(rand(),.6)*26*scale;
  x=cx+Math.cos(a)*d*1.25;y=cy+Math.sin(a)*d*.78;
  r=(4.5+rand()*8.5)*scale;
  c.save();c.translate(x,y);c.rotate(rand()*6.283);
  c.globalAlpha=.5+rand()*.48;c.fillStyle=cols[Math.floor(rand()*cols.length)];
  /* 不规则花瓣团：三片叠椭圆，水墨晕染边 */
  for(var k=0;k<3;k++){
   c.beginPath();
   c.ellipse((rand()-.5)*r*.7,(rand()-.5)*r*.7,r*(.55+rand()*.5),r*(.38+rand()*.4),rand()*3.14,0,6.29);
   c.fill();
  }
  c.globalAlpha=.85;c.fillStyle="#5e0b25";
  c.beginPath();c.arc(0,0,Math.max(.8,r*.13),0,6.29);c.fill();
  c.strokeStyle="rgba(255,220,150,.8)";c.lineWidth=.8;
  for(var m=0;m<5;m++){var aa=rand()*6.283;
   c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(aa)*r*.4,Math.sin(aa)*r*.4);c.stroke();}
  c.restore();
 }
 /* 花苞 */
 for(i=0;i<4;i++){
  c.globalAlpha=.9;c.fillStyle="#8f0f33";
  c.beginPath();
  c.ellipse(cx+(rand()-.5)*52*scale,cy+(rand()-.5)*30*scale,3.2*scale,4.6*scale,rand()*3,0,6.29);
  c.fill();
 }
 c.globalAlpha=1;
}
function renderPlum(c){
 if(mode==="star")return;
 var snow=mode==="snow";
 var rand=seedRand(20261231);
 var sway=0,sway2=0;
 function P(x,y){ /* 锚在右侧，梢头摆动更大 */
  var f=Math.pow(Math.max(0,1-x),1.6);
  return [W*x+sway*f,H*y+sway2*f*.5];
 }
 var S=Math.max(.72,Math.min(1.25,Math.min(W,H)/880));
 /* 主枝：自右缘中部斜入，虬曲上扬后垂梢（参考图走向） */
 var main=[P(1.035,.478),P(.982,.452),P(.938,.412),P(.902,.378),P(.868,.348),P(.838,.330),P(.805,.336),P(.772,.322),P(.738,.314),P(.706,.326),P(.676,.314),P(.652,.300)];
 /* 侧枝 */
 var twigs=[
  [P(.902,.378),P(.884,.326),P(.862,.282),P(.838,.252),P(.816,.236)],
  [P(.838,.330),P(.818,.288),P(.792,.260),P(.764,.246),P(.740,.244)],
  [P(.805,.336),P(.780,.306),P(.750,.290),P(.724,.284)],
  [P(.965,.435),P(.944,.478),P(.920,.516),P(.894,.545),P(.866,.560)],
  [P(.902,.378),P(.878,.408),P(.850,.432),P(.824,.446)],
  [P(.738,.314),P(.720,.280),P(.700,.254),P(.684,.240)],
  [P(.706,.326),P(.684,.346),P(.660,.364),P(.640,.374)]
 ];
 var i;
 for(i=0;i<twigs.length;i++)inkBranch(c,twigs[i],4.6*S,rand);
 inkBranch(c,main,15*S,rand);
 if(snow){ /* 枝上积雪：沿主枝上缘白线 */
  c.save();c.strokeStyle="rgba(255,255,255,.75)";c.lineCap="round";
  try{c.filter="blur(1.6px)";}catch(e){}
  for(i=0;i<main.length-1;i++){
   c.lineWidth=Math.max(1.4,5.5*S*(1-i/(main.length-1)*.7));
   c.beginPath();c.moveTo(main[i][0],main[i][1]-4*S);
   c.lineTo(main[i+1][0],main[i+1][1]-4*S);c.stroke();
  }
  c.restore();
 }
 /* 红梅簇：沿主枝与侧枝分布，右密左疏、枝下垂簇（参考图） */
 var clusters=[
  [.985,.455,1.15],[.945,.415,1.05],[.915,.372,1.0],[.878,.335,.9],[.845,.325,.95],
  [.812,.342,.85],[.778,.322,.8],[.742,.315,.75],[.705,.328,.68],[.668,.312,.58],
  [.855,.272,.72],[.820,.238,.6],[.780,.255,.66],[.745,.245,.55],[.725,.288,.6],
  [.920,.512,.9],[.885,.552,.78],[.852,.452,.7],[.692,.245,.52],[.648,.375,.55]
 ];
 for(i=0;i<clusters.length;i++){
  var cl=clusters[i],pt=P(cl[0],cl[1]);
  plumCluster(c,pt[0],pt[1],cl[2]*S,rand,snow);
 }
}


var plumCache=null,plumKey="";
function drawPlum(t){
 fctx.clearRect(0,0,W,H);
 if(mode==="star")return;
 var key=mode+"_"+W+"_"+H;
 if(key!==plumKey){
  plumKey=key;plumCache=document.createElement("canvas");
  plumCache.width=fg.width;plumCache.height=fg.height;
  var cc=plumCache.getContext("2d");cc.setTransform(DPRG,0,0,DPRG,0,0);
  renderPlum(cc);
 }
 fctx.drawImage(plumCache,Math.sin(t*.55)*2,Math.sin(t*.55+1.3)*1.2,W,H);
}

var lastT=0;
function draw(now){
 var t=(now-start)/1000,dt=Math.min(.05,lastT?(now-lastT)/1000:.016);lastT=now;
 var P=MODES[mode];ctx.clearRect(0,0,W,H);if(fctx2)fctx2.clearRect(0,0,W,H);
 drawSky(t,dt);
 ctx.globalAlpha=1;
 drawPlum(t);
}
var frameNo=0;
function loop(now){if(!running)return;frameNo++;
 /* coverflow 滑动时花瓣隔帧绘制，把帧预算让给卡片合成 */
 if(!(frameNo%2&&document.documentElement.classList.contains("cf-moving")))draw(now);
 raf=requestAnimationFrame(loop);}
function setMode(m,save){
 mode=m;document.documentElement.setAttribute("data-mode",m);
 var P=MODES[m];
 var _k=document.getElementById("hero-kicker");if(_k)_k.textContent=P.kicker;
 var _t=document.getElementById("hero-title");if(_t)_t.textContent=P.title;
 var _d=document.getElementById("hero-desc");if(_d)_d.textContent=P.desc;
 var _h=document.getElementById("hero-hint");if(_h)_h.textContent=P.hint;
 var btns=document.querySelectorAll(".switch button");
 for(var i=0;i<btns.length;i++)btns[i].setAttribute("aria-pressed",btns[i].getAttribute("data-set")===m?"true":"false");
 meteors.length=0;
 if(save){try{localStorage.setItem("golove-bg-mode",m);}catch(e){}}
 if(reduced)draw(performance.now()+3000);
}
var btns=document.querySelectorAll(".switch button");
for(var bi=0;bi<btns.length;bi++)(function(b){
 b.addEventListener("click",function(){setMode(b.getAttribute("data-set"),true);});})(btns[bi]);
addEventListener("resize",resize,{passive:true});
document.addEventListener("visibilitychange",function(){
 if(document.hidden){running=false;cancelAnimationFrame(raf);}
 else if(!reduced){running=true;lastT=0;raf=requestAnimationFrame(loop);}});
setMode(mode,false);resize();if(!reduced)raf=requestAnimationFrame(loop);
})();
