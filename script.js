'use strict';
const $=id=>document.getElementById(id);
document.documentElement.classList.add('js');

/* Menu */
const btn=document.querySelector('.menu-toggle'),nav=$('navigation');
function menu(open){nav.classList.toggle('open',open);btn.setAttribute('aria-expanded',String(open))}
btn.addEventListener('click',()=>menu(!nav.classList.contains('open')));
nav.addEventListener('click',e=>{if(e.target.closest('a'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){menu(false);btn.focus()}});

/* Formulaires Netlify : la page de confirmation ne s'affiche que si le serveur accepte l'envoi */
document.querySelectorAll('form[data-ajax]').forEach(form=>form.addEventListener('submit',async e=>{
  e.preventDefault();
  const b=form.querySelector('[type=submit]'),s=form.querySelector('.form-status'),label=b.textContent;
  b.disabled=true;b.textContent='Envoi en cours…';s.textContent='';
  try{
    const r=await fetch(form.getAttribute('action'),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(form)).toString()});
    if(!r.ok)throw new Error(r.status);
    location.assign(form.getAttribute('action'));
  }catch(err){
    b.disabled=false;b.textContent=label;
    s.textContent='L’envoi a échoué. Vos informations restent dans le formulaire : réessayez, ou écrivez-nous à khadim70.ndiaye@ucad.edu.sn ou sur WhatsApp au +221 77 047 03 31.';
  }
}));

/* UTM <-> WGS84 (Transverse Mercator, séries de Krüger) */
const A=6378137,F=1/298.257223563,n=F/(2-F),R=A/(1+n)*(1+n*n/4+n**4/64),E=Math.sqrt(F*(2-F)),K=0.9996,rad=Math.PI/180;
const al=[n/2-2*n*n/3+5*n**3/16,13*n*n/48-3*n**3/5,61*n**3/240],be=[n/2-2*n*n/3+37*n**3/96,n*n/48+n**3/15,17*n**3/480],de=[2*n-2*n*n/3-2*n**3,7*n*n/3-8*n**3/5,56*n**3/15];
function toUTM(lat,lon,zone){
  const p=lat*rad,l=(lon-(zone*6-183))*rad,t=Math.sinh(Math.atanh(Math.sin(p))-E*Math.atanh(E*Math.sin(p)));
  const x=Math.atan2(t,Math.cos(l)),y=Math.atanh(Math.sin(l)/Math.sqrt(1+t*t));
  let X=x,Y=y;al.forEach((a,i)=>{const j=2*(i+1);X+=a*Math.sin(j*x)*Math.cosh(j*y);Y+=a*Math.cos(j*x)*Math.sinh(j*y)});
  return [500000+K*R*Y,K*R*X];
}
function toWGS(e,no,zone){
  const x=no/(K*R),y=(e-500000)/(K*R);let X=x,Y=y;
  be.forEach((b,i)=>{const j=2*(i+1);X-=b*Math.sin(j*x)*Math.cosh(j*y);Y-=b*Math.cos(j*x)*Math.sinh(j*y)});
  const c=Math.asin(Math.sin(X)/Math.cosh(Y));let p=c;de.forEach((d,i)=>p+=d*Math.sin(2*(i+1)*c));
  return [p/rad,zone*6-183+Math.atan2(Math.sinh(Y),Math.cos(X))/rad];
}
const num=v=>{const s=String(v).replace(/\s/g,'').replace(',','.');return s===''?NaN:Number(s)};
if($('convert-utm')){
  const msg=t=>$('coord-status').textContent=t;
  $('convert-utm').addEventListener('click',()=>{
    const lat=num($('lat').value),lon=num($('lon').value),z=Number($('utm-zone').value),c=z*6-183;
    if(!(lat>=0&&lat<=84&&Math.abs(lon-c)<=9)){msg('Saisissez une latitude nord et une longitude compatible avec la zone '+z+'N (longitude négative à l’ouest).');return}
    const [e,no]=toUTM(lat,lon,z);$('utm-e').value=e.toFixed(2);$('utm-n').value=no.toFixed(2);
    msg('UTM '+z+'N : E '+e.toFixed(2)+' m, N '+no.toFixed(2)+' m.'+(Math.abs(lon-c)>3?' Attention : ce point est hors du fuseau choisi.':''));
  });
  $('convert-wgs').addEventListener('click',()=>{
    const e=num($('utm-e').value),no=num($('utm-n').value),z=Number($('utm-zone').value);
    if(!(e>=100000&&e<=900000&&no>=0&&no<=9400000)){msg('Saisissez un Est (100 000 à 900 000) et un Nord valides, en mètres.');return}
    const [lat,lon]=toWGS(e,no,z);$('lat').value=lat.toFixed(7);$('lon').value=lon.toFixed(7);
    msg('WGS84 : latitude '+lat.toFixed(7)+', longitude '+lon.toFixed(7)+'.');
  });
}

