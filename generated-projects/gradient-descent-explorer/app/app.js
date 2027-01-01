'use strict';
(function(){
var INK='#0a0a0a',PAPER='#f5f1e8',SIGNAL='#ff4d00';
var TAU=Math.PI*2, MAXIT=4000;
var OPTS=['sgd','mom','adam'];
var LABEL={sgd:'SGD',mom:'MOM',adam:'ADAM'};

var LAND={
 valley:{label:'VALLEY',sub:'ROSENBROCK',dom:{xmin:-2,xmax:2,ymin:-1,ymax:3},start:{x:-1.6,y:2.6},min:{x:1,y:1},
  f:function(x,y){return Math.pow(1-x,2)+20*Math.pow(y-x*x,2);},
  g:function(x,y){return [-2*(1-x)-80*x*(y-x*x),40*(y-x*x)];},
  lr:{sgd:0.004,mom:0.0025,adam:0.05}},
 basin:{label:'BASIN',sub:'ILL-CONDITIONED',dom:{xmin:-6,xmax:6,ymin:-4,ymax:4},start:{x:-5,y:3},min:{x:0,y:0},
  f:function(x,y){return 0.06*x*x+2*y*y;},
  g:function(x,y){return [0.12*x,4*y];},
  lr:{sgd:0.18,mom:0.08,adam:0.15}},
 twin:{label:'TWIN WELL',sub:'DOUBLE BASIN',dom:{xmin:-2,xmax:2,ymin:-1.5,ymax:1.5},start:{x:0.35,y:1.3},min:{x:1,y:0},
  f:function(x,y){return Math.pow(x*x-1,2)+y*y;},
  g:function(x,y){return [4*x*(x*x-1),2*y];},
  lr:{sgd:0.04,mom:0.03,adam:0.06}},
 ripples:{label:'RIPPLES',sub:'RASTRIGIN',dom:{xmin:-5.12,xmax:5.12,ymin:-5.12,ymax:5.12},start:{x:-4.2,y:3.7},min:{x:0,y:0},
  f:function(x,y){return 20+(x*x-10*Math.cos(TAU*x))+(y*y-10*Math.cos(TAU*y));},
  g:function(x,y){return [2*x+20*Math.PI*Math.sin(TAU*x),2*y+20*Math.PI*Math.sin(TAU*y)];},
  lr:{sgd:0.006,mom:0.004,adam:0.02}}
};

var STYLE={
 sgd:{color:INK,dash:[],width:2,marker:'circle'},
 mom:{color:INK,dash:[7,5],width:2,marker:'square'},
 adam:{color:SIGNAL,dash:[],width:3,marker:'triangle'}
};

var S={land:'valley',playing:true,lrF:1,speed:5,show:{sgd:true,mom:true,adam:true},run:null,start:null};

var $=function(id){return document.getElementById(id);};
var fieldC=$('field'), chartC=$('chart');
var contour=null, contourKey='';
var teleRows={};

function lrFactor(v){return Math.pow(3,v);}

function newRunner(land,start){
 function base(){var l=land.f(start.x,start.y);return {x:start.x,y:start.y,iter:0,loss:l,status:'RUNNING',px:[start.x],py:[start.y],hist:[l]};}
 var r={sgd:base(),mom:base(),adam:base()};
 r.mom.vx=0;r.mom.vy=0;
 r.adam.mx=0;r.adam.my=0;r.adam.vx=0;r.adam.vy=0;
 return r;
}

function stepOne(id){
 var land=LAND[S.land], s=S.run[id];
 if(s.status!=='RUNNING')return;
 var lr=land.lr[id]*S.lrF;
 var gg=land.g(s.x,s.y), gx=gg[0], gy=gg[1];
 if(id==='sgd'){ s.x-=lr*gx; s.y-=lr*gy; }
 else if(id==='mom'){ s.vx=0.9*s.vx+gx; s.vy=0.9*s.vy+gy; s.x-=lr*s.vx; s.y-=lr*s.vy; }
 else {
  var t=s.iter+1;
  s.mx=0.9*s.mx+0.1*gx; s.my=0.9*s.my+0.1*gy;
  s.vx=0.999*s.vx+0.001*gx*gx; s.vy=0.999*s.vy+0.001*gy*gy;
  var mhx=s.mx/(1-Math.pow(0.9,t)), mhy=s.my/(1-Math.pow(0.9,t));
  var vhx=s.vx/(1-Math.pow(0.999,t)), vhy=s.vy/(1-Math.pow(0.999,t));
  s.x-=lr*mhx/(Math.sqrt(vhx)+1e-8); s.y-=lr*mhy/(Math.sqrt(vhy)+1e-8);
 }
 s.iter++;
 s.loss=land.f(s.x,s.y);
 s.px.push(s.x); s.py.push(s.y); s.hist.push(s.loss);
 var gn=Math.hypot(gx,gy);
 if(!isFinite(s.loss)||Math.abs(s.x)>1e4||Math.abs(s.y)>1e4||s.loss>1e10){ s.status='DIVERGED'; }
 else if(gn<1e-3){ s.status='CONVERGED'; }
 else if(s.iter>=MAXIT){ s.status='STOPPED'; }
}

function stepAll(){ for(var i=0;i<OPTS.length;i++){var id=OPTS[i]; if(S.show[id])stepOne(id);} }
function anyRunning(){ for(var i=0;i<OPTS.length;i++){var id=OPTS[i]; if(S.show[id]&&S.run[id].status==='RUNNING')return true;} return false; }

function sz(cv){var r=cv.getBoundingClientRect();var dpr=window.devicePixelRatio||1;cv.width=Math.max(1,Math.round(r.width*dpr));cv.height=Math.max(1,Math.round(r.height*dpr));var ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return {w:r.width,h:r.height,ctx:ctx,dpr:dpr};}

function buildContour(land,w,h,dpr){
 var off=document.createElement('canvas'); off.width=Math.round(w*dpr); off.height=Math.round(h*dpr);
 var c=off.getContext('2d'); c.setTransform(dpr,0,0,dpr,0,0);
 c.fillStyle=PAPER; c.fillRect(0,0,w,h);
 var N=150, dom=land.dom, fld=new Float64Array(N*N), mn=Infinity, mx=-Infinity;
 for(var j=0;j<N;j++){var yy=dom.ymax-(dom.ymax-dom.ymin)*j/(N-1); for(var i=0;i<N;i++){var xx=dom.xmin+(dom.xmax-dom.xmin)*i/(N-1); var v=land.f(xx,yy); fld[j*N+i]=v; if(v<mn)mn=v; if(v>mx)mx=v;}}
 var lo=Math.max(mn,1e-3), hi=mx, nL=16, levels=[];
 for(var k=1;k<=nL;k++){ var tt=k/(nL+1); levels.push(Math.exp(Math.log(lo)+(Math.log(hi)-Math.log(lo))*tt)); }
 var sx=w/(N-1), sy=h/(N-1);
 c.lineCap='round';
 for(var li=0;li<levels.length;li++){
  var L=levels[li]; c.beginPath();
  for(var jj=0;jj<N-1;jj++){ for(var ii=0;ii<N-1;ii++){
   var tl=fld[jj*N+ii], tr=fld[jj*N+ii+1], br=fld[(jj+1)*N+ii+1], bl=fld[(jj+1)*N+ii];
   var pts=[];
   if((tl-L)*(tr-L)<0){var t1=(L-tl)/(tr-tl); pts.push([(ii+t1)*sx, jj*sy]);}
   if((tr-L)*(br-L)<0){var t2=(L-tr)/(br-tr); pts.push([(ii+1)*sx, (jj+t2)*sy]);}
   if((bl-L)*(br-L)<0){var t3=(L-bl)/(br-bl); pts.push([(ii+t3)*sx, (jj+1)*sy]);}
   if((tl-L)*(bl-L)<0){var t4=(L-tl)/(bl-tl); pts.push([ii*sx, (jj+t4)*sy]);}
   if(pts.length>=2){ c.moveTo(pts[0][0],pts[0][1]); c.lineTo(pts[1][0],pts[1][1]); if(pts.length>=4){ c.moveTo(pts[2][0],pts[2][1]); c.lineTo(pts[3][0],pts[3][1]); } }
  }}
  var emph=(li%4===3);
  c.strokeStyle=INK; c.lineWidth=emph?1.6:0.7; c.globalAlpha=emph?0.92:0.5; c.stroke();
 }
 c.globalAlpha=1;
 return off;
}

function marker(ctx,x,y,st){
 ctx.save(); ctx.lineWidth=2; ctx.strokeStyle=PAPER; ctx.fillStyle=st.color; ctx.beginPath();
 if(st.marker==='circle'){ ctx.arc(x,y,5.5,0,TAU); }
 else if(st.marker==='square'){ ctx.rect(x-5,y-5,10,10); }
 else { ctx.moveTo(x,y-6.5); ctx.lineTo(x+6,y+5); ctx.lineTo(x-6,y+5); ctx.closePath(); }
 ctx.fill(); ctx.stroke(); ctx.restore();
}

function drawField(){
 var m=sz(fieldC), w=m.w, h=m.h, ctx=m.ctx, land=LAND[S.land], dom=land.dom;
 var key=S.land+'|'+Math.round(w)+'|'+Math.round(h)+'|'+m.dpr;
 if(key!==contourKey){ contour=buildContour(land,w,h,m.dpr); contourKey=key; }
 ctx.fillStyle=PAPER; ctx.fillRect(0,0,w,h);
 ctx.drawImage(contour,0,0,w,h);
 function cx(x){return (x-dom.xmin)/(dom.xmax-dom.xmin)*w;}
 function cy(y){return (dom.ymax-y)/(dom.ymax-dom.ymin)*h;}
 var gx=cx(land.min.x), gy=cy(land.min.y);
 ctx.strokeStyle=SIGNAL; ctx.lineWidth=3; ctx.setLineDash([]);
 ctx.beginPath(); ctx.moveTo(gx-10,gy); ctx.lineTo(gx+10,gy); ctx.moveTo(gx,gy-10); ctx.lineTo(gx,gy+10); ctx.stroke();
 ctx.strokeRect(gx-6,gy-6,12,12);
 var stx=cx(S.start.x), sty=cy(S.start.y);
 ctx.globalAlpha=0.4; ctx.strokeStyle=INK; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(stx,sty,7,0,TAU); ctx.stroke(); ctx.globalAlpha=1;
 for(var i=0;i<OPTS.length;i++){ var id=OPTS[i]; if(!S.show[id])continue; var s=S.run[id], st=STYLE[id];
  ctx.strokeStyle=st.color; ctx.lineWidth=st.width; ctx.setLineDash(st.dash); ctx.lineJoin='round';
  ctx.beginPath(); for(var p=0;p<s.px.length;p++){ var X=cx(s.px[p]), Y=cy(s.py[p]); if(p===0)ctx.moveTo(X,Y); else ctx.lineTo(X,Y); } ctx.stroke(); ctx.setLineDash([]);
  marker(ctx,cx(s.x),cy(s.y),st);
 }
}

function drawChart(){
 var m=sz(chartC), w=m.w, h=m.h, ctx=m.ctx;
 ctx.fillStyle=PAPER; ctx.fillRect(0,0,w,h);
 var padL=46, padB=24, padT=12, padR=12, pw=w-padL-padR, ph=h-padT-padB;
 var maxIter=1, lo=Infinity, hi=-Infinity, any=false, i, k;
 for(i=0;i<OPTS.length;i++){ var id=OPTS[i]; if(!S.show[id])continue; var s=S.run[id]; if(s.hist.length>maxIter)maxIter=s.hist.length; for(k=0;k<s.hist.length;k++){ var lv=Math.log10(Math.max(s.hist[k],1e-9)); if(lv<lo)lo=lv; if(lv>hi)hi=lv; any=true; } }
 if(!any||maxIter<2){ ctx.fillStyle=INK; ctx.globalAlpha=0.5; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font='12px ui-monospace,monospace'; ctx.fillText('AWAITING ITERATIONS', w/2, h/2); ctx.globalAlpha=1; return; }
 if(hi-lo<1e-6){ hi=lo+1; }
 var mp=(hi-lo)*0.08; lo-=mp; hi+=mp;
 function X(ix){return padL+ix/(maxIter-1)*pw;}
 function Y(v){return padT+(1-(v-lo)/(hi-lo))*ph;}
 ctx.strokeStyle=INK; ctx.globalAlpha=0.18; ctx.lineWidth=1;
 for(var gl=0;gl<=4;gl++){ var yy=Y(lo+(hi-lo)*gl/4); ctx.beginPath(); ctx.moveTo(padL,yy); ctx.lineTo(w-padR,yy); ctx.stroke(); }
 ctx.globalAlpha=1; ctx.fillStyle=INK; ctx.font='10px ui-monospace,monospace'; ctx.textAlign='right'; ctx.textBaseline='middle';
 for(var g2=0;g2<=4;g2++){ var v2=lo+(hi-lo)*g2/4; ctx.fillText('1e'+Math.round(v2), padL-6, Y(v2)); }
 ctx.strokeStyle=INK; ctx.lineWidth=2; ctx.strokeRect(padL,padT,pw,ph);
 for(var ci=0;ci<OPTS.length;ci++){ var id2=OPTS[ci]; if(!S.show[id2])continue; var s2=S.run[id2], st=STYLE[id2];
  ctx.strokeStyle=st.color; ctx.lineWidth=st.width; ctx.setLineDash(st.dash); ctx.beginPath();
  for(var p=0;p<s2.hist.length;p++){ var vv=Math.log10(Math.max(s2.hist[p],1e-9)); if(p===0)ctx.moveTo(X(p),Y(vv)); else ctx.lineTo(X(p),Y(vv)); }
  ctx.stroke(); ctx.setLineDash([]);
 }
 ctx.fillStyle=INK; ctx.font='10px ui-monospace,monospace'; ctx.textBaseline='top';
 ctx.textAlign='left'; ctx.fillText('0', padL, h-padB+5);
 ctx.textAlign='right'; ctx.fillText(String(maxIter-1), w-padR, h-padB+5);
 ctx.textAlign='center'; ctx.fillText('ITERATIONS', w/2, h-padB+5);
}

function buildTele(){
 var tb=$('teleBody'); tb.textContent='';
 for(var i=0;i<OPTS.length;i++){ var id=OPTS[i];
  var tr=document.createElement('tr');
  var c0=document.createElement('td'); c0.textContent=LABEL[id]; c0.className='opt-'+id;
  var c1=document.createElement('td'); c1.textContent='0';
  var c2=document.createElement('td'); c2.textContent='-';
  var c3=document.createElement('td'); c3.textContent='-'; c3.className='c-st';
  tr.appendChild(c0); tr.appendChild(c1); tr.appendChild(c2); tr.appendChild(c3); tb.appendChild(tr);
  teleRows[id]={it:c1,ls:c2,st:c3,row:tr};
 }
}

function fmt(v){ if(!isFinite(v))return 'NaN'; if(v===0)return '0.000'; var a=Math.abs(v); if(a>=1000||a<0.001)return v.toExponential(2); return v.toFixed(3); }

function updateTele(){
 for(var i=0;i<OPTS.length;i++){ var id=OPTS[i], s=S.run[id], R=teleRows[id];
  R.it.textContent=s.iter; R.ls.textContent=fmt(s.loss); R.st.textContent=s.status; R.st.className='c-st st-'+s.status.toLowerCase();
  R.row.style.opacity=S.show[id]?'1':'0.35';
 }
}

function redraw(){ drawField(); drawChart(); updateTele(); }
function setPlay(){ var b=$('playBtn'); b.textContent=S.playing?'PAUSE':'PLAY'; }
function reset(keepStart){ var land=LAND[S.land]; if(!keepStart)S.start={x:land.start.x,y:land.start.y}; S.run=newRunner(land,S.start); }

var rafId=null;
function schedule(){ if(rafId==null)rafId=requestAnimationFrame(loop); }
function loop(){ rafId=null;
 if(S.playing){ for(var i=0;i<S.speed;i++){ if(!anyRunning())break; stepAll(); } if(!anyRunning()){ S.playing=false; setPlay(); } }
 redraw();
 if(S.playing)schedule();
}

function init(){
 buildTele();
 $('landName').textContent=LAND[S.land].label+' / '+LAND[S.land].sub;
 $('lrVal').textContent=S.lrF.toFixed(2)+'x';
 $('speedVal').textContent=S.speed+' / FRAME';
 reset(false);

 $('playBtn').onclick=function(){ if(!S.playing){ if(!anyRunning())reset(true); S.playing=true; setPlay(); schedule(); } else { S.playing=false; setPlay(); } };
 $('stepBtn').onclick=function(){ S.playing=false; setPlay(); if(!anyRunning())reset(true); stepAll(); redraw(); };
 $('resetBtn').onclick=function(){ reset(false); S.playing=true; setPlay(); redraw(); schedule(); };

 $('landPicker').addEventListener('click',function(e){ var b=e.target.closest('.seg-btn'); if(!b)return; var id=b.getAttribute('data-land'); if(id===S.land)return; S.land=id; var btns=this.querySelectorAll('.seg-btn'); for(var i=0;i<btns.length;i++)btns[i].classList.toggle('is-active',btns[i]===b); $('landName').textContent=LAND[id].label+' / '+LAND[id].sub; reset(false); S.playing=true; setPlay(); redraw(); schedule(); });

 $('toggles').addEventListener('click',function(e){ var b=e.target.closest('.tog'); if(!b)return; var id=b.getAttribute('data-opt'); S.show[id]=!S.show[id]; b.classList.toggle('is-on',S.show[id]); redraw(); if(S.playing)schedule(); });

 $('lr').addEventListener('input',function(){ S.lrF=lrFactor(parseFloat(this.value)); $('lrVal').textContent=S.lrF.toFixed(2)+'x'; if(!S.playing)redraw(); });
 $('speed').addEventListener('input',function(){ S.speed=parseInt(this.value,10); $('speedVal').textContent=this.value+' / FRAME'; });

 fieldC.addEventListener('click',function(e){ var r=fieldC.getBoundingClientRect(), land=LAND[S.land], dom=land.dom; var px=(e.clientX-r.left)/r.width, py=(e.clientY-r.top)/r.height; px=Math.min(1,Math.max(0,px)); py=Math.min(1,Math.max(0,py)); var x=dom.xmin+px*(dom.xmax-dom.xmin), y=dom.ymax-py*(dom.ymax-dom.ymin); S.start={x:x,y:y}; S.run=newRunner(land,S.start); var hn=$('hint'); if(hn)hn.style.display='none'; S.playing=true; setPlay(); redraw(); schedule(); });

 var rt=null;
 window.addEventListener('resize',function(){ if(rt)clearTimeout(rt); rt=setTimeout(function(){ redraw(); if(S.playing)schedule(); },120); });

 redraw();
 schedule();
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init); else init();
})();
