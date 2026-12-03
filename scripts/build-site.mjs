import fs from 'node:fs';
import path from 'node:path';
import {build} from 'esbuild';
const root=process.cwd();
const output=path.join(root,'dist');
fs.rmSync(output,{recursive:true,force:true});fs.mkdirSync(output,{recursive:true});
const ignored=new Set(['node_modules','dist','.git','.github','.vercel','api','src','scripts','tests','coverage','.next']);
const topIgnored=new Set(['package.json','package-lock.json','pnpm-lock.yaml','yarn.lock','vercel.json','README.md']);
const staticExtensions=new Set(['.html','.css','.js','.mjs','.png','.jpg','.jpeg','.webp','.svg','.ico','.webmanifest','.txt','.xml','.json','.woff2']);
function copy(from,to,isTop=false){
  for(const entry of fs.readdirSync(from,{withFileTypes:true})){
    const source=path.join(from,entry.name),target=path.join(to,entry.name);
    if(ignored.has(entry.name))continue;
    if(isTop&&topIgnored.has(entry.name))continue;
    if(entry.isDirectory()){
      fs.mkdirSync(target,{recursive:true});copy(source,target);
    } else if(entry.isFile()&&staticExtensions.has(path.extname(entry.name).toLowerCase())){
      fs.copyFileSync(source,target);
    }
  }
}
copy(root,output,true);
fs.mkdirSync(path.join(output,'vendor'),{recursive:true});
await build({
  entryPoints:[path.join(root,'src/flop-session-browser.mjs')],
  outfile:path.join(output,'vendor/flop-session-browser.js'),
  bundle:true,platform:'browser',format:'esm',target:['es2022'],
  conditions:['browser','import','default'],
  mainFields:['browser','module','main'],
  define:{'process.env.NODE_ENV':'"production"'},
  minify:false,logLevel:'info',
});
console.log('FLOPTRACE static files and browser SDK bundle built');
