// Preços originais. O admin muda-os no separador Preços; os que ele mudou ficam na base de dados.
// Este ficheiro é usado pela página e pelo servidor, por isso os totais batem sempre certo.
export const SHARE=50; // percentagem do lucro que o mecânico recebe
export const share=n=>Math.round(n*SHARE/100);
// Divide o lucro (cobrado menos custo). Se der prejuízo, o mecânico recebe 0.
export const split=(total,cost)=>{const profit=total-cost,mec=share(Math.max(0,profit));return{profit,mec,shop:profit-mec}};
export const COST={}; // "motor.1" -> custo. null = por preencher, e conta como 0
// list: [nome, chave do custo, quantidade]
const spend=list=>{const r={cost:0,missing:[]};for(const[n,k,q]of list)COST[k]===null?r.missing.push(n):r.cost+=COST[k]*q;return r};
export const LEVELS={
  mec:[["motor","Motor",[60000,100000,145000,190000]],["freios","Freios",[50000,60000,70000]],["transm","Transmissão",[50000,60000,70000]],["susp","Suspensão",[40000,50000,60000,70000]],["turbo","Turbo",[50000]]],
  bli:[["carro","Blindagem do carro",[60000,120000,180000,240000,300000]]]
};
export const ITEMS={
  mec:[["ar","Suspensão a ar",15000000]],
  bli:[["pneus","Pneus blindados",1500000]],
  car:[["aero","Aerofólio",9000],["pdiant","Parachoque dianteiro",9000],["ptras","Parachoque traseiro",7000],["saias","Saias",7000],["escape","Escapamento",6000],["chassi","Chassi",6000],["grelha","Grelha",7000],["capo","Capô",6000],["plama","Para-lama",7000],["teto","Teto",9000]],
  vis:[["pintura","Pintura",18000],["decal","Decal",10000],["vidro","Vidro",7000],["rodas","Rodas",20000],["placa","Placa",2000]],
  luz:[["xenon","Farol xenon",18000],["neon","Neon",18000],["buzina","Buzina",4000],["extras","Extras",30000]]
};
export const KIT={min:2500000,max:3500000,step:50000};
export const BOT={min:250000,max:350000,step:5000};
export const P={}; // id -> {nome, preços por nível, tem níveis}
for(const g in LEVELS)for(const[id,n,p]of LEVELS[g])P[id]={n,p,lv:p.length>1};
for(const g in ITEMS)for(const[id,n,p]of ITEMS[g])P[id]={n,p:[p]};
export const PACKS=[
  {id:"fmec",n:"Full mecânica",v:450000,k:LEVELS.mec.map(x=>x[0])},
  {id:"fest",n:"Full estética",v:200000,k:[...ITEMS.car,...ITEMS.vis,...ITEMS.luz].map(x=>x[0])},
  {id:"fbli",n:"Full blindagem",v:1800000,k:["carro","pneus"]}
];
export const ALL={id:"ftudo",n:"Full tudo",v:2500000,k:PACKS.flatMap(p=>p.k)};
export const empty=()=>({sel:{},kit:0,kitP:KIT.max,bot:0,botP:BOT.max});
export const money=n=>"$"+String(n).replace(/\B(?=(\d{3})+$)/g,".");
export const full=(s,k)=>k.every(id=>s.sel[id]===P[id].p.length);

// Limpa o que vem de fora: só ficam peças, níveis e preços que existem.
export function clean(d){
  const s=empty();
  if(!d||typeof d!=="object")return s;
  for(const id in P){const l=d.sel?.[id];if(Number.isInteger(l)&&l>0&&l<=P[id].p.length)s.sel[id]=l}
  const num=(v,r,def)=>Number.isInteger(v)&&v>=r.min&&v<=r.max&&(v-r.min)%(r.step||1)===0?v:def;
  s.kit=d.kit?1:0;
  s.kitP=num(d.kitP,KIT,KIT.max);
  s.bot=num(d.bot,{min:0,max:99},0);
  s.botP=num(d.botP,BOT,BOT.max);
  return s;
}
export function calc(s){
  const price=id=>P[id].p[s.sel[id]-1];
  const label=id=>P[id].n+(P[id].lv?" nível "+s.sel[id]:"");
  const lines=[],done=new Set();
  let pieces=0;
  for(const id in P)if(s.sel[id])pieces+=price(id);
  for(const p of full(s,ALL.k)?[ALL]:PACKS)if(full(s,p.k)){lines.push([p.n,p.v,p.k]);p.k.forEach(i=>done.add(i))}
  for(const id in P)if(s.sel[id]&&!done.has(id))lines.push([label(id),price(id),[id]]);
  // Avisa quando um pacote ainda incompleto já sai mais barato do que as peças escolhidas.
  const cost=k=>lines.filter(l=>l[2].every(i=>k.includes(i))).reduce((a,l)=>a+l[1],0);
  const tip=[ALL,...PACKS].map(p=>[p.n,cost(p.k)-p.v]).find(x=>x[1]>0);
  const saved=pieces-lines.reduce((a,l)=>a+l[1],0);
  if(s.kit)lines.push(["Kit de nitro",s.kitP]);
  if(s.bot)lines.push([s.bot+" × botija de nitro",s.bot*s.botP]);
  const used=Object.keys(P).filter(id=>s.sel[id]).map(id=>[label(id),id+"."+s.sel[id],1]);
  if(s.kit)used.push(["Kit de nitro","kit.1",1]);
  if(s.bot)used.push(["Botija de nitro","bot.1",s.bot]);
  return{lines,tip,saved,total:lines.reduce((a,l)=>a+l[1],0),...spend(used)};
}