/* Lecture des fichiers : CSV, KML, GeoJSON */
function parseCSV(txt){
  txt=txt.replace(/^\uFEFF/,'');
  const first=txt.split(/\r?\n/)[0],d=[';','\t',','].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
  const rows=[[]];let cell='',q=false;
  for(let i=0;i<txt.length;i++){const c=txt[i];
    if(q){if(c==='"'){if(txt[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"')q=true;
    else if(c===d){rows.at(-1).push(cell);cell=''}
    else if(c==='\n'){rows.at(-1).push(cell);cell='';rows.push([])}
    else if(c!=='\r')cell+=c}
  rows.at(-1).push(cell);
  const h=rows.shift().map(x=>x.trim().toLowerCase());
  const ia=h.findIndex(x=>['lat','latitude','y'].includes(x)),io=h.findIndex(x=>['lon','lng','long','longitude','x'].includes(x));
  if(ia<0||io<0)throw new Error('le CSV doit avoir des colonnes latitude et longitude (ou lat et lon).');
  const features=rows.map(r=>[num(r[io]??''),num(r[ia]??'')]).filter(([x,y])=>Math.abs(x)<=180&&Math.abs(y)<=90).map(c=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:c}}));
  return {type:'FeatureCollection',features};
}
function parseKML(txt){
  const x=new DOMParser().parseFromString(txt,'text/xml');
  if(x.getElementsByTagName('parsererror').length)throw new Error('fichier KML illisible.');
  const all=(el,t)=>[...el.getElementsByTagNameNS('*',t)];
  const coords=el=>(all(el,'coordinates')[0]?.textContent||'').trim().split(/\s+/).map(s=>s.split(',').slice(0,2).map(Number)).filter(c=>c.length===2&&c.every(Number.isFinite));
  const features=[],add=g=>features.push({type:'Feature',properties:{},geometry:g});
  all(x,'Point').forEach(p=>{const c=coords(p);if(c[0])add({type:'Point',coordinates:c[0]})});
  all(x,'LineString').forEach(p=>{const c=coords(p);if(c.length>1)add({type:'LineString',coordinates:c})});
  all(x,'Polygon').forEach(p=>{const rings=[...all(p,'outerBoundaryIs'),...all(p,'innerBoundaryIs')].map(coords).filter(r=>r.length>2);if(rings.length)add({type:'Polygon',coordinates:rings})});
  return {type:'FeatureCollection',features};
}
let show=null;
if($('geo-file'))$('geo-file').addEventListener('change',async e=>{
  const f=e.target.files[0],s=$('file-status');if(!f)return;
  try{
    if(f.size>5e6)throw new Error('fichier trop lourd (5 Mo maximum).');
    const t=await f.text(),name=f.name.toLowerCase();
    const g=name.endsWith('.csv')?parseCSV(t):name.endsWith('.kml')?parseKML(t):JSON.parse(t);
    if(!g||!/^(FeatureCollection|Feature|GeometryCollection|(Multi)?(Point|LineString|Polygon))$/.test(g.type))throw new Error('format non reconnu.');
    if(g.type==='FeatureCollection'&&!g.features?.length)throw new Error('aucune géométrie exploitable.');
    if(!show)throw new Error('la carte n’est pas chargée.');
    show(g);s.textContent='Affiché : '+f.name+'. Le fichier n’a pas été téléversé.';
  }catch(err){s.textContent='Erreur : '+(err instanceof SyntaxError?'fichier illisible.':err.message)}
  e.target.value='';
});

/* Carte */
if($('map')){
  const status=$('map-status');
  if(!window.L){status.textContent='La carte n’a pas pu être chargée. Vérifiez votre connexion puis rechargez la page.';
    document.querySelectorAll('.map-actions button').forEach(b=>b.disabled=true)}
  else{
    const map=L.map('map',{scrollWheelZoom:false}).setView([14.7167,-17.4677],11);
    const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; contributeurs OpenStreetMap'}).addTo(map);
    const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles &copy; Esri'});
    const style={color:'#0B3D2E',weight:3,fillColor:'#D4AF37',fillOpacity:.25},dot={radius:5,color:'#0B3D2E',fillColor:'#D4AF37',fillOpacity:1,weight:2};
    let mode=null,pts=[],measure=L.layerGroup().addTo(map),layer=null;
    const reset=()=>{pts=[];measure.clearLayers()};
    const base=(on,off,a,b)=>{map.removeLayer(off);on.addTo(map);$(a).classList.add('active');$(b).classList.remove('active')};
    $('basemap-osm').onclick=()=>base(osm,sat,'basemap-osm','basemap-sat');
    $('basemap-sat').onclick=()=>base(sat,osm,'basemap-sat','basemap-osm');
    $('measure-distance').onclick=()=>{reset();mode='d';status.textContent='Distance : touchez la carte pour ajouter des points.'};
    $('measure-area').onclick=()=>{reset();mode='a';status.textContent='Surface : touchez au moins trois sommets.'};
    $('clear-map').onclick=()=>{reset();mode=null;if(layer){map.removeLayer(layer);layer=null}status.textContent='Carte effacée.'};
    function area(p){let s=0;p.forEach((a,i)=>{const b=p[(i+1)%p.length];s+=(b.lng-a.lng)*rad*(2+Math.sin(a.lat*rad)+Math.sin(b.lat*rad))});return Math.abs(s*A*A/2)}
    map.on('click',e=>{
      if(!mode)return;pts.push(e.latlng);measure.clearLayers();
      if(mode==='d'){L.polyline(pts,{...style,dashArray:'6 6'}).addTo(measure);
        let t=0;for(let i=1;i<pts.length;i++)t+=map.distance(pts[i-1],pts[i]);
        status.textContent='Distance : '+(t>=1000?(t/1000).toFixed(2)+' km':t.toFixed(1)+' m')}
      else if(pts.length>2){L.polygon(pts,style).addTo(measure);const s=area(pts);
        status.textContent='Surface approximative : '+(s>=1e6?(s/1e6).toFixed(3)+' km²':s>=1e4?(s/1e4).toFixed(2)+' ha':s.toFixed(0)+' m²')}
      else status.textContent='Ajoutez des sommets (3 minimum).';
      pts.forEach(p=>L.circleMarker(p,dot).addTo(measure));
    });
    show=g=>{const l=L.geoJSON(g,{style,pointToLayer:(f,ll)=>L.circleMarker(ll,dot)});
      if(!l.getBounds().isValid())throw new Error('aucune géométrie exploitable.');
      if(layer)map.removeLayer(layer);layer=l.addTo(map);map.fitBounds(l.getBounds(),{padding:[20,20],maxZoom:16});status.textContent='Couche affichée.'};
  }
}

/* Sur GitHub Pages (pas de Netlify Forms), les formulaires passent par WhatsApp */
if(location.hostname.endsWith('.github.io')){
  document.addEventListener('submit',e=>{
    const f=e.target;e.preventDefault();e.stopPropagation();
    const skip=['form-name','subject','bot-field'];
    if(f.elements['bot-field']?.value)return;
    const lines=[...new FormData(f)].filter(([k,v])=>!skip.includes(k)&&!k.startsWith('consentement')&&v).map(([k,v])=>k+' : '+v);
    const url='https://wa.me/221770470331?text='+encodeURIComponent('KN GeoSolutions - '+f.getAttribute('name')+'\n'+lines.join('\n'));
    let s=f.querySelector('.form-status');
    if(!s){s=document.createElement('p');s.className='form-status';f.append(s)}
    
    s.textContent='WhatsApp va s’ouvrir : touchez Envoyer pour nous transmettre votre message. ';
    const a=document.createElement('a');a.href=url;a.textContent='Ouvrir WhatsApp';s.append(a);
    location.href=url;
  },true);
}
;document.querySelectorAll('.footer a[href*="wa.me"]').forEach(function (w) {
  if (w.parentNode.querySelector('a[href*="linkedin.com"]')) return;
  var a = document.createElement('a');
  a.href = 'https://www.linkedin.com/in/khadim-ndiaye-61768b258';
  a.target = '_blank';
  a.rel = 'noopener me';
  a.textContent = 'LinkedIn ↗';
  w.after(a);
});
;(function () {
  var F = 'https://forms.gle/zEb5uELdi8aVubZu7';
  document.querySelectorAll('form').forEach(function (f) {
    var champs = f.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([name=bot-field]), select, textarea');
    if (champs.length !== 1 || champs[0].type !== 'email') return;
    var a = document.createElement('a');
    a.href = F;
    a.className = 'btn btn-dark';
    a.textContent = 'S’inscrire à la newsletter';
    f.replaceWith(a);
  });
  document.querySelectorAll('p').forEach(function (p) {
    if (p.textContent.indexOf('liste d’attente') > -1) p.textContent = 'Votre adresse est enregistrée après l’envoi du formulaire.';
  });
})();
/* Formulaires vers info@kngeosolutions.com (via FormSubmit) */
;(function () {
  var MAIL = 'info@kngeosolutions.com', ANCIEN = 'khadim70.ndiaye@ucad.edu.sn';
  document.querySelectorAll('a[href^="mailto:' + ANCIEN + '"]').forEach(function (a) {
    a.href = a.getAttribute('href').replace(ANCIEN, MAIL);
    a.textContent = a.textContent.replace(ANCIEN, MAIL);
  });
  if (location.hostname.endsWith('.github.io')) return;
  document.addEventListener('submit', async function (e) {
    var f = e.target;
    if (!f.matches('form[data-netlify], form[data-ajax]')) return;
    e.preventDefault();
    e.stopPropagation();
    var d = new FormData(f);
    if (d.get('bot-field')) return;
    d.delete('bot-field');
    d.delete('form-name');
    d.set('_subject', d.get('subject') || 'Message du site KN GeoSolutions');
    d.delete('subject');
    var b = f.querySelector('[type=submit]'), s = f.querySelector('.form-status');
    if (!s) { s = document.createElement('p'); s.className = 'form-status'; f.append(s); }
    if (b) b.disabled = true;
    s.textContent = 'Envoi en cours…';
    try {
      var r = await fetch('https://formsubmit.co/ajax/' + MAIL, { method: 'POST', headers: { Accept: 'application/json' }, body: d });
      var j = await r.json();
      if (!r.ok || String(j.success) !== 'true') throw new Error(j.message);
      f.reset();
      s.textContent = 'Merci, votre message a bien été envoyé.';
    } catch (err) {
      s.textContent = 'L’envoi a échoué. Écrivez-nous à ' + MAIL + ' ou sur WhatsApp au +221 77 047 03 31.';
    }
    if (b) b.disabled = false;
  }, true);
})();
