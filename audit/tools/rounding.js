// Проверки в изолированных страницах money-test.js.
module.exports = {
  async 'ставка из старой копии сохраняет точность сверх двух знаков'(){
    const items=[{id:'p',type:'in',amount:10000,date:'2026-10-10',cat:'salary',acc:'sber',created:10}];
    const settings={brokerPctHist:[{from:0,pct:10.125}]};
    await store.replaceAll(normBackup({items,settings,debts:[]}));
    if(brokerOwed()!==1012.50)throw Error(brokerOwed());
    return state.settings.brokerPctHist[0].pct===10.125;
  },
  async 'прощение остатка показывает ту же копейку закята, что и запись'(){
    const d={id:'d',amount:66.74,returned:33.37,date:'2025-01-01',name:'Тест',doubtful:true};
    const item={id:'r',amount:33.37,type:'debt',debt:d.id,dir:'back',acc:'sber',date:'2026-10-10',created:1};
    const zakat={years:[{due:'2026-01-01',amount:0,ids:[d.id]}],extra:[{date:item.date,amount:0.83,rec:item.id,debt:d.id,n:1}]};
    await store.replaceAll({items:[item],debts:[d],settings:{zakat}});
    setTab('debts');state.openDebt='тест';render();
    const b=document.querySelector('[data-forgive="d"]');
    await b.onclick();const label=b.textContent;
    b.dataset.armed=Date.now()-1000;await b.onclick();
    const added=zset().extra[1]?.amount;
    if(added!==0.84||!label.includes(money(added)))throw Error([label,added]);
    return sum(zset().extra)===1.67;
  },
  async 'брокер после сверки округляет общий процент, удаление и отмена обратимы'() {
    const items=['a','b'].map((id,j)=>({id,type:'in',cat:'salary',acc:'sber',date:'2026-10-10',amount:100.05,created:10+j}));
    await store.replaceAll({items,settings:{brokerPct:10}});
    if(brokerOwed()!==20.01)return false;
    await store.patchSettings({brokerOwed:{amount:20.01,at:20}});
    const [a]=await delItem('a'), one=brokerOwed(), [b]=await delItem('b'), none=brokerOwed();
    await b();const back=brokerOwed();await a();
    if(one!==10.01||none!==0||back!==10.01||brokerOwed()!==20.01)throw Error([one,none,back,brokerOwed()]);
    return true;
  },
  async 'брокер сохраняет ручную поправку, исключает записи до включения и отделяет новые'() {
    const items=[1,10,11,30].map(created=>({created,id:String(created),type:'in',cat:'salary',acc:'sber',date:'2026-10-10',amount:100.05}));
    const settings={brokerPctHist:[{from:0,pct:10},{from:25,pct:12.5}],brokerOwed:{amount:21,at:20,since:5}};
    await store.replaceAll({items,settings});
    await delItem('1');
    const before=brokerOwed(), a=items[1], b={...a,amount:200.05};
    await store.batch(o=>{o.update(a.id,b);brokerFix(o,a,b)});
    const edited=brokerOwed();
    await delItem('10');await delItem('11');
    return before===33.51&&edited===43.51&&brokerOwed()===13.50;
  },
  async 'закят с частичных возвратов после удаления, отмены и правки'() {
    const d={id:'d',amount:100.1,returned:100.1,date:'2025-01-01',name:'Тест',doubt:true};
    const items=[33.37,33.37,33.36].map((amount,j)=>({id:'r'+j,amount,type:'debt',debt:d.id,dir:'back',acc:'sber',date:'2026-10-1'+j,created:j+1}));
    const z={years:[{due:'2026-01-01',amount:0,ids:[d.id]}],extra:[]};
    await store.replaceAll({items,debts:[d],settings:{}});
    for(const i of items)z.extra.push(zDebtX(d,i.amount,i.id,z));
    await store.patchSettings({zakat:z});
    const total=()=>r2(sum(zset().extra)), start=total(), [undo]=await delItem('r1'), left=total();
    await undo();
    const back=total(), fixed=zxFix(items[1],0.01);
    if(start!==2.5||left!==1.67||back!==2.5)throw Error([start,left,back]);
    return r2(sum(fixed.z.extra))===1.67&&fixed.z.extra.every(x=>x.amount>=0);
  },
  async 'пересчёт одного из двух лет сомнительного долга и отмена'() {
    const d={id:'d',amount:100.1,returned:100.1,date:'2024-01-01',name:'Тест'};
    const items=[33.37,33.37,33.36].map((amount,j)=>({id:'r'+j,amount,type:'debt',debt:d.id,dir:'back',acc:'sber',date:'2026-10-1'+j,created:j+1}));
    const years=['2025-06-01','2026-05-22'].map(due=>({due,amount:2500,price:100,metal:'silver',base:100000,nisab:59500,ids:['d']}));
    const z={years,extra:[],metal:'silver',price:100,start:'2026-05-22',paidFrom:'2024-01-01'};
    await store.replaceAll({items,debts:[d],settings:{wallets:{sber:{amount:100000,at:Date.parse('2024-01-01')}}}});
    for(const i of items)z.extra.push(zDebtX(d,i.amount,i.id,z));
    await store.patchSettings({zakat:z});
    const wait=ms=>new Promise(r=>setTimeout(r,ms)), total=()=>r2(sum(zset().extra));
    openZakat();await wait(300);zGo('hist');await wait(300);
    const button=()=>document.querySelector('[data-zre="2026-05-22"]');
    const before=total();button().click();await wait(700);button().click();await wait(500);
    const after=total();$('toast').querySelector('button').click();await wait(300);
    if(before!==5.01||after!==2.50||total()!==5.01)throw Error([before,after,total()]);
    return true;
  },
};
