{
const $=i=>document.getElementById(i), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ls={get(k,d){try{return JSON.parse(localStorage.getItem('il:'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('il:'+k,JSON.stringify(v))}catch{}}};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const num=n=>Number.isFinite(+n)?+n:0, r2=n=>Math.round(n*100)/100;
// "5.000" y "5,000" son miles; "5,50" y "5.50" son decimales
const parse=s=>{s=String(s).replace(/[^\d.,]/g,'');if(!s)return NaN;if(/^\d{1,3}([.,]\d{3})+$/.test(s))return +s.replace(/[.,]/g,'');const k=Math.max(s.lastIndexOf('.'),s.lastIndexOf(','));return k<0?+s:+(s.slice(0,k).replace(/[.,]/g,'')+'.'+s.slice(k+1))};
const fmt=n=>num(n).toLocaleString(undefined,{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2,useGrouping:'always'});
const raw=n=>n%1?num(n).toFixed(2):String(num(n));
const money=n=>(n<0?'−':'')+(conf.cur||'$')+fmt(Math.abs(num(n)));
const pz=n=>n+(n===1?' pieza':' piezas');
const PAY={ef:{n:'Efectivo',by:'en efectivo'},tr:{n:'Transferencia',by:'por transferencia'}};
const dayKey=t=>{const d=new Date(t);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
const low=s=>s.trim().toLowerCase(), norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const uniq=a=>[...new Set(a)];

/* ---------- Datos: todo queda en IndexedDB, dentro del celular ---------- */
let idb,items=new Map(),sales=[],exps=[],fairsC=new Map(),conf={},sold={};
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('ventas-ilustraciones',1);
  r.onupgradeneeded=()=>{for(const s of['items','sales','photos'])r.result.createObjectStore(s,{keyPath:'id'});r.result.createObjectStore('meta')};
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'))});
// El celular puede cerrar la base cuando la app pasa a segundo plano: se reabre y se reintenta una vez.
// Repetir es seguro porque cada registro se escribe con su propio id. ms evita esperar para siempre.
const limit=(p,ms)=>ms?Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error('tardó demasiado')),ms))]):p;
async function using(fn,ms){
  try{idb??=await limit(open(),ms);return await limit(fn(),ms)}
  catch(e){if(e?.name==='QuotaExceededError')throw e;try{idb?.close()}catch{}idb=null;idb=await limit(open(),ms||8000);return limit(fn(),ms)}
}
// Resuelve solo cuando la transacción quedó escrita.
const write=(stores,fn,ms=5000)=>using(()=>new Promise((ok,no)=>{const t=idb.transaction(stores,'readwrite');t.oncomplete=()=>{try{bc?.postMessage(1)}catch{}ok()};t.onerror=t.onabort=()=>no(t.error||new Error('cancelada'));fn(n=>t.objectStore(n))}),ms);
const read=(store,m,...x)=>using(()=>new Promise((ok,no)=>{const r=idb.transaction(store).objectStore(store)[m](...x);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}),15000);
const bc=self.BroadcastChannel?new BroadcastChannel('ventas'):null;if(bc)bc.onmessage=()=>load().then(render);
async function load(){const[i,s,c,g,f]=await Promise.all([read('items','getAll'),read('sales','getAll'),read('meta','get','conf'),read('meta','getAll',IDBKeyRange.bound('g:','g:\uffff')),read('meta','getAll',IDBKeyRange.bound('f:','f:\uffff'))]);exps=g;fairsC=new Map(f.map(x=>[x.id,x]));items=new Map(i.map(x=>[x.id,x]));sales=s;conf=c||{}}
const why=e=>e?.name==='QuotaExceededError'?'El celular no tiene espacio. Libera un poco y vuelve a intentar.':'No se pudo guardar en el celular ('+(e?.message||e?.name||'error')+'). Cierra la app, ábrela y vuelve a intentar.';
const saveItem=async i=>{await write(['items'],s=>s('items').put(i));items.set(i.id,i);render()};
const saveSale=async s=>{await write(['sales'],t=>t('sales').put(s));const k=sales.findIndex(x=>x.id===s.id);if(k<0)sales.push(s);else sales[k]=s;render()};
// Cada gasto es un registro 'g:<id>' dentro de meta: así no cambia la versión de la base ni se tocan los datos previos.
const saveExp=async(g,c)=>{await write(['meta'],s=>{s('meta').put(g,'g:'+g.id);if(c)s('meta').put(c,'conf')});if(c)conf=c;const k=exps.findIndex(x=>x.id===g.id);if(k<0)exps.push(g);else exps[k]=g;render()};
const delExp=async id=>{await write(['meta'],s=>s('meta').delete('g:'+id));exps=exps.filter(x=>x.id!==id);render()};
const saveConf=async c=>{await write(['meta'],s=>s('meta').put(c,'conf'));conf=c;render()};

