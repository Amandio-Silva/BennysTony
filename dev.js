// Servidor só para testar no computador: npm run dev
import http from "node:http";
import {readFile,readdir} from "node:fs/promises";
import handler from "./api/index.js";
const T={html:"text/html; charset=utf-8",js:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",svg:"image/svg+xml",png:"image/png",woff2:"font/woff2"};
const F=await readdir("public");
const H=JSON.parse(await readFile("vercel.json")).headers[0].headers;
http.createServer(async(req,res)=>{
  for(const h of H)res.setHeader(h.key,h.value);
  const path=new URL(req.url,"http://x").pathname;
  if(path==="/api"){
    let t="";for await(const c of req)t+=c;
    Object.defineProperty(req,"body",{get:()=>t?JSON.parse(t):undefined});
    return handler(req,res);
  }
  const f=path.slice(1)||"index.html";
  if(!F.includes(f)){res.statusCode=404;return res.end()}
  res.setHeader("Content-Type",T[f.split(".").pop()]);res.end(await readFile("public/"+f));
}).listen(3000,"127.0.0.1",()=>console.log("http://localhost:3000"));
