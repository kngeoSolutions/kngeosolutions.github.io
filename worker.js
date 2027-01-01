// Serveur de paiement Sama Carte (Cloudflare Worker). Secrets : PAY_KEY, SIGN_KEY
const SITE='https://kngeosolutions.github.io',API='https://apps.orvlabs.com/v1/payments',PRIX='2300';
const REF=/^KN-[NWR]\d+-[\d.]+-[A-Z0-9]+$/;
const rep=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json','access-control-allow-origin':SITE,'access-control-allow-headers':'content-type','access-control-allow-methods':'GET,POST'}});
export default{async fetch(req,env){
 const url=new URL(req.url);
 if(req.method==='OPTIONS')return rep({});
 const auth={Authorization:'Bearer '+env.PAY_KEY};
 try{
  if(req.method==='POST'&&url.pathname==='/pay'){
   const{ref,rail,phone}=await req.json();
   if(!REF.test(ref)||!['sn_wave','sn_orange'].includes(rail)||!/^7\d{8}$/.test(phone))return rep({error:'Données invalides'},400);
   const r=await fetch(API,{method:'POST',headers:{...auth,'content-type':'application/json','Idempotency-Key':crypto.randomUUID()},
    body:JSON.stringify({amount:PRIX,currency:'XOF',rail,merchant_reference:ref,return_url:SITE+'/cartes-test.html',customer_phone:phone})});
   const p=await r.json();
   if(!r.ok){console.log(r.status,JSON.stringify(p));return rep({error:'Paiement refusé par 221 Pay ('+r.status+')'},502)}
   return rep({id:p.id,url:p.checkout_url||null,action:p.next_action||null});
  }
  if(url.pathname==='/verify'){
   const id=url.searchParams.get('id')||'',ref=url.searchParams.get('ref')||'';
   if(!/^[\w-]+$/.test(id)||!REF.test(ref))return rep({error:'Données invalides'},400);
   const r=await fetch(API+'/'+id,{headers:auth});const p=await r.json();
   if(!r.ok||p.status!=='confirmed'||p.merchant_reference!==ref||String(p.amount)!==PRIX||p.currency!=='XOF')return rep({paid:false,status:p.status||null});
   const k=await crypto.subtle.importKey('jwk',JSON.parse(env.SIGN_KEY),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
   const b=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},k,new TextEncoder().encode(ref));
   return rep({paid:true,code:btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')});
  }
  return rep({error:'Introuvable'},404);
 }catch(e){console.log(e.message);return rep({error:'Erreur du serveur'},500)}
}};
