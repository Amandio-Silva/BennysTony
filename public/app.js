import{LEVELS,ITEMS,KIT,BOT,P,PACKS,ALL,SHARE,share,empty,money,full,clean,calc}from"./calc.js";
import{car,paint}from"./car.js";
const $=i=>document.getElementById(i);
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
const plural=n=>n===1?"1 serviço":n+" serviços";
const none=t=>el("p",{className:"none",textContent:t});

async function api(r,body,params={}){
  let res,d;
  try{
    res=await fetch("/api?"+new URLSearchParams({r,...params}),body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{});
    d=await res.json();
  }catch{throw new Error("Sem ligação ao servidor. Tenta outra vez.")}
  if(res.ok)return d;
  if(res.status===401&&r!=="login")show(null,d.error);
  throw new Error(d.error||"Erro no servidor.");
}
let tt;
function toast(t){$("toast").textContent=t;clearTimeout(tt);tt=setTimeout(()=>$("toast").textContent="",5000)}

// Janela para confirmar ou preencher. run recebe os valores; se falhar, o erro aparece na janela.
let run=null;
function ask({title,text="",fields=[],ok,go}){
  $("dt").textContent=title;$("dp").textContent=text;$("de").textContent="";$("dk").textContent=ok;
  $("di").replaceChildren(...fields.map(([name,label,p])=>el("label",{},label,el("input",{name,required:true,autocomplete:"off",autocapitalize:"none",spellcheck:false,...p}))));
  run=go;$("dlg").showModal();
  if(!fields.length)$("dc").focus();
}
$("dc").onclick=()=>$("dlg").close();
$("df").onsubmit=async e=>{
  e.preventDefault();$("dk").disabled=true;
  try{await run(Object.fromEntries(new FormData(e.target)));$("dlg").close()}catch(x){$("de").textContent=x.message}
  $("dk").disabled=false;
};

/* ---------- Sessão e navegação ---------- */
const VIEWS={admin:[["admin","Painel"],["calc","Calculadora"]],mec:[["calc","Calculadora"],["mine","Serviços"]]};
$("lcar").innerHTML=car();$("car").innerHTML=car();
paint($("lcar"),Object.fromEntries(Object.keys(P).map(k=>[k,k==="carro"||k==="ar"?0:4])),false);
function show(me,msg=""){
  $("wait").hidden=true;$("login").hidden=!!me;$("app").hidden=!me;
  $("lmsg").textContent=msg;$("nome").textContent=me?.name||"";
  if($("dlg").open)$("dlg").close();
  if(!me){for(const i of["mechs","ajobs","mjobs","pdue","logs"])$(i).replaceChildren();return}
  const v=VIEWS[me.role];
  $("nav").replaceChildren(...v.map(([id,n])=>el("button",{type:"button",textContent:n,value:id,onclick:()=>view(id)})));
  load();view(v[0][0]);
}
function view(v){
  for(const i of["calc","mine","admin"])$(i).hidden=i!==v;
  for(const b of $("nav").children)b.value===v?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current");
  scrollTo(0,0);
  if(v==="mine")mine();
  if(v==="admin")refresh();
}
$("lform").onsubmit=async e=>{
  e.preventDefault();
  const b=e.target.querySelector("button");b.disabled=true;$("lmsg").textContent="";
  try{const{me}=await api("login",{user:$("lu").value,pass:$("lp").value});$("lp").value="";show(me)}
  catch(x){$("lmsg").textContent=x.message}
  b.disabled=false;
};
$("sair").onclick=async()=>{
  try{await api("logout",{})}catch(x){return toast(x.message)}
  try{localStorage.removeItem("bennys-calc")}catch{}
  location.reload();
};

