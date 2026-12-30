// node audit/tools/performance.js [папка приложения] > results.jsonl
// Отдельный контекст на каждый размер и повтор. Доступны только фикстура и ресурсы приложения.
const {chromium}=require('playwright-core');
const fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const types={html:'text/html; charset=utf-8',woff2:'font/woff2',png:'image/png',webmanifest:'application/manifest+json'};
const server=http.createServer((req,res)=>{
  const name=req.url==='/'?'index.html':req.url.slice(1);
  if(name==='seed'){res.setHeader('Content-Type','text/html');return res.end('<link rel=icon href=data:,><title>seed</title>')}
  if(!/^(index\.html|fonts\/[\w-]+\.woff2|[\w-]+\.png|manifest\.webmanifest)$/.test(name)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',types[name.split('.').pop()]);
  res.setHeader('Cache-Control','max-age=3600');
  res.end(fs.readFileSync(path.join(root,name)));
});
const today=Date.parse('2026-11-20T12:00:00+03:00');
function seed(n,stress){
  const items=Array.from({length:n},(_,i)=>{
    const created=today-Math.floor((n-i-1)*(stress?19:1095)*864e5/n)-60000;
    const date=new Date(created+108e5).toISOString().slice(0,10);
    const rec={id:'synthetic'+i,created,date,amount:(100+i*7919%250000)/100,note:i%17?'':'заказ'};
    if(i%37===0)return {...rec,type:'transfer',from:'sber',to:'broker'};
    if(i%13===0)return {...rec,type:'in',cat:'salary',acc:'sber',amount:25000.05};
    return {...rec,type:'out',cat:['taxi','grocery','lunch','family','fuel'][i%5],acc:i%3?'sber':'pocket'};
  });
  const settings={budget:30000,limitSet:true,lastBackup:today,brokerPct:10};
  if(process.env.WALLETS){
    const at=Date.parse('2023-01-01T10:00:00+03:00');
    settings.wallets=Object.fromEntries(['sber','tbank','broker','pocket'].map(id=>[id,{amount:300000,at,day:'2023-01-01'}]));
    settings.zakat={start:'2026-03-01',paidFrom:'2026-03-01',metal:'silver',price:100,priceAt:today};
  }
  return JSON.stringify({items,debts:[],settings});
}
async function run(browser,n,stress,width){
  const ctx=await browser.newContext({serviceWorkers:'block',timezoneId:'Europe/Moscow',viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
  try{
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text()+e.location().url)});
    const url='http://127.0.0.1:'+server.address().port+'/';
    await page.goto(url+'seed');
    const data=seed(n,stress);
    const m={n,stress,chars:data.length};
    if(process.env.WALLETS)m.wallets=true;
    m.seed=await page.evaluate(d=>{const t=performance.now();try{localStorage.setItem('expenses-v1',d)}catch(e){if(e.name==='QuotaExceededError')return null;throw e}return performance.now()-t},data);
    if(m.seed===null)return {...m,quota:true};
    await page.addInitScript(t=>{const D=Date;window.Date=class extends D{constructor(...a){super(...(a.length?a:[t]))}static now(){return t}}},today);
    await page.addInitScript(()=>{
      window.tasks=[];
      new PerformanceObserver(l=>tasks.push(...l.getEntries().map(e=>Math.round(e.duration)))).observe({type:'longtask',buffered:true});
    });
    const ev=s=>page.evaluate('(async()=>{'+s+'})()');
    for(const k of ['cold','warm']){
      await page.goto(url);
      m[k]=await ev('if(!state.ready||state.items.length!=='+n+')throw Error("seed");await document.fonts.ready;void $("scroller").scrollHeight;return performance.now()');
      m[k+'Bytes']=await ev('return performance.getEntriesByType("resource").concat(performance.getEntriesByType("navigation")).reduce((s,e)=>s+e.transferSize,0)');
      await page.waitForTimeout(100);
      m[k+'Tasks']=await ev('return tasks.splice(0)');
    }
    if(process.env.SHOTS){
      for(const tab of ['ledger','money','settings','debts','stats','history','search']){
        await ev(tab==='settings'?'$("bkOpen").click()':tab==='search'?'findOpen();state.find=$("findQ").value="такси";drawFind()':'setTab("'+tab+'")');
        await page.waitForTimeout(650);
        await page.screenshot({path:path.join(process.env.SHOTS,width+'-'+tab+'.png'),animations:'disabled',caret:'hide'});
      }
    }else{
      const time=async(k,s)=>{
        m[k]=await ev('const start=performance.now();'+s+';void $("scroller").scrollHeight;return performance.now()-start');
        await page.waitForTimeout(65);
      };
      m.dom=await ev('return document.getElementsByTagName("*").length');
      await time('render','render()');
      await time('add',`state.pend={type:'out',scope:'own',cat:'taxi',amount:55.25,date:iso(now)};await saveEntry('sber',{note:'тест'});if(state.items.length!==${n+1})throw Error("add");window.testId=state.items.at(-1).id`);
      await time('edit','await store.update(testId,{amount:56.75});if(state.items.at(-1).amount!==56.75)throw Error("edit")');
      await time('remove','await delItem(testId);if(state.items.length!=='+n+')throw Error("remove")');
      await time('money','setTab("money")');
      await time('settings','$("bkOpen").click()');
      await time('stats','setTab("stats")');
      await time('calc','monthStats(monthKey());yearStats(state.y)');
      await time('history','setTab("history")');
      m.historyDom=await ev('return document.getElementsByTagName("*").length');
      m.rows=await ev('return $("list").querySelectorAll(".item").length');
      if(process.env.CHECK_DOM&&(!m.rows||m.rows>200))throw Error('history: '+m.rows);
      const cdp=await ctx.newCDPSession(page);
      await cdp.send('HeapProfiler.collectGarbage');
      m.heap=(await cdp.send('Runtime.getHeapUsage')).usedSize;
      await time('historyRender','render()');
      await time('openFind','findOpen()');
      await time('search','state.find=$("findQ").value="такси";drawFind();if(!$("findList").querySelector(".item"))throw Error("search")');
      await time('refine','state.find=$("findQ").value="такси заказ";drawFind()');
      await time('exportJson',`window.file=JSON.stringify({app:'moi-rashody',version:1,exported:new Date().toISOString(),items:state.items,debts:state.debts,settings:state.settings},null,1)`);
      await time('importJson','const d=normBackup(JSON.parse(file));await store.replaceAll(d);if(state.items.length!=='+n+')throw Error("import")');
      m.tasks=await ev('return tasks');
    }
    if(errors.length)throw Error(errors.join('\n'));
    return m;
  }finally{await ctx.close()}
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'});
  try{
    console.error(b.version());
    if(process.env.SHOTS){for(const w of [390,1440])await run(b,Number(process.env.SHOT_SIZE||100),true,w);return}
    for(let i=0;i<Number(process.env.RUNS||3);i++)for(const n of (process.env.SIZES||'100,1000,5000,10000,50000').split(',').map(Number))
      for(const stress of [false,true])console.log(JSON.stringify(await run(b,n,stress,390)));
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
