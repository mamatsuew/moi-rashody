// После правки index.html запусти node audit/tools/cache-version.js --update.
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../..');
const file=path.join(root,'sw.js');
const digest=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'index.html'))).digest('hex');
const sw=fs.readFileSync(file,'utf8');
const version=sw.match(/const CACHE = 'moi-rashody-v(\d+)';/)[1];
const old=sw.match(/const HTML_SHA256 = '([0-9a-f]{64})';/)[1];
if(old!==digest){
  if(!process.argv.includes('--update'))throw Error('Обнови версию через node audit/tools/cache-version.js --update');
  fs.writeFileSync(file,sw.replace('moi-rashody-v'+version,'moi-rashody-v'+(+version+1)).replace(old,digest));
}
