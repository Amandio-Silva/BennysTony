import pg from "pg";
import {randomBytes,scrypt,timingSafeEqual,createHash} from "node:crypto";
import {promisify} from "node:util";
import {calc,clean,calcSale,cleanSale,share,setPrices,checkPrices} from "../public/calc.js";
import {COSTS} from "../lib/costs.js";

pg.types.setTypeParser(20,Number); // bigint
const {DATABASE_URL,POSTGRES_URL,ADMIN_USER="",ADMIN_PASSWORD=""}=process.env;
const url=DATABASE_URL||POSTGRES_URL;
const pool=url&&new pg.Pool({connectionString:url,max:3,idleTimeoutMillis:5000,connectionTimeoutMillis:10000});
if(pool)pool.on("error",e=>console.error("db",e.message));
const q=async(t,v)=>(await pool.query(t,v)).rows;

async function tx(f){
  const c=await pool.connect();
  try{await c.query("begin");const r=await f(async(t,v)=>(await c.query(t,v)).rows);await c.query("commit");return r}
  catch(e){await c.query("rollback").catch(()=>{});throw e}
  finally{c.release()}
}

// Nome da conta admin nas contas. Tem uma linha em mechanics (owner), por isso recebe como os outros.
const OWNER="Tony";
const DUMMY="00:"+"00".repeat(32); // password impossível: por aqui ninguém entra
const SCHEMA=`begin;
select pg_advisory_xact_lock(727274);
create table if not exists mechanics(id serial primary key,name text not null,username text not null unique,pass text not null,active boolean not null default true,created_at timestamptz not null default now());
alter table mechanics add column if not exists deleted boolean not null default false;
create table if not exists sessions(token text primary key,mechanic_id int references mechanics(id) on delete cascade,admin_fp text,expires_at timestamptz not null);
create table if not exists jobs(id serial primary key,ref uuid not null unique,mechanic_id int references mechanics(id),lines jsonb not null,total bigint not null,created_at timestamptz not null default now());
alter table jobs alter column mechanic_id drop not null,drop column if exists client,drop column if exists discount,drop column if exists off; -- vazio = serviço feito pelo admin
create index if not exists jobs_mech on jobs(mechanic_id,created_at);
create table if not exists payments(id serial primary key,mechanic_id int not null references mechanics(id),billed bigint not null,amount bigint not null,created_at timestamptz not null default now());
alter table jobs add column if not exists payment_id int references payments(id) on delete set null;
alter table payments add column if not exists week date;
alter table jobs add column if not exists cost bigint; -- vazio = serviço anterior à divisão do lucro, conta tudo como lucro
alter table mechanics add column if not exists owner boolean not null default false;
create unique index if not exists mechanics_owner on mechanics(owner) where owner;
insert into mechanics(name,username,pass,owner) select '${OWNER}','#admin','${DUMMY}',true where not exists(select 1 from mechanics where owner);
update jobs set mechanic_id=(select id from mechanics where owner) where mechanic_id is null;
create table if not exists logs(id serial primary key,at timestamptz not null default now(),who text not null,action text not null,payment_id int not null,mechanic text not null,week date,jobs int not null,amount bigint not null);
insert into logs(at,who,action,payment_id,mechanic,jobs,amount) select p.created_at,'Admin','pago',p.id,m.name,(select count(*) from jobs where payment_id=p.id),p.amount from payments p join mechanics m on m.id=p.mechanic_id where not exists(select 1 from logs l where l.payment_id=p.id);
create table if not exists prices(id int primary key check(id=1),data jsonb not null);
insert into prices values(1,'{}') on conflict do nothing;
create table if not exists attempts(key text not null,at timestamptz not null default now());
create index if not exists attempts_key on attempts(key,at);
commit;`;
let ready;
const init=()=>ready??=pool.query(SCHEMA).catch(e=>{ready=null;throw e});

const sha=s=>createHash("sha256").update(s).digest("hex");
const same=(a,b)=>timingSafeEqual(Buffer.from(sha(a)),Buffer.from(sha(b)));
const kdf=promisify(scrypt);
const hash=async p=>{const salt=randomBytes(16).toString("hex");return salt+":"+(await kdf(p,salt,32)).toString("hex")};
const check=async(p,h)=>{const[salt,k]=h.split(":");return timingSafeEqual(await kdf(p,salt,32),Buffer.from(k,"hex"))};
// Mudar a password do admin na Vercel termina as sessões antigas do admin.
const adminFp=()=>sha("admin\0"+ADMIN_USER+"\0"+ADMIN_PASSWORD);

