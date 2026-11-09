import { build } from 'esbuild';
import { mkdir, copyFile } from 'node:fs/promises';
await mkdir('dist',{recursive:true});
await build({entryPoints:['src/app.js'],bundle:true,minify:true,outfile:'dist/app.js',format:'esm',target:'es2022'});
await Promise.all(['index.html','styles.css'].map(f=>copyFile('src/'+f,'dist/'+f)));
console.log('Built Finances');
