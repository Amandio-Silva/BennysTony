import{LEVELS,ITEMS,KIT,BOT,P,PACKS,ALL,empty,money,full,clean,calc}from"./calc.js";
const $=i=>document.getElementById(i);
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
const plural=n=>n===1?"1 serviço":n+" serviços";
const when=d=>new Date(d).toLocaleString("pt-PT",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});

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
function show(me,msg=""){
  $("wait").hidden=true;
  $("login").hidden=!!me;$("who").hidden=!me;
  $("nome").textContent=me?.name||"";
  $("lmsg").textContent=msg;
  if(!me)for(const i of["mechs","ajobs","mjobs"])$(i).replaceChildren();
  $("troca").hidden=me?.role!=="admin";
  view(!me?"":me.role==="admin"?"admin":"mec-view");
}
function view(v){
  for(const i of["mec-view","admin"])$(i).hidden=i!==v;
  $("sub").textContent=!v?"Oficina":v==="admin"?"Painel de admin":"Calculadora de preços";
  $("troca").textContent=v==="admin"?"Calculadora":"Painel de admin";
  if(v==="mec-view"){load();$("msg").textContent="";mine()}
  if(v==="admin")refresh();
}
$("troca").onclick=()=>{if(!busy)view($("admin").hidden?"admin":"mec-view")};
$("login").onsubmit=async e=>{
  e.preventDefault();
  const b=e.submitter;if(b)b.disabled=true;
  try{const{me}=await api("login",{user:$("lu").value,pass:$("lp").value});$("lp").value="";show(me)}
  catch(x){$("lmsg").textContent=x.message}
  if(b)b.disabled=false;
};
$("sair").onclick=async()=>{
  try{await api("logout",{})}catch(x){alert(x.message);return}
  try{localStorage.removeItem("bennys-calc")}catch{}
  location.reload();
};
function jobRow(j,del){
  const d=el("details",{className:"job"});
  const lines=j.lines.map(([n,v])=>el("li",{},el("span",{textContent:n}),el("b",{textContent:money(v)})));
  if(j.off)lines.push(el("li",{},el("span",{textContent:"Desconto "+j.discount+"%"}),el("b",{textContent:"-"+money(j.off)})));
  d.append(el("summary",{},el("span",{},el("b",{textContent:j.mechanic||j.client||"Sem cliente"}),el("br"),el("small",{textContent:when(j.created_at)+(j.mechanic?" · "+(j.client||"Sem cliente"):"")})),el("b",{textContent:money(j.total)})),el("ul",{},...lines));
  if(del)d.append(el("button",{type:"button",className:"btn",textContent:"Apagar serviço",onclick:()=>del(j)}));
  return d;
}
const none=t=>el("p",{className:"none",textContent:t});

/* ---------- Calculadora ---------- */
let s=empty(),undo=null,ref=null,busy=false;
const row=([id,n,p])=>`<button type="button" class="row" data-id="${id}" data-l="1"><span>${n}</span><b>${money(p)}</b></button>`;
for(const g in ITEMS)$(g).innerHTML=(LEVELS[g]||[]).map(([id,n,p])=>p.length<2?row([id,n,p[0]]):`<div class="lv" role="group" aria-label="${n}"><span>${n}</span><div class="seg" style="--n:${p.length}">${p.map((v,i)=>`<button type="button" data-id="${id}" data-l="${i+1}">Nível ${i+1}<b>${money(v)}</b></button>`).join("")}</div></div>`).join("")+ITEMS[g].map(row).join("");
$("packs").innerHTML=[...PACKS,ALL].map(p=>`<button type="button" data-pack="${p.id}">${p.n}<b>${money(p.v)}</b></button>`).join("");
Object.assign($("kitP"),KIT);Object.assign($("botP"),BOT);

