import test from 'node:test';
import assert from 'node:assert/strict';
import * as cedar from '@cedar-policy/cedar-wasm/nodejs';
import {authorizeSharing} from '../docs/consent.mjs';
const base={consent:false,includePulse:false,pulseConsent:false,hasPulse:false};
for(const [name,context,allowed] of [
 ['no consent',base,false],
 ['request with consent',{...base,consent:true},true],
 ['pulse without explicit consent',{...base,consent:true,includePulse:true,hasPulse:true},false],
 ['pulse separately approved',{...base,consent:true,includePulse:true,pulseConsent:true,hasPulse:true},true],
 ['missing pulse',{...base,consent:true,includePulse:true,pulseConsent:true},false],
 ['withdrawn consent',{...base,includePulse:true,pulseConsent:true,hasPulse:true},false]
])test(name,()=>assert.equal(authorizeSharing(cedar,context).allowed,allowed));
test('fails closed if engine unavailable',()=>assert.equal(authorizeSharing(null,{...base,consent:true}).allowed,false));
console.log('Actual Cedar engine version:',cedar.getCedarVersion());
