(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var thr=$('thr'),sep=$('sep'),n=$('n');
var thrVal=$('thrVal'),sepVal=$('sepVal'),nVal=$('nVal');
var aucValue=$('aucValue'),datasetChip=$('datasetChip');
var rocSvg=$('rocSvg'),distSvg=$('distSvg');
var mRecall=$('mRecall'),mFpr=$('mFpr'),mPrec=$('mPrec'),mSpec=$('mSpec'),mAcc=$('mAcc'),mF1=$('mF1');
var cmTP=$('cmTP'),cmFN=$('cmFN'),cmFP=$('cmFP'),cmTN=$('cmTN');

var state={perClass:300,sep:0.5,seed:12345,threshold:0.5,samples:[],roc:null};

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function gauss(rng){var u=0,v=0;while(u===0)u=rng();while(v===0)v=rng();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
function clamp(v){return Math.max(0.001,Math.min(0.999,v));}

function buildData(){
  var rng=mulberry32(state.seed>>>0);
  var md=0.08+state.sep*0.62;
  var posM=0.5+md/2,negM=0.5-md/2,sd=0.15;
  var arr=[],i;
  for(i=0;i<state.perClass;i++)arr.push({score:clamp(negM+gauss(rng)*sd),label:0});
  for(i=0;i<state.perClass;i++)arr.push({score:clamp(posM+gauss(rng)*sd),label:1});
  state.samples=arr;state.roc=computeROC(arr);
}

function computeROC(samples){
  var sorted=samples.slice().sort(function(a,b){return b.score-a.score;});
  var P=0,k;for(k=0;k<samples.length;k++)if(samples[k].label===1)P++;
  var N=samples.length-P;
  var tp=0,fp=0,i=0;
  var pts=[{fpr:0,tpr:0,threshold:Infinity}];
  while(i<sorted.length){
    var sc=sorted[i].score,j=i,dp=0,dn=0;
    while(j<sorted.length&&sorted[j].score===sc){if(sorted[j].label===1)dp++;else dn++;j++;}
    tp+=dp;fp+=dn;
    pts.push({fpr:N?fp/N:0,tpr:P?tp/P:0,threshold:sc});
    i=j;
  }
  var auc=0;
  for(k=1;k<pts.length;k++)auc+=(pts[k].fpr-pts[k-1].fpr)*(pts[k].tpr+pts[k-1].tpr)/2;
  return{pts:pts,P:P,N:N,auc:auc};
}

function metricsAt(t){
  var TP=0,FP=0,TN=0,FN=0,k;
  for(k=0;k<state.samples.length;k++){
    var s=state.samples[k],pred=s.score>=t;
    if(s.label===1){if(pred)TP++;else FN++;}else{if(pred)FP++;else TN++;}
  }
  var sd=function(a,b){return b===0?0:a/b;};
  var recall=sd(TP,TP+FN),fpr=sd(FP,FP+TN),precision=sd(TP,TP+FP),specificity=sd(TN,TN+FP),accuracy=sd(TP+TN,TP+FP+TN+FN);
  var f1=(precision+recall)===0?0:2*precision*recall/(precision+recall);
  return{TP:TP,FP:FP,TN:TN,FN:FN,recall:recall,fpr:fpr,precision:precision,specificity:specificity,accuracy:accuracy,f1:f1};
}

function setThreshold(t){state.threshold=Math.max(0,Math.min(1,t));thr.value=state.threshold;render();}

function optimal(){
  var best=null,bj=-1,k;
  for(k=0;k<state.roc.pts.length;k++){var p=state.roc.pts[k];if(!isFinite(p.threshold))continue;var j=p.tpr-p.fpr;if(j>bj){bj=j;best=p;}}
  if(best)setThreshold(best.threshold);
}

function renderROC(){
  var roc=state.roc,m=metricsAt(state.threshold);
  var Ml=54,Mt=16,pw=390,ph=400;
  var X=function(f){return Ml+f*pw;},Y=function(v){return Mt+(1-v)*ph;};
  var ticks=[0,0.25,0.5,0.75,1];
  var s=`<defs><pattern id='hatch' width='9' height='9' patternUnits='userSpaceOnUse' patternTransform='rotate(45)'><rect width='9' height='9' fill='#f5f1e8'/><line x1='0' y1='0' x2='0' y2='9' stroke='#ff4d00' stroke-width='3'/></pattern></defs>`;
  ticks.forEach(function(v){s+=`<line x1='${X(v)}' y1='${Y(0)}' x2='${X(v)}' y2='${Y(1)}' stroke='#0a0a0a' stroke-width='1' opacity='0.16'/><line x1='${X(0)}' y1='${Y(v)}' x2='${X(1)}' y2='${Y(v)}' stroke='#0a0a0a' stroke-width='1' opacity='0.16'/>`;});
  var area=`M ${X(0)} ${Y(0)} `;
  roc.pts.forEach(function(p){area+=`L ${X(p.fpr)} ${Y(p.tpr)} `;});
  area+=`L ${X(roc.pts[roc.pts.length-1].fpr)} ${Y(0)} Z`;
  s+=`<path d='${area}' fill='url(#hatch)'/>`;
  s+=`<rect x='${Ml}' y='${Mt}' width='${pw}' height='${ph}' fill='none' stroke='#0a0a0a' stroke-width='3'/>`;
  s+=`<line x1='${X(0)}' y1='${Y(0)}' x2='${X(1)}' y2='${Y(1)}' stroke='#0a0a0a' stroke-width='2' stroke-dasharray='6 6' opacity='0.45'/>`;
  s+=`<polyline points='${roc.pts.map(function(p){return X(p.fpr)+','+Y(p.tpr);}).join(' ')}' fill='none' stroke='#0a0a0a' stroke-width='3.5' stroke-linejoin='round'/>`;
  var cx=X(m.fpr),cy=Y(m.recall);
  s+=`<line x1='${cx}' y1='${Y(0)}' x2='${cx}' y2='${cy}' stroke='#ff4d00' stroke-width='1.5' stroke-dasharray='4 4'/><line x1='${X(0)}' y1='${cy}' x2='${cx}' y2='${cy}' stroke='#ff4d00' stroke-width='1.5' stroke-dasharray='4 4'/>`;
  s+=`<rect x='${cx-7}' y='${cy-7}' width='14' height='14' fill='#ff4d00' stroke='#0a0a0a' stroke-width='3'/>`;
  ticks.forEach(function(v){s+=`<text x='${X(v)}' y='${Y(0)+20}' text-anchor='middle' font-size='12'>${v.toFixed(2)}</text><text x='${Ml-8}' y='${Y(v)+4}' text-anchor='end' font-size='12'>${v.toFixed(2)}</text>`;});
  s+=`<text x='${Ml+pw/2}' y='454' text-anchor='middle' font-size='12' font-weight='700' letter-spacing='2'>FALSE POSITIVE RATE</text>`;
  s+=`<text x='16' y='${Mt+ph/2}' text-anchor='middle' font-size='12' font-weight='700' letter-spacing='2' transform='rotate(-90 16 ${Mt+ph/2})'>TRUE POSITIVE RATE</text>`;
  rocSvg.innerHTML=s;
}

function renderDist(){
  var bins=30,neg=new Array(bins).fill(0),pos=new Array(bins).fill(0),i;
  state.samples.forEach(function(sp){var bi=Math.min(bins-1,Math.floor(sp.score*bins));(sp.label===1?pos:neg)[bi]++;});
  var maxC=1;for(i=0;i<bins;i++){if(neg[i]>maxC)maxC=neg[i];if(pos[i]>maxC)maxC=pos[i];}
  var Ml=42,Mt=12,W=460,pw=404,ph=170;
  var baseY=Mt+ph,X=function(v){return Ml+v*pw;},bw=pw/bins;
  var s=`<rect x='${Ml}' y='${Mt}' width='${pw}' height='${ph}' fill='none' stroke='#0a0a0a' stroke-width='3'/>`;
  for(i=0;i<bins;i++){
    var x0=Ml+i*bw,barW=(bw-2)/2,nh=neg[i]/maxC*ph,pph=pos[i]/maxC*ph;
    if(neg[i]>0)s+=`<rect x='${x0+1}' y='${baseY-nh}' width='${barW}' height='${nh}' fill='#0a0a0a'/>`;
    if(pos[i]>0)s+=`<rect x='${x0+1+barW}' y='${baseY-pph}' width='${barW}' height='${pph}' fill='#ff4d00' stroke='#0a0a0a' stroke-width='1'/>`;
  }
  var tx=X(state.threshold);
  s+=`<line x1='${tx}' y1='${Mt-4}' x2='${tx}' y2='${baseY}' stroke='#0a0a0a' stroke-width='3'/>`;
  s+=`<rect x='${tx-5}' y='${Mt-11}' width='10' height='10' fill='#ff4d00' stroke='#0a0a0a' stroke-width='2'/>`;
  var anchor=tx>W-90?'end':'start',lx=tx>W-90?tx-9:tx+9;
  s+=`<text x='${lx}' y='${Mt+6}' text-anchor='${anchor}' font-size='11' font-weight='700'>t ${state.threshold.toFixed(3)}</text>`;
  [0,0.25,0.5,0.75,1].forEach(function(v){s+=`<text x='${X(v)}' y='${baseY+16}' text-anchor='middle' font-size='11'>${v.toFixed(2)}</text>`;});
  s+=`<text x='${Ml+pw/2}' y='214' text-anchor='middle' font-size='11' font-weight='700' letter-spacing='2'>PREDICTED SCORE</text>`;
  distSvg.innerHTML=s;
}

function render(){
  thrVal.textContent=state.threshold.toFixed(3);
  sepVal.textContent=state.sep.toFixed(2);
  nVal.textContent=state.perClass;
  datasetChip.textContent=(state.perClass*2)+' SAMPLES';
  aucValue.textContent=state.roc.auc.toFixed(3);
  var m=metricsAt(state.threshold);
  mRecall.textContent=m.recall.toFixed(3);
  mFpr.textContent=m.fpr.toFixed(3);
  mPrec.textContent=m.precision.toFixed(3);
  mSpec.textContent=m.specificity.toFixed(3);
  mAcc.textContent=m.accuracy.toFixed(3);
  mF1.textContent=m.f1.toFixed(3);
  cmTP.textContent=m.TP;cmFN.textContent=m.FN;cmFP.textContent=m.FP;cmTN.textContent=m.TN;
  renderROC();renderDist();
}

thr.addEventListener('input',function(e){state.threshold=+e.target.value;render();});
sep.addEventListener('input',function(e){state.sep=+e.target.value;buildData();render();});
n.addEventListener('input',function(e){state.perClass=+e.target.value;buildData();render();});
$('optBtn').addEventListener('click',optimal);
$('regenBtn').addEventListener('click',function(){state.seed=(Math.random()*1e9)>>>0;buildData();render();});
$('resetBtn').addEventListener('click',function(){state.perClass=300;state.sep=0.5;state.seed=12345;state.threshold=0.5;thr.value='0.5';sep.value='0.5';n.value='300';buildData();render();});
rocSvg.addEventListener('click',function(e){
  var r=rocSvg.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*460,py=(e.clientY-r.top)/r.height*460;
  var Ml=54,Mt=16,pw=390,ph=400,X=function(f){return Ml+f*pw;},Y=function(v){return Mt+(1-v)*ph;};
  var best=null,bd=1e18,k;
  for(k=0;k<state.roc.pts.length;k++){var p=state.roc.pts[k],dx=X(p.fpr)-px,dy=Y(p.tpr)-py,d=dx*dx+dy*dy;if(d<bd){bd=d;best=p;}}
  if(best)setThreshold(isFinite(best.threshold)?best.threshold:1);
});

buildData();render();
})();
