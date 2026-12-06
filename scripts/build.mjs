import {readFile,writeFile,mkdir,readdir,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const read = name => readFile(path.join(root,name),'utf8');
const dist = path.join(root,'dist');
await mkdir(dist,{recursive:true});
await mkdir(path.join(dist,'assets','ores'),{recursive:true});
for (const name of ['index.html','styles.css','model.js','app.js']) await copyFile(path.join(root,name),path.join(dist,name));
await copyFile(path.join(root,'assets','pick.png'),path.join(dist,'assets','pick.png'));
for (const name of await readdir(path.join(root,'assets','ores'))) await copyFile(path.join(root,'assets','ores',name),path.join(dist,'assets','ores',name));
const sources = {};
for (const name of await readdir(path.join(root,'assets','ores'))) {
  const mime = name.endsWith('.gif') ? 'image/gif' : 'image/webp';
  sources[name] = `data:${mime};base64,${(await readFile(path.join(root,'assets','ores',name))).toString('base64')}`;
}
let model = (await read('model.js')).replaceAll('export ','');
let app = (await read('app.js')).replace(/^import[^\n]+\n/,'');
app = app.replace('src="assets/ores/${ore.sprite}"','src="${EMBEDDED_SPRITES[ore.sprite]}"');
const pick = `data:image/png;base64,${(await readFile(path.join(root,'assets','pick.png'))).toString('base64')}`;
let html = (await read('index.html')).replace('<link rel="stylesheet" href="styles.css">',`<style>${await read('styles.css')}</style>`)
  .replaceAll('assets/pick.png',pick)
  .replace('<script type="module" src="app.js"></script>',()=>`<script>\n(()=>{\nconst EMBEDDED_SPRITES=${JSON.stringify(sources)};\n${model}\n${app}\n})();\n</script>`);
await writeFile(path.join(dist,'.nojekyll'),'');
const output = path.join(dist,'Medivia-Mining-Tracker-Preview.html');
await mkdir(path.dirname(output),{recursive:true});
await writeFile(output,html);
console.log(output);
console.log('Standalone preview:',Buffer.byteLength(html),'bytes. No external assets or dependencies.');
