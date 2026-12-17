// node peak.js raw expectedMidi startSec -> strongest spectral peak within +-80 cents of each octave candidate
const fs=require('fs');const sr=44100;const b=fs.readFileSync(process.argv[2]);const x=new Float32Array(b.buffer,b.byteOffset,b.length/4);
const exp=+process.argv[3],st0=+process.argv[4];let pk=0;for(const v of x)pk=Math.max(pk,Math.abs(v));let on=0;for(let i=0;i<x.length;i++)if(Math.abs(x[i])>pk*.01){on=i;break}
const N=1<<16,W=8192;const re=new Float64Array(N),im=new Float64Array(N);const st=on+Math.round(st0*sr);
for(let i=0;i<W&&st+i<x.length;i++)re[i]=x[st+i]*(.5-.5*Math.cos(2*Math.PI*i/(W-1)));
for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
for(let len=2;len<=N;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<N;i+=len){let cr=1,ci=0;for(let k=0;k<len/2;k++){const ur=re[i+k],ui=im[i+k],vr=re[i+k+len/2]*cr-im[i+k+len/2]*ci,vi=re[i+k+len/2]*ci+im[i+k+len/2]*cr;re[i+k]=ur+vr;im[i+k]=ui+vi;re[i+k+len/2]=ur-vr;im[i+k+len/2]=ui-vi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}
const mag=k=>Math.hypot(re[k],im[k]);const out=[];
for(const o of [-12,0,12,24]){const m=exp+o,f=440*2**((m-69)/12),lo=Math.floor(f*2**(-.8/12)*N/sr),hi=Math.ceil(f*2**(.8/12)*N/sr);let bk=lo;for(let k=lo;k<=hi;k++)if(mag(k)>mag(bk))bk=k;
  const a=mag(bk-1),c=mag(bk),d=mag(bk+1),p=.5*(a-d)/(a-2*c+d)||0,ff=(bk+p)*sr/N;out.push(`${m}:${(1200*Math.log2(ff/f)).toFixed(1)}c@${(20*Math.log10(c/1e-9)).toFixed(0)}`)}
console.log(out.join(' '))
