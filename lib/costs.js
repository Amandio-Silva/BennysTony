// Custo de cada peça, por nível. Fica no servidor: só quem entra na conta o recebe.
// O admin muda-os no separador Preços; os que ele mudou ficam na base de dados.
// O que não está aqui (nitro e desmanche) começa por preencher.
const C={
  motor:[30000,50000,70000,90000],freios:[25000,30000,35000],transm:[25000,30000,35000],susp:[20000,25000,30000,35000],turbo:25000,ar:11000000,
  carro:[30000,60000,90000,120000,150000],pneus:1000000,
  aero:5000,pdiant:5000,ptras:4000,saias:4000,escape:3000,chassi:3000,grelha:4000,capo:3000,plama:4000,teto:5000,
  pintura:9000,decal:5000,vidro:3000,rodas:10000,placa:1000,
  xenon:10000,neon:10000,buzina:2000,extras:25000
};
export const COSTS=Object.fromEntries(Object.entries(C).flatMap(([id,c])=>[c].flat().map((v,i)=>["cost."+id+"."+(i+1),v])));
