// money-test.js открывает для каждого случая отдельную страницу с синтетическими записями.
// Все проверки читают вкладку, которую пользователь действительно видит.
module.exports = {
  async '1 200 записей в один день, действия на обоих концах списка и сохранение позиции при смене вкладки'() {
    const date='2026-11-15', created=Date.parse(date);
    const items=Array.from({length:1200},(_,n)=>({id:'m'+n,date,created:created+n,type:'out',cat:'taxi',amount:0.11,acc:'sber'}));
    await store.replaceAll({items,settings:state.settings});
    $('tabHistory').click();
    const sc=$('scroller'), list=$('list'), frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const row=(n,key='act')=>list.querySelector(`[data-${key}="m${n}"]`);
    const visible=x=>{
      if(!x)return false;
      const box=x.getBoundingClientRect(), viewport=sc.getBoundingClientRect();
      return box.height>0&&box.top>=viewport.top&&box.bottom<=viewport.bottom;
    };
    const waitFor=async ok=>{
      for(let n=0;n<60;n++){await frame();if(ok())return true}
      return false;
    };
    await frame();await frame();
    if(!visible(row(1199)))return false;
    if(!await waitFor(()=>{sc.scrollTop=sc.scrollHeight;return visible(row(0))}))return false;
    row(0).click();
    if(!await waitFor(()=>visible(row(0,'open'))))return false;
    $('tabMoney').click();$('tabHistory').click();
    if(!await waitFor(()=>visible(row(0))))return false;
    // Последняя порция меняет размер. После удаления фокус остаётся на следующей операции.
    row(1).click();
    const del=row(1,'id');
    del.focus();del.click();del.dataset.at=Date.now()-1000;del.click();
    if(!await waitFor(()=>state.items.length===1199&&document.activeElement===row(0)))return false;
    await $('toast').querySelector('[data-u]').onclick();
    if(state.items.length!==1200)return false;
    await frame();await frame();sc.scrollTop=0;
    if(!await waitFor(()=>visible(row(1199))))return false;
    row(1199).click();
    return await waitFor(()=>visible(row(1199,'open')))&&list.querySelectorAll('[data-act="m1199"]').length===1;
  },

  async 'групповой возврат на границе порции показывается целиком и входит в движение по счёту'() {
    const date='2026-11-15',created=Date.parse(date);
    const items=Array.from({length:200},(_,n)=>({id:'p'+n,date,created:created+n,type:'out',cat:'taxi',amount:1,acc:'sber'}));
    for(const n of [159,160])items[n]={...items[n],type:'debt',dir:'back',label:'Возврат долга: Тест',amount:1.55};
    await store.replaceAll({items,settings:state.settings});
    $('tabHistory').click();
    $('accFilter').querySelector('[data-af="sber"]').click();
    const list=$('list'), group=()=>list.querySelector('[data-rgb="rgp160"]');
    if(list.querySelector('.dayhead .pos')?.textContent!=='+'+money(3.10)||list.querySelector('.dayhead .out')?.textContent!=='−'+money(198))return false;
    $('scroller').scrollTop=2200;
    for(let n=0;n<60&&!group();n++)await new Promise(resolve=>requestAnimationFrame(resolve));
    if(!group())return false;
    group().click();
    const kids=list.querySelector('.rgrp-in:not([hidden])');
    return group()?.getAttribute('aria-expanded')==='true'&&
      [...(kids?.querySelectorAll('[data-act]')||[])].map(b=>b.dataset.act).join()==='p160,p159';
  },

  async 'полный итог дня, даже когда на экране только часть операций'() {
    const date='2026-11-15', created=Date.parse(date);
    const items=Array.from({length:245},(_,n)=>({id:'c'+n,date,created:created+n,type:'out',cat:'taxi',amount:12.01,acc:n%2?'tbank':'sber'}));
    await store.replaceAll({items,settings:state.settings});
    $('tabHistory').click();
    const out=()=>$('list').querySelector('.dayhead .out')?.textContent;
    if(out()!=='−'+money(2942.45))return false;
    $('accFilter').querySelector('[data-af="sber"]').click();
    if(out()!=='−'+money(1477.23)||$('list').querySelector('[data-act="c243"]'))return false;
    $('accFilter').querySelector('[data-af="tbank"]').click();
    return out()==='−'+money(1465.22)&&!!$('list').querySelector('[data-act="c243"]');
  },

  async 'поиск по всем месяцам, копейкам и ё, повторное открытие и возврат к позиции списка'() {
    const date='2026-11-18',created=Date.parse(date);
    const items=Array.from({length:160},(_,n)=>({id:'s'+n,date,created:created+n,type:'out',cat:'taxi',note:'Счёт',amount:350.05,acc:'sber'}));
    items.push({...items[0],id:'oct',date:'2026-10-10',amount:350.55});
    await store.replaceAll({items,settings:state.settings});
    $('tabHistory').click();
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    await frame();await frame();
    const sc=$('scroller'), q=$('findQ'), box=$('findList');
    sc.scrollTop=720;
    $('findOpen').click();
    const type=async v=>{
      q.value=v;q.dispatchEvent(new Event('input',{bubbles:true}));
      await frame();await frame();
    };
    await type('счет 350');
    if(document.activeElement!==q||box.querySelectorAll('[data-act]').length!==100||!box.querySelector('.find-count')?.textContent.includes('161'))return false;
    $('findMore').click();
    if(box.querySelectorAll('[data-act]').length!==161)return false;
    await type('счет 350,5');
    if(box.querySelectorAll('[data-act]').length!==1||!box.querySelector('[data-act="oct"]'))return false;
    $('findClose').click();await frame();await frame();
    if(Math.abs(sc.scrollTop-720)>1)return false;
    await store.update('oct',{amount:350.04});
    $('findOpen').click();await type('счет 350,5');
    return q===document.activeElement&&box.textContent.includes('Ничего не найдено');
  },

  async 'внешнее сохранение не стирает ввод и курсор, закрытие возвращает фокус к записи'() {
    $('tabHistory').click();
    const id=state.items.find(i=>i.cat==='taxi').id;
    const find=key=>$('list').querySelector(`[data-${key}="${CSS.escape(id)}"]`);
    find('act').click();find('open').click();
    const field=()=>$('itemEditHost').querySelector('[name="amount"]');
    field().focus();field().value='123,45';field().setSelectionRange(2,4);
    // Вторая копия хранилища и её событие, как в integrity.js.
    await localStore().patchSettings({budget:31000});
    window.dispatchEvent(new StorageEvent('storage',{key:'expenses-v1'}));
    const f=field();
    if(state.settings.budget!==31000||f!==document.activeElement||f.value!=='123,45'||f.selectionStart!==2||f.selectionEnd!==4)return false;
    $('itemEditHost').querySelector('button[data-itemeditclose]').click();
    await new Promise(resolve=>setTimeout(resolve,500));
    if(document.activeElement!==find('act')||field())return false;
    $('tabLedger').click();
    return $('total')._full===money(25848.75);
  },

  async 'свайп по истории переключает вид и снимает временный слой'() {
    $('tabHistory').click();
    const row=$('list').querySelector('[data-act]');
    for(const [type,clientX] of [['pointerdown',300],['pointermove',140],['pointerup',100]]){
      row.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,isPrimary:true,pointerType:'mouse',pointerId:1,clientX,clientY:300}));
    }
    await new Promise(resolve=>setTimeout(resolve,550));
    const shown=[...$('list').querySelectorAll('[data-act]')].map(b=>b.dataset.act).sort();
    const own=state.items.filter(i=>i.date.startsWith('2026-11')&&i.scope!=='trip').map(i=>i.id).sort();
    return $('scopeFilter').querySelector('[aria-pressed=true]').dataset.sf==='own'&&shown.join()===own.join()&&
      !$('listTrack').querySelector('.hist-peek')&&!$('listViewport').classList.contains('is-moving');
  },

  async 'старая копия без ID, изменение, удаление и возврат прежних данных обновляют открываемые вкладки'() {
    const rec={date:'2026-11-15',created:Date.parse('2026-11-15'),cat:'taxi',amount:'1 350,50',acc:'sber'};
    const data=normBackup({items:[rec,rec],debts:[],settings:{budget:30000,wallets:{sber:{amount:5000,at:Date.parse('2026-11-01')}}}});
    $('tabHistory').click();
    await applyRestore(data);
    const [a,b]=state.items;
    if(a.id===b.id||$('list').querySelectorAll('[data-act]').length!==2)return false;
    $('tabStats').click();
    if($('allOut')._full!==money(2701))return false;
    $('tabMoney').click();
    if($('moneyTotal').textContent!==money(2299))return false;
    $('tabHistory').click();
    await store.update(a.id,{amount:1350.51});
    $('tabLedger').click();
    if($('total')._full!==money(27298.99))return false;
    await store.remove(b.id);
    $('tabStats').click();$('yearOpen').click();
    if($('allOut')._full!==money(1350.51)||$('yearBox').querySelector('.yout b')?.textContent!==money(1350.51))return false;
    $('tabHistory').click();await store.prevBack();
    $('tabMoney').click();
    if(walletValue('sber')!==223654.33||brokerOwed()!==6685.18)return false;
    $('tabLedger').click();
    return $('total')._full===money(24848.75);
  }
};
