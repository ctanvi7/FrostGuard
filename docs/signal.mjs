// Experimental pulse estimation; not a medical device.
// Timestamped mean red intensity (0–255), with optional motion magnitude in m/s².
function estimateChannel(samples, windowed=false) {
  const bad = reason => ({ok:false,reason});
  if (!Array.isArray(samples) || samples.length < (windowed?96:240)) return bad("Not enough camera frames");
  const s=samples.filter(v=>Number.isFinite(v.t)&&Number.isFinite(v.r)).sort((a,b)=>a.t-b.t);
  if(s.length<(windowed?96:240)) return bad("Incomplete signal");
  const duration=(s.at(-1).t-s[0].t)/1000;
  if(duration<(windowed?7.8:20) || s.length/duration<12) return bad("Too little usable recording time");
  const gaps=s.slice(1).map((v,i)=>v.t-s[i].t);
  if(gaps.some(g=>g>500)) return bad("Camera recording was interrupted");
  if(s.filter(v=>v.r>=250||v.r<=10).length/s.length>.2) return bad("Camera signal is too bright or dark");
  const motion=s.filter(v=>Number.isFinite(v.motion));
  if(motion.length && motion.filter(v=>v.motion>1.6).length/motion.length>.12) return bad("Too much movement");
  const rate=20, n=Math.floor(duration*rate), raw=[]; let j=0;
  for(let i=0;i<n;i++){
    const t=s[0].t+i*1000/rate;
    while(j<s.length-2 && s[j+1].t<t)j++;
    const a=s[j],b=s[j+1], f=(t-a.t)/Math.max(1,b.t-a.t);
    raw.push(a.r+(b.r-a.r)*f);
  }
  const prefix=[0]; for(const v of raw)prefix.push(prefix.at(-1)+v);
  const x=raw.map((v,i)=>{const a=Math.max(0,i-20),b=Math.min(n,i+21);return v-(prefix[b]-prefix[a])/(b-a)});
  const rms=Math.sqrt(x.reduce((a,v)=>a+v*v,0)/n);
  if(rms<.18) return bad("Pulse waveform is too weak");
  const y=x.map((v,i)=>v*(.5-.5*Math.cos(2*Math.PI*i/(n-1))));
  let best={bpm:0,power:0}, powers=[];
  for(let bpm=40;bpm<=200;bpm+=.5){
    let re=0,im=0; const w=2*Math.PI*bpm/(60*rate);
    for(let i=0;i<n;i++){re+=y[i]*Math.cos(w*i);im+=y[i]*Math.sin(w*i)}
    const power=re*re+im*im; powers.push({bpm,power});
    if(power>best.power)best={bpm,power};
  }
  const total=powers.reduce((a,p)=>a+p.power,0);
  const concentration=powers.filter(p=>Math.abs(p.bpm-best.bpm)<=(windowed?9:4)).reduce((a,p)=>a+p.power,0)/total;
  const lag=Math.round(rate*60/best.bpm);
  let dot=0,aa=0,bb=0; for(let i=lag;i<n;i++){dot+=x[i]*x[i-lag];aa+=x[i]*x[i];bb+=x[i-lag]**2}
  const repeat=dot/Math.sqrt(aa*bb);
  if(concentration<(windowed?.5:.35)||repeat<(windowed?.6:.45)) return bad("Waveform is not consistently periodic");
  // Require consistency between the first and second halves via correlation at selected period.
  for(let start of [0,Math.floor(n/2)]){
    let d=0,a=0,b=0;const end=Math.min(n,start+Math.floor(n/2));
    for(let i=start+lag;i<end;i++){d+=x[i]*x[i-lag];a+=x[i]*x[i];b+=x[i-lag]**2}
    if(d/Math.sqrt(a*b)<.35) return bad("Pulse pattern changed during recording");
  }
  return {ok:true,bpm:Math.round(best.bpm),quality:Math.round(100*Math.min(concentration,repeat)),duration:Math.round(duration),motionAvailable:motion.length>0};
}
// A local exposure shift can corrupt the whole-spectrum estimate. Recover only
// when two or more non-overlapping eight-second windows independently agree.
function stableWindows(samples) {
  if(samples.length<288 || (samples.at(-1).t-samples[0].t)<24000) return null;
  if(samples.slice(1).some((v,i)=>v.t-samples[i].t>500))return null;
  const start=samples[0].t;
  const windows=Array.from({length:3},(_,i)=>estimateChannel(
    samples.filter(v=>v.t>=start+i*8000&&v.t<start+(i+1)*8000),true));
  const good=windows.filter(v=>v.ok);
  if(good.length<2||Math.max(...good.map(v=>v.bpm))-Math.min(...good.map(v=>v.bpm))>7)return null;
  return {ok:true,bpm:Math.round(median(good.map(v=>v.bpm))),quality:Math.min(...good.map(v=>v.quality)),duration:good.reduce((a,v)=>a+v.duration,0),motionAvailable:good.some(v=>v.motionAvailable),windowsAccepted:good.length};
}
// Camera sensors and illumination vary by phone. Evaluate each optical channel
// independently, use the highest-quality accepted estimate, and reject disagreement.
export function estimatePulse(samples) {
  if (!Array.isArray(samples)) return {ok:false,reason:"No usable camera recording"};
  // Ignore initial camera auto-exposure / torch settling on a full-length recording.
  const duration=samples.length?(samples.at(-1).t-samples[0].t)/1000:0;
  const stable=duration>=27?samples.filter(v=>v.t>=samples[0].t+3000):samples;
  const channels=["r","g","b"].filter(k=>stable.some(v=>Number.isFinite(v[k])));
  if(!channels.length)return {ok:false,reason:"No usable colour channel"};
  const results=channels.map(channel=>{
    const optical=stable.map(v=>({...v,r:v[channel]}));
    const full=estimateChannel(optical);
    if(full.ok)return {channel,...full};
    const segmented=stableWindows(optical);
    return {channel,...(segmented||full)};
  });
  const valid=results.filter(v=>v.ok).sort((a,b)=>b.quality-a.quality);
  if(!valid.length) return {ok:false,reason:results.map(v=>v.channel.toUpperCase()+": "+v.reason).join(" · ")};
  const best=valid[0];
  if(valid.some(v=>Math.abs(v.bpm-best.bpm)>8))return {ok:false,reason:"Colour channels disagree; repeat the scan with steady, gentle finger contact"};
  return {...best,channelsAccepted:valid.length};
}
export function median(values){const a=values.slice().sort((x,y)=>x-y);return a.length?(a[(a.length-1)>>1]+a[a.length>>1])/2:null}
export function baseline(history){
 const a=history.filter(v=>v.source==="camera"&&v.resting&&Number.isFinite(v.bpm)).slice(-30).map(v=>v.bpm);
 if(a.length<5)return {count:a.length,median:null};
 const m=median(a);return {count:a.length,median:m,mad:median(a.map(v=>Math.abs(v-m)))};
}
export function comparePulse(bpm,base){
 if(base.median===null)return "Building personal history";
 return Math.abs(bpm-base.median)>Math.max(12,3*1.4826*base.mad)?"Different from your usual resting pattern":"Within your recorded resting pattern";
}
export function weatherOutlook(weather){
 if(!weather||!Number.isFinite(weather.temperature)||!Number.isFinite(weather.apparent))return {label:"Weather unavailable",hours:8};
 const cold=Math.min(weather.temperature,weather.apparent,Number.isFinite(weather.low)?weather.low:Infinity);
 // Illustrative environmental policy, not a clinical risk model.
 return cold<=0?{label:"Freezing conditions outlook",hours:2}:cold<=8?{label:"Cold conditions outlook",hours:4}:{label:"Routine weather outlook",hours:8};
}