/* ---------- Lista de serviços por dia ---------- */
const day=d=>{
  const a=new Date(d),b=new Date(),k=x=>x.toDateString(),y=new Date(b.getFullYear(),b.getMonth(),b.getDate()-1);
  return k(a)===k(b)?"Hoje":k(a)===k(y)?"Ontem":a.toLocaleDateString("pt-PT",{weekday:"long",day:"numeric",month:"long",...(a.getFullYear()!==b.getFullYear()&&{year:"numeric"})});
};
const hour=d=>new Date(d).toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit"});
function list(box,jobs,del){
  for(const j of jobs){
    const t=day(j.created_at);
    if(box.dataset.day!==t){box.append(el("p",{className:"day",textContent:t}));box.dataset.day=t}
    const names=j.lines.map(l=>l[0]).join(", ");
    const d=el("details",{className:"job"},
      el("summary",{},el("b",{textContent:j.mechanic||names}),el("b",{className:"v",textContent:money(j.total)}),el("small",{textContent:j.mechanic?names:""}),el("small",{textContent:hour(j.created_at)})),
      el("ul",{},...j.lines.map(([n,v])=>el("li",{},el("span",{textContent:n}),el("b",{textContent:money(v)})))));
    d.append(del?el("button",{type:"button",className:"btn",textContent:"Apagar serviço",onclick:()=>del(j)}):el("br"));
    box.append(d);
  }
}
const wipe=box=>{box.replaceChildren();delete box.dataset.day};

// O tamanho da letra ajusta-se ao número de algarismos.
const big=(i,n)=>{const t=money(n);$(i).textContent=t;$(i).style.setProperty("--len",Math.max(8,t.length))};

/* ---------- Calculadora ---------- */
let s=empty(),undo=null,ref=null,busy=false;
const row=([id,n,p])=>`<button type="button" class="row" data-id="${id}" data-l="1"><span>${n}</span><b>${money(p)}</b></button>`;
const BOX={car:"car-list"};
for(const g in ITEMS)$(BOX[g]||g).innerHTML=(LEVELS[g]||[]).map(([id,n,p])=>p.length<2?row([id,n,p[0]]):`<div class="lv" role="group" aria-label="${n}"><span>${n}</span><div class="seg" style="--n:${p.length}">${p.map((v,i)=>`<button type="button" data-id="${id}" data-l="${i+1}"><small>Nível ${i+1}</small>${money(v)}</button>`).join("")}</div></div>`).join("")+ITEMS[g].map(row).join("");
$("packs").innerHTML=[...PACKS,ALL].map(p=>`<button type="button" data-pack="${p.id}">${p.n}<b>${money(p.v)}</b></button>`).join("");
Object.assign($("kitP"),KIT);Object.assign($("botP"),BOT);

const text=()=>{const c=calc(s);return["**Benny's**",...c.lines.map(l=>"- "+l[0]+": "+money(l[1])),"**Total: "+money(c.total)+"**"].join("\n")};
function draw(){
  document.querySelectorAll("[data-id]").forEach(b=>{
    const now=s.sel[b.dataset.id]||0,l=+b.dataset.l;
    b.setAttribute("aria-pressed",now===l);b.classList.toggle("under",l<now);
  });
  for(const p of[...PACKS,ALL])document.querySelector(`[data-pack=${p.id}]`).setAttribute("aria-pressed",full(s,p.k));
  paint($("car"),s.sel,s.kit);
  $("kit").setAttribute("aria-pressed",!!s.kit);
  $("kitO").textContent=money(s.kitP);$("botO").textContent=money(s.botP);$("botQ").textContent=s.bot;
  const c=calc(s);
  $("lines").replaceChildren(...(c.lines.length?c.lines.map(([n,v])=>el("li",{},el("span",{textContent:n}),el("b",{textContent:money(v)}))):[el("li",{className:"hint",textContent:"Escolhe peças na lista ou toca no carro."})]));
  $("tot").textContent=$("tot2").textContent=money(c.total);
  $("save").textContent=c.tip?"O "+c.tip[0]+" fica "+money(c.tip[1])+" mais barato e inclui mais peças.":c.saved>0?"Poupa "+money(c.saved)+" com o pacote full.":"";
  $("txt").hidden=true;
  $("reg").disabled=$("reg2").disabled=busy||!c.lines.length;
  $("reg").textContent=busy?"A registar…":"Registar serviço";
  $("clear").textContent=undo?"Anular":"Limpar";
  try{localStorage.setItem("bennys-calc",JSON.stringify(s))}catch{}
}
function fields(){$("kitP").value=s.kitP;$("botP").value=s.botP}
function change(){undo=null;ref=null;draw()}
function load(){try{s=clean(JSON.parse(localStorage.getItem("bennys-calc")))}catch{s=empty()}undo=ref=null;fields();draw()}
function toggle(id,l){if(s.sel[id]===l)delete s.sel[id];else s.sel[id]=l}

