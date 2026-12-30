// Проверки на синтетических данных. Ожидания рассчитаны в целых копейках.
module.exports={
  async 'годовой закят с большой суммы округляет половину копейки вверх'(){
    const day='2026-11-12';
    state.settings.wallets={sber:{amount:2.20,at:Date.parse('2026-11-01')}};
    state.debts=[];
    state.items=Array.from({length:10000},(_,id)=>({id:String(id),type:'in',cat:'salary',date:day,created:Date.parse(day),amount:9999999.99,acc:'sber'}));
    const y=zCalc(day,{price:100},zModel());
    if(y.base!==99999999902.20||y.amount!==2499999997.56)throw Error([y.base,y.amount]);
    return true;
  },
  async '10 000 расходов совпадают в учёте, категориях, месяце и году'(){
    state.items=Array.from({length:10000},(_,id)=>({id:String(id),type:'out',cat:'taxi',date:'2026-11-12',amount:9999999.99,acc:'sber'}));
    state.debts=[];
    const total=99999999900, m=monthStats('2026-11'),y=yearStats(2026);
    renderLedger();
    return m.lim===total&&m.limBy.taxi===total&&y.out===total&&y.bal===-total&&y.months[10].out===total&&
      $('allOut')._full===money(total)&&barsHtml(state.items,total,{taxi:100}).html.includes(money(total));
  },
  async '10 000 доходов совпадают в остатке, закяте и статистике'(){
    state.settings.wallets={sber:{amount:0,at:Date.parse('2026-11-01')}};
    state.debts=[];
    state.items=Array.from({length:10000},(_,id)=>({id:String(id),type:'in',cat:'salary',date:'2026-11-12',created:Date.parse('2026-11-12'),amount:9999999.99,acc:'sber'}));
    const total=99999999900;
    return walletValue('sber')===total&&zModel().at('2026-11-13')===total&&yearStats(2026).inc===total&&monthStats('2026-11').inc===total;
  },
  async 'переход года, перевод и старый формат с дробными рублями'(){
    const items=[{type:'in',cat:'salary',date:'2025-12-31',amount:0.1,acc:'sber'},
      {type:'in',cat:'salary',date:'2025-12-31',amount:0.2,acc:'sber'},
      {type:'transfer',date:'2026-01-01',amount:0.3,from:'sber',to:'broker'}];
    const data=normBackup({items,debts:[],settings:{}});
    state.items=data.items;
    return sum(state.items.slice(0,2))===0.3&&yearStats(2025).inc===0.3&&yearStats(2026).inc===0&&
      monthStats('2026-01').broker===0.3&&r2(1.005)===1.01&&r2(-0.995)===-0.99;
  }
};
