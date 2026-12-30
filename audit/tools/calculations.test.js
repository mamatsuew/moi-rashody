const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../../index.html'),'utf8');

// Load the two actual factories, with no DOM, storage or global app state.
function load(name){
  const source=html.match(new RegExp('^function '+name+'\\(\\)\\{[\\s\\S]*?^\\}', 'gm'));
  assert.equal(source?.length,1,name);
  return vm.runInNewContext('('+source[0]+')()',{}, {timeout:1000});
}
const {kp,r2,sum,centsSum,parseNum}=load('createMoney');
const {iso,isoOk,isoToDate}=load('createCalendar');

test('Половина копейки, знак и старый формат ввода',()=>{
  assert.equal(r2(1.005),1.01);
  assert.equal(r2(-0.995),-0.99);
  assert.equal(parseNum('1 350,05 ₽'),1350.05);
  for(const s of ['1,005','1 23','1.2.3','1e9'])assert.ok(Number.isNaN(parseNum(s)),s);
  const entry=html.match(/^function parseEntry\(s\)\{[\s\S]*?^\}/m)[0];
  const parseEntry=vm.runInNewContext('('+entry+')',{r2},{timeout:1000});
  assert.ok(Number.isNaN(parseEntry('3₽00').amount));
});
test('Смешанный журнал сходится до копейки при перестановке, разбиении и отмене',()=>{
  let total=0;
  const items=Array.from({length:10000},(_,i)=>{
    const value=(i*7919%100000003)*(i%3?-1:1);
    total+=value;
    assert.equal(kp(value/100),value);
    return {amount:value/100};
  });
  assert.equal(centsSum(items),total);
  assert.equal(sum(items.reverse()),total/100);
  assert.equal(centsSum(items.slice(0,2001))+centsSum(items.slice(2001)),total);
  assert.equal(centsSum(items)+centsSum(items,x=>-x.amount),0);
});
test('Календарные границы и обратимость местной даты',()=>{
  for(const s of ['2024-02-29','2026-12-31','2027-01-01','2026-03-29']){
    assert.ok(isoOk(s));assert.equal(iso(isoToDate(s)),s);
  }
  for(const s of ['2026-02-29','2026-04-31','2026-13-01','2026-1-01',null])assert.equal(isoOk(s),false);
});

// Воспроизводится и до этапа 3. Изменение общего парсера затронет чтение старых копий.
test('Общий parseNum тоже должен отклонять знак валюты внутри числа',{todo:'отдельное решение по совместимости'},()=>{
  assert.ok(Number.isNaN(parseNum('3₽00')));
});