document.addEventListener("click",e=>{
  document.querySelectorAll(".menu[open]").forEach(m=>{if(!m.contains(e.target)||e.target.closest(".menu div"))m.open=false});
  if(busy)return;
  const b=e.target.closest("[data-id],[data-pack],#car [data-part]");
  if(!b)return;
  const{id,l,pack,part}=b.dataset;
  if(id)toggle(id,+l);
  else if(part)s.sel[part]?delete s.sel[part]:s.sel[part]=P[part].p.length;
  else{const p=[...PACKS,ALL].find(x=>x.id===pack),on=full(s,p.k);p.k.forEach(i=>{if(on)delete s.sel[i];else s.sel[i]=P[i].p.length})}
  change();
});
const set=f=>e=>{if(busy)return fields();f(e);change()};
$("kit").onclick=set(()=>s.kit=s.kit?0:1);
$("botMais").onclick=set(()=>s.bot=Math.min(99,s.bot+1));
$("botMenos").onclick=set(()=>s.bot=Math.max(0,s.bot-1));
$("kitP").oninput=set(e=>s.kitP=+e.target.value);
$("botP").oninput=set(e=>s.botP=+e.target.value);
$("clear").onclick=()=>{if(busy)return;if(undo){s=undo;undo=null}else{undo=s;s=empty()}ref=null;fields();draw()};
$("copy").onclick=async()=>{
  const t=text();
  try{await navigator.clipboard.writeText(t);toast("Copiado. Cola no Discord.")}
  catch{$("txt").value=t;$("txt").hidden=false;$("txt").select()}
};
$("reg").onclick=$("reg2").onclick=async()=>{
  if(busy)return;
  busy=true;ref??=crypto.randomUUID();draw(); // repetir depois de uma falha não regista duas vezes
  try{
    const{total}=await api("job",{ref,s,total:calc(s).total});
    s=empty();undo=null;ref=null;busy=false;fields();draw();
    toast("Serviço de "+money(total)+" registado.");
  }catch(x){busy=false;draw();toast(x.message)}
};
async function mine(){
  try{
    const n=new Date(),d=await api("mine",null,{from:new Date(n.getFullYear(),n.getMonth(),1).toISOString()});
    big("mtot",d.total);$("mn").textContent=plural(d.n)+(d.due===null?"":`. Tens ${money(d.due)} por receber (${SHARE}% do que faturaste e ainda não foi pago).`);
    wipe($("mjobs"));
    d.jobs.length?list($("mjobs"),d.jobs):$("mjobs").append(none("Ainda não registaste nenhum serviço. Faz o primeiro na calculadora."));
  }catch(x){toast(x.message)}
}

/* ---------- Painel ---------- */
const PER=[["Hoje",(y,m,d)=>new Date(y,m,d)],["Semana",(y,m,d,w)=>new Date(y,m,d-(w+6)%7)],["Mês",(y,m)=>new Date(y,m,1)],["Sempre",null]];
let per=2,seq=0,last=null;
$("per").append(...PER.map(([n],i)=>el("button",{type:"button",textContent:n,onclick:()=>{per=i;refresh()}})));
const range=()=>{const n=new Date(),f=PER[per][1];return f?{from:f(n.getFullYear(),n.getMonth(),n.getDate(),n.getDay()).toISOString()}:{}};

