"use strict";
const VERSAO="1.0.2",KEY="dds-pwa-v1",META="dds-pwa-meta",PINK="dds-pwa-pin",$=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
let db={team:[],days:{}},meta={},instalar=null;
try{meta=JSON.parse(localStorage.getItem(META))||{}}catch(e){}
function gmeta(o){Object.assign(meta,o);try{localStorage.setItem(META,JSON.stringify(meta))}catch(e){}}
// IndexedDB: copia principal ("kv") e copias diarias ("snaps"). localStorage: espelho imediato.
const idb=new Promise((ok,no)=>{const q=indexedDB.open("dds-pwa",1);q.onupgradeneeded=()=>{q.result.createObjectStore("kv");q.result.createObjectStore("snaps")};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});idb.catch(()=>{});
const tx=async(st,modo,fn)=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction(st,modo),q=fn(t.objectStore(st));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error)})};
const MAXS=30;
async function guarda(k,s){await tx("snaps","readwrite",o=>o.put(s,k));const ks=await tx("snaps","readonly",o=>o.getAllKeys()),fim=(l,n)=>l.sort().slice(0,Math.max(0,l.length-n)),velhas=[...fim(ks.filter(x=>x.length==10),MAXS),...fim(ks.filter(x=>x.length>10),5)];for(const x of velhas)await tx("snaps","readwrite",o=>o.delete(x))}
const iso=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const br=s=>s.split("-").reverse().join("/");
const norm=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
let hoje=iso(new Date()),date=hoje,vis=null,tab="dia",q="",pend=false,undo=null;
function toast(t,u,rot){const m=$("#msg");m.textContent=t;if(u){const b=document.createElement("button");b.textContent=rot||"Desfazer";b.style.marginLeft="10px";b.onclick=()=>{m.style.display="none";u()};m.append(b)}m.style.display="block";clearTimeout(m.t);m.t=setTimeout(()=>m.style.display="none",rot?15000:4000)}
function save(){db.ts=Date.now();const s=JSON.stringify(db);let ok=false;try{localStorage.setItem(KEY,s);ok=true}catch(e){}
tx("kv","readwrite",o=>o.put(s,"db")).then(()=>guarda(iso(new Date()),s)).catch(()=>{if(!ok)setTimeout(()=>toast("Atenção: não foi possível salvar neste aparelho"),0)})}
function day(){if(db.days[date])return db.days[date];const prev=Object.keys(db.days).filter(k=>k<date).sort().pop(),m={};if(prev)for(const[id,v]of Object.entries(db.days[prev].m))if(v.s=="F"&&db.team.some(p=>p[0]==id))m[id]={s:"F"};return{c:"",t:"",m}}
function change(fn){$("#msg").style.display="none";const k=date,old=db.days[k]&&JSON.stringify(db.days[k]),d=day();fn(d);db.days[k]=d;save();render();return()=>{old?db.days[k]=JSON.parse(old):delete db.days[k];save();render()}}
function tem(k){const d=db.days[k];return!!d&&!!(d.c||d.t||Object.keys(d.m).length)}
function vira(){const n=iso(new Date());if(n==hoje)return false;const era=date==hoje;hoje=n;if(!era)return false;date=n;render();toast("Novo dia: "+br(n));return true}
function valido(j,vazio){const ob=x=>x&&typeof x=="object"&&!Array.isArray(x);return ob(j)&&Array.isArray(j.team)&&(vazio||j.team.length>0)&&j.team.every(p=>Array.isArray(p)&&p[0]&&typeof p[1]=="string")&&ob(j.days)&&(j.ex===undefined||ob(j.ex))&&Object.entries(j.days).every(([k,d])=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&ob(d)&&ob(d.m)&&Object.values(d.m).every(x=>ob(x)&&["P","A","F"].includes(x.s)&&[undefined,null,0,1,2].includes(x.h)))}
function render(){
let tm="";try{tm=localStorage.getItem("dds-tema")??tm}catch(e){}tm=window.tm??tm;document.documentElement.dataset.tema=tm;
$("#temas").innerHTML=[["","Auto"],["oceano","🔵 Oceano"],["floresta","🟢 Floresta"],["noite","🟠 Noite"],["roxo","🟣 Roxo"]].map(([k,n])=>`<button data-tema="${k}" aria-pressed="${tm==k}">${n}${tm==k?" ✓":""}</button>`).join("");
$("#tabs").innerHTML=[["dia","Hoje / dia"],["cal","Calendário"],["ana","Análise"],["mais","Equipe"]].map(([k,n])=>`<button data-tab="${k}" class="${tab==k?"on":""}">${n}</button>`).join("");
document.querySelector("meta[name=theme-color]").content=getComputedStyle(document.documentElement).getPropertyValue("--ac").trim();
const d=day(),v=$("#view"),mes=date.slice(0,7);aviso();
if(tab=="bkp")return telaBackup(v);
if(tab=="dia"&&!db.team.length){v.innerHTML=`<div class="bx"><h2>Vamos começar</h2><p>Traga a equipe e o histórico do app atual com um backup, ou cadastre a equipe do zero.</p><div class="row"><button class="pri" data-act="imp">Importar backup</button><button data-tab="mais">Cadastrar equipe</button></div></div>`+boxInstalar();return}
if(tab=="dia"){
const n={P:0,A:0,F:0,x:0};db.team.forEach(([id])=>n[d.m[id]?.s||"x"]++);
v.innerHTML=`<div class="row"><button class="s" data-go="-1" aria-label="Dia anterior">‹</button><input type="date" id="date" value="${date}"><button class="s" data-go="1" aria-label="Próximo dia">›</button><button data-act="hoje" style="flex:0 0 64px">Hoje</button></div>
<select id="c" aria-label="Condutor"><option value="">Condutor do DDS</option>${db.team.map(([,m])=>`<option ${d.c==m?"selected":""}>${esc(m)}</option>`).join("")}</select>
<div class="row"><input id="t" placeholder="Tarefa crítica do dia (turno ADM)" value="${esc(d.t)}"></div>
<div class="stats">${[["P","presentes"],["A","ausentes"],["F","férias"],["x","pendentes"]].map(([k,l])=>`<div><b>${n[k]}</b><span>${l}</span></div>`).join("")}</div>
<div class="row"><button data-act="all">Todos presentes</button><button data-act="pend" class="${pend?"on":""}">Só pendentes</button><button data-act="clear">Limpar</button></div>
<input id="q" placeholder="Buscar nome" value="${esc(q)}"><div id="list" style="margin-top:8px"></div>
<p class="n">Salva automaticamente. O bem-estar é uma autodeclaração, não uma avaliação médica: toque uma vez para OK, duas para Não OK, três para limpar.</p>`;list()}
if(tab=="cal"){const[y,m]=mes.split("-").map(Number),off=(new Date(y,m-1,1).getDay()+6)%7,len=new Date(y,m,0).getDate();
v.innerHTML=`<div class="row"><button class="s" data-mon="-1">‹</button><b style="text-align:center">${new Date(y,m-1).toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</b><button class="s" data-mon="1">›</button></div><div class="cal">${["S","T","Q","Q","S","S","D"].map(x=>`<b>${x}</b>`).join("")}${"<span></span>".repeat(off)}${Array.from({length:len},(_,i)=>{const k=mes+"-"+String(i+1).padStart(2,"0");return`<button data-day="${k}" class="${tem(k)?"has":""} ${k==date?"on":""}">${i+1}</button>`}).join("")}</div>`}
if(tab=="ana"){const ds=Object.keys(db.days).filter(k=>k.startsWith(mes)&&tem(k));
v.innerHTML=`<input type="month" id="mes" value="${mes}"><p>${ds.length} DDS salvos no mês</p><div class="wrap"><table><tr><th>Nome</th><th>Pres.</th><th>Aus.</th><th>Fér.</th><th>Não OK</th><th>%</th></tr>${rows(ds).map(r=>`<tr>${r.slice(1).map(c=>`<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table></div><p class="n">% de presença sem contar os dias de férias.</p><div class="row"><button data-act="csv">Exportar planilha (CSV)</button></div>`}
if(tab=="mais")v.innerHTML=db.team.map(([id,n])=>`<div class="p row"><span>${esc(n)}<br><small>ID ${esc(id)}</small></span><button class="s" data-del="${esc(id)}" aria-label="Remover">✕</button></div>`).join("")+`<input id="nn" placeholder="Nome do novo colaborador"><div class="row"><input id="ni" placeholder="Matrícula" inputmode="numeric"><button data-act="add">Adicionar</button></div><p class="n">Quem sai da equipe continua na análise dos meses em que participou.</p>`}
function list(){const d=day();if(pend&&vis?.d!=date)vis={d:date,ids:db.team.map(p=>p[0]).filter(i=>!d.m[i]?.s)};$("#list").innerHTML=db.team.filter(([id,n])=>norm(n).includes(norm(q))&&(!pend||vis.ids.includes(id))).map(([id,n])=>{const x=d.m[id]||{},h=x.h||0;return`<div class="p s${x.s||""}" data-id="${esc(id)}"><b>${esc(n)}</b> <small>${esc(id)}</small><div class="row g"><div class="c3"><span class="lb">Presença</span><div class="row">${[["P","Presente"],["A","Ausente"],["F","Férias"]].map(([k,l])=>`<button class="${k} ${x.s==k?"on":""}" data-s="${k}" aria-pressed="${x.s==k}">${l}</button>`).join("")}</div></div><div class="c1"><span class="lb">Bem-estar</span><button class="h h${h}" data-h ${x.s=="A"||x.s=="F"?"disabled style=opacity:.35":""}>${["Marcar","✓ OK","! Não OK"][h]}</button></div></div></div>`}).join("")||"<p>Ninguém nesta lista.</p>"}
function rows(ds){const fora=[...new Set(ds.flatMap(k=>Object.keys(db.days[k].m)))].filter(i=>!db.team.some(p=>p[0]==i)).map(i=>[i,db.ex?.[i]?db.ex[i]+" (removido)":"Removido, matrícula "+i]);return[...db.team,...fora].map(([id,n])=>{const c={P:0,A:0,F:0,N:0};ds.forEach(k=>{const x=db.days[k].m[id];if(x){c[x.s]++;if(x.h==2)c.N++}});const t=c.P+c.A;return[id,n,c.P,c.A,c.F,c.N,t?Math.round(c.P/t*100)+"%":"-"]})}
const baixar=window.ddsBaixar||(async(nome,txt,tipo)=>{const a=document.createElement("a"),u=URL.createObjectURL(new Blob([txt],{type:tipo}));a.href=u;a.download=nome;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4)});
async function file(nome,txt,tipo="text/csv;charset=utf-8"){try{await baixar(nome,txt,tipo);return true}catch(e){toast("Arquivo não foi salvo");return false}}
const nomeB=()=>"backup-dds-"+iso(new Date());
const feito=()=>{gmeta({bkp:Date.now()});render()};
// O Chrome do Android nao compartilha .json; por isso o envio usa .txt com o mesmo conteudo.
async function enviar(){const f=new File([JSON.stringify(db)],nomeB()+".txt",{type:"text/plain"});if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f],title:"Backup Presença nos DDS"});feito();toast("Backup enviado")}catch(e){if(e.name!="AbortError")toast("Não foi possível enviar. Use Baixar backup.")}}else baixarB()}
async function baixarB(){if(await file(nomeB()+".json",JSON.stringify(db),"application/json")){feito();toast("Backup gerado. Confira o arquivo em Downloads.")}}
function aviso(){const dias=Object.keys(db.days).filter(tem),a=$("#aviso"),ult=meta.bkp,n=ult?Math.floor((Date.now()-ult)/864e5):null;a.hidden=!dias.length||tab=="bkp"||(n!==null&&n<7)||(meta.adiar||0)>Date.now();if(!a.hidden)a.innerHTML=`<span>${n===null?"Você ainda não fez backup fora deste aparelho.":"Último backup há "+n+" dias."}</span><button data-tab="bkp">Fazer</button><button data-act="adiar" aria-label="Lembrar amanhã">✕</button>`}
const boxInstalar=()=>instalar?`<div class="bx"><h2>Instalar no aparelho</h2><p>Abre em tela cheia, com ícone próprio, e funciona sem internet.</p><div class="row"><button class="pri" data-act="inst">Instalar</button></div></div>`:"";
const resumo=j=>{const k=Object.keys(j.days).filter(x=>{const d=j.days[x];return d.c||d.t||Object.keys(d.m).length}).sort();return{n:k.length,de:k[0],ate:k.at(-1)}};
function telaBackup(v){const pin=localStorage.getItem(PINK);v.innerHTML=boxInstalar()+`<div class="bx"><h2>Backup fora do aparelho</h2><p>${meta.bkp?"Último: "+new Date(meta.bkp).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"Nenhum backup feito ainda."}</p><div class="row"><button class="pri" data-act="env">Enviar backup</button><button data-act="bkp">Baixar</button></div><div class="row"><button data-act="imp">Importar backup</button></div><p class="n">O arquivo tem nomes, matrículas, presença e bem-estar. Envie só para um lugar seu.</p></div>
<div class="bx"><h2>Cópias automáticas</h2><p class="n">Uma por dia de uso, neste aparelho. Ficam as últimas ${MAXS}.</p><div id="snaps">Carregando…</div></div>
<div class="bx"><h2>Bloqueio por PIN</h2>${pin?'<p>Ativado. O app pede o PIN ao abrir e após 5 minutos fora.</p><div class="row"><button data-act="pinoff">Desativar</button></div>':'<div class="row"><input id="p1" type="password" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="PIN (4 a 8 números)"><input id="p2" type="password" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="Repita"></div><div class="row"><button data-act="pinon">Ativar PIN</button></div>'}<p class="n">O PIN evita olhares curiosos, mas não criptografa os dados. Mantenha também a senha do aparelho.</p></div><p class="n">Versão ${VERSAO}. Os dados não são enviados a nenhum servidor.</p>`;
tx("snaps","readonly",o=>o.getAllKeys()).then(async ks=>{const l=[];for(const k of ks.sort().reverse()){const j=JSON.parse(await tx("snaps","readonly",o=>o.get(k)));l.push(`<div class="sn"><span>${esc(br(k.slice(0,10)))}${k.length>10?" "+esc(k.slice(11))+" (antes de restaurar)":""}<br><small>${resumo(j).n} dias com registro, ${j.team.length} pessoas</small></span><button data-snap="${esc(k)}">Ver</button></div>`)}if($("#snaps"))$("#snaps").innerHTML=l.join("")||"<p>Nenhuma cópia ainda. A primeira é criada quando você marcar algo.</p>"}).catch(()=>{if($("#snaps"))$("#snaps").textContent="Este navegador não permite cópias automáticas."})}
let cand=null;
function previa(j,tit){cand=j;const n=resumo(j),a=resumo(db);$("#dlg").innerHTML=`<h2>${esc(tit)}</h2><p><b>No arquivo:</b> ${j.team.length} pessoas, ${n.n} dias com registro${n.n?` (${br(n.de)} a ${br(n.ate)})`:""}.</p><p><b>Neste aparelho:</b> ${db.team.length} pessoas, ${a.n} dias com registro.</p><button class="pri" data-imp="${a.n||db.team.length?"junta":"troca"}">${a.n||db.team.length?"Juntar com o que já tenho":"Importar"}</button>${a.n||db.team.length?'<button data-imp="troca">Substituir tudo</button>':""}<button data-imp="nao">Cancelar</button>${a.n||db.team.length?'<p class="n">Ao juntar, se houver marcação diferente para a mesma pessoa no mesmo dia, vale a deste aparelho. Uma cópia do estado atual é guardada antes.</p>':""}`;$("#dlg").showModal()}
function junta(a,b){const r=JSON.parse(JSON.stringify(a)),tr=new Set(r.team.map(p=>String(p[0])));r.ex={...b.ex,...a.ex};for(const p of b.team)if(!tr.has(String(p[0]))&&!a.ex?.[p[0]])r.team.push(p);for(const[k,d]of Object.entries(b.days)){const x=r.days[k]=r.days[k]||{c:"",t:"",m:{}};x.c=x.c||d.c||"";x.t=x.t||d.t||"";x.m={...d.m,...x.m}}return r}
async function aplica(modo){const j=cand;cand=null;$("#dlg").close();if(modo=="nao"||!j)return;const old=db;if(old.team.length||Object.keys(old.days).length){try{await guarda(iso(new Date())+" "+new Date().toTimeString().slice(0,8),JSON.stringify(old))}catch(e){}}db=limpa(modo=="junta"?junta(old,j):j);save();tab="dia";render();toast(modo=="junta"?"Dados juntados":"Backup importado",()=>{db=old;save();render()})}
const limpa=j=>{for(const k in j.days){const d=j.days[k];d.c=typeof d.c=="string"?d.c:"";d.t=typeof d.t=="string"?d.t:""}return j};
const hx=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
async function hash(p,sal){const e=new TextEncoder(),k=await crypto.subtle.importKey("raw",e.encode(p),"PBKDF2",false,["deriveBits"]);return hx(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:e.encode(sal),iterations:150000},k,256))}
let saiu=0,erros=0;
function trava(){if(!localStorage.getItem(PINK))return;$("#trava").hidden=false;$("main").inert=true;$("#pin").value="";$("#pin").focus()}
async function abre(){const g=JSON.parse(localStorage.getItem(PINK)),i=$("#pin");if(i.disabled)return;if(await hash(i.value,g.sal)==g.h){erros=0;$("#trava").hidden=true;$("main").inert=false;$("#perr").textContent=""}else{i.value="";$("#perr").textContent="PIN incorreto";if(++erros>=5){i.disabled=true;$("#perr").textContent="Muitas tentativas. Aguarde 30 segundos.";setTimeout(()=>{i.disabled=false;erros=0;$("#perr").textContent=""},3e4)}}}
function menu(o){$("#temas").hidden=!o;$("#btema").setAttribute("aria-expanded",o)}
document.addEventListener("click",e=>{if(!$("#temas").hidden&&!e.target.closest("#temas,#btema")){menu(false);e.stopPropagation();e.preventDefault()}},true);
document.addEventListener("keydown",e=>{if(e.key=="Escape")menu(false)});
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||!b.closest("main")||b.closest("#msg")||vira())return;const a=b.dataset,id=b.closest("[data-id]")?.dataset.id;
if(a.tema!==undefined){window.tm=a.tema;try{localStorage.setItem("dds-tema",a.tema)}catch(e){}render();menu(false)}
else if(a.act=="tema")menu($("#temas").hidden);
else if(a.tab){tab=a.tab;vis=null;render()}
else if(a.go){const t=new Date(date+"T12:00");t.setDate(t.getDate()+ +a.go);date=iso(t);render()}
else if(a.mon){const t=new Date(date.slice(0,7)+"-01T12:00");t.setMonth(t.getMonth()+ +a.mon);date=iso(t);render()}
else if(a.day){date=a.day;tab="dia";render()}
else if(a.s)change(d=>{const x=d.m[id]||{};if(x.s==a.s)delete d.m[id];else d.m[id]={s:a.s,h:a.s=="P"?x.h:0}});
else if("h"in a)change(d=>{d.m[id]={s:"P",h:((d.m[id]?.h||0)+1)%3}});
else if(a.act=="all")toast("Pendentes marcados como presentes",change(d=>db.team.forEach(([i])=>{d.m[i]?.s||(d.m[i]={s:"P"})})));
else if(a.act=="clear")toast("Marcações do dia limpas",change(d=>d.m={}));
else if(a.act=="pend"){pend=!pend;vis=null;render()}
else if(a.act=="hoje"){date=hoje;render()}
else if(a.act=="add"){const n=$("#nn").value.trim().toUpperCase(),i=$("#ni").value.trim();if(!n||!i||db.team.some(p=>p[0]==i))return toast("Informe nome e uma matrícula ainda não usada");db.team.push([i,n]);save();render()}
else if(a.del){const k=db.team.findIndex(p=>p[0]==a.del),[r]=db.team.splice(k,1);(db.ex=db.ex||{})[r[0]]=r[1];save();render();toast("Colaborador removido",()=>{db.team.splice(k,0,r);save();render()})}
else if(a.act=="bkp")baixarB();
else if(a.act=="env")enviar();
else if(a.act=="adiar"){gmeta({adiar:Date.now()+864e5});render()}
else if(a.act=="inst"){const p=instalar;instalar=null;p?.prompt();render()}
else if(a.imp)aplica(a.imp);
else if(a.snap)tx("snaps","readonly",o=>o.get(a.snap)).then(s=>previa(JSON.parse(s),"Cópia de "+br(a.snap.slice(0,10))));
else if(a.act=="pinon"){const p=$("#p1").value;if(!/^\d{4,8}$/.test(p))return toast("Use de 4 a 8 números");if(p!=$("#p2").value)return toast("Os dois PINs não são iguais");const sal=hx(crypto.getRandomValues(new Uint8Array(16)));hash(p,sal).then(h=>{localStorage.setItem(PINK,JSON.stringify({sal,h}));render();toast("PIN ativado. Se esquecer, só um backup de fora do aparelho recupera os dados.")})}
else if(a.act=="pinoff"){localStorage.removeItem(PINK);render();toast("PIN desativado")}
else if(a.act=="csv")file("dds-"+date.slice(0,7)+".csv","\ufeffID;Nome;Presenças;Ausências;Férias;Não OK;%\n"+rows(Object.keys(db.days).filter(k=>k.startsWith(date.slice(0,7)))).map(r=>r.join(";")).join("\n"));
else if(a.act=="imp")$("#file").click()});
document.addEventListener("input",e=>{if(e.target.id=="q"){q=e.target.value;list()}
if(e.target.id=="t"){const d=day();d.t=e.target.value;db.days[date]=d;save()}});
document.addEventListener("change",async e=>{const t=e.target;
if(t.id=="date"&&t.value){date=t.value;render()}
if(t.id=="mes"&&t.value){date=t.value+"-01";render()}
if(t.id=="c"){const d=day();d[t.id]=t.value;db.days[date]=d;save()}
if(t.id=="file"&&t.files[0]){try{const j=JSON.parse((await t.files[0].text()).replace(/^\ufeff/,""));if(!valido(j))throw 0;previa(j,"Importar backup")}catch(x){toast("Este arquivo não é um backup válido deste app")}t.value=""}});
document.addEventListener("visibilitychange",()=>{if(document.hidden)saiu=Date.now();else{if(saiu&&Date.now()-saiu>3e5)trava();vira()}});
window.addEventListener("focus",vira);setInterval(vira,3e4);
$("#trava").addEventListener("submit",e=>{e.preventDefault();abre()});
window.addEventListener("storage",e=>{if(e.key==KEY&&e.newValue){try{const j=JSON.parse(e.newValue);if(valido(j,true)){db=limpa(j);render()}}catch(x){}}});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();instalar=e;render()});
window.addEventListener("appinstalled",()=>{instalar=null;render();toast("App instalado")});
async function inicia(){trava();const le=s=>{try{const j=JSON.parse(s);return valido(j,true)?j:null}catch(e){return null}};let a=null,b=null;try{a=le(localStorage.getItem(KEY))}catch(e){}try{b=le(await tx("kv","readonly",o=>o.get("db")))}catch(e){}
const m=a&&b?((a.ts||0)>=(b.ts||0)?a:b):a||b;if(m)db=limpa(m);render();navigator.storage?.persist?.().catch(()=>{});
if("serviceWorker"in navigator&&!window.ddsBaixar){try{const g=await navigator.serviceWorker.register("sw.js");const nova=w=>toast("Nova versão disponível",()=>w.postMessage("troca"),"Atualizar");if(g.waiting&&navigator.serviceWorker.controller)nova(g.waiting);g.addEventListener("updatefound",()=>{const w=g.installing;w.addEventListener("statechange",()=>{if(w.state=="installed"&&navigator.serviceWorker.controller)nova(w)})});const tinha=!!navigator.serviceWorker.controller;let foi=false;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(tinha&&!foi){foi=true;location.reload()}})}catch(e){}}}
inicia();
