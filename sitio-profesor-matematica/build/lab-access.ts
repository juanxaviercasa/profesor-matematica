const academy = "https://academia.sistemazenit.com";
const cookieName = "__Host-zenit-lab";
const digest = async (s:string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
const headers = {"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
function login(){
  return new Response(null,{status:303,headers:{...headers,Location:academy+"/aula"}});
}
export async function guardLab(request:Request,db?:D1Database){
  const url=new URL(request.url);
  let path=url.pathname;
  try{ for(let i=0;i<3&&path.includes("%");i++)path=decodeURIComponent(path); }
  catch{return new Response(null,{status:400})}
  if(!path.toLowerCase().includes("/laboratorio"))return false;
  if(!db)return login();
  const now=Date.now();
  if(path==="/laboratorio/entrada"&&request.method==="POST"){
    if(request.headers.get("Origin")!==academy)return login();
    const value=(await request.formData()).get("ticket");
    if(typeof value!=="string"||!/^[a-f0-9]{40}$/.test(value))return login();
    const key=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
    const issued=await db.prepare("UPDATE lab_pass SET hash=?,expires=? WHERE hash=? AND expires>? AND parent IN (SELECT hash FROM sessions WHERE expires>?)")
      .bind(await digest(key),now+86400000,await digest(value),now,now).run();
    if(!issued.meta.changes)return login();
    return new Response(null,{status:303,headers:{...headers,Location:"/laboratorio","Set-Cookie":cookieName+"="+key+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400"}});
  }
  const key=request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-zenit-lab=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(!key)return login();
  const day=new Date().toLocaleDateString("sv-SE",{timeZone:"America/Lima"});
  const allowed=await db.prepare("SELECT 1 FROM lab_pass l JOIN sessions s ON s.hash=l.parent WHERE l.hash=? AND l.expires>? AND s.expires>? AND (s.email='@admin' OR EXISTS(SELECT 1 FROM grants g WHERE g.email=s.email AND g.untilDate>=?))")
    .bind(await digest(key),now,now,day).first();
  return allowed?true:login();
}
