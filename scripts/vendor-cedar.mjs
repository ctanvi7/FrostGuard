// Copy the pinned engine for fully local use without a CDN.
import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('docs/vendor',{recursive:true});
for(const f of ['cedar_wasm.js','cedar_wasm_bg.wasm'])await copyFile('node_modules/@cedar-policy/cedar-wasm/web/'+f,'docs/vendor/'+f);
console.log('Local Cedar browser assets copied.');
