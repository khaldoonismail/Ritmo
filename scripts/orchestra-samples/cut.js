// Cuts one sample: node cut.js stats|write <raw f32 mono 44.1k> <seconds> <sus|perc> [gain out.raw]
// node proc.js stats|write raw L kind [gain out]
const fs=require('fs');const sr=44100;const [mode,file,Ls,kind,gs,out]=process.argv.slice(2);
const b=fs.readFileSync(file);const x=new Float32Array(b.buffer,b.byteOffset,b.length/4);
let pk=0;for(const v of x)pk=Math.max(pk,Math.abs(v));let on=0;for(let i=0;i<x.length;i++)if(Math.abs(x[i])>pk*.01){on=i;break}
const st=Math.max(0,on-Math.round(.002*sr)),n=Math.min(x.length-st,Math.round(+Ls*sr)),fade=Math.round((kind==='sus'?.3:.4)*sr);
const y=new Float32Array(n);for(let i=0;i<n;i++){let v=x[st+i];const r=n-i;if(r<fade)v*=.5-.5*Math.cos(Math.PI*r/fade);y[i]=v}
let e=0,m=Math.min(n,Math.round(.45*sr));for(let i=0;i<m;i++)e+=y[i]*y[i];let p=0;for(const v of y)p=Math.max(p,Math.abs(v));
if(mode==='stats'){console.log(Math.sqrt(e/m),p);process.exit()}
const g=+gs;for(let i=0;i<n;i++)y[i]*=g;fs.writeFileSync(out,Buffer.from(y.buffer))