// Artigos da loja: [id, nome, preço mínimo, preço máximo]. Mínimo igual ao máximo = preço fixo. Fora destes limites o servidor do jogo dá ban.
export const GOODS=[["lockpick","Lockpick",30000,50000],["furadeira","Furadeira",8000,12000],["pendrive","Pendrive",8000,10000],["pecabra","Pé de cabra",15000,25000],["c4","C4",30000,40000],["colete","Colete",60000,60000]];
export const GMAX=999;
const GSTEP=500;
export function cleanSale(d){
  const v={};
  for(const[id,,min,max]of GOODS){
    const step=stepFor(min,max,GSTEP);
    const x=d?.[id],ok=(n,a,b,s)=>Number.isInteger(n)&&n>=a&&n<=b&&(n-a)%s===0;
    v[id]={q:ok(x?.q,0,GMAX,1)?x.q:0,p:ok(x?.p,min,max,step)?x.p:max};
  }
  return v;
}
export function calcSale(v){
  const lines=GOODS.filter(([id])=>v[id].q).map(([id,n])=>[v[id].q+" × "+n+" a "+money(v[id].p),v[id].q*v[id].p]);
  return{lines,total:lines.reduce((a,l)=>a+l[1],0),...spend(GOODS.filter(([id])=>v[id].q).map(([id,n])=>[n,id+".1",v[id].q]))};
}

/* ---------- Preços editáveis ---------- */
// Maior passo que ainda deixa o cursor chegar ao máximo.
export const stepFor=(min,max,def=GSTEP)=>[def,5000,1000,500,100,50,10].find(x=>x<=def&&(max-min)%x===0)||1;
const single=([id,n])=>({n,f:[[id+".1",""]]});
const range=(id,n)=>({n,f:[[id+".min","Mínimo"],[id+".max","Máximo"]]});
const G={mec:"Mecânica",bli:"Blindagem",car:"Carroçaria",vis:"Visual",luz:"Luzes e extras"};
// Grupos do separador Preços: cada linha tem nome e campos [chave, etiqueta].
export const PRICES=[
  {t:"Pacotes full",r:[...PACKS,ALL].map(p=>({n:p.n,f:[["pack."+p.id,""]]}))},
  ...Object.keys(G).map(g=>({t:G[g],r:[...(LEVELS[g]||[]).map(([id,n,p])=>p.length<2?single([id,n]):{n,f:p.map((_,i)=>[id+"."+(i+1),"Nível "+(i+1)])}),...ITEMS[g].map(single)]})),
  {t:"Nitro",r:[range("kit","Kit de nitro"),range("bot","Botija de nitro")]},
  {t:"Desmanche",r:GOODS.map(([id,n])=>range(id,n))}
];
const costRow=(id,n,c=1)=>({n,f:Array.from({length:c},(_,i)=>["cost."+id+"."+(i+1),c>1?"Nível "+(i+1):""])});
export const COSTS=[
  ...Object.keys(G).map(g=>({t:"Custo: "+G[g],r:[...(LEVELS[g]||[]),...ITEMS[g].map(([id,n])=>[id,n,[0]])].map(([id,n,p])=>costRow(id,n,p.length))})),
  {t:"Custo: Nitro",r:[costRow("kit","Kit de nitro"),costRow("bot","Botija de nitro")]},
  {t:"Custo: Desmanche",r:GOODS.map(([id,n])=>costRow(id,n))}
];
for(const g of COSTS)for(const r of g.r)for(const[k]of r.f)COST[k.slice(5)]=null;
export const isCost=k=>k.startsWith("cost.");
const KEYS=[...PRICES,...COSTS].flatMap(g=>g.r.flatMap(r=>r.f.map(f=>f[0])));
const slot=k=>{ // onde vive cada preço: [objeto, campo]
  const[a,b]=k.split(".");
  if(a==="cost")return[COST,k.slice(5)];
  if(a==="pack")return[[...PACKS,ALL].find(p=>p.id===b),"v"];
  if(a==="kit"||a==="bot")return[a==="kit"?KIT:BOT,b];
  const g=GOODS.find(x=>x[0]===a);
  return g?[g,b==="min"?2:3]:[P[a].p,b-1];
};
export const getPrices=()=>Object.fromEntries(KEYS.map(k=>{const[o,f]=slot(k);return[k,o[f]]}));
const ORIGINAL=getPrices(),STEPS={kit:KIT.step,bot:BOT.step};
// Aplica os preços mudados por cima dos originais.
export function setPrices(m={}){
  for(const k of KEYS){const[o,f]=slot(k);o[f]=Object.hasOwn(m,k)?m[k]:ORIGINAL[k]}
  KIT.step=stepFor(KIT.min,KIT.max,STEPS.kit);BOT.step=stepFor(BOT.min,BOT.max,STEPS.bot);
}
// Devolve a mensagem de erro, ou "" se estiver tudo bem.
export function checkPrices(m){
  const all={...ORIGINAL,...m};
  for(const k in m){
    if(!KEYS.includes(k))return"Preço desconhecido.";
    if(isCost(k)){
      if(m[k]!==null&&(!Number.isInteger(m[k])||m[k]<0||m[k]>999999999))return"Cada custo tem de ser um número entre 0 e 999.999.999, ou ficar em branco.";
      continue;
    }
    if(!Number.isInteger(m[k])||m[k]<1||m[k]>999999999)return"Cada preço tem de ser um número entre 1 e 999.999.999.";
  }
  for(const g of PRICES)for(const r of g.r)if(r.f[0][0].endsWith(".min")&&all[r.f[0][0]]>all[r.f[1][0]])return r.n+": o mínimo não pode ser maior do que o máximo.";
  return"";
}