async function refresh(){
  const my=++seq,pr=range(),f=$("fmech").value;
  [...$("per").children].forEach((b,i)=>b.setAttribute("aria-pressed",i===per));
  try{
    const[{mechanics:ms,admin:ad},j,po,lg]=await Promise.all([api("overview",null,pr),api("jobs",null,f?{...pr,mech:f}:pr),api("payouts"),api("logs")]);
    if(my!==seq)return;
    big("otot",ms.reduce((a,m)=>a+m.total,ad.total));
    const cut=ms.reduce((a,m)=>a+share(m.total),0),tot=ms.reduce((a,m)=>a+m.total,ad.total);
    $("on").textContent=`${plural(ms.reduce((a,m)=>a+m.n,ad.n))}. ${money(tot-cut)} para a oficina e ${money(cut)} para os mecânicos.`;
    payouts(po);$("logs").replaceChildren();addLogs(lg);
    const all=ad.n?[...ms,{name:"Admin",note:"Conta admin",active:true,...ad}].sort((a,b)=>b.total-a.total):ms;
    const max=Math.max(1,...all.map(m=>m.total));
    $("mechs").replaceChildren(...all.map(m=>mechRow(m,max)));
    if(!ms.length)$("mechs").append(none("Ainda não há mecânicos. Cria a primeira conta para começarem a registar serviços."));
    $("fmech").replaceChildren(el("option",{value:"",textContent:"Todos"}),el("option",{value:"0",textContent:"Admin"}),...ms.map(m=>el("option",{value:m.id,textContent:m.name})));
    $("fmech").value=f;
    if($("fmech").value!==f){$("fmech").value="";return refresh()}
    wipe($("ajobs"));
    if(!j.jobs.length)$("ajobs").append(none("Sem serviços neste período."));
    jobs(j);
  }catch(x){if(my===seq)toast(x.message)}
}
function jobs(j){list($("ajobs"),j.jobs,del);last=j.jobs.at(-1)?.id;$("more").hidden=!j.more}
const act=async(r,b,ok)=>{await api(r,b);toast(ok);refresh()};
const del=j=>ask({title:"Apagar serviço",text:`${j.mechanic}, ${money(j.total)}. Sai do total da oficina e não dá para recuperar.`,ok:"Apagar serviço",go:()=>act("deljob",{id:j.id},"Serviço apagado.")});
const stamp=d=>new Date(d).toLocaleString("pt-PT",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
const weekName=w=>{ // "2026-12-21" -> "21 a 27 de dezembro"
  if(!w)return"Várias semanas";
  const[y,m,d]=w.split("-").map(Number),a=new Date(y,m-1,d),b=new Date(y,m-1,d+6),mo=x=>x.toLocaleDateString("pt-PT",{month:"long"});
  return a.getMonth()===b.getMonth()?`${d} a ${b.getDate()} de ${mo(b)}`:`${d} de ${mo(a)} a ${b.getDate()} de ${mo(b)}`;
};
const td=(className,...k)=>el("td",{className},...k);
$("pnote").textContent=`Cada mecânico recebe ${SHARE}% do que fatura. As semanas vão de segunda a domingo e pagam-se depois de fecharem.`;
function payouts({due}){
  $("ptab").hidden=!due.length;
  $("pay").querySelector(".none")?.remove();
  if(!due.length)$("ptab").after(none("Não há nada por pagar."));
  const rows=[],ok=due.filter(d=>d.closed);let w=null;
  const sum=()=>{if(ok.length)rows.push(el("tr",{className:"tt"},td("","Total a pagar agora"),td("m",money(ok.reduce((a,d)=>a+d.billed,0))),td("m a",money(ok.reduce((a,d)=>a+d.amount,0))),td("do")))};
  for(const d of due){
    if(d.week!==w){
      if(!d.closed)sum();
      w=d.week;rows.push(el("tr",{className:"wk"},el("td",{colSpan:4,textContent:(d.closed?"Semana de ":"Semana em curso, ")+weekName(w)+(d.closed?"":". Paga-se a partir de segunda-feira.")})));
    }
    rows.push(el("tr",{},td("",d.name,el("small",{textContent:plural(d.n)+(d.deleted?", conta eliminada":"")})),td("m",money(d.billed)),td("m a",money(d.amount)),
      td("do",...(d.closed?[el("button",{type:"button",className:"btn",textContent:"Marcar como pago",onclick:()=>ask({title:`Pagar ${money(d.amount)} a ${d.name}`,text:`Semana de ${weekName(d.week)}: ${SHARE}% de ${money(d.billed)} (${plural(d.n)}). Entrega o dinheiro no jogo e confirma aqui.`,ok:"Marcar como pago",go:()=>act("pay",{id:d.id,week:d.week,billed:d.billed},"Pagamento a "+d.name+" registado.")})})]:[]))));
  }
  if(due.every(d=>d.closed))sum();
  $("pdue").replaceChildren(...rows);
}
let lastLog=null;
function addLogs({logs,more}){
  $("logs").append(...logs.map(l=>el("tr",{className:l.action==="anulado"?"undo":""},td("",stamp(l.at)),td("",l.mechanic),td("",weekName(l.week)),td("",l.who+(l.action==="anulado"?" anulou":"")),td("",money(l.amount)),
    td("",...(l.payment?[el("button",{type:"button",className:"btn",textContent:"Anular",onclick:()=>ask({title:"Anular pagamento",text:`${l.mechanic}, ${money(l.amount)}. Os serviços voltam a ficar por pagar e a anulação fica no registo.`,ok:"Anular pagamento",go:()=>act("unpay",{id:l.payment},"Pagamento anulado.")})})]:l.action==="pago"?["Anulado"]:[])))));
  lastLog=logs.at(-1)?.id;$("lmore").hidden=!more;$("hist").hidden=!$("logs").children.length;
}
$("lmore").onclick=async()=>{
  const my=seq;$("lmore").disabled=true;
  try{const l=await api("logs",null,{before:lastLog});if(my===seq)addLogs(l)}catch(x){toast(x.message)}
  $("lmore").disabled=false;
};
const PASS={minLength:8,maxLength:200};
function mechRow(m,max){
  const i=el("i");i.style.width=m.total/max*100+"%";
  const r=el("div",{className:"mech"+(m.active?"":" off")},el("b",{textContent:m.name}),el("b",{className:"v",textContent:money(m.total)}),
    el("small",{textContent:m.note||(m.deleted?"Conta eliminada":m.username+(m.active?"":" (desativado)"))}),el("small",{className:"n",textContent:plural(m.n)}));
  if(m.id&&!m.deleted){
    const b=(textContent,onclick)=>el("button",{type:"button",textContent,onclick});
    const sm=el("summary",{textContent:"⋮"});sm.setAttribute("aria-label","Opções de "+m.name);
    r.append(el("details",{className:"menu"},sm,el("div",{},
      b("Mudar password",()=>ask({title:"Mudar password de "+m.name,text:"A sessão atual do mecânico termina.",fields:[["pass","Nova password (mínimo 8 caracteres)",PASS]],ok:"Mudar password",go:v=>act("password",{id:m.id,...v},"Password de "+m.name+" mudada.")})),
      b(m.active?"Desativar conta":"Ativar conta",()=>act("active",{id:m.id,active:!m.active},m.name+(m.active?" já não consegue entrar.":" já pode entrar.")).catch(x=>toast(x.message))),
      b("Eliminar conta",()=>ask({title:"Eliminar conta de "+m.name,text:"Não dá para recuperar. Os serviços que já registou continuam no total da oficina.",ok:"Eliminar conta",go:()=>act("delmech",{id:m.id},"Conta de "+m.name+" eliminada.")})))));
  }
  r.append(el("div",{className:"bar"},i));
  return r;
}
$("novo").onclick=()=>ask({title:"Criar mecânico",fields:[["name","Nome",{maxLength:40,autocapitalize:"words"}],["user","Utilizador para entrar",{maxLength:30}],["pass","Password (mínimo 8 caracteres)",PASS]],ok:"Criar mecânico",go:v=>act("mechanic",v,"Conta de "+v.name.trim()+" criada.")});
$("fmech").onchange=refresh;
$("more").onclick=async()=>{
  const my=seq,f=$("fmech").value;$("more").disabled=true;
  try{const j=await api("jobs",null,{...range(),...(f&&{mech:f}),before:last});if(my===seq)jobs(j)}catch(x){toast(x.message)}
  $("more").disabled=false;
};

api("me").then(d=>show(d.me)).catch(x=>show(null,x.message));
