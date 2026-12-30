// Проверки в изолированных страницах money-test.js.
module.exports = {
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
};
