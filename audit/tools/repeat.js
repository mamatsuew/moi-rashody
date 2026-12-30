// Проверки редактора в изолированных страницах money-test.js, сегодня 20.11.2026.
module.exports={
  async 'Такси → перевод или командировка снимает повтор последней записи'(){
    const r={id:'etaxi1',type:'out',cat:'taxi',amount:120,acc:'sber',day:10,next:'2026-12-10'};
    const item={id:'new',ev:r.id,type:r.type,cat:r.cat,amount:r.amount,acc:r.acc,date:'2026-11-10',created:2};
    for(const [cat,to] of [['broker','broker'],['invest','piggy'],['t_taxi',null]]){
      const other={...r,id:'etaxi2'};
      await store.replaceAll({items:[item],settings:{every:[r,other],wallets:{sber:{amount:5000,at:1}}}});
      state.editItem=item.id;render();
      const f=document.querySelector('form[data-edit]');
      if(!to)f.querySelector('[data-es="trip"]').click();
      f.elements.cat.value=cat;f.elements.cat.dispatchEvent(new Event('change',{bubbles:true}));
      await f.onsubmit({preventDefault(){}});
      const saved=JSON.parse(localStorage['expenses-v1']),x=saved.items[0];
      if(to?x.type!=='transfer'||x.to!==to:x.scope!=='trip'||x.cat!==cat)return false;
      if(x.ev||saved.settings.every.map(x=>x.id).join()!==other.id)return false;
    }
    return true;
  },
  async 'Повтор обновляет тип, категорию, дату, счёт и сумму, удаление и отмена сохраняют связь'(){
    const r={id:'etaxi1',type:'out',cat:'taxi',amount:120,acc:'sber',day:10,next:'2026-12-10'};
    const item={id:'new',ev:r.id,type:r.type,cat:r.cat,amount:r.amount,acc:r.acc,date:'2026-11-10',created:2};
    await store.replaceAll({items:[item],settings:{every:[r]}});
    state.editItem=item.id;render();
    const f=document.querySelector('form[data-edit]'),e=f.elements;
    f.querySelector('[data-et="in"]').click();
    e.cat.value='salary';e.date.value='2026-11-16';e.amount.value='999,99';e.acc.value='tbank';
    await f.onsubmit({preventDefault(){}});
    const ok=()=>{const p=evOf(state.items[0]);return p?.type==='in'&&p.cat==='salary'&&p.amount===999.99&&p.acc==='tbank'&&p.day===16&&p.next==='2026-12-16'};
    if(!ok())return false;
    const [restore]=await delItem(item.id);
    if(evList().length||state.items.length)return false;
    await restore();return ok();
  },
  async 'Перевод старого платежа не меняет повтор новой записи'(){
    const r={id:'etaxi1',type:'out',cat:'taxi',amount:120,acc:'sber',day:10,next:'2026-12-10'};
    const item={id:'new',ev:r.id,type:r.type,cat:r.cat,amount:r.amount,acc:r.acc,date:'2026-11-10',created:2};
    await store.replaceAll({items:[item,{...item,date:'2026-10-10',created:1,id:'old'}],settings:{every:[r],wallets:{sber:{amount:5000,at:1}}}});
    state.editItem='old';render();
    const f=document.querySelector('form[data-edit]');
    f.elements.cat.value='broker';f.elements.cat.dispatchEvent(new Event('change',{bubbles:true}));
    await f.onsubmit({preventDefault(){}});
    const old=state.items.find(i=>i.id==='old');
    if(old.to!=='broker'||old.ev||evOf(item)?.next!==r.next)return false;
    const [restore]=await delItem(item.id);
    if(evList().length)return false;
    await restore();return evOf(item)?.next===r.next;
  }
};