function text(){
  const c=calc(s);
  return["**Orçamento Benny's**"+(s.cli.trim()?" - "+s.cli.trim():""),...c.lines.map(l=>"- "+l[0]+": "+money(l[1])),...(c.off?["Desconto "+s.desc+"%: -"+money(c.off)]:[]),"**Total: "+money(c.total)+"**"].join("\n");
}
function draw(){
  document.querySelectorAll("[data-id]").forEach(b=>b.setAttribute("aria-pressed",s.sel[b.dataset.id]===+b.dataset.l));
  for(const p of[...PACKS,ALL])document.querySelector(`[data-pack=${p.id}]`).setAttribute("aria-pressed",full(s,p.k));
  $("kit").setAttribute("aria-pressed",!!s.kit);
  $("kitO").textContent=money(s.kitP);$("botO").textContent=money(s.botP);$("botQ").textContent=s.bot;
  const c=calc(s);
  $("lines").replaceChildren(...(c.lines.length?c.lines:[["Escolhe as peças para começar",null]]).concat(c.off?[["Desconto "+s.desc+"%",-c.off]]:[]).map(([n,v])=>
    el("tr",{},el("td",{textContent:n}),el("td",{textContent:v===null?"":v<0?"-"+money(-v):money(v)}))));
  $("tot").textContent=$("tot2").textContent=money(c.total);
  $("save").textContent=c.tip?"O "+c.tip[0]+" fica "+money(c.tip[1])+" mais barato e inclui mais peças":c.saved>0?"Poupa "+money(c.saved)+" com o pacote full":"";
  $("txt").hidden=true;
  $("reg").disabled=busy||!c.lines.length;
  $("clear").textContent=undo?"Anular":"Limpar";
  try{localStorage.setItem("bennys-calc",JSON.stringify(s))}catch{}
}
function fields(){$("kitP").value=s.kitP;$("botP").value=s.botP;$("desc").value=s.desc||"";$("cli").value=s.cli}
function change(){undo=null;ref=null;$("msg").textContent="";draw()}
function load(){try{s=clean(JSON.parse(localStorage.getItem("bennys-calc")))}catch{s=empty()}fields();draw()}

document.addEventListener("click",e=>{
  const b=e.target.closest("[data-id],[data-pack]");
  if(!b||busy)return;
  if(b.dataset.id){const l=+b.dataset.l,id=b.dataset.id;if(s.sel[id]===l)delete s.sel[id];else s.sel[id]=l}
  else{const p=[...PACKS,ALL].find(x=>x.id===b.dataset.pack),on=full(s,p.k);p.k.forEach(id=>{if(on)delete s.sel[id];else s.sel[id]=P[id].p.length})}
  change();
});
const set=f=>e=>{if(busy)return fields();f(e);change()};
$("kit").onclick=set(()=>s.kit=s.kit?0:1);
$("botMais").onclick=set(()=>s.bot=Math.min(99,s.bot+1));
$("botMenos").onclick=set(()=>s.bot=Math.max(0,s.bot-1));
$("kitP").oninput=set(e=>s.kitP=+e.target.value);
$("botP").oninput=set(e=>s.botP=+e.target.value);
$("desc").oninput=set(e=>s.desc=Math.min(100,Math.max(0,Math.round(+e.target.value||0))));
$("desc").onchange=fields;
$("cli").oninput=set(e=>s.cli=e.target.value);
$("clear").onclick=()=>{if(busy)return;if(undo){s=undo;undo=null}else{undo=s;s=empty()}ref=null;$("msg").textContent="";fields();draw()};
$("copy").onclick=async()=>{
  const t=text();
  try{await navigator.clipboard.writeText(t);$("msg").textContent="Orçamento copiado. Cola no Discord."}
  catch{$("txt").value=t;$("txt").hidden=false;$("txt").select();$("msg").textContent="Copia o texto abaixo."}
};
$("reg").onclick=async()=>{
  if(busy)return;
  busy=true;ref??=crypto.randomUUID(); // repetir depois de uma falha não regista duas vezes
  $("msg").textContent="A registar…";draw();
  try{
    const{total}=await api("job",{ref,s,total:calc(s).total});
    s=empty();undo=null;ref=null;busy=false;fields();draw();
    $("msg").textContent="Serviço de "+money(total)+" registado.";
    mine();
  }catch(x){busy=false;draw();$("msg").textContent=x.message}
};
async function mine(){
  try{
    const n=new Date(),d=await api("mine",null,{from:new Date(n.getFullYear(),n.getMonth(),1).toISOString()});
    $("mtot").textContent=money(d.total)+" em "+plural(d.n);
    $("mjobs").replaceChildren(...(d.jobs.length?d.jobs.map(j=>jobRow(j)):[none("Ainda não registaste nenhum serviço.")]));
  }catch(x){$("mjobs").replaceChildren(none(x.message))}
}

/* ---------- Admin ---------- */
const PER=[["Hoje",(y,m,d)=>new Date(y,m,d)],["Esta semana",(y,m,d,w)=>new Date(y,m,d-(w+6)%7)],["Este mês",(y,m)=>new Date(y,m,1)],["Sempre",null]];
let per=2,run=0,last=null;
$("per").append(...PER.map(([n],i)=>el("button",{type:"button",textContent:n,onclick:()=>{per=i;refresh()}})));
const range=()=>{const n=new Date(),f=PER[per][1];return f?{from:f(n.getFullYear(),n.getMonth(),n.getDate(),n.getDay()).toISOString()}:{}};
const say=t=>$("amsg").textContent=t;

