// Each check runs in a newly opened, seeded page of money-test.js (20.11.2026).
module.exports = {
  async 'импорт сохраняет разные операции и отказывает при повторных ID'() {
    const x={type:'out',amount:700,date:'2026-10-01',id:'1'}, d={id:'a',amount:1,name:'А'};
    const read=(items,debts=[])=>normBackup({version:1,app:'moi-rashody',items,debts});
    const rejects=(...args)=>{try{read(...args);return false}catch(e){return typeof e==='string'&&e.includes('№ 2')}};
    return rejects([x,{...x,id:1}]) && rejects([],[d,d]) &&
      read([x,{...x,id:'2'}]).items.length===2 && read([{...x,id:null},{...x,id:null}]).items.length===2;
  },
  async 'импорт проверяет тип, счета и возвраты, читает старые записи'() {
    const x={type:'transfer',amount:700,date:'2026-10-01',to:'broker'},d={name:'А',amount:10,returned:9,forgiven:1};
    const ok=(i,debt=d)=>{try{normBackup({items:[i],debts:[debt],settings:{}});return true}catch(e){if(typeof e!=='string')throw e;return false}};
    return !ok(x)&&!ok({...x,from:'broker'})&&!ok({...x,from:'missing'})&&!ok({...x,type:'income'})&&
      !ok({...x,type:'debt',dir:'unknown'})&&!ok({...x,type:'out'},{...d,returned:9.01})&&
      ok({...x,type:'tr',from:'sber'})&&ok({...x,type:'debt',debt:'deleted'})&&ok({amount:1,date:x.date});
  },
  async 'неудачная замена сохраняет и журнал, и прежнюю копию'() {
    const old=state.items.length;
    await store.replaceAll({items:state.items.slice(0,1),settings:state.settings});
    const info=JSON.stringify(store.prevInfo());
    try{await store.replaceAll({items:[{...state.items[0],note:'a'.repeat(6000000)}]});return false}
    catch(e){if(e.code!=='quota_exceeded')throw e}
    if(state.items.length!==1||!store.prevInfo()||JSON.stringify(store.prevInfo())!==info)return false;
    await store.prevBack();return state.items.length===old;
  },
  async 'скачивание автоматически снимает напоминание на семь дней'() {
    await store.patchSettings({lastBackup:0});
    if(!$('bkGo'))return false;
    let downloaded=false;
    HTMLAnchorElement.prototype.click=function(){downloaded=this.download.endsWith('.json')};
    await $('bkGo').onclick();
    const at=state.settings.lastBackup;
    // Дата записывается сама, без ответа человека. Кнопка в сообщении одна: «Файла нет» (список А, 31.12.2026).
    if(!downloaded||!at||$('bkGo')||[...$('toast').querySelectorAll('button')].map(b=>b.textContent).join()!=='Файла нет'||
        JSON.parse(localStorage['expenses-v1']).settings.lastBackup!==at)return false;
    const now=Date.now;
    try{
      Date.now=()=>at+7*864e5-1;render();
      if($('bkGo'))return false;
      Date.now=()=>at+7*864e5;render();
      return !!$('bkGo');
    }finally{Date.now=now}
  },
  async '«Файла нет» возвращает прежнюю дату копии и напоминание, более новую дату не трогает'() {
    HTMLAnchorElement.prototype.click=()=>{};
    const no=async()=>{[...$('toast').querySelectorAll('button')].find(b=>b.textContent==='Файла нет').click();await new Promise(f=>setTimeout(f,50))};
    const saved=()=>JSON.parse(localStorage['expenses-v1']).settings.lastBackup||0, old=Date.now()-8*864e5;
    for(const was of [0,old]){
      await store.patchSettings({lastBackup:was});
      await $('backupBtn').onclick();
      if(!saved()||$('bkGo'))return false;
      await no();
      if(saved()!==was||!$('bkGo')||!/не засчитана/.test($('toast').textContent))return false;
    }
    await $('backupBtn').onclick();
    const later=Date.now()+5;
    await store.patchSettings({lastBackup:later});
    await no();
    return saved()===later;
  },
  async '«Очистить всё» оставляет прежние данные в запасе, копия поверх пустого его не занимает'() {
    const n=state.items.length, sum=walletValue('sber'), wipe=()=>store.clearAll({limitSet:true,budget:30000});
    await wipe();
    if(state.items.length||store.prevInfo()?.items!==n)return false;
    await store.replaceAll({items:[{id:'x1',type:'out',cat:'lunch',acc:'sber',amount:1,date:'2026-11-01',created:1}],settings:{limitSet:true}});
    if(state.items.length!==1||store.prevInfo()?.items!==n)return false;
    await store.prevBack();
    if(state.items.length!==n||walletValue('sber')!==sum||store.prevInfo()?.items!==1)return false;
    await wipe();await wipe();
    return !store.prevInfo()&&!Object.keys(localStorage).some(k=>/-prev|-upd-|-broken/.test(k));
  },
  async '«Очистить всё» без места для запаса ничего не удаляет, пока не согласились'() {
    const text=()=>localStorage['expenses-v1'], n=state.items.length;
    await store.patchSettings({pad:'я'.repeat(3000000)});
    // копия больше половины памяти: прежний текст переезжает целиком
    await store.clearAll({limitSet:true});
    if(state.items.length||store.prevInfo()?.items!==n)return false;
    await store.prevBack();
    for(let k=0,size=4000000;size>=1;size=size>>1)try{localStorage['other'+k++]='a'.repeat(size)}catch(e){}
    const before=text();let code='';
    try{await store.clearAll({limitSet:true})}catch(e){code=e.code}
    if(code!=='no_room'||text()!==before||state.items.length!==n||store.status)return false;
    await store.clearAll({limitSet:true},true);
    return !state.items.length&&!store.prevInfo()&&!text().includes('salary');
  },
  async 'отмена отправки и ошибка скачивания оставляют напоминание'() {
    await store.patchSettings({lastBackup:0});
    Object.defineProperty(navigator,'standalone',{value:true});
    Object.defineProperty(navigator,'canShare',{value:()=>true});
    let cancel=true, clicks=0;
    Object.defineProperty(navigator,'share',{value:async()=>{
      if(cancel)throw new DOMException('Отмена','AbortError');
      throw new Error('share failed');
    }});
    HTMLAnchorElement.prototype.click=()=>{clicks++;throw new Error('download failed')};
    await $('backupBtn').onclick();
    if(clicks||state.settings.lastBackup||!$('bkGo'))return false;
    cancel=false;
    await $('backupBtn').onclick();
    return clicks===1&&!state.settings.lastBackup&&!!$('bkGo');
  },
  async 'отправка из настроек снимает напоминание только для исходных данных'() {
    await store.patchSettings({lastBackup:0});
    Object.defineProperty(navigator,'standalone',{value:true});
    Object.defineProperty(navigator,'canShare',{value:()=>true});
    let replace=false;
    Object.defineProperty(navigator,'share',{value:async()=>{
      if(replace)await store.replaceAll({items:state.items,settings:{limitSet:true,lastBackup:0}});
    }});
    await $('backupBtn').onclick();
    if(!state.settings.lastBackup||$('bkGo'))return false;
    replace=true;
    await $('backupBtn').onclick();
    return !state.settings.lastBackup&&!!$('bkGo');
  },
  async 'запоздалое событие после 16 сохранений не откатывает импорт'() {
    const a=localStore(), b=localStore(), item=state.items[0];
    await a.replaceAll({items:[item]});
    for(let i=0;i<16;i++)await b.add({...item,amount:i+1});
    const text=localStorage['expenses-v1'];
    window.dispatchEvent(new StorageEvent('storage',{key:'expenses-v1'}));
    return JSON.parse(text).items.length===17&&localStorage['expenses-v1']===text;
  },
  async 'запоздалое событие не возвращает удалённую во второй вкладке запись'() {
    const a=localStore(), b=localStore(), item=state.items[0];
    const id=await a.add(item);
    await b.remove(id);
    for(let i=0;i<16;i++)await b.patchSettings({budget:30000+i});
    await a.patchSettings({budget:40000});
    return !JSON.parse(localStorage['expenses-v1']).items.some(x=>x.id===id);
  },
  async 'одновременные добавления от одной версии объединяются'() {
    const a=localStore(), b=localStore(), item=state.items[0];
    const base=localStorage['expenses-v1'], id1=await a.add(item);
    localStorage['expenses-v1']=base; // b прочитал исходную версию до завершения записи a
    const id2=await b.add(item);
    await a.patchSettings({budget:40000});
    const ids=JSON.parse(localStorage['expenses-v1']).items.map(x=>x.id);
    return ids.includes(id1)&&ids.includes(id2);
  },
  async 'поздняя трата относится к октябрю, ноябрь и его отчёт остаются прежними'() {
    const dates=['2026-10-10','2026-11-10'],at=i=>Date.parse(dates[i]+'T12:00:00+03:00'),st=i=>({amount:0,at:at(i),day:dates[i]});
    const items=dates.map((date,i)=>({id:'c'+i,type:'in',cat:'trip_left',date,created:at(i),amount:i?100:5000,tripPrev:{tripStart:i?st(0):null,tripEnd:i?at(0):0}}));
    const tripReports=items.map(x=>({from:x.date.slice(0,8)+'01',to:x.date,at:x.created,cats:[],left:x.amount,allow:x.amount}));
    await store.replaceAll({items,settings:{tripEnd:at(1),tripStart:st(1),tripReports,brokerPct:10}});
    state.pend={type:'out',scope:'trip',amount:900,cat:'t_grocery',date:'2026-10-08'};
    stepAcc();
    if(+$('tripChoice')?.value!==at(0))return false;
    $('sheetBody').querySelector('[data-acc="sber"]').click();$('accGo').click();
    await new Promise(resolve=>setTimeout(resolve,150));
    const result=()=>[state.items[0].amount,state.items[1].amount,...repList().map(r=>r.left),brokerOwed()].join();
    if(result()!=='4100,100,4100,100,420'||state.items[2].pastTrip!==at(0))return false;
    await $('toast').querySelector('[data-u]').onclick();
    return state.items.length===2&&result()==='5000,100,5000,100,510';
  },
  async 'первый расчёт закята включает уже возвращённый сомнительный долг ровно один раз'() {
    const dates=['2025-07-01','2026-11-10'];
    state.settings={wallets:{sber:{amount:200000,at:Date.parse('2025-06-01')}},zakat:{metal:'silver',price:100,start:'2025-08-01',paidFrom:'2025-08-01'}};
    state.debts=[{id:'d1',doubtful:true,amount:100000,returned:100000,name:'Тест',date:dates[0],created:Date.parse(dates[0])}];
    state.items=dates.map((date,i)=>({date,id:'r'+i,created:Date.parse(date),amount:100000,type:'debt',debt:'d1',acc:'sber',dir:i?'back':'out'}));
    const z=zRoll(zModel());state.settings.zakat=z;
    return zLedger(z).owed===5000&&z.extra.length===1&&z.extra[0].rec==='r1'&&!zRoll(zModel());
  }
};
