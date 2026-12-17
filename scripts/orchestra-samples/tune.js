// node tune.js raw expectedMidi perc|sus -> mean cents (YIN restricted to +-100c of expected), over many windows
const fs=require('fs');const sr=44100;const b=fs.readFileSync(process.argv[2]);const x=new Float32Array(b.buffer,b.byteOffset,b.length/4);
const m=+process.argv[3],perc=process.argv[4]==='perc';let pk=0;for(const v of x)pk=Math.max(pk,Math.abs(v));let on=0;for(let i=0;i<x.length;i++)if(Math.abs(x[i])>pk*.01){on=i;break}
const f=440*2**((m-69)/12),L0=Math.floor(sr/(f*2**(1/12))),L1=Math.ceil(sr/(f*2**(-1/12)));const N=Math.max(2048,L1*4);
function est(st){const d=[];for(let L=L0-1;L<=L1+1;L++){let s=0;for(let i=0;i<N;i++){const q=x[st+i]-x[st+i+L];s+=q*q}d.push(s)}
  let k=1;for(let j=1;j<d.length-1;j++)if(d[j]<d[k])k=j;const a=d[k-1],c=d[k],e=d[k+1],p=.5*(a-e)/(a-2*c+e)||0;return sr/(L0-1+k+p)}
const cs=[];const t0=perc?.03:.25,t1=perc?.35:2.2;for(let t=t0;t<=t1;t+=(t1-t0)/20){const st=on+Math.round(t*sr);if(st+N+L1+2<x.length)cs.push(1200*Math.log2(est(st)/f))}
cs.sort((a,b)=>a-b);const med=cs[Math.floor(cs.length/2)];console.log(med.toFixed(1),'range',cs[0].toFixed(0),cs[cs.length-1].toFixed(0))