async function refresh(keep){
  const my=++run,pr=range(),f=$("fmech").value;
  [...$("per").children].forEach((b,i)=>b.setAttribute("aria-pressed",i===per));
  try{
    const[{mechanics:ms,admin:ad},j]=await Promise.all([api("overview",null,pr),api("jobs",null,f?{...pr,mech:f}:pr)]);
    if(my!==run)return;
    if(!keep)say("");
    $("otot").textContent=money(ms.reduce((a,m)=>a+m.total,ad.total));
    $("on").textContent=plural(ms.reduce((a,m)=>a+m.n,ad.n));
    const max=Math.max(1,ad.total,...ms.map(m=>m.total));
    $("mechs").replaceChildren(...(ms.length?ms.map(m=>mechRow(m,max)):[none("Ainda não há mecânicos. Cria a primeira conta em baixo.")]));
    if(ad.n)$("mechs").append(mechRow({name:"Admin",username:"serviços feitos na conta admin",active:true,...ad},max));
    $("fmech").replaceChildren(el("option",{value:"",textContent:"Todos"}),el("option",{value:"0",textContent:"Admin"}),...ms.map(m=>el("option",{value:m.id,textContent:m.name})));
    $("fmech").value=f;
    $("ajobs").replaceChildren();jobs(j);
  }catch(x){if(my===run)say(x.message)}
}
function jobs(j){
  $("ajobs").append(...(j.jobs.length?j.jobs.map(x=>jobRow(x,del)):[none("Sem serviços neste período.")]));
  last=j.jobs.at(-1)?.id;$("more").hidden=!j.more;
}
async function act(r,b,ok){try{await api(r,b);say(ok);await refresh(true);return true}catch(x){say(x.message);return false}}
const del=j=>{if(confirm(`Apagar o serviço de ${j.mechanic} (${money(j.total)})? Não dá para recuperar.`))act("deljob",{id:j.id},"Serviço apagado.")};
function mechRow(m,max){
  const bar=el("i");bar.style.width=m.total/max*100+"%";
  const ops=el("div",{className:"ops"});
  const menu=()=>ops.replaceChildren(
    el("button",{type:"button",className:"btn",textContent:"Mudar password",onclick:()=>{
      const i=el("input",{placeholder:"Nova password",minLength:8,maxLength:200,autocomplete:"off",autocapitalize:"none"});
      i.setAttribute("aria-label","Nova password de "+m.name);
      ops.replaceChildren(i,el("button",{type:"button",className:"btn",textContent:"Guardar",onclick:()=>act("password",{id:m.id,pass:i.value},"Password de "+m.name+" alterada.")}),el("button",{type:"button",className:"btn",textContent:"Cancelar",onclick:menu}));
      i.focus();
    }}),
    el("button",{type:"button",className:"btn",textContent:m.active?"Desativar":"Ativar",onclick:()=>act("active",{id:m.id,active:!m.active},m.name+(m.active?" já não consegue entrar.":" já pode entrar."))}));
  if(m.id)menu();
  return el("div",{className:"mech"+(m.active?"":" off")},el("b",{textContent:m.name}),el("b",{className:"v",textContent:money(m.total)}),
    el("small",{textContent:m.username+(m.active?"":" · desativado")}),el("small",{className:"n",textContent:plural(m.n)}),el("div",{className:"tr"},bar),ops);
}
$("fmech").onchange=()=>refresh();
$("more").onclick=async()=>{
  const my=run,f=$("fmech").value;$("more").disabled=true;
  try{const j=await api("jobs",null,{...range(),...(f&&{mech:f}),before:last});if(my===run)jobs(j)}catch(x){say(x.message)}
  $("more").disabled=false;
};
$("novo").onsubmit=async e=>{
  e.preventDefault();
  const b=e.submitter,n=$("nn").value.trim();if(b)b.disabled=true;
  if(await act("mechanic",{name:n,user:$("nu").value,pass:$("np").value},"Conta de "+n+" criada."))e.target.reset();
  if(b)b.disabled=false;
  $("amsg").scrollIntoView({block:"center"});
};

api("me").then(d=>show(d.me)).catch(x=>show(null,x.message));
