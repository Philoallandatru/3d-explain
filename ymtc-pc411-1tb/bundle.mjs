import { rolldown } from 'rolldown'
import { readFile,writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const path=name=>fileURLToPath(new URL(name,import.meta.url))
const builder=await rolldown({input:path('viewer.js')})
const {output}=await builder.generate({format:'iife',minify:true})
await builder.close()
const license=await readFile(path('../ssd-model/viewer/THREE-LICENSE.txt'),'utf8')
const model=await readFile(path('pc411.glb'),'base64')
const page=(await readFile(path('template.html'),'utf8'))
 .replace('/*__APP__*/',()=> '/*'+license+'*/\n'+output[0].code.replaceAll('</script','<\\/script'))
 .replace('__MODEL__',()=>model)
await writeFile(path('view.html'),page)
