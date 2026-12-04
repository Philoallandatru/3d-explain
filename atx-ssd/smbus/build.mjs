import { readFile,writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from '../host-platform/node_modules/esbuild/lib/main.js';

const read=name=>readFile(new URL(name,import.meta.url),'utf8');
const [template,style,license,result]=await Promise.all([
  read('./view.template.html'),read('./view.css'),read('../host-platform/node_modules/three/LICENSE'),
  build({entryPoints:[fileURLToPath(new URL('./viewer.mjs',import.meta.url))],
    nodePaths:[fileURLToPath(new URL('../host-platform/node_modules',import.meta.url))],
    bundle:true,write:false,minify:true,format:'iife',target:'es2022',legalComments:'none'}),
]);
const bundle=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const html=template.replace('<link rel="stylesheet" href="view.css">',()=>`<style>${style}</style>`)
  .replace('/*__VIEWER__*/',()=>`/* Three.js\n${license}\n*/\n${bundle}`);
await writeFile(new URL('./view.html',import.meta.url),html);
console.log(`SMBus offline viewer ready · ${Buffer.byteLength(html).toLocaleString('en-US')} bytes`);
