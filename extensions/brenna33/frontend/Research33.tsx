"use client";
import { useState } from "react";
type Feature = {id:number;name:string;implemented_support:string;remaining_gate:string};
export default function Research33({apiBase="http://localhost:8000/research33/api/v2/research33"}:{apiBase?:string}) {
 const [features,setFeatures]=useState<Feature[]>([]),[result,setResult]=useState<unknown>(null),[error,setError]=useState("");
 const [operation,setOperation]=useState("/resources"),[payload,setPayload]=useState(""),[busy,setBusy]=useState(false);
 async function request(path:string,body?:unknown):Promise<unknown>{
  const csrf=document.cookie.split("; ").find(c=>c.startsWith("brenna_csrf="))?.split("=")[1]??"";
  const response=await fetch(apiBase+path,{credentials:"include",cache:"no-store",method:body===undefined?"GET":"POST",headers:{"Content-Type":"application/json","X-CSRF-Token":csrf},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const value:unknown=await response.json();
  if(!response.ok){const detail=value as {detail?:unknown};throw Error(typeof detail.detail==="string"?detail.detail:JSON.stringify(value));}
  return value;
 }
 async function run(path:string,body?:unknown){setBusy(true);setError("");try{const value=await request(path,body);setResult(value);if(path==="/features")setFeatures(value as Feature[]);}catch(e){setError(e instanceof Error?e.message:"Request failed");}finally{setBusy(false);}}
 return <main style={{maxWidth:1200,margin:"auto",padding:24,fontFamily:"system-ui",lineHeight:1.6}}><p>BRENNAAI / RESEARCH EXPANSION</p><h1>Evidence and research desk</h1><p>Research and simulation only. Existing session authentication and CSRF apply.</p><nav style={{display:"flex",gap:12,flexWrap:"wrap"}}>{[["/features","33 ideas"],["/resources","Records"],["/integrity","Integrity"],["/export","Export"]].map(([path,title])=><button key={path} disabled={busy} onClick={()=>run(path)}>{title}</button>)}</nav>{error&&<p role="alert">{error}</p>}<section style={{marginTop:24,display:"grid",gap:12}}><label>Versioned operation path<input style={{display:"block",width:"100%",padding:12}} value={operation} onChange={e=>setOperation(e.target.value)}/></label><label>JSON body for POST; leave blank for GET<textarea style={{display:"block",width:"100%",minHeight:180,padding:12}} value={payload} onChange={e=>setPayload(e.target.value)} placeholder="Use the included API examples. Enter financial values as decimal strings."/></label><button disabled={busy} onClick={()=>{try{void run(operation,payload.trim()?JSON.parse(payload):undefined);}catch{setError("Invalid JSON");}}}>{busy?"Running…":"Run research operation"}</button></section><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",padding:20,border:"1px solid #6b7280",maxHeight:600,overflow:"auto"}}>{result===null?"No request performed.":JSON.stringify(result,null,2)}</pre>{features.map(f=><article key={f.id} style={{padding:"16px 0",borderBottom:"1px solid #6b7280"}}><h2>{f.id}. {f.name}</h2><p>{f.implemented_support}</p><p>Remaining gate: {f.remaining_gate}</p></article>)}</main>;
}
