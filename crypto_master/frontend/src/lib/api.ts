export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export function csrf(): string {
  if (typeof document === "undefined") return "";
  return document.cookie.split("; ").find(v => v.startsWith("brenna_csrf="))?.split("=")[1] ?? "";
}
export async function api<T>(path:string, body?:unknown):Promise<T> {
 const response = await fetch(API+"/api/v1"+path,{
  credentials:"include", cache:"no-store",
  ...(body!==undefined?{method:"POST",body:JSON.stringify(body)}:{}),
  headers:{"Content-Type":"application/json","X-CSRF-Token":csrf()}
 });
 if (!response.ok) {
  const detail: {detail?:string} = await response.json().catch(()=>({}));
  throw new Error(detail.detail ?? `Request failed (${response.status})`);
 }
 return await response.json() as T;
}
export type Row = Record<string,unknown>;
export type Summary = {mode:string;regime:string;candles:Row[];options:Row[];prediction_markets:Row[];stablecoins:Row[];degraded_feeds:string[];delay_minutes:number;btc_vpin:string|null;eth_vpin:string|null;disclaimer:string};
export type User = {email:string;tier:string;role:string;mfa_enabled:boolean;subscription_status:string};
