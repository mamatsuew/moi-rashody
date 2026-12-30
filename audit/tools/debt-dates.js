// Проверяем обе формы сохранения на границе года. У отказа сверяем и экран, и хранилище.
module.exports = {
  async 'Записи: выдача не позже срока или первого возврата, в тот же день можно'() {
    const date='2025-12-31', due='2026-01-01';
    const d={id:'d',name:'Тест',date,amount:100,due,returned:30};
    const loan={id:'l',date,amount:100,type:'debt',debt:'d',dir:'out',acc:'sber'};
    const back={...loan,id:'b',amount:30,dir:'back',date:due};
    const check=async(debt,items,day,allow)=>{
      await store.replaceAll({items,debts:[debt],settings:{}});
      setTab('history');state.editItem='l';render();
      const f=document.querySelector('form[data-edit]'), before=localStorage['expenses-v1'];
      f.elements.date.value=day;await f.onsubmit(new Event('submit'));
      if(allow)return state.debts[0].date===day&&loanRec(state.debts[0]).date===day;
      return !f.querySelector('.err').hidden&&before===localStorage['expenses-v1']&&state.debts[0].date===date;
    };
    const late='2026-01-02';
    return await check(d,[loan,back],late,false)&&await check({...d,returned:0},[loan],late,false)&&
      await check({...d,due:''},[loan,{...back,id:'later',date:late,amount:10},{...back,amount:20}],late,false)&&
      await check(d,[loan,back],due,true);
  },
  async 'Долги: нельзя перенести взятие долга за дату выплаты'() {
    const d={id:'d',name:'Тест',mine:true,date:'2026-10-10',amount:100,returned:30};
    const pay={id:'p',date:'2026-10-12',amount:30,type:'debt',debt:'d',dir:'pay',acc:'sber'};
    await store.replaceAll({items:[pay],debts:[d],settings:{}});
    setTab('debts');state.editing='de-d';render();
    const f=document.querySelector('form[data-deform]'), before=localStorage['expenses-v1'];
    f.elements.date.value='2026-10-13';await f.onsubmit(new Event('submit'));
    return !f.querySelector('.err').hidden&&before===localStorage['expenses-v1']&&state.debts[0].date===d.date;
  },
  async 'Записи: возврат, выплата и прощение не могут предшествовать долгу'() {
    const d={id:'d',name:'Тест',date:'2026-10-10',amount:100,returned:30};
    const back={id:'b',date:'2026-10-12',amount:30,type:'debt',debt:'d',dir:'back',acc:'sber'};
    await store.replaceAll({items:[back],debts:[d],settings:{}});
    setTab('history');state.editItem='b';render();
    const f=document.querySelector('form[data-edit]'), before=localStorage['expenses-v1'];
    f.elements.date.value='2026-10-09';await f.onsubmit(new Event('submit'));
    const blocked=r=>typeof debtPatch(d,r,30,'2026-10-09')==='string'&&typeof debtPatch(d,r,30,d.date)==='object';
    return !f.querySelector('.err').hidden&&before===localStorage['expenses-v1']&&blocked({...back,dir:'pay'})&&
      blocked({...back,type:'out',cat:'sadaqa'});
  },
  async 'Записи: дата траты за напарника ограничена сроком долга'() {
    const date='2026-10-10', created=Date.parse(date);
    const d={id:'d',name:'Тест',date,created,trip:true,due:'2026-10-11',amount:100};
    const item={id:'i',date,created,amount:100,type:'out',cat:'t_grocery',scope:'trip',acc:'sber'};
    const loan={...item,id:'l',type:'debt',debt:'d',dir:'out'};
    await store.replaceAll({items:[item,loan],debts:[d],settings:{}});
    setTab('history');state.editItem='i';render();
    const f=document.querySelector('form[data-edit]'), before=localStorage['expenses-v1'];
    f.elements.date.value='2026-10-12';await f.onsubmit(new Event('submit'));
    return !f.querySelector('.err').hidden&&before===localStorage['expenses-v1']&&state.debts[0].date===date;
  },
  async 'Долги: общий возврат не закрывает будущий долг после смены часового пояса'() {
    const d={id:'d',name:'Тест',date:'2026-11-21',amount:100};
    await store.replaceAll({items:[],debts:[{...d,id:'old',date:'2026-11-19'},d],settings:{}});
    setTab('debts');state.openDebt='тест';render();
    const before=localStorage['expenses-v1'];
    await document.querySelector('[data-gfull]').onclick();
    return before===localStorage['expenses-v1']&&!state.items.length;
  }
};
