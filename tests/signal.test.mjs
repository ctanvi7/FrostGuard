import test from "node:test";
import assert from "node:assert/strict";
import {estimatePulse,baseline,comparePulse,weatherOutlook} from "../docs/signal.mjs";
function synthetic(bpm,{amplitude=3,motion=0}={}){return Array.from({length:900},(_,i)=>({t:i*1000/30,r:120+amplitude*Math.sin(2*Math.PI*bpm*i/1800)+.15*Math.sin(i*1.7),motion}))}
for(const bpm of [52,72,95,125,170])test("synthetic pulse "+bpm,()=>{const r=estimatePulse(synthetic(bpm));assert.equal(r.ok,true,JSON.stringify(r));assert.ok(Math.abs(r.bpm-bpm)<=2,JSON.stringify(r))});
test("rejects weak amplitude",()=>assert.equal(estimatePulse(synthetic(72,{amplitude:0})).ok,false));
test("rejects motion",()=>assert.equal(estimatePulse(synthetic(72,{motion:3})).ok,false));
test("rejects short recording",()=>assert.equal(estimatePulse(synthetic(72).slice(0,90)).ok,false));
test("rejects camera gaps",()=>assert.equal(estimatePulse(synthetic(72).map((v,i)=>({...v,t:v.t+(i>300?1000:0)}))).ok,false));
test("baseline requires five resting readings",()=>{assert.equal(baseline([]).median,null);const b=baseline([70,71,72,73,74].map(bpm=>({bpm,source:"camera",resting:true})));assert.equal(b.median,72);assert.match(comparePulse(100,b),/Different/)});
test("cold outlook and missing weather",()=>{assert.equal(weatherOutlook({temperature:2,apparent:-1,low:3}).hours,2);assert.equal(weatherOutlook(null).label,"Weather unavailable")});
test("selects green when red is saturated",()=>{const a=synthetic(84).map(v=>({...v,g:v.r,r:254,b:1}));const r=estimatePulse(a);assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.channel,"g");assert.ok(Math.abs(r.bpm-84)<=2)});
test("rejects disagreeing optical channels",()=>{const a=synthetic(72),b=synthetic(105);const r=estimatePulse(a.map((v,i)=>({...v,g:b[i].r})));assert.equal(r.ok,false);assert.match(r.reason,/disagree/)});
test("selects consistent channels after exposure settling",()=>{const a=synthetic(82).map((v,i)=>({...v,r:i<90?254:v.r,g:v.r+10,b:1}));const r=estimatePulse(a);assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.channelsAccepted,2)});
test("recovers consistent stable windows after local interference",()=>{const a=synthetic(82).map((v,i)=>i>=330&&i<570?{...v,r:120+20*Math.sin(i*2.718)+18*Math.sin(i*.08),motion:4}:v);const r=estimatePulse(a);assert.equal(r.ok,true,JSON.stringify(r));assert.ok(Math.abs(r.bpm-82)<=3,JSON.stringify(r));assert.equal(r.windowsAccepted,2)});
test("rejects aperiodic optical noise",()=>{let seed=123;const a=synthetic(80).map(v=>{seed=(1664525*seed+1013904223)>>>0;return {...v,r:120+(seed/4294967296-.5)*20}});assert.equal(estimatePulse(a).ok,false)});