/* ---------- Fotos: se leen cuando hacen falta ---------- */
const urls=new Map();
const url=id=>{if(!urls.has(id))urls.set(id,read('photos','get',id).then(p=>p?URL.createObjectURL(new Blob([p.buf],{type:p.type})):null).catch(()=>{urls.delete(id);return null}));return urls.get(id)};
const img=i=>i?.photo?`<img data-ph="${esc(i.photo)}" alt="">`:'';
const fill=()=>document.querySelectorAll('img[data-ph]:not([src])').forEach(async e=>{const u=await url(e.dataset.ph);if(u)e.src=u});
async function shrink(f){
  const u=URL.createObjectURL(f),im=new Image();
  try{im.src=u;await im.decode();const k=Math.min(1,1000/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(im.naturalWidth*k));c.height=Math.max(1,Math.round(im.naturalHeight*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
    const b=await new Promise((r,j)=>c.toBlob(b=>b?r(b):j(new Error('foto')),'image/jpeg',.82));return{id:uid(),type:b.type,buf:await b.arrayBuffer()}}
  catch{throw{say:`No se pudo leer la foto ${f.name}. Prueba con JPG o PNG.`}}finally{URL.revokeObjectURL(u)}
}

/* ---------- Pantallas ---------- */
let tab='Sell',kind=ls.get('kind',''),openG=new Set(ls.get('open',[])),per='hoy',cart=ls.get('cart',{}),editing=null,files=[],busy=false,up=false;
const by=(a,b)=>a.localeCompare(b,undefined,{numeric:true});
const list=()=>[...items.values()].filter(i=>!i.gone).sort((a,b)=>by(a.kind,b.kind)||by(a.group,b.group)||by(a.name,b.name));
const kinds=()=>uniq(list().map(i=>i.kind)), groups=()=>uniq(list().map(i=>i.group)).sort(by);
const avail=i=>Math.max(0,num(i.stock)-(sold[i.id]||0));
const put=(id,h)=>{const e=$(id);if(e._h!==h){e._h=h;e.innerHTML=h}};
const key=(k,g)=>JSON.stringify([k,g]);
const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

function render(){
  sold={};for(const s of sales)if(!s.void)for(const l of s.lines)sold[l.id]=(sold[l.id]||0)+num(l.q);
  const L=list(),K=kinds(),inv=tab==='Inv',rep=['Log','Exp','Sum','Fer'].includes(tab);
  $('ttl').textContent={Sell:'Vender',Inv:'Inventario',Log:'Ventas',Exp:'Gastos',Sum:'Resumen',Fer:'Bitácora'}[tab];$('fairBtn').textContent=conf.fair||'Poner nombre a la feria';
  document.querySelectorAll('[data-tab]').forEach(b=>b.dataset.tab===(tab==='Fer'?'Sum':tab)?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  $('empty').hidden=!(up&&!L.length&&!rep);$('vCat').hidden=!(up&&L.length&&!rep);$('vLog').hidden=!(up&&rep);$('invH').hidden=!inv;
  $('hey').textContent=`¡Hola! Soy ${petN()}`;$('petB').setAttribute('aria-label',`Pedir ayuda a ${petN()}`);
  if(!up)return;
  if(!K.includes(kind))kind=K[0]||'';
  const f=norm($('find').value.trim());
  put('chips',K.map(k=>`<button data-k="${esc(k)}" aria-pressed="${!f&&k===kind}">${esc(k)}</button>`).join('')+(inv&&kind&&!f?`<button class="lnk" style="background:none" data-ren="${esc(key(kind,null))}">Renombrar ${esc(kind)}</button>`:''));
  const S=L.filter(i=>f?norm(i.name+' '+i.group+' '+i.kind).includes(f):i.kind===kind);
  const secs=uniq(S.map(i=>key(i.kind,i.group)));
  put('cat',secs.map(sk=>{const[k,g]=JSON.parse(sk),a=S.filter(i=>i.kind===k&&i.group===g),on=!!f||secs.length===1||openG.has(sk);
    return `<section class="acc"><div class="accH"><button class="fold" data-fold="${esc(sk)}" aria-expanded="${on}">${arrow}<b>${esc(f?k+', '+g:g)}</b><small>${pz(a.reduce((n,i)=>n+avail(i),0))}</small><span class="q" data-in="${esc(a.map(i=>i.id).join(' '))}" hidden></span></button>${inv&&!f?`<button class="lnk" data-ren="${esc(sk)}">Renombrar</button>`:''}</div>`+
    (on?`<div class="grid">${a.map(i=>{const v=avail(i);return `<button class="tile" ${inv?'data-edit':'data-add'}="${esc(i.id)}" ${inv?'':`aria-disabled="${!v}"`}><span class="pic">${img(i)}</span><span class="q" hidden></span><span class="n">${esc(i.name)}</span><span class="money">${esc(money(i.price))}</span> <span class="left ${v<3?'low':''}">${v?(v===1?'queda 1':'quedan '+v):'agotada'}</span></button>`}).join('')}</div>`:'')+'</section>'}).join('')||'<p>No hay nada con ese nombre.</p>');
  const n=L.reduce((n,i)=>n+avail(i),0);
  put('invSum',`<div class="big">${n}</div>piezas disponibles, valen ${esc(money(r2(L.reduce((n,i)=>n+avail(i)*i.price,0))))}`);
  tip();if(rep)log();paint();fill();
}
// Ferias abiertas: nombres anotados en ventas o gastos que aún no están en la bitácora.
const allFairs=()=>uniq([...sales,...exps].filter(s=>!s.fid).sort((a,b)=>b.t-a.t).map(s=>s.fair).filter(Boolean));
const fairN=x=>x.fid?fairsC.get(x.fid)?.name||x.fair:x.fair, closed=()=>[...fairsC.values()].sort((a,b)=>b.end-a.end);
const range=f=>{const d=t=>new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'});return d(f.start)===d(f.end)?d(f.end):d(f.start)+' al '+d(f.end)};
function log(){
  const all=[...sales].sort((a,b)=>b.t-a.t),fairs=allFairs(),allE=[...exps].sort((a,b)=>b.t-a.t);
  const nb=all.filter(s=>s.t>(conf.backup||0)).length+exps.filter(g=>g.c>(conf.backup||0)).length+closed().filter(f=>f.closed>(conf.backup||0)).length;$('bk').hidden=!nb;
  put('bk',`<span>${nb===1?'1 registro':nb+' registros'} sin respaldo</span><button class="sec" data-set>Hacer respaldo</button>`);
  $('perW').hidden=tab==='Fer';if(tab==='Fer')return diary();
  const today=dayKey(Date.now()),dayN=t=>new Date(t).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'});
  const dd=new Map([...all,...allE].sort((a,b)=>b.t-a.t).map(s=>[dayKey(s.t),dayN(s.t)]));dd.delete(today);
  const opts=[['hoy','Hoy'],['todo','Todas las fechas'],...fairs.map(f=>['f:'+f,f]),...closed().map(f=>['c:'+f.id,f.name+' (terminada '+dayN(f.end)+')']),...[...dd].map(([k,n])=>['d:'+k,n])];
  if(!opts.some(o=>o[0]===per))per='hoy';
  put('per',opts.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join(''));$('per').value=per;
  const inP=s=>per==='todo'||(per==='hoy'?dayKey(s.t)===today:per[0]==='d'?dayKey(s.t)===per.slice(2):per[0]==='c'?s.fid===per.slice(2):!s.fid&&s.fair===per.slice(2)),P=all.filter(inP),V=P.filter(s=>!s.void),E=allE.filter(inP),spent=r2(E.reduce((n,g)=>n+g.amount,0));
  if(tab==='Exp')return expenses(E,spent,dayN);
  const cur=per[0]==='c'&&fairsC.get(per.slice(2)),top=tab==='Sum'?fairHead(cur):'';
  if(!P.length&&!(tab==='Sum'&&E.length)){put('log',top+`<div class="nada">${pet('dormida')}<p>Todavía no hay ventas aquí. Cuando registres una, verás el dinero y las piezas vendidas.</p></div>`);return}
  const nv=n=>n+(n===1?' venta':' ventas');
  if(tab==='Log'){
    put('log',`<div style="margin-top:16px">${P.slice(0,200).map(s=>`<div class="sale ${s.void?'void':''}"><span class="d">${s.lines.map(l=>l.q+' × '+esc(l.n)).join(', ')}</span><span class="money d">${esc(money(s.total))}</span><span class="left">${esc(new Date(s.t).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}${s.void?' · anulada':''}</span><span class="acts">${s.void?'':`<button data-sp="${esc(s.id)}" aria-label="Forma de pago: ${PAY[s.pay]?.n||'sin indicar'}. Cambiar">${PAY[s.pay]?.n||'Indicar pago'}</button>`}<button data-void="${esc(s.id)}">${s.void?'Restaurar':'Anular'}</button></span></div>`).join('')}</div>${P.length>200?'<p class="hint">Se muestran las últimas 200. El resumen las incluye todas.</p>':''}`);return}
  const rd=V.every(s=>s.total%1===0)&&E.every(g=>g.amount%1===0)?Math.round:r2;
  const bp={ef:{m:0,q:0},tr:{m:0,q:0},no:{m:0,q:0}},bd={},bk={},bg={},bi={};let T=0,N=0;const sum=(o,k,m,q)=>{const a=o[k]??={m:0,q:0};a.m+=m;a.q+=q};
  for(const s of V){const tot=s.lines.reduce((n,l)=>n+l.p*l.q,0),pcs=s.lines.reduce((n,l)=>n+l.q,0);T+=s.total;N+=pcs;sum(bp,PAY[s.pay]?s.pay:'no',s.total,1);sum(bd,dayN(s.t),s.total,pcs);
    // un descuento se reparte en proporción al precio
    for(const l of s.lines){const m=tot?l.p*l.q*s.total/tot:l.q*s.total/pcs,i=items.get(l.id)||{kind:l.k,group:l.g};sum(bk,i.kind,m,l.q);sum(bg,i.kind+', '+i.group,m,l.q);sum(bi,l.id,m,l.q);bi[l.id].n=items.get(l.id)?.name||l.n}}
  const bars=(t,o,keep,lab=v=>pz(v.q))=>{const a=Object.entries(o);if(!keep)a.sort((a,b)=>b[1].m-a[1].m);const mx=Math.max(1e-9,...a.map(g=>g[1].m));return `<h2>${t}</h2><div class="bars">${a.map(([g,v])=>`<div style="display:block"><div><b>${esc(g)}</b><span>${lab(v)} · ${esc(money(rd(v.m)))}</span></div><i style="width:${v.m/mx*100}%"></i></div>`).join('')}</div>`};
  put('log',top+`<div class="stats"><div class="big">${esc(money(r2(T)))}</div>${pz(N)} en ${nv(V.length)}<div class="pays">${[['ef','Efectivo'],['tr','Transferencia'],['no','Sin indicar']].filter(([k])=>k!=='no'||bp.no.q).map(([k,n])=>`<div>${n}<span class="money">${esc(money(r2(bp[k].m)))}</span>${nv(bp[k].q)}</div>`).join('')}</div><div class="pays"><div>Gastos<span class="money">${esc(money(spent))}</span></div><div>${T<spent?'Pérdida':'Ganancia'}<span class="money gain">${esc(money(r2(Math.abs(T-spent))))}</span>ventas menos gastos</div></div></div>`+
  (bp.no.q?'<p class="hint" style="margin:-12px 0 24px">Las ventas sin indicar son anteriores a este cambio. Puedes completarlas en Ventas.</p>':'')+
  (per==='todo'&&(fairs.length||fairsC.size)?byFair(V,E):'')+(E.length?bars('Gastos por tipo',byCat(E),0,v=>v.q===1?'1 gasto':v.q+' gastos'):'')+
  (V.length?(Object.keys(bd).length>1?bars('Dinero por día',bd,1):'')+bars('Dinero por artículo',bk)+bars('Dinero por grupo',bg)+`<h2>Más vendidas</h2><div>${Object.entries(bi).sort((a,b)=>b[1].q-a[1].q||b[1].m-a[1].m).slice(0,10).map(([id,v])=>`<div class="row"><span class="th">${img(items.get(id))}</span><b>${esc(v.n)}</b><span class="r"><span class="cnt">${v.q}</span>${esc(money(rd(v.m)))}</span></div>`).join('')}</div>`:''));
}
/* ---------- Gastos ---------- */
const CATS=[['imp','Impresión'],['mesa','Pago de mesa'],['muni','Permiso municipal'],['trans','Transporte'],['otros','Otros']].map(([id,n])=>({id,n}));
// Un tipo borrado queda con gone, para que sus gastos anteriores conserven el nombre.
const cats=()=>conf.cats||CATS, live=()=>cats().filter(k=>!k.gone), catN=g=>cats().find(k=>k.id===g.cat)?.n||'Otros';
const byCat=E=>{const o={};for(const g of E){const a=o[catN(g)]??={m:0,q:0};a.m+=g.amount;a.q++}return o};
function byFair(V,E){const o={};for(const[a,k,f]of[[V,'v','total'],[E,'g','amount']])for(const x of a)(o[x.fid||'n:'+x.fair]??={n:fairN(x),v:0,g:0})[k]+=x[f];
  return `<h2>Ganancia por feria</h2><div style="margin-bottom:26px">${Object.values(o).map(x=>`<div class="sale"><b class="d">${esc(x.n||'Sin feria')}</b><span class="money">${esc(money(r2(x.v-x.g)))}</span><span class="left">ventas ${esc(money(r2(x.v)))}, gastos ${esc(money(r2(x.g)))}</span></div>`).join('')}</div>`}
function expenses(E,spent,dayN){
  put('log',`<div class="head" style="margin-top:16px"><div><div class="big">${esc(money(spent))}</div>${E.length===1?'1 gasto':E.length+' gastos'}</div><button class="pri" data-newexp>Agregar gasto</button></div>`+
  (E.length?E.slice(0,200).map(g=>`<button class="row exp" data-exp="${esc(g.id)}"><span><b>${esc(catN(g))}</b><span class="left">${esc([g.note,dayN(g.t),fairN(g)].filter(Boolean).join(' · '))}</span></span><span class="r"><span class="money">${esc(money(g.amount))}</span><span class="left">editar</span></span></button>`).join('')+(E.length>200?'<p class="hint">Se muestran los últimos 200. El total los incluye todos.</p>':''):`<div class="nada">${pet('guia')}<p>No hay gastos aquí. Anota la impresión, la mesa o el permiso municipal para saber cuánto ganaste.</p></div>`)+
  '<button class="sec full" data-cats style="margin-top:20px">Editar tipos de gasto</button>');
}
/* ---------- Bitácora de ferias ---------- */
const openRecs=()=>[...sales,...exps].some(x=>!x.fid);
const fairHead=f=>f?`<div class="box" style="border:0"><h2 style="margin:0">${esc(f.name)}</h2><p>${esc(range(f))}</p>${f.note?`<p style="white-space:pre-line">${esc(f.note)}</p>`:''}<div class="btns"><button class="sec" data-fed="${esc(f.id)}">Editar</button><button class="sec" data-go="Log">Ver ventas</button><button class="sec" data-go="Exp">Ver gastos</button><button class="sec" data-diary>Bitácora</button></div></div>`
  :`<div class="btns" style="margin-top:12px">${openRecs()?'<button class="sec" data-end>Terminar feria</button>':''}<button class="sec" data-diary>Bitácora de ferias${fairsC.size?` (${fairsC.size})`:''}</button></div>`;
function totals(id){const V=sales.filter(s=>s.fid===id&&!s.void),E=exps.filter(g=>g.fid===id),sum=(a,k)=>r2(a.reduce((n,x)=>n+x[k],0)),v=sum(V,'total'),g=sum(E,'amount');
  return{n:V.length,v,g,ef:sum(V.filter(s=>s.pay==='ef'),'total'),tr:sum(V.filter(s=>s.pay==='tr'),'total'),no:sum(V.filter(s=>!PAY[s.pay]),'total'),q:V.reduce((n,s)=>n+s.lines.reduce((m,l)=>m+l.q,0),0)}}
function diary(){
  const C=closed();
  put('log',`${openRecs()?'<button class="pri full" data-end style="margin:8px 0 16px">Terminar feria actual</button>':''}`+(C.length?C.map(f=>{const t=totals(f.id);return `<button class="fcard" data-fair="${esc(f.id)}"><b>${esc(f.name)}</b><span class="left">${esc(range(f))}</span><span class="big">${esc(money(r2(t.v-t.g)))}</span><span>${t.v<t.g?'de pérdida':'de ganancia'}</span><span class="fnum"><span>Ventas <b>${esc(money(t.v))}</b></span><span>Gastos <b>${esc(money(t.g))}</b></span><span>Efectivo <b>${esc(money(t.ef))}</b></span><span>Transferencia <b>${esc(money(t.tr))}</b></span>${t.no?`<span>Sin indicar <b>${esc(money(t.no))}</b></span>`:''}<span>${t.q===1?'Pieza':'Piezas'} <b>${t.q}</b></span></span></button>`}).join('')
    :`<div class="nada">${pet('guia')}<p>Aquí quedan guardadas las ferias que termines, con sus ventas, gastos y ganancia.</p></div>`));
}
// Al terminar se eligen los grupos sin archivar: la feria actual viene marcada, y también lo que no tiene feria si no hay nombre.
let edF=null;
function openEnd(id){
  const f=fairsC.get(id);edF=f?id:null;fail('eEnd');$('he').textContent=f?'Editar feria':'Terminar feria';$('eName').value=f?f.name:conf.fair||'';$('eNote').value=f?.note||'';$('eBack').hidden=!f;$('eGo').textContent=f?'Guardar':'Guardar en la bitácora';
  const o={};if(!f)for(const x of[...sales,...exps])if(!x.fid){const g=o[x.fair]??={v:0,g:0};if(x.lines){if(!x.void)g.v+=x.total}else g.g+=x.amount}
  const K=Object.keys(o),def=K.includes(conf.fair||'')?conf.fair||'':K.length===1?K[0]:null;
  if(!f&&!$('eName').value&&def)$('eName').value=def;
  $('eInc').innerHTML=f?'':'<p style="font-weight:600;margin:0">Qué incluye</p>'+K.map((k,i)=>`<label class="chk" for="inc${i}"><input type="checkbox" id="inc${i}" data-inc="${esc(k)}" ${k===def?'checked':''}><span>${esc(k||'Lo anotado sin feria')}<br><small>ventas ${esc(money(r2(o[k].v)))}, gastos ${esc(money(r2(o[k].g)))}</small></span></label>`).join('')+'<p class="hint" style="margin:0">El inventario que te queda sigue disponible para la próxima feria.</p>';
  $('dEnd').showModal();$('dEnd').scrollTop=0;
}
$('fEnd').onsubmit=async e=>{
  e.preventDefault();if(busy)return;const name=$('eName').value.trim(),note=$('eNote').value.trim();if(!name)return fail('eEnd','Escribe el nombre de la feria.');
  busy=true;try{
    if(edF){const f={...fairsC.get(edF),name,note};await write(['meta'],s=>s('meta').put(f,'f:'+f.id));fairsC.set(f.id,f);$('dEnd').close();render()}
    else{const inc=new Set([...document.querySelectorAll('[data-inc]:checked')].map(x=>x.dataset.inc)),pick=x=>!x.fid&&inc.has(x.fair),S=sales.filter(pick),E=exps.filter(pick);
      if(!S.length&&!E.length){busy=false;return fail('eEnd','Marca qué ventas y gastos incluye.')}
      const now=Date.now(),v=S.filter(s=>!s.void),T=(v.length?v:[...S,...E]).map(x=>x.t),f={id:uid(),name,note,start:Math.min(...T),end:Math.max(...T),closed:now,prev:conf.fair||''};
      const was=[...S,...E],cf=inc.has(conf.fair||'')||conf.fair===name?{...conf,fair:''}:conf;
      await write(['sales','meta'],s=>{S.forEach(x=>s('sales').put({...x,fid:f.id,fair:name}));E.forEach(x=>s('meta').put({...x,fid:f.id,fair:name},'g:'+x.id));s('meta').put(f,'f:'+f.id);s('meta').put(cf,'conf')});
      await load();$('dEnd').close();tab='Fer';render();scrollTo(0,0);
      toast('Feria guardada en la bitácora','Deshacer',()=>tryT(write(['sales','meta'],s=>{was.forEach(x=>x.lines?s('sales').put(x):s('meta').put(x,'g:'+x.id));s('meta').delete('f:'+f.id);s('meta').put({...conf,fair:f.prev},'conf')}).then(load).then(render)),'feliz')}
  }catch(x){fail('eEnd',why(x))}busy=false;
};
$('eBack').onclick=async()=>{const f=fairsC.get(edF);if(conf.fair&&conf.fair!==f.name)return fail('eEnd',`Primero termina la feria actual, ${conf.fair}.`);
  try{await write(['sales','meta'],s=>{const u=({fid,...x})=>({...x,fair:f.name});sales.filter(x=>x.fid===f.id).forEach(x=>s('sales').put(u(x)));exps.filter(x=>x.fid===f.id).forEach(x=>s('meta').put(u(x),'g:'+x.id));s('meta').delete('f:'+f.id);s('meta').put({...conf,fair:f.name},'conf')});
    await load();$('dEnd').close();per='f:'+f.name;tab='Sum';render();toast(f.name+' vuelve a ser la feria actual')}catch(x){fail('eEnd',why(x))}};
let expId=null,expF=['',''];
const dv=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
function openExp(id){const g=exps.find(x=>x.id===id);expId=g?id:null;fail('eExp');$('hx').textContent=g?'Editar gasto':'Agregar gasto';$('xDel').hidden=!g;
  $('xCat').value=g?catN(g):'';$('xAmt').value=g?raw(g.amount):'';$('xNote').value=g?.note||'';$('xDate').value=dv(g?.t??Date.now());const cf=!g&&per[0]==='c'&&fairsC.get(per.slice(2));expF=g?[g.fid||'',fairN(g)]:cf?[cf.id,cf.name]:['',conf.fair||''];$('xFair').value=expF[1];sugX();$('dExp').showModal();$('dExp').scrollTop=0}
function sugX(){put('xChips',live().map(k=>`<button type="button" data-pick="${esc(k.n)}" data-to="xCat" aria-pressed="${low(k.n)===low($('xCat').value)}">${esc(k.n)}</button>`).join(''));
  const F=uniq([conf.fair,...allFairs()].filter(Boolean));put('fChips',F.slice(0,8).map(f=>`<button type="button" data-pick="${esc(f)}" data-to="xFair" aria-pressed="${f===$('xFair').value.trim()}">${esc(f)}</button>`).join(''));$('fChips').hidden=!F.length}
$('xCat').oninput=$('xFair').oninput=sugX;
$('fExp').onsubmit=async e=>{
  e.preventDefault();if(busy)return;const o=exps.find(x=>x.id===expId),n=$('xCat').value.trim(),amount=parse($('xAmt').value),d=$('xDate').value;
  if(!n)return fail('eExp','Elige o escribe el tipo de gasto.');if(!(amount>0))return fail('eExp','Escribe cuánto gastaste.');if(!/^\d{4}-\d\d-\d\d$/.test(d))return fail('eExp','Elige la fecha.');
  let k=o&&low(catN(o))===low(n)?cats().find(x=>x.id===o.cat):cats().find(x=>!x.gone&&low(x.n)===low(n)),c;
  if(!k){k={id:uid(),n};c={...conf,cats:[...cats(),k]}}
  const[y,m,dd]=d.split('-').map(Number),now=Date.now(),t=o&&dv(o.t)===d?o.t:dv(now)===d?now:new Date(y,m-1,dd,12).getTime();
  const g={id:o?.id||uid(),t,c:now,cat:k.id,amount:r2(amount),note:$('xNote').value.trim(),fair:$('xFair').value.trim()};if(expF[0]&&g.fair===expF[1])g.fid=expF[0];
  busy=true;try{await saveExp(g,c);$('dExp').close();
    // que el gasto recién guardado quede a la vista
    if(per==='hoy'?dv(t)!==dv(now):per[0]==='d'?dayKey(t)!==per.slice(2):per[0]==='c'?g.fid!==per.slice(2):per[0]==='f'&&(g.fid||g.fair!==per.slice(2))){per='todo';render()}
    seen('Exp');tip();toast(o?'Gasto corregido':'Gasto anotado: '+money(g.amount))}catch(x){fail('eExp',why(x))}busy=false;
};
$('xDel').onclick=()=>{const g=exps.find(x=>x.id===expId);delExp(g.id).then(()=>{$('dExp').close();toast('Gasto borrado','Deshacer',()=>tryT(saveExp(g)))},x=>fail('eExp',why(x)))};
let draft=[];
const rowsC=()=>{$('cRows').innerHTML=draft.map((k,i)=>k.gone?'':`<div class="catR"><input id="c${i}" data-c="${i}" value="${esc(k.n)}" maxlength="40" aria-label="Nombre del tipo de gasto" autocomplete="off"><button type="button" class="lnk" data-delc="${i}">Borrar</button></div>`).join('')};
function openCats(){draft=cats().map(k=>({...k}));fail('eCats');rowsC();$('dCats').showModal();$('dCats').scrollTop=0}
$('cRows').oninput=e=>{draft[e.target.dataset.c].n=e.target.value};
$('cAdd').onclick=()=>{draft.push({id:uid(),n:'',nuevo:1});rowsC();$('c'+(draft.length-1)).focus()};
$('fCats').onsubmit=e=>{e.preventDefault();const L=draft.filter(k=>!k.gone&&!(k.nuevo&&!k.n.trim()));
  if(L.some(k=>!k.n.trim()))return fail('eCats','Hay un tipo sin nombre. Escríbelo o bórralo.');if(new Set(L.map(k=>low(k.n))).size<L.length)return fail('eCats','Hay dos tipos con el mismo nombre.');
  saveConf({...conf,cats:draft.filter(k=>k.gone||k.n.trim()).map(({id,n,gone})=>gone?{id,n:n.trim()||'Otros',gone}:{id,n:n.trim()})}).then(()=>{$('dCats').close();toast('Tipos de gasto guardados')},x=>fail('eCats',why(x)))};
const cartL=()=>Object.entries(cart).map(([id,q])=>({i:items.get(id),q}));
function paint(){
  for(const id in cart){const i=items.get(id);cart[id]=i&&!i.gone?Math.min(cart[id],avail(i)):0;if(!cart[id])delete cart[id]}
  ls.set('cart',cart);const sell=tab==='Sell',badge=(b,q)=>{b.hidden=!q||!sell;b.textContent=q};
  document.querySelectorAll('.tile').forEach(t=>{const q=cart[t.dataset.add]||0;t.classList.toggle('on',!!q);badge(t.querySelector('.q'),q)});
  document.querySelectorAll('.fold .q').forEach(b=>badge(b,b.dataset.in.split(' ').reduce((n,id)=>n+(cart[id]||0),0)));
  const L=cartL(),n=L.reduce((a,l)=>a+l.q,0),s=r2(L.reduce((a,l)=>a+l.q*l.i.price,0));
  $('bar').hidden=!n||!sell;$('barN').textContent='Cobrar '+pz(n);$('barT').textContent=money(s);
  put('lines',L.map(({i,q})=>`<div class="row"><span class="th">${img(i)}</span><span><b>${esc(i.name)}</b>${esc(i.kind)}<br>${esc(money(r2(i.price*q)))}</span><span class="step"><button type="button" data-q="-1" data-i="${esc(i.id)}" aria-label="Quitar una">−</button><b>${q}</b><button type="button" data-q="1" data-i="${esc(i.id)}" aria-label="Sumar una">+</button></span></div>`).join(''));
  if($('total')._s!==s){$('total')._s=s;$('total').value=raw(s)}
  $('sum').textContent='Suma de precios: '+money(s)+'. Cámbialo si haces descuento.';
  if(!n&&$('dCart').open)$('dCart').close();fill();
}
function bump(id,d){const i=items.get(id);if(!i)return;const q=(cart[id]||0)+d;if(q>avail(i))return toast(avail(i)?`Solo ${avail(i)===1?'queda 1':'quedan '+avail(i)} de ${i.name}`:`${i.name} está agotada`);cart[id]=Math.max(0,q);paint()}
let tt;function toast(m,lab,fn,pose){clearTimeout(tt);const t=$('toast'),b=t.lastElementChild;t.querySelector('span').textContent=m;$('toastP').hidden=!pose;$('toastP').innerHTML=pose?pet(pose,1):'';b.hidden=!lab;b.textContent=lab||'';b.onclick=()=>{t.hidden=true;fn?.()};
  const o=[...document.querySelectorAll('dialog[open]')].pop();(o||document.body).append(t);t.hidden=false;tt=setTimeout(()=>t.hidden=true,lab?7000:3500)}
const fail=(id,m)=>{$(id).textContent=m||'';$(id).hidden=!m};
const tryT=p=>p.catch(e=>toast(why(e)));

/* ---------- Agregar y editar ---------- */
function openItem(id){
  const i=items.get(id);editing=i?id:null;files=[];$('file').value='';$('file').multiple=!i;fail('eItem');
  $('hi').textContent=i?'Editar':'Agregar';$('gone').hidden=!i;
  $('iName').value=i?.name||'';$('iKind').value=i?.kind??(kind||ls.get('lastK',''));$('iGroup').value=i?.group??ls.get('lastG','');$('iPrice').value=i?raw(i.price):ls.get('lastP','');$('iStock').value=i?avail(i):1;$('iStock')._was=i?avail(i):0;
  pics();sug();$('dItem').showModal();$('dItem').scrollTop=0;
}
function sug(){for(const[c,inp,a]of[['kChips','iKind',uniq([...kinds(),...['Pósters','Postales','Anillos'].filter(d=>!kinds().some(k=>norm(k)===norm(d)))])],['gChips','iGroup',groups()]])
  put(c,a.map(g=>`<button type="button" data-pick="${esc(g)}" data-to="${inp}" aria-pressed="${low(g)===low($(inp).value)}">${esc(g)}</button>`).join(''))}
let prev=[];
function pics(){
  prev.forEach(u=>URL.revokeObjectURL(u));prev=files.map(f=>URL.createObjectURL(f));const i=items.get(editing),many=files.length>1;
  $('prev').className=many?'many':'';$('prev').innerHTML=prev.length?prev.map(u=>`<img src="${u}" alt="">`).join(''):img(i);fill();
  $('dropT').textContent=many?`${files.length} fotos. Todas llevarán este artículo, grupo, precio y cantidad.`:files.length||i?.photo?'Tocar para cambiar la foto':'Tocar para elegir o tomar la foto. Puedes elegir varias.';
  $('lName').hidden=many;
}
$('file').onchange=e=>{if(e.target.files.length){files=[...e.target.files];pics()}};
$('iGroup').oninput=$('iKind').oninput=sug;
$('fItem').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const i=items.get(editing),many=files.length>1,price=parse($('iPrice').value),st=$('iStock').value.trim(),name=$('iName').value.trim();
  const same=(v,a)=>a.find(x=>low(x)===low(v))||v.trim(),k=same($('iKind').value,kinds()),group=same($('iGroup').value,groups());
  if(!files.length&&!i?.photo)return fail('eItem','Falta la foto.');
  if(!k)return fail('eItem','Escribe qué artículo es, por ejemplo Pósters.');
  if(!group)return fail('eItem','Escribe un grupo, por ejemplo Animales.');
  if(!Number.isFinite(price))return fail('eItem','Escribe el precio.');
  if(!/^\d+$/.test(st))return fail('eItem','Escribe cuántas hay disponibles.');
  busy=true;fail('eItem');$('save').disabled=true;$('save').textContent='Guardando…';let done=0;
  try{
    // stock = todo lo que ha entrado; lo disponible es stock menos lo vendido
    if(i){const n={...i,name:name||i.name,kind:k,group,price:r2(price),stock:num(i.stock)+(+st-$('iStock')._was)},ph=files[0]&&await shrink(files[0]);if(ph)n.photo=ph.id;
      await write(['items','photos'],s=>{if(ph){s('photos').put(ph);if(i.photo)s('photos').delete(i.photo)}s('items').put(n)});items.set(n.id,n)}
    else{const names=new Set(list().filter(x=>x.kind===k).map(x=>x.name));let c=0;
      while(files.length){if(many)$('save').textContent=`Guardando, faltan ${files.length}…`;const ph=await shrink(files[0]);let nm=!many&&name;if(!nm)do nm=group+' '+(++c);while(names.has(nm));names.add(nm);
        const n={id:uid(),name:nm,kind:k,group,price:r2(price),stock:+st,photo:ph.id,t:Date.now()};await write(['items','photos'],s=>{s('photos').put(ph);s('items').put(n)});items.set(n.id,n);files.shift();done++}
      ls.set('lastK',k);ls.set('lastG',group);ls.set('lastP',raw(r2(price)))}
    kind=k;ls.set('kind',k);openG.add(key(k,group));ls.set('open',[...openG]);$('dItem').close();toast(i?'Cambios guardados':done===1?'Agregada al inventario':done+' agregadas al inventario');navigator.storage?.persist?.().catch(()=>{});
  }catch(x){pics();fail('eItem',(done?`Se guardaron ${done}. `:'')+(x?.say||why(x)))}
  busy=false;$('save').disabled=false;$('save').textContent='Guardar';render();
};
$('gone').onclick=()=>{const i=items.get(editing);saveItem({...i,gone:true}).then(()=>{$('dItem').close();toast('Quitada del catálogo','Deshacer',()=>tryT(saveItem({...items.get(i.id),gone:false})))},x=>fail('eItem',why(x)))};
let ren;
function openRen(s){ren=JSON.parse(s);fail('eRen');$('rName').value=ren[1]??ren[0];$('dRen').showModal()}
$('fRen').onsubmit=async e=>{e.preventDefault();const v=$('rName').value.trim(),[k,g]=ren,f=g===null?'kind':'group';if(!v)return fail('eRen','Escribe un nombre.');
  const to=(g===null?kinds():uniq(list().filter(i=>i.kind===k).map(i=>i.group))).find(x=>low(x)===low(v)&&x!==(g??k))||v;
  const ch=[...items.values()].filter(i=>i.kind===k&&(g===null||i.group===g)).map(i=>({...i,[f]:to}));
  try{await write(['items'],s=>ch.forEach(i=>s('items').put(i)));ch.forEach(i=>items.set(i.id,i));
    for(const o of[...openG]){const[a,b]=JSON.parse(o);if(a===k&&(g===null||b===g))openG.add(g===null?key(to,b):key(k,to))}ls.set('open',[...openG]);
    if(g===null){kind=to;ls.set('kind',to)}$('dRen').close();render()}catch(x){fail('eRen',why(x))}};

/* ---------- Vender ---------- */
$('cob').onclick=()=>{fail('eCart');$('total')._s=null;paint();$('dCart').showModal()};
$('clear').onclick=()=>{cart={};paint()};
let selling=false;
$('fCart').onsubmit=e=>e.preventDefault();
async function sell(pay){
  if(selling)return;const L=cartL(),total=parse($('total').value);if(!L.length)return;
  if(!Number.isFinite(total)){fail('eCart','Escribe el total cobrado.');$('total').focus();return}
  const s={id:uid(),t:Date.now(),total:r2(total),pay,fair:conf.fair||'',void:false,lines:L.map(({i,q})=>({id:i.id,n:i.name,k:i.kind,g:i.group,p:i.price,q}))};
  selling=true;fail('eCart');$('payT').textContent='Guardando…';
  try{await saveSale(s);cart={};paint();if($('dCart').open)$('dCart').close();seen('Sell');render();toast(`${money(s.total)} ${PAY[pay].by}`,'Deshacer',()=>tryT(saveSale({...s,void:true})),'feliz')}
  catch(x){fail('eCart',why(x))}
  finally{selling=false;$('payT').textContent=payT}
}
const payT=$('payT').textContent;

/* ---------- Mascota: ayudas, guía y consejos ---------- */
const petN=()=>conf.pet||'Pudi';
document.querySelectorAll('[data-pet]').forEach(e=>e.innerHTML=pet(e.dataset.pet,'head'in e.dataset));
// Una ayuda por pantalla, dentro de la página. Se va con "Entendido" y no vuelve.
const TIPS={Sell:'Toca una foto por cada pieza que te compren. Abajo aparece el botón para cobrar.',Inv:'Toca una pieza para cambiar su precio o corregir cuántas quedan.',
  Exp:'Anota lo que gastas para la feria. En Resumen lo resto de tus ventas y ves cuánto ganaste.',
  Log:'Si te equivocas, anula la venta y las piezas vuelven al inventario. Si tocas la forma de pago, la cambias.',Sum:'Aquí ves cuánto entró en efectivo y cuánto por transferencia. Al terminar una feria, guárdala en la bitácora.'};
const seen=k=>{const a=ls.get('tips',[]);if(!a.includes(k))ls.set('tips',[...a,k])};
function tip(){$('tip').hidden=!TIPS[tab]||conf.tips===false||!list().length||ls.get('tips',[]).includes(tab);$('tipT').textContent=TIPS[tab]}
$('tipOk').onclick=()=>{seen(tab);tip()};
const GUIDE=[
  ['Agregar piezas',['En Inventario, toca Agregar.','Elige una foto o varias a la vez.','Escribe el artículo, el grupo, el precio y cuántas tienes.','Toca Guardar.']],
  ['Vender',['En Vender, elige el artículo y abre el grupo, o usa el buscador.','Toca una foto por cada pieza.','Toca Cobrar. Si haces descuento, cambia el total.','Toca Efectivo o Transferencia y la venta queda registrada.']],
  ['Corregir una venta',['Abre Ventas y busca la venta.','Toca Anular para devolver las piezas al inventario.','Toca la forma de pago para cambiarla.']],
  ['Anotar un gasto',['En Gastos, toca Agregar gasto.','Elige el tipo, o escribe uno nuevo, y pon el monto.','Revisa la fecha y la feria, y toca Guardar.','Para corregirlo o borrarlo, tócalo en la lista.','En Resumen ves la ganancia: ventas menos gastos.']],
  ['Terminar una feria',['En Resumen, toca Terminar feria.','Revisa el nombre y lo que incluye, y agrega notas si quieres.','Queda en la Bitácora con sus ventas, gastos y ganancia.','Tócala en la Bitácora para ver el detalle, editarla o reabrirla.']],
  ['Ordenar artículos y grupos',['En Inventario, toca Renombrar junto a un grupo.','Para el artículo, desliza la fila de artículos hasta Renombrar.','Si escribes un nombre que ya existe, se juntan.']],
  ['Cuadrar la caja',['Abre Resumen y elige el día o la feria.','Compara Efectivo con el dinero de tu caja, sin contar el cambio que llevaste.','Ten en cuenta los gastos que pagaste con dinero de la caja.','Compara Transferencia con tu cuenta.']],
  ['Prepararme para una feria',['Actualiza en Inventario cuántas piezas llevas.','Pon el nombre de la feria en Ajustes.','Guarda una copia de tus datos.','Carga el celular y lleva cambio.']],
  ['Guardar una copia',['Abre Ajustes con el botón de arriba a la derecha.','Toca Preparar copia.','Envíala a Drive u otra app para que no quede solo en este celular.']],
  ['Cambiar de celular',['En el celular anterior, prepara una copia y envíala a Drive.','En el nuevo, instala la app y toca Ya tengo una copia.','Toca Abrir una copia, elige el archivo y confirma.','Revisa tus datos y usa solo un celular a la vez: no se sincronizan.']]];
let gOpen=-1;
function advice(){
  const L=list(),ok=sales.filter(s=>!s.void),out=[],few=L.filter(i=>avail(i)===1||avail(i)===2),none=L.filter(i=>!avail(i)),names=a=>a.slice(0,3).map(i=>i.name).join(', ')+(a.length>3?` y ${a.length-3} más`:'');
  if(!L.length)return['hola',['Empecemos por cargar tus piezas. Abajo te explico cómo.']];
  const nb=sales.filter(s=>s.t>(conf.backup||0)).length;
  if(nb>=5)out.push(`Tienes ${nb} ventas sin copia. Guarda una cuando termines la feria.`);
  if(none.length)out.push('Se agotaron: '+names(none)+'.');
  if(few.length)out.push('Te quedan pocas: '+names(few)+'.');
  const last=conf.fair&&Math.max(0,...ok.filter(s=>!s.fid&&s.fair===conf.fair).map(s=>s.t));
  if(last&&dayKey(last)!==dayKey(Date.now()))out.unshift(`¿Ya terminó ${conf.fair}? Guárdala en la bitácora desde Resumen.`);
  const pose=out.length?'atenta':'guia',q={};for(const s of ok)for(const l of s.lines)q[l.id]=(q[l.id]||0)+l.q;
  const best=Object.entries(q).filter(([id])=>items.get(id)&&!items.get(id).gone).sort((a,b)=>b[1]-a[1])[0];
  if(best)out.push(`Lo que más se vende es ${items.get(best[0]).name}, con ${pz(best[1])}. ${avail(items.get(best[0]))?'Que quede bien a la vista.':'Conviene traer más a la próxima feria.'}`);
  if(!conf.fair)out.push('Ponle nombre a la feria en Ajustes y podrás comparar cuánto vendiste en cada una.');
  if(!out.length)out.push('Todo está en orden. ¡Que tengas buena venta!');
  return[pose,out.slice(0,3)];
}
function guide(){const[p,t]=advice();$('hg').textContent=petN()+' te ayuda';$('gPet').innerHTML=pet(p);$('gSay').innerHTML=t.map(x=>`<p>${esc(x)}</p>`).join('');
  $('gList').innerHTML=GUIDE.map(([n,a],i)=>`<div class="acc"><button type="button" class="fold" data-topic="${i}" aria-expanded="${i===gOpen}">${arrow}<b>${n}</b></button>${i===gOpen?`<ol>${a.map(x=>`<li>${x}</li>`).join('')}</ol>`:''}</div>`).join('')}

/* ---------- Ajustes y respaldo ---------- */
let copy,incoming;
function openSet(){fail('eSet');fail('eBk');copy=incoming=null;$('imp').value='';$('impOk').hidden=true;$('mk').hidden=false;$('mkGo').hidden=true;$('sAcct').value=conf.acct||'';$('sFair').value=conf.fair||'';$('sCur').value=conf.cur||'$';$('sPet').value=petN();$('sTips').checked=conf.tips!==false;
  $('off').textContent=(conf.backup?'Última copia: '+new Date(conf.backup).toLocaleString(undefined,{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+'. ':'Aún no has guardado ninguna copia. ')+(offline?'La app está lista para abrir sin internet.':'La app todavía no está lista para abrir sin internet.')+' Versión 4.';$('dSet').showModal();$('dSet').scrollTop=0}
$('fSet').onsubmit=e=>{e.preventDefault();saveConf({...conf,acct:$('sAcct').value.trim(),fair:$('sFair').value.trim(),cur:$('sCur').value.trim()||'$',pet:$('sPet').value.trim(),tips:$('sTips').checked}).then(()=>$('dSet').close(),x=>fail('eSet',why(x)))};
const b64=b=>new Promise((r,j)=>{const f=new FileReader();f.onload=()=>r(f.result);f.onerror=j;f.readAsDataURL(b)});
// Dos pasos: compartir exige un toque reciente, y armar la copia puede tardar.
$('mk').onclick=async()=>{
  fail('eBk');const b=$('mk');b.disabled=true;b.textContent='Preparando…';
  try{const parts=[`{"app":"ventas-ilustraciones","v":2,"t":${Date.now()},"conf":${JSON.stringify(conf)},"items":${JSON.stringify([...items.values()])},"sales":${JSON.stringify(sales)},"exps":${JSON.stringify(exps)},"ferias":${JSON.stringify([...fairsC.values()])},"photos":{`];let c='';
    for(const i of items.values()){const p=i.photo&&await read('photos','get',i.photo);if(p){parts.push(c+JSON.stringify(p.id)+':"'+await b64(new Blob([p.buf],{type:p.type}))+'"');c=','}}
    // .txt y no .json: Chrome en Android no deja compartir archivos .json
    const who=norm(conf.acct||'ventas').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'ventas';
    parts.push('}}');copy=new File(parts,`copia-${who}-${dv(Date.now())}.txt`,{type:'text/plain'});
    b.hidden=true;$('mkGo').hidden=false;$('mkShare').hidden=!navigator.canShare?.({files:[copy]})}
  catch{fail('eBk','No se pudo preparar la copia. Vuelve a intentar.')}
  b.disabled=false;b.textContent='Preparar copia'};
const copied=async m=>{await saveConf({...conf,backup:Date.now()});toast(m)};
$('mkShare').onclick=()=>navigator.share({files:[copy]}).then(()=>copied('Copia enviada. Revisa que haya llegado.')).catch(x=>{if(x?.name!=='AbortError')fail('eBk','No se pudo enviar. Usa Guardar en este celular y luego súbela a Drive.')});
$('mkSave').onclick=()=>{const l=document.createElement('a'),u=URL.createObjectURL(copy);l.href=u;l.download=copy.name;document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);
  copied('Copia guardada en Descargas. Pásala a Drive o a otro lugar.').catch(x=>fail('eBk',why(x)))};
$('imp').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;fail('eBk');$('impOk').hidden=true;
  try{const d=JSON.parse(await f.text());if(d.app!=='ventas-ilustraciones'||!Array.isArray(d.items)||!Array.isArray(d.sales))throw 0;
    const S=v=>String(v??''),photos=[];
    for(const[id,u]of Object.entries(d.photos||{})){const m=/^data:(image\/(?:jpeg|png|webp|gif));base64,(.*)$/s.exec(u);if(m)photos.push({id,type:m[1],buf:Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0)).buffer})}
    incoming={photos,conf:{acct:S(d.conf?.acct),fair:S(d.conf?.fair),cur:S(d.conf?.cur)||'$',backup:num(d.t),pet:S(d.conf?.pet).slice(0,20),tips:d.conf?.tips!==false,...(Array.isArray(d.conf?.cats)?{cats:d.conf.cats.map(k=>({id:S(k.id),n:S(k.n),...(k.gone?{gone:true}:{})}))}:{})},
      exps:(Array.isArray(d.exps)?d.exps:[]).map(g=>({id:S(g.id),t:num(g.t),c:num(g.c),cat:S(g.cat),amount:num(g.amount),note:S(g.note),fair:S(g.fair),...(g.fid?{fid:S(g.fid)}:{})})),
      ferias:(Array.isArray(d.ferias)?d.ferias:[]).map(f=>({id:S(f.id),name:S(f.name),note:S(f.note),start:num(f.start),end:num(f.end),closed:num(f.closed),prev:S(f.prev)})),
      items:d.items.map(i=>({id:S(i.id),name:S(i.name),kind:S(i.kind)||'Ilustraciones',group:S(i.group)||'Sin grupo',price:num(i.price),stock:num(i.stock),photo:S(i.photo),gone:!!i.gone,t:num(i.t)})),
      sales:d.sales.map(s=>({id:S(s.id),t:num(s.t),total:num(s.total),fair:S(s.fair),pay:PAY[s.pay]?s.pay:'',...(s.fid?{fid:S(s.fid)}:{}),void:!!s.void,lines:(Array.isArray(s.lines)?s.lines:[]).map(l=>({id:S(l.id),n:S(l.n),k:S(l.k),g:S(l.g),p:num(l.p),q:num(l.q)}))}))};
    const n=incoming.items.filter(i=>!i.gone).length;$('impOk').textContent=`${items.size||sales.length||exps.length?'Reemplazar todo lo de este celular por la copia':'Cargar la copia'}${incoming.conf.acct?' de '+incoming.conf.acct:''} del ${new Date(num(d.t)).toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'})} (${n} ${n===1?'ilustración':'ilustraciones'}, ${incoming.sales.length} ${incoming.sales.length===1?'venta':'ventas'}, ${incoming.exps.length} ${incoming.exps.length===1?'gasto':'gastos'}, ${incoming.ferias.length} ${incoming.ferias.length===1?'feria terminada':'ferias terminadas'})`;$('impOk').hidden=false;$('impOk').scrollIntoView({block:'nearest'});
  }catch{fail('eBk','Ese archivo no es una copia de esta app.')}
};
$('impOk').onclick=async()=>{const d=incoming;if(!d)return;
  try{await write(['items','sales','photos','meta'],s=>{for(const n of['items','sales','photos']){s(n).clear();d[n].forEach(x=>s(n).put(x))}s('meta').clear();s('meta').put(d.conf,'conf');d.exps.forEach(g=>s('meta').put(g,'g:'+g.id));d.ferias.forEach(f=>s('meta').put(f,'f:'+f.id))},0);
    urls.forEach(p=>p.then(u=>u&&URL.revokeObjectURL(u)));urls.clear();cart={};for(const c of['cat','log','lines'])put(c,'');await load();render();$('dSet').close();toast('Copia recuperada')}catch(x){fail('eBk',why(x))}};

/* ---------- Toques ---------- */
$('find').oninput=render;$('per').onchange=e=>{per=e.target.value;render()};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.pay)sell(d.pay);
  else if(d.sp){const s=sales.find(x=>x.id===d.sp);if(s){const pay=s.pay==='ef'?'tr':'ef';tryT(saveSale({...s,pay}).then(()=>toast('Venta anotada '+PAY[pay].by)))}}
  else if(d.tab){tab=d.tab;$('find').value='';render();scrollTo(0,0)}
  else if('new'in d)openItem();else if('set'in d||'restore'in d){openSet();if(b.id!=='fairBtn'&&!b.classList.contains('gear'))$('bkBox').scrollIntoView()}else if('guide'in d){gOpen=-1;guide();$('dGuide').showModal();$('dGuide').scrollTop=0}
  else if(d.topic){gOpen=gOpen===+d.topic?-1:+d.topic;guide();document.querySelector(`[data-topic="${d.topic}"]`).focus({preventScroll:true})}else if(d.edit)openItem(d.edit);else if(d.add)bump(d.add,1);else if(d.q)bump(d.i,+d.q);
  else if('k'in d){kind=d.k;ls.set('kind',kind);$('find').value='';render()}
  else if('end'in d)openEnd();else if(d.fed)openEnd(d.fed);else if('diary'in d){tab='Fer';render();scrollTo(0,0)}else if(d.fair){per='c:'+d.fair;tab='Sum';render();scrollTo(0,0)}else if(d.go){tab=d.go;render();scrollTo(0,0)}
  else if('newexp'in d)openExp();else if(d.exp)openExp(d.exp);else if('cats'in d)openCats();else if(d.delc){draft[d.delc].gone=true;rowsC()}
  else if(d.ren)openRen(d.ren);
  else if(d.fold){if($('find').value.trim())return;openG.has(d.fold)?openG.delete(d.fold):openG.add(d.fold);ls.set('open',[...openG]);render();[...document.querySelectorAll('.fold')].find(x=>x.dataset.fold===d.fold)?.focus({preventScroll:true})}
  else if(d.pick){$(d.to).value=d.pick;d.to[0]==='x'?sugX():sug()}
  else if(d.st)$('iStock').value=Math.max(0,(parseInt($('iStock').value)||0)+ +d.st);
  else if('close'in d){if(!busy)b.closest('dialog').close()}
  else if(d.void){const s=sales.find(x=>x.id===d.void);if(!s)return;
    if(s.void)for(const l of s.lines){const i=items.get(l.id);if(i&&avail(i)<l.q)return toast(`No quedan suficientes de ${l.n} para restaurar`)}
    const v=!s.void;tryT(saveSale({...s,void:v}).then(()=>toast(v?'Venta anulada, las piezas vuelven al inventario':'Venta restaurada','Deshacer',()=>tryT(saveSale({...s})))))}
});
$('dItem').addEventListener('cancel',e=>{if(busy)e.preventDefault()});
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('close',()=>document.body.append($('toast'))));