class Err extends Error{constructor(code,msg){super(msg);this.code=code}}
const COOKIE="__Host-bennys",DAYS=30;
const cookie=(v,age)=>`${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const token=req=>(req.headers.cookie||"").match(/(?:^|;\s*)__Host-bennys=([a-f0-9]{64})/)?.[1];

async function who(req){
  const t=token(req);
  if(!t)return null;
  const[r]=await q("select s.admin_fp,m.id,m.name,m.active from sessions s left join mechanics m on m.id=s.mechanic_id where s.token=$1 and s.expires_at>now()",[sha(t)]);
  if(!r)return null;
  if(r.admin_fp){
    if(r.admin_fp!==adminFp())return null;
    const[o]=await q("select id,name from mechanics where owner");
    return{role:"admin",id:o.id,name:o.name};
  }
  return r.active?{role:"mec",id:r.id,name:r.name}:null;
}
const str=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
const id=v=>{const n=Number(v);if(!Number.isInteger(n)||n<1||n>2147483647)throw new Err(400,"Pedido inválido.");return n};
const date=v=>{if(!v)return null;const d=new Date(v);if(isNaN(d))throw new Err(400,"Data inválida.");return d};
const password=v=>{if(typeof v!=="string"||v.length<8||v.length>200)throw new Err(400,"A password tem de ter pelo menos 8 caracteres.");return v};
const username=v=>{const u=str(v,40).toLowerCase();if(!/^[a-z0-9._-]{3,30}$/.test(u))throw new Err(400,"O utilizador tem de ter 3 a 30 letras sem acentos, números, ponto, - ou _.");if(u===ADMIN_USER.trim().toLowerCase())throw new Err(409,"Esse utilizador já existe.");return u};

// Semana de segunda a domingo, na hora de Lisboa. Devolve o dia da segunda-feira.
const week=c=>`date_trunc('week',${c} at time zone 'Europe/Lisbon')::date`;
const JOB="j.id,j.lines,j.total,j.cost,j.mechanic_id,j.created_at";
// Lucro de cada serviço. Um serviço com prejuízo não desconta nos outros.
const PROFIT="greatest(j.total-coalesce(j.cost,0),0)";
const prices=async()=>({...COSTS,...(await q("select data from prices where id=1"))[0].data});
const R={
  async "GET me"(c){return{prices:c.me?await prices():{},me:c.me&&{role:c.me.role,name:c.me.name}}},
  async "POST login"({b,req,res}){
    if(!ADMIN_USER.trim()||ADMIN_PASSWORD.length<8)throw new Err(503,"Falta configurar ADMIN_USER e ADMIN_PASSWORD (mínimo 8 caracteres) na Vercel.");
    const u=str(b.user,40).toLowerCase(),p=typeof b.pass==="string"?b.pass.slice(0,200):"";
    const ip=String(req.headers["x-real-ip"]||req.socket?.remoteAddress||"");
    const keys=["i:"+ip,"u:"+ip+":"+u];
    await q("delete from attempts where at<now()-interval '15 minutes'");
    await q("delete from sessions where expires_at<now()");
    // Conta a tentativa antes de verificar, para pedidos em paralelo não passarem o limite.
    await q("insert into attempts(key) select unnest($1::text[])",[keys]);
    const n=await q("select key,count(*)::int n from attempts where key=any($1) group by key",[keys]);
    if(n.some(x=>x.n>(x.key===keys[0]?40:8)))throw new Err(429,"Demasiadas tentativas. Espera 15 minutos.");
    let mech=null,ok;
    if(u===ADMIN_USER.trim().toLowerCase())ok=same(p,ADMIN_PASSWORD);
    else{
      [mech]=await q("select id,name,pass,active from mechanics where username=$1",[u]);
      ok=await check(p,mech?.pass||DUMMY)&&!!mech?.active;
    }
    if(!ok)throw new Err(401,"Utilizador ou password errados.");
    await q("delete from attempts where key=$1",[keys[1]]);
    const t=randomBytes(32).toString("hex");
    await q("insert into sessions(token,mechanic_id,admin_fp,expires_at) values($1,$2,$3,now()+make_interval(days=>$4))",[sha(t),mech?mech.id:null,mech?null:adminFp(),DAYS]);
    res.setHeader("Set-Cookie",cookie(t,DAYS*86400));
    return{prices:await prices(),me:mech?{role:"mec",name:mech.name}:{role:"admin",name:OWNER}};
  },
  async "POST logout"({req,res}){
    const t=token(req);
    if(t)await q("delete from sessions where token=$1",[sha(t)]);
    res.setHeader("Set-Cookie",cookie("",0));
    return{};
  },
  // Mecânico e admin
  async "GET prices"(){return{prices:await prices()}},
  async "POST job"({me,b}){
    if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.ref))throw new Err(400,"Pedido inválido.");
    // Sem await entre as duas linhas: outro pedido não pode trocar os preços a meio.
    const now=await prices();
    setPrices(now);
    const c=b.sale?calcSale(cleanSale(b.sale)):calc(clean(b.s));
    if(!c.lines.length)throw new Err(400,"Escolhe pelo menos um artigo.");
    if(c.total!==b.total)throw new Err(409,"Os preços mudaram. Confirma o novo total e regista outra vez.");
    await q("insert into jobs(ref,mechanic_id,lines,total,cost) values($1,$2,$3,$4,$5) on conflict(ref) do nothing",
      [b.ref,me.id,JSON.stringify(c.lines.map(l=>[l[0],l[1]])),c.total,c.cost]);
    return{total:c.total};
  },
  async "GET mine"({me,p}){
    const[t]=await q("select count(*)::int n,coalesce(sum(total),0)::bigint total from jobs where mechanic_id is not distinct from $1::int and created_at>=coalesce($2::timestamptz,'-infinity')",[me.id,date(p.get("from"))]);
    const[d]=await q(`select coalesce(sum(${PROFIT}),0)::bigint due from jobs j where mechanic_id=$1 and payment_id is null`,[me.id]);
    return{...t,due:share(d.due),jobs:await q(`select ${JOB} from jobs j where mechanic_id is not distinct from $1::int order by j.id desc limit 20`,[me.id])};
  },
  // Admin
  async "GET overview"({p}){
    const from=date(p.get("from"));
    return{mechanics:await q(`select m.id,m.name,m.username,m.active,m.deleted,m.owner,count(j.id)::int n,coalesce(sum(j.total),0)::bigint total,coalesce(sum(j.cost),0)::bigint cost,coalesce(sum(${PROFIT}),0)::bigint profit from mechanics m left join jobs j on j.mechanic_id=m.id and j.created_at>=coalesce($1::timestamptz,'-infinity') group by m.id having not m.deleted or count(j.id)>0 order by total desc,m.name`,[from])};
  },
  async "GET jobs"({p}){
    const m=p.get("mech"),bf=p.get("before");
    const jobs=await q(`select ${JOB},m.name mechanic from jobs j join mechanics m on m.id=j.mechanic_id where j.created_at>=coalesce($1::timestamptz,'-infinity') and ($2::int is null or m.id=$2) and ($3::int is null or j.id<$3) order by j.id desc limit 51`,
      [date(p.get("from")),m?id(m):null,bf?id(bf):null]);
    return{jobs:jobs.slice(0,50),more:jobs.length>50};
  },
  async "GET payouts"(){
    const due=await q(`select m.id,m.name,m.deleted,${week("j.created_at")}::text week,${week("j.created_at")}<${week("now()")} closed,count(*)::int n,sum(j.total)::bigint billed,sum(${PROFIT})::bigint profit from jobs j join mechanics m on m.id=j.mechanic_id where j.payment_id is null group by m.id,${week("j.created_at")} order by closed desc,week,billed desc,m.name`);
    return{due:due.map(d=>({...d,amount:share(d.profit)}))};
  },
  async "GET logs"({p}){
    const bf=p.get("before");
    const logs=await q("select l.id,l.at,case when l.who in ('Admin',$2) then $3 else l.who end who,l.action,l.mechanic,l.week::text,l.jobs,l.amount,p.id payment from logs l left join payments p on p.id=l.payment_id and l.action='pago' where $1::int is null or l.id<$1 order by l.id desc limit 31",[bf?id(bf):null,ADMIN_USER,OWNER]);
    return{logs:logs.slice(0,30),more:logs.length>30};
  },
  // Só se pagam semanas fechadas. Se o valor mudou desde que o admin viu a tabela, recusa.
  async "POST pay"({me,b}){
    const m=id(b.id),w=str(b.week,10);
    if(!/^\d{4}-\d\d-\d\d$/.test(w))throw new Err(400,"Pedido inválido.");
    await tx(async q=>{
      const[k]=await q("select name from mechanics where id=$1 for update",[m]);
      const jobs=await q(`select j.id,j.total,${PROFIT} profit from jobs j where mechanic_id=$1 and payment_id is null and ${week("created_at")}::text=$2 and ${week("created_at")}<${week("now()")} for update`,[m,w]);
      const billed=jobs.reduce((a,j)=>a+j.total,0),amount=share(jobs.reduce((a,j)=>a+j.profit,0));
      if(!jobs.length||billed!==b.billed||amount!==b.amount)throw new Err(409,"O valor mudou entretanto. Fecha esta janela e atualiza a página.");
      const[p]=await q("insert into payments(mechanic_id,billed,amount,week) values($1,$2,$3,$4) returning id",[m,billed,amount,w]);
      await q("update jobs set payment_id=$1 where id=any($2::int[])",[p.id,jobs.map(j=>j.id)]);
      await q("insert into logs(who,action,payment_id,mechanic,week,jobs,amount) values($1,'pago',$2,$3,$4,$5,$6)",[me.name,p.id,k.name,w,jobs.length,amount]);
    });
    return{};
  },
  async "POST unpay"({me,b}){
    await tx(async q=>{
      const r=await q("insert into logs(who,action,payment_id,mechanic,week,jobs,amount) select $1,'anulado',p.id,m.name,p.week,(select count(*) from jobs where payment_id=p.id),p.amount from payments p join mechanics m on m.id=p.mechanic_id where p.id=$2 for update of p returning id",[me.name,id(b.id)]);
      if(!r.length)throw new Err(409,"Este pagamento já foi anulado.");
      await q("delete from payments where id=$1",[id(b.id)]);
    });
    return{};
  },
  async "POST prices"({b}){
    const ch=b.changes;
    if(!ch||typeof ch!=="object"||Array.isArray(ch))throw new Err(400,"Pedido inválido.");
    return tx(async q=>{
      const[{data}]=await q("select data from prices where id=1 for update"),next={...data,...ch},bad=checkPrices(next);
      if(bad)throw new Err(400,bad);
      await q("update prices set data=$1 where id=1",[JSON.stringify(next)]);
      return{prices:{...COSTS,...next}};
    });
  },
  async "POST mechanic"({b}){
    const name=str(b.name,40);
    if(!name)throw new Err(400,"Escreve o nome do mecânico.");
    const u=username(b.user),h=await hash(password(b.pass));
    const r=await q("insert into mechanics(name,username,pass) values($1,$2,$3) on conflict(username) do nothing returning id",[name,u,h]);
    if(!r.length)throw new Err(409,"Esse utilizador já existe.");
    return{};
  },
  async "POST password"({b}){
    const h=await hash(password(b.pass)),m=id(b.id);
    if(!(await q("update mechanics set pass=$2 where id=$1 and not deleted and not owner returning id",[m,h])).length)throw new Err(404,"Mecânico não encontrado.");
    await q("delete from sessions where mechanic_id=$1",[m]);
    return{};
  },
  async "POST active"({b}){
    const m=id(b.id);
    if(!(await q("update mechanics set active=$2 where id=$1 and not deleted and not owner returning id",[m,b.active===true])).length)throw new Err(404,"Mecânico não encontrado.");
    if(b.active!==true)await q("delete from sessions where mechanic_id=$1",[m]);
    return{};
  },
  // A conta desaparece e o utilizador fica livre; o nome e os serviços ficam para os totais baterem certo.
  async "POST delmech"({b}){
    const m=id(b.id);
    if(!(await q("update mechanics set deleted=true,active=false,username='#'||id,pass=$2 where id=$1 and not deleted and not owner returning id",[m,DUMMY])).length)throw new Err(404,"Mecânico não encontrado.");
    await q("delete from sessions where mechanic_id=$1",[m]);
    return{};
  },
  async "POST deljob"({b}){await q("delete from jobs where id=$1",[id(b.id)]);return{}}
};
const NEED={"GET me":null,"POST login":null,"POST logout":null,"POST job":"any","GET mine":"any","GET prices":"any"}; // o resto é só admin

export default async function handler(req,res){
  let code=200,out;
  try{
    if(!pool)throw new Err(503,"Falta ligar a base de dados na Vercel.");
    const p=new URL(req.url,"http://x").searchParams,key=req.method+" "+p.get("r");
    if(!Object.hasOwn(R,key))throw new Err(404,"Não existe.");
    let b={};
    if(req.method==="POST"){
      // Exigir JSON impede formulários de outros sites.
      if(!/^application\/json/i.test(req.headers["content-type"]||""))throw new Err(415,"Pedido inválido.");
      try{b=req.body}catch{throw new Err(400,"Pedido inválido.")}
      if(!b||typeof b!=="object")b={};
    }
    await init();
    const need=key in NEED?NEED[key]:"admin",me=await who(req);
    if(need&&!me)throw new Err(401,"A sessão terminou. Entra outra vez.");
    if(need&&need!=="any"&&me.role!==need)throw new Err(403,"Sem permissão.");
    out=await R[key]({req,res,p,b,me});
  }catch(e){
    if(e instanceof Err){code=e.code;out={error:e.message}}
    else{console.error(e);code=500;out={error:"Erro no servidor. Tenta outra vez."}}
  }
  res.statusCode=code;
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  res.end(JSON.stringify(out));
}
