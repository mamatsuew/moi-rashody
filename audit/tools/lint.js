const fs=require('node:fs');
const path=require('node:path');
const {Linter}=require('eslint');
const linter=new Linter();
const rules=Object.fromEntries([
  'no-dupe-args','no-dupe-keys','no-duplicate-case','no-unreachable',
  'no-func-assign','no-const-assign','no-invalid-regexp','no-unsafe-finally',
  'no-sparse-arrays','no-self-assign','no-unsafe-negation','valid-typeof'
].map(k=>[k,'error']));
const read=f=>fs.readFileSync(path.join(__dirname,'../..',f),'utf8');
function check(file,source,sourceType){
  const messages=linter.verify(source,{languageOptions:{sourceType,ecmaVersion:'latest'},rules});
  for(const m of messages){
    console.error(file,m.line,m.column,m.message);
    process.exitCode=1;
  }
}
const scripts=[...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)];
if(!scripts.length)throw Error('Не найдены встроенные скрипты');
check('index.html',scripts.map(m=>m[1]).join('\n;\n'),'script');
check('sw.js',read('sw.js'),'script');
const files=fs.readdirSync(__dirname).filter(n=>n.endsWith('.js'));
for(const f of files)check(f,read('audit/tools/'+f),'commonjs');
console.log('Проверено скриптов в index.html —',scripts.length,', sw.js и файлов в audit/tools —',files.length);
