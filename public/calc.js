// Preços de venda. Para mudar um preço, altera só o número aqui.
// Este ficheiro é usado pela página e pelo servidor, por isso os totais batem sempre certo.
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
export const empty=()=>({sel:{},kit:0,kitP:KIT.max,bot:0,botP:BOT.max,desc:0,cli:""});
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
  s.desc=num(d.desc,{min:0,max:100},0);
  s.cli=typeof d.cli==="string"?d.cli.slice(0,60):"";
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
  const sub=lines.reduce((a,l)=>a+l[1],0),off=Math.round(sub*s.desc/100);
  return{lines,tip,saved,sub,off,total:sub-off};
}