/* ---------- Instalación y arranque ---------- */
let offline=false,ask;
const app=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function hint(){
  $('inst').hidden=app;if(app)return;const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  $('instT').textContent=(ios?'Instálala antes de cargar tus fotos: en Safari toca Compartir y luego «Agregar a inicio». Después ábrela desde el ícono.':ask?'Instálala para abrirla desde un ícono, también sin internet.':'Instálala: abre el menú ⋮ de Chrome y toca «Agregar a la pantalla principal». Después ábrela desde el ícono.')+(offline?'':' Preparando el uso sin internet…');
  $('instB').hidden=!ask;
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;hint()});addEventListener('appinstalled',()=>{$('inst').hidden=true});
$('instB').onclick=()=>{ask?.prompt();ask=null;hint()};
if('serviceWorker'in navigator){
  const had=!!navigator.serviceWorker.controller,sw=navigator.serviceWorker;
  sw.register('sw.js').then(r=>document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update().catch(()=>{})})).catch(()=>{});
  sw.ready.then(()=>{offline=true;hint()});
  // Versión nueva descargada: se aplica sola si no hay nada abierto. El carrito y los datos se conservan.
  let once;sw.addEventListener('controllerchange',()=>{if(!had||once)return;once=1;if(busy||selling||document.querySelector('dialog[open]'))toast('Hay una versión nueva','Actualizar',()=>location.reload());else location.reload()});
}
const boom=e=>toast('Error: '+(e?.message||e?.reason?.message||'desconocido')+'. Haz una captura para poder revisarlo.');
addEventListener('error',boom);addEventListener('unhandledrejection',boom);
hint();
load().then(()=>{up=true;$('note').hidden=true;render()}).catch(()=>{$('note').textContent='No se pudo abrir el almacenamiento del celular. Si estás en modo incógnito, abre la app en una ventana normal.'});
}
