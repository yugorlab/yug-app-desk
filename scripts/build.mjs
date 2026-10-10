import { cp, mkdir, rm } from 'node:fs/promises';
import { build } from 'esbuild';
await rm('www',{recursive:true,force:true});await mkdir('www',{recursive:true});await cp('web','www',{recursive:true});
await build({entryPoints:['src/native-entry.js'],outfile:'www/native-bridge.js',bundle:true,platform:'browser',format:'iife',target:'es2020',minify:false});
console.log('Created native-enabled www/ assets');
