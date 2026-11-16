import { build, transform } from 'esbuild';
import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
await mkdir('dist',{recursive:true});
await build({
  entryPoints:['src/app.js'],
  bundle:true,
  minify:true,
  splitting:true,
  outdir:'dist',
  chunkNames:'chunks/[name]-[hash]',
  format:'esm',
  target:'es2022',
});
await Promise.all(['index.html','styles.css','logo.svg'].map(f=>copyFile('src/'+f,'dist/'+f)));
await writeFile('dist/styles.css',(await transform(await readFile('dist/styles.css','utf8'),{loader:'css',minify:true})).code);
let html=await readFile('dist/index.html','utf8');
for(const file of ['app.js','styles.css','logo.svg']){
 const hash=createHash('sha256').update(await readFile('dist/'+file)).digest('hex').slice(0,12);
 html=html.replace('/'+file,'/'+file+'?v='+hash);
}
await writeFile('dist/index.html',html);
console.log('Built Finances');
