// Each check runs in a fresh browser page with synthetic data (money-test.js).
module.exports={
  async 'два долга подряд в обе стороны, явный отказ от движения и отсутствие выбора'(){
    await store.replaceAll({settings:{limitSet:true,cats:{set:1},accounts:{hidden:['cash','tbank','sber','vtb','broker','piggy']},
      wallets:{pocket:{amount:5000,at:1,day:'2026-11-01'}}}});
    setTab('debts');
    for(const [p,form,dir,total] of [['d','debt','out',4800],['o','owe','in',5000]]){
      const acc=$(p+'Acc');
      for(let n=0;n<4;n++){
        $(form+'AddOpen').click();
        $(p+'Name').value='Тест '+n;
        $(p+'Amount').value='100';
        if(acc.value!=='pocket')return false;
        if(n===2)acc.value='';
        if(n===3)acc.selectedIndex=-1;
        await $(form+'Form').onsubmit({preventDefault(){}});
        await new Promise(f=>setTimeout(f,400));
      }
      const movements=state.items.filter(i=>i.dir===dir&&i.acc==='pocket');
      if(movements.length!==2||walletValue('pocket')!==total||state.debts.filter(d=>!!d.mine===(p==='o')).length!==3)return false;
      if($(form+'Err').hidden)return false;
      acc.value='pocket';$(form+'AddModal').querySelector('.dp-x').click();
      await new Promise(f=>setTimeout(f,400));
    }
    return true;
  },
  async 'пауза брокера сохраняет сверку, дробную ставку и исключает доходы паузы даже после импорта'(){
    const anchor={amount:1234.56,at:10}, income=(id,created)=>({id,created,date:'2026-11-20',type:'in',cat:'salary',acc:'sber',amount:100});
    await store.replaceAll({settings:{limitSet:true,brokerOwed:anchor,brokerPctHist:[{from:0,pct:12.5}]},items:[income('first',20)]});
    const toggle=()=>$('swBroker').onclick();
    await toggle();
    await store.add(income('pause',Date.now()));
    await new Promise(f=>setTimeout(f,30));
    const copy=normBackup(JSON.parse(JSON.stringify({app:'moi-rashody',version:1,settings:state.settings,debts:[],items:state.items})));
    await store.replaceAll(copy);
    await toggle();
    if(brokerOwed()!==1247.06||state.settings.brokerOwed.at!==10||brokerPctOf()!==12.5)return false;
    await store.add(income('after',Date.now()));
    return brokerOwed()===1259.56&&brokerDue(state.items)===25;
  },
  async 'первое включение, старая отключённая копия и пауза с нулевой ставкой'(){
    const items=[{id:'early',type:'in',cat:'salary',acc:'sber',date:'2026-11-10',created:20,amount:5000}];
    const toggle=()=>$('swBroker').onclick();
    await store.replaceAll({items,settings:{showBroker:false,limitSet:true}});
    await toggle();
    if(brokerOwed()!==0||brokerDue(items)!==0||brokerPctOf()!==10)return false;
    await store.replaceAll({items,settings:{showBroker:false,limitSet:true,brokerOwed:{amount:1234,at:10}}});
    await toggle();
    if(brokerOwed()!==1234)return false;
    await store.replaceAll({items,settings:{limitSet:true,brokerPct:0,brokerPctHist:[{from:0,pct:0}],brokerOwed:{amount:-5,at:10}}});
    await toggle();await toggle();
    return brokerOwed()===-5&&brokerPctOf()===0;
  },
  async 'выключенные разделы пропускают напоминания, обычный платёж доступен, правила сохранены'(){
    const every=['zakat','dividends','t_taxi','subs'].map((cat,i)=>({id:'etest'+i,cat,type:i===1?'in':'out',amount:250,day:1,next:'2026-11-01',acc:'sber'}));
    await store.replaceAll({settings:{limitSet:true,cats:{set:1,keep:['zakat']},showBroker:false,showZakat:false,showTrips:false,every}});
    if(evDue().map(x=>x.cat).join()!=='subs')return false;
    await evWrite(every[0],250);
    if(state.items.length||state.settings.every[0].next!=='2026-11-01')return false;
    await $('swZakat').onclick();
    return evDue()[0].cat==='zakat'&&state.settings.every.length===4;
  }
};
