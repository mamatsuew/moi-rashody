// Год жизни приложения: 13 месяцев вымышленных записей с 01.12.2025 по 31.12.2026, день за днём, теми же обработчиками, что и у кнопок:
// доходы, траты, переводы, две командировки (с остатком и с перерасходом, «Заплатил и за напарника»), долги в обе стороны, частичные возвраты,
// «Простить», сверка счёта, правка, удаление и «Отменить», повторяющийся платёж, смена лимита, закят, перезагрузка страницы каждый месяц.
// Рядом — отдельный подсчёт в целых копейках, который кода приложения не касается. В конце каждого месяца они сверяются.
// Затем 10 000 старых записей: суммы те же, время открытия и записи — в пределах.
// Реальных данных нет: Chrome без окна, временный пустой профиль, свой сервер, имена выдуманы, числа — из счётчика с постоянным началом.
// Запуск:  node audit/tools/year-test.js [путь к index.html] [--out=файл.json — сохранить получившиеся записи для показа]
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const CHROME = process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
const ARGS = process.argv.slice(2), OUTF = (ARGS.find(a => a.startsWith('--out=')) || '').slice(6);
const PAGE = fs.readFileSync(path.resolve(ARGS.find(a => !a.startsWith('--')) || path.join(__dirname, '..', '..', 'index.html')));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DAY = 864e5, at = (d, h = 9) => Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00+03:00`), dstr = t => new Date(t + 108e5).toISOString().slice(0, 10);
let seed = 20261227; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[int(0, a.length - 1)];
const rub = k => (k / 100).toFixed(2).replace('.', ',');

// ---------- отдельный подсчёт: всё в копейках ----------
const START = '2025-12-01', END = '2026-12-31';
const L = { w: { sber: 9000000, tbank: 2500000, vtb: 1200050, pocket: 800000, cash: 30000000, broker: 15000000, piggy: 500000 }, m: {}, due10: 0, sent: 0, trip: null, debts: {}, zak: null, recs: 0 };
const START_W = { ...L.w };
const M = d => L.m[d.slice(0, 7)] ||= { inc: 0, lim: 0, sep: 0, broker: 0, trip: 0 };
const IN_LIMIT = { grocery: 1, lunch: 1, taxi: 1, bus: 1, snack: 1, subs: 1, clothing: 1, wb: 1, fuel: 1, health: 1, leisure: 1, fine: 1, other: 1, family: 0, sadaqa: 0, zakat: 0 };
const book = {
  out(d, cat, k, acc) { if (acc) L.w[acc] -= k; const m = M(d); IN_LIMIT[cat] ? m.lim += k : m.sep += k; },
  in(d, k, acc) { if (acc) L.w[acc] += k; M(d).inc += k; if (acc !== 'broker') L.due10 += k; },
  move(d, k, a, b) { L.w[a] -= k; L.w[b] += k; if (b === 'broker') { L.sent += k; M(d).broker += k; } if (a === 'broker') { L.sent -= k; M(d).broker -= k; } },
  tripIn(d, k, acc) { L.w[acc] += k; L.trip.allow += k; }, tripOut(d, k, acc) { L.w[acc] -= k; L.trip.spent += k; M(d).trip += k; },
  tripEnd(d) { const left = L.trip.allow - L.trip.spent; if (left > 0) { M(d).inc += left; L.due10 += left; } else if (left < 0) M(d).lim += -left; L.trip = null; }
};

const HELP = `window.T=(()=>{
  const chk=(c,m)=>{if(!c)throw new Error(m)}, put=(x,v)=>{x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}))};
  const ev={preventDefault(){}}, grew=async(f,n=1)=>{const a=state.items.length;await f();chk(state.items.length===a+n,'записей прибавилось '+(state.items.length-a)+', ждали '+n)};
  const sub=async f=>{await f.onsubmit(ev)};
  return {
    day(ms){window.__jump(ms);refreshToday()},
    rec:(type,scope,cat,amount,acc,note,partner,label)=>grew(async()=>{state.pend={type,scope,cat,amount,date:iso(new Date()),note:'',word:'',label:label||''};await saveEntry(acc,{note:note||'',partner:partner||null})},partner?2:1),
    move:(from,to,v)=>grew(async()=>{setTab('money');state.xferOpen=true;render();put($('xFrom'),from);put($('xTo'),to);put($('xAmount'),v);await sub($('xForm'));if($('xForm')){await new Promise(f=>setTimeout(f,650));await sub($('xForm'))}setTab('ledger')}),
    lend:(name,v,acc,due)=>grew(async()=>{setTab('debts');$('debtAddOpen').onclick(ev);put($('dName'),name);put($('dAmount'),v);$('dAcc').value=acc;if(due)$('dDue').value=due;await sub($('debtForm'));return 1}),
    owe:(name,v,acc)=>grew(async()=>{setTab('debts');$('oweAddOpen').onclick(ev);put($('oName'),name);put($('oAmount'),v);$('oAcc').value=acc;await sub($('oweForm'))}),
    ret:(name,v,acc)=>grew(async()=>{setTab('debts');const d=state.debts.find(d=>d.name===name&&debtLeft(d)>0);chk(d,'нет долга '+name);
      if(d.mine){state.openOwe=d.id;(state.payAcc||={})[d.id]=acc;render();
        if(v===null){const q=()=>document.querySelector('[data-ofull="'+d.id+'"]'),n=state.items.length;await q().onclick(ev);if(state.items.length===n){await new Promise(f=>setTimeout(f,650));await q().onclick(ev)}}
        else{state.editing='o-'+d.id;render();const f=document.querySelector('form[data-opart="'+d.id+'"]');f.querySelector('input').value=v;await sub(f)}}
      else{const g=[...document.querySelectorAll('#debtList [data-dg]')].find(b=>b.textContent.includes(name));chk(g,'нет в списке '+name);const k=g.dataset.dg;state.retAcc['g:'+k]=state.retAcc[d.id]=acc;state.openDebt=k;render();
        if(v===null){const b=document.querySelector('[data-gfull]');chk(b,'нет кнопки «всё»');await b.onclick({currentTarget:b,target:b,preventDefault(){}})}
        else{state.editing='g-'+k;render();const f=document.querySelector('form[data-gpart]');chk(f,'нет формы части');f.querySelector('input').value=v;await sub(f)}}
      state.openOwe=null;state.openDebt=null;render()}),
    async setLimit(v){setTab('ledger');await saveSettings({budget:v,budgetHist:[...(state.settings.budgetHist||[]).filter(x=>x.upTo<prevMonth()),{upTo:prevMonth(),v:limitAt()}]});function prevMonth(){const n=new Date();const d=new Date(n.getFullYear(),n.getMonth()-1,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}},
    fix:(id,to)=>grew(async()=>{setTab('money');state.recon={id,from:walletValue(id),to};render();await $('rcAdd').onclick(ev);setTab('ledger')}),
    async edit(note,v){const i=state.items.find(i=>i.note===note);chk(i,'нет записи '+note);state.editItem=i.id;render();const f=document.querySelector('form[data-edit]');f.elements.amount.value=v;await sub(f);{const g=document.querySelector('form[data-edit]');if(g){await new Promise(f=>setTimeout(f,650));await sub(g)}}chk(Math.abs(state.items.find(x=>x.id===i.id).amount-parseNum(v))<0.001,'правка не сохранилась: '+(document.querySelector('form[data-edit]')?.innerText||'').slice(-200)+' | '+$('toast').textContent+JSON.stringify(i))},
    async del(note,back){const i=state.items.find(i=>i.note===note);chk(i,'нет записи '+note);const n=state.items.length,u=await delItem(i.id);chk(state.items.length===n-1,'не удалилась');if(back){await u[0]();chk(state.items.length===n,'не вернулась')}},
    async begin(){setTab('stats');state.statView='trip';render();await $('tBegin').onclick(ev);chk(tripOn(),'командировка не началась')},
    async end(){setTab('stats');state.statView='trip';render();const n=state.items.length;await $('tEnd').onclick({currentTarget:$('tEnd'),target:$('tEnd'),preventDefault(){}});await new Promise(f=>setTimeout(f,750));if(state.items.length===n&&$('tEnd'))await $('tEnd').onclick({currentTarget:$('tEnd'),target:$('tEnd'),preventDefault(){}});await new Promise(f=>setTimeout(f,100));chk(!tripOn(),'командировка не закончилась');setTab('ledger')},
    every:()=>grew(async()=>{setTab('ledger');chk($('evGo'),'нет карточки повтора');await $('evGo').onclick(ev);await new Promise(f=>setTimeout(f,50))}),
    look(k){const s=monthStats(k), w={};for(const id of ['sber','tbank','vtb','pocket','cash','broker','piggy'])w[id]=walletValue(id);
      const y=yearStats(+k.slice(0,4)), t=tripNow();return {w,inc:s.inc,lim:s.lim,sep:Object.values(s.sepBy).reduce((a,b)=>a+b,0),broker:s.broker,trip:s.trip,owed:brokerOwed(),n:state.items.length,limit:limitAt(k),
        left:t.left,debts:Object.fromEntries(state.debts.map(d=>[d.name,debtLeft(d)])),zak:zLedger(zset()).owed}}
  }})();`;

(async () => {
  const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'moi-rashody-year-'));
  const srv = http.createServer((q, s) => { if (q.url === '/') { s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); s.end(PAGE); } else { s.writeHead(404); s.end(); } }).listen(0, '127.0.0.1');
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
  let bad = 0, checks = 0; const T0 = Date.now();
  try {
    let ws; for (let i = 0; i < 100 && !ws; i++) { try { const port = fs.readFileSync(path.join(PROFILE, 'DevToolsActivePort'), 'utf8').split('\n')[0]; const p = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch { } if (!ws) await sleep(200); }
    if (!ws) throw new Error('Chrome не ответил'); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    let id = 0; const pend = new Map(), errs = [];
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const { ok, no } = pend.get(m.id); pend.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); }
      if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.description ?? a.value).join(' ')); };
    const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; pend.set(i, { ok, no }); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async expr => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  на: ' + expr.slice(0, 160)); return r.result.value; };
    await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Moscow' });
    await send('Emulation.setDeviceMetricsOverride', { width: 440, height: 956, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    let script = null; const url = `http://127.0.0.1:${srv.address().port}/`;
    const open = async ms => { if (script) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
      script = (await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const D=Date;let off=${ms}-D.now();window.__jump=t=>{off=t-D.now()};window.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}}})()` })).identifier;
      const t = Date.now(); await send('Page.navigate', { url }); for (let i = 0; i < 100 && !(await ev('return typeof state==="object"&&state.ready').catch(() => false)); i++) await sleep(50); const ms1 = Date.now() - t; await sleep(300); await ev(HELP + 'return 1'); return ms1; };
    await open(at(START, 8));
    const w0 = Object.fromEntries(Object.entries(START_W).map(([k, v]) => [k, { amount: v / 100, at: at(START, 8) }]));
    await ev(`localStorage.setItem('expenses-v1',${JSON.stringify(JSON.stringify({ items: [], debts: [], settings: { budget: 40000, limitSet: true, lastBackup: at(START), brokerPct: 10, wallets: w0, tripAllow: 28500, partnerName: 'Напарник',
      zakat: { metal: 'silver', price: 200, priceAt: at(START), start: START, paidFrom: START }, every: [{ id: 'eint1', type: 'out', cat: 'subs', label: '', note: 'Интернет', amount: 700, acc: 'sber', day: 31, next: '2025-12-31' }] } }))});return 1`);
    await open(at(START, 9));
    const eq = (what, got, want, tol = 0) => { checks++; if (got === null || got === undefined || Math.abs(Math.round(got * 100) - want) > tol) { bad++; console.log(`НЕ ТАК  ${what}: приложение ${got}, отдельный подсчёт ${rub(want)}`); } };
    const go = (f, ...a) => ev(`await T.${f}(${a.map(x => JSON.stringify(x)).join(',')});return 1`);
    let limit = 40000; const limits = {}; let noteN = 0;
    // события по датам: что случается один раз
    const once = {
      '2025-12-28': async d => { L.trip = { allow: 0, spent: 0 }; await go('begin'); await go('rec', 'in', 'trip', 't_allow', 28500, 'tbank'); book.tripIn(d, 2850000, 'tbank'); },
      '2025-12-29': async d => { await go('rec', 'out', 'trip', 't_flat', 6500, 'tbank', '', { name: 'Напарник', part: 3250.5 }); book.tripOut(d, 650000 - 325050, 'tbank'); L.w.tbank -= 325050; L.debts['Напарник'] = 325050; },
      '2026-01-06': async d => { await go('end'); book.tripEnd(d); },
      '2026-01-15': async d => { await go('ret', 'Напарник', null, 'tbank'); L.w.tbank += L.debts['Напарник']; L.debts['Напарник'] = 0; },
      '2026-02-03': async d => { await go('lend', 'Знакомый А', '15 000,50', 'cash', '2026-04-01'); L.w.cash -= 1500050; L.debts['Знакомый А'] = 1500050; },
      '2026-03-10': async d => { await go('ret', 'Знакомый А', '4 000,25', 'cash'); L.w.cash += 400025; L.debts['Знакомый А'] -= 400025; },
      '2026-04-05': async d => { await go('ret', 'Знакомый А', '1 000', 'sber'); L.w.sber += 100000; L.debts['Знакомый А'] -= 100000; },
      '2026-05-12': async d => { await go('ret', 'Знакомый А', null, 'cash'); L.w.cash += L.debts['Знакомый А']; L.debts['Знакомый А'] = 0; },
      '2026-02-20': async d => { await go('owe', 'Знакомый Б', '20 000', 'sber'); L.w.sber += 2000000; L.debts['Знакомый Б'] = 2000000; },
      '2026-03-20': async d => { await go('ret', 'Знакомый Б', '7 500,75', 'sber'); L.w.sber -= 750075; L.debts['Знакомый Б'] -= 750075; },
      '2026-06-20': async d => { await go('ret', 'Знакомый Б', null, 'sber'); L.w.sber -= L.debts['Знакомый Б']; L.debts['Знакомый Б'] = 0; },
      '2026-07-06': async d => { L.trip = { allow: 0, spent: 0 }; await go('begin'); await go('rec', 'in', 'trip', 't_allow', 28500, 'tbank'); book.tripIn(d, 2850000, 'tbank'); },
      '2026-07-08': async d => { await go('rec', 'out', 'trip', 't_flat', 26000, 'tbank'); book.tripOut(d, 2600000, 'tbank'); },
      '2026-07-14': async d => { await go('rec', 'out', 'trip', 't_grocery', 4321.45, 'sber'); book.tripOut(d, 432145, 'sber'); },
      '2026-07-20': async d => { await go('end'); book.tripEnd(d); },
      '2026-03-01': async () => { limit = 35000; await go('setLimit', 35000); }, '2026-09-01': async () => { limit = 45000; await go('setLimit', 45000); },
      '2026-08-10': async d => { const to = L.w.pocket - 12345; await go('fix', 'pocket', to / 100); book.out(d, 'other', 12345, 'pocket'); },
      '2026-10-10': async d => { const to = L.w.vtb + 50075; await go('fix', 'vtb', to / 100); book.in(d, 50075, 'vtb'); },
      '2026-05-20': async d => { await go('rec', 'in', '', 'dividends', 1234.56, 'broker'); book.in(d, 123456, 'broker'); }
    };
    let last = null; const total = {}; // всего денег на конец дня: для закята
    for (let t = at(START); dstr(t) <= END; t += DAY) {
      const d = dstr(t), dd = +d.slice(8), mlast = dstr(t + DAY).slice(8) === '01';
      if (dd === 1 && d !== START) await open(at(d, 8));
      await go('day', at(d, 10)); limits[d.slice(0, 7)] = limit;
      if (dd === 5) { const k = 9500000 + int(0, 99999); await go('rec', 'in', '', 'salary', k / 100, 'sber', 'аванс'); book.in(d, k, 'sber'); }
      if (dd === 20) { const k = 3000000 + int(0, 999) * 33; await go('rec', 'in', '', 'side', k / 100, 'tbank'); book.in(d, k, 'tbank'); }
      if (dd === 6) { await go('move', 'sber', 'broker', '9 500,01'); book.move(d, 950001, 'sber', 'broker'); await go('move', 'sber', 'pocket', '15000'); book.move(d, 1500000, 'sber', 'pocket'); await go('move', 'sber', 'tbank', '10000,1'); book.move(d, 1000010, 'sber', 'tbank'); }
      if (dd === 21) { await go('rec', 'out', '', 'invest', 1000.1, 'tbank'); book.move(d, 100010, 'tbank', 'piggy'); }
      if (dd === 25 && d.slice(5, 7) === '06') { await go('move', 'broker', 'sber', '3000'); book.move(d, 300000, 'broker', 'sber'); }
      if (dd === 8) { const k = 500000 + int(0, 9999); await go('rec', 'out', '', 'family', k / 100, 'sber'); book.out(d, 'family', k, 'sber'); }
      if (dd % 7 === 5) { await go('rec', 'out', '', 'sadaqa', 100, 'pocket'); book.out(d, 'sadaqa', 10000, 'pocket'); }
      for (let n = int(1, 4); n--;) { const cat = pick(['grocery', 'grocery', 'lunch', 'lunch', 'taxi', 'bus', 'snack', 'subs', 'wb', 'clothing', 'fuel', 'health', 'leisure', 'other']), acc = pick(['sber', 'tbank', 'pocket', 'sber', 'vtb']);
        const k = cat === 'bus' ? 3500 : cat === 'clothing' ? int(150000, 450000) : int(8000, 90000), note = `з${++noteN}`;
        await go('rec', 'out', '', cat, k / 100, acc, note, null, cat === 'other' ? 'Разное' : ''); book.out(d, cat, k, acc); last = { note, d, cat, k, acc }; }
      if (dd === 12) { const k = last.k + 1234; await go('edit', last.note, rub(k)); book.out(last.d, last.cat, k - last.k, last.acc); last.k = k; }
      if (dd === 17) await go('del', last.note, true);
      if (dd === 18) { await go('del', last.note, false); book.out(last.d, last.cat, -last.k, last.acc); }
      if (once[d]) await once[d](d);
      total[d] = Object.values(L.w).reduce((a, b) => a + Math.max(0, b), 0) + ['Напарник', 'Знакомый А'].reduce((a, p) => a + (L.debts[p] || 0), 0) - (mlast ? 70000 : 0);
      if (mlast) { await go('every'); book.out(d, 'subs', 70000, 'sber');
        const g = await ev(`return T.look('${d.slice(0, 7)}')`), m = M(d), was = bad;
        for (const w in L.w) eq(`${d} счёт ${w}`, g.w[w], L.w[w]);
        eq(`${d} доходы`, g.inc, m.inc); eq(`${d} в лимит`, g.lim, m.lim); eq(`${d} вне лимита`, g.sep, m.sep); eq(`${d} на брокер`, g.broker, m.broker); eq(`${d} траты командировки`, g.trip, m.trip);
        eq(`${d} осталось отложить на брокер`, g.owed, Math.round(L.due10 / 10) - L.sent, 1); eq(`${d} лимит месяца`, g.limit, limits[d.slice(0, 7)] * 100);
        if (L.trip) eq(`${d} осталось командировочных`, g.left, L.trip.allow - L.trip.spent); for (const p in L.debts) eq(`${d} долг: ${p}`, g.debts[p], L.debts[p]);
        console.log(`${bad === was ? 'верно ' : 'НЕ ТАК'}  ${d.slice(0, 7)}: доходы ${rub(m.inc)}, в лимит ${rub(m.lim)} из ${limits[d.slice(0, 7)]}, вне лимита ${rub(m.sep)}, записей ${g.n}`);
      }
    }
    // все прошлые месяцы ещё раз в самом конце: поздние записи их не задели
    let was = bad; for (const k in L.m) { const g = await ev(`return T.look('${k}')`), m = L.m[k]; eq(`${k} доходы, в конце`, g.inc, m.inc); eq(`${k} в лимит, в конце`, g.lim, m.lim); eq(`${k} лимит, в конце`, g.limit, limits[k] * 100); }
    console.log(`${bad === was ? 'верно ' : 'НЕ ТАК'}  в конце года все 13 месяцев те же`);
    const Y = Object.entries(L.m).filter(([k]) => k.startsWith('2026')).map(x => x[1]), y = await ev(`const y=yearStats(2026);return {inc:y.inc,out:y.out,keys:Object.keys(y)}`); was = bad;
    if (y.inc !== undefined) eq('год 2026: доходы', y.inc, Y.reduce((s, m) => s + m.inc, 0)); if (y.out !== undefined) eq('год 2026: расходы', y.out, Y.reduce((s, m) => s + m.lim + m.sep, 0));
    if (y.inc === undefined || y.out === undefined) { bad++; console.log('НЕ ТАК  год: ' + y.keys); } console.log(`${bad === was ? 'верно ' : 'НЕ ТАК'}  год 2026: доходы и расходы — сумма месяцев`);
    // закят: 2,5 % со всего, что было к началу дня срока (лунный год от 01.12.2025); нисаб 595 г × 200 ₽ = 119 000 ₽.
    // Счёт в минусе — это свой долг: по правилу приложения (шафиитский мазхаб) он денег не уменьшает
    const z = await ev(`const y=(state.settings.zakat.years||[])[0];return y?{due:y.due,amount:y.amount}:null`); checks++;
    if (z && z.due >= '2026-11-18' && z.due <= '2026-11-23' && Math.abs(Math.round(z.amount * 100) - total[dstr(at(z.due) - DAY)] / 40) <= 1) console.log(`верно   закят к ${z.due}: ${rub(Math.round(z.amount * 100))}`);
    else { bad++; console.log('НЕ ТАК  закят: ' + JSON.stringify(z) + (z ? ', ждали ' + rub(Math.round(total[dstr(at(z.due) - DAY)] / 40)) : '')); }
    // копия: выгрузить, загрузить в чистое приложение — всё то же
    const same = await ev(`const s=JSON.parse(localStorage.getItem('expenses-v1')), n=normBackup({app:'moi-rashody',version:1,items:s.items,debts:s.debts,settings:s.settings});const b=T.look('2026-12');localStorage.setItem('expenses-v1',JSON.stringify({...s,items:n.items,debts:n.debts,settings:n.settings}));return JSON.stringify(b)`);
    await open(at(END, 20)); const again = await ev(`return JSON.stringify(T.look('2026-12'))`); checks++; if (same !== again) { bad++; console.log('НЕ ТАК  после копии: ' + same + '\n' + again); } else console.log('верно   копия, загруженная в приложение, даёт те же суммы');
    if (OUTF) fs.writeFileSync(OUTF, await ev(`return localStorage.getItem('expenses-v1')`));
    // ---------- 10 000 старых записей ----------
    const many = []; for (let i = 0; i < 10000; i++) { const t = at('2019-01-01') + Math.floor(i / 5) * DAY; many.push({ id: 'b' + i.toString(36), type: i % 40 ? 'out' : 'in', cat: i % 40 ? pick(['grocery', 'lunch', 'taxi', 'wb']) : 'salary', amount: int(100, 99999) / 100, acc: 'sber', date: dstr(t), note: '', created: t + i % 5 }); }
    await ev(`const s=JSON.parse(localStorage.getItem('expenses-v1'));s.items=[...${JSON.stringify(many)},...s.items];s.settings.brokerOwed={amount:${(Math.round(L.due10 / 10) - L.sent) / 100},at:${at(START, 8)}};localStorage.setItem('expenses-v1',JSON.stringify(s));return 1`);
    // «Сверить» брокер с датой до года: старые доходы в долг не идут, а записи года посчитались бы второй раз — поэтому сверяются счета и месяцы
    const tOpen = await open(at(END, 21)), g = await ev(`return T.look('2026-12')`); was = bad;
    for (const w in L.w) eq(`10 000 записей, счёт ${w}`, g.w[w], L.w[w]); eq('10 000 записей, доходы', g.inc, L.m['2026-12'].inc); eq('10 000 записей, в лимит', g.lim, L.m['2026-12'].lim);
    const tm = await ev(`const t={}, m=async(k,f)=>{const a=performance.now();await f();document.body.offsetHeight;t[k]=Math.round(performance.now()-a)};
      for(const x of ['money','debts','stats','history','ledger'])await m(x,()=>setTab(x));await m('запись',()=>T.rec('out','','taxi',123.45,'sber','скорость'));setTab('history');await m('поиск',()=>{$('findOpen').onclick();$('findQ').value='скорость';$('findQ').dispatchEvent(new Event('input',{bubbles:true}))});return t`);
    const slow = Object.entries(tm).filter(x => x[1] > 1000); checks++; if (slow.length || tOpen > 4000) bad++;
    console.log(`${bad === was ? 'верно ' : 'НЕ ТАК'}  ${g.n} записей: суммы те же; открытие ${tOpen} мс, ${Object.entries(tm).map(x => x.join(' ')).join(', ')} мс`);
    if (errs.length) { bad++; console.log('Ошибки на странице:\n' + [...new Set(errs)].slice(0, 8).join('\n')); }
    console.log(bad ? `\nНе сошлось: ${bad} из ${checks}` : `\nГод сошёлся: ${checks} сверок, ${Math.round((Date.now() - T0) / 1000)} с`); if (bad) process.exitCode = 1;
    ws.close();
  } catch (e) { console.error('ОШИБКА: ' + e.message); process.exitCode = 1; }
  finally { try { chrome.kill(); } catch { } srv.close(); await sleep(400); try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch { } }
})();
