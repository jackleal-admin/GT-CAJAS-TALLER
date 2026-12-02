// ══════════ GT Asistencia — sistema unificado (PROTOTIPO) ══════════
// Envuelve la app Nómina semanal: una sola entrada (rostro o código) y, según quién entra:
//   · Jack y residentes: barra lateral con Hoy, Nómina semanal y Reposiciones (los módulos de siempre,
//     tal cual), Confirmar horas, Registro exacto, Autorizaciones, Trabajadores, Reportes, Modo checador…
//   · Trabajadores: solo su asistencia (entrada/salida, vacaciones, préstamos).
// Las checadas llenan solas la captura de Nómina (semanas/{w}/dias) con las reglas de horario.
// En el prototipo todo vive en este navegador (Firebase simulado + localStorage). Seguridad: pendiente.
(function(){
'use strict';
if(window.GTAsistencia)return;

/* ═════════ Utilidades ═════════ */
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const DIA=864e5,Y0=new Date(2026,0,1).getTime();
const DIAS_SEM=['Jue','Vie','Sáb','Dom','Lun','Mar','Mié'];
const hhmm=t=>new Date(t).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',hour12:false});
const hhmmss=t=>new Date(t).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const fCorta=t=>new Date(t).toLocaleDateString('es-MX',{day:'numeric',month:'short'});
const fDia=t=>new Date(t).toLocaleDateString('es-MX',{weekday:'short',day:'numeric',month:'short'});
const fLarga=t=>new Date(t).toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const fHoy=t=>new Date(t).toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'});
const iso=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const deIso=s=>{const[a,m,d]=s.split('-').map(Number);return new Date(a,m-1,d).getTime();};
const dinero=n=>(+n||0).toLocaleString('es-MX',{style:'currency',currency:'MXN'});
const fmtH=h=>{const m=Math.round(h*60);return Math.floor(m/60)+':'+String(m%60).padStart(2,'0');};
const fmtMin=m=>m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min';
const medianoche=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime();};
const semanaDe=t=>Math.floor((medianoche(t)-Y0)/DIA/7+1e-9)+1;
const inicioSemana=n=>{const d=new Date(Y0);d.setDate(d.getDate()+(n-1)*7);return d.getTime();};
const diaDeSemana=t=>Math.round((medianoche(t)-inicioSemana(semanaDe(t)))/DIA);
// Semana activa: la que terminó el miércoles se revisa hasta el viernes a las 6 pm; a esa hora se cierra y se abre la semana en curso
const cierreSemana=n=>inicioSemana(n+1)+DIA+18*3600e3;
const semanaActiva=()=>{const n=semanaDe(Date.now());return Date.now()<cierreSemana(n-1)?n-1:n;};
const fSem=t=>new Date(t).toLocaleDateString('es-MX',{weekday:'short',day:'numeric',month:'short'}).replace('.','');
const enHora=(t,hm)=>{const[h,m]=hm.split(':').map(Number),d=new Date(t);d.setHours(h,m,0,0);return d.getTime();};
async function sha(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
const hashCodigo=cod=>sha('gt-codigo:'+String(cod).trim()); // el código identifica a la persona: es único
// Los nombres del catálogo van con apellidos primero (APELLIDO APELLIDO NOMBRE); los de dos palabras, nombre primero
const primerNombre=n=>{const p=String(n||'').trim().split(/\s+/);return p.length>=3?p[2]:p[0]||'';};
const titulo=s=>String(s||'').toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase());

/* ═════════ Íconos (trazos simples) ═════════ */
const IC={
  inicio:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  hoy:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  nomina:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.2c2.9.3 5 2.6 5 5.8"/>',
  repo:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  confirmar:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
  registro:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  autoriza:'<path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trab:'<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="11" r="2.3"/><path d="M5.8 16.5c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10h3.5M14.5 13.5h3.5"/>',
  reporte:'<path d="M5 20V10M10 20V4M15 20v-8M20 20v-5"/>',
  kiosco:'<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><circle cx="12" cy="10" r="3"/><path d="M9 17h6"/>',
  ajustes:'<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  solic:'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>',
  cara:'<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="9.5" cy="10" r=".6"/><circle cx="14.5" cy="10" r=".6"/><path d="M9.5 15c1.4 1 3.6 1 5 0"/>',
  salir:'<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4M6 12h10"/>',
  mas:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  sol:'<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.8 1.8M17.2 17.2L19 19M5 19l1.8-1.8M17.2 6.8L19 5"/>',
  dinero:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/>',
  lista:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  abierto:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 7.6-1.7"/>',
  cerrado:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  alerta:'<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
};
const ico=(n,s=20)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]||''}</svg>`;

/* ═════════ Conexión con Nómina / Reposiciones ═════════ */
const NOM=()=>window.__NOMINA||null;
const F=()=>{const n=NOM();return n&&n.F;};
const DBF=()=>{const n=NOM();return n&&n.db;};
const sesionNomina=()=>{const n=NOM();return !!(n&&n.state&&n.state.uid&&n.state.resId&&!['login','pin','setpin','loading'].includes(n.state.step));};
const yoNomina=()=>{const n=NOM();return n&&n.state?n.state.resId:null;};
// Mismos correos con que la app de Nómina identifica a Jack y a los residentes
const emailDe=u=>u==='jack'?(window.__NOMINA_ADMIN_EMAIL||''):u+(window.__NOMINA_DOMINIO||'');
const catObras=()=>{try{return(window.__NOMINA_OBRAS&&window.__NOMINA_OBRAS())||[];}catch(e){return[];}};
const catEmps=()=>{try{return(window.__NOMINA_EMPS&&window.__NOMINA_EMPS())||[];}catch(e){return[];}};
const catMaqs=()=>{try{return(window.__NOMINA_MAQS&&window.__NOMINA_MAQS())||[];}catch(e){return[];}};
const catFest=()=>{try{return(window.__NOMINA_FEST&&window.__NOMINA_FEST())||[];}catch(e){return[];}};
let USUARIOS=[];
async function cargarUsuarios(){
  try{const f=F(),db=DBF();if(!f||!db)return;const s=await f.getDocs(f.collection(db,'usuarios'));const a=[];
    s.forEach(d=>{const x=d.data();a.push({id:d.id,name:x.nombre||d.id,activo:x.activo===true});});
    USUARIOS=a.filter(u=>u.activo&&u.id!=='jack').sort((p,q)=>p.name.localeCompare(q.name,'es'));}catch(e){}
}
const nombreUsuario=id=>id==='jack'?'Jack Alejandro':((USUARIOS.find(u=>u.id===id)||{}).name||id||'—');
const obraNom=c=>{if(!c)return'Sin obra';const o=catObras().find(x=>x.code===c);return o?(o.code===o.name?o.code:o.code+' · '+titulo(o.name)):c;};
const maqNom=c=>{if(!c)return'Sin máquina';const m=catMaqs().find(x=>x.code===c);return m?c+' · '+titulo(m.name):c;};

/* ═════════ Datos del módulo (localStorage de este navegador) ═════════ */
const LS='gt-asistencia-nomina-v3',LS_DISP='gt-asistencia-nomina-disp-v2';
let D=null,DISP=null;
function vacio(){return{config:{salarioMinimo:315.04,maxSemana:46,umbral:0.5,empresa:'Grupo Trego',ini:'08:00',fin:'16:00',finSab:'13:00',tolExtra:40},
  empleados:[],checadas:[],correcciones:[],solicitudes:[],abonos:[],confirmaciones:{},bitacora:[],sembrado:false};}
function cargar(){
  try{const x=JSON.parse(localStorage.getItem(LS));if(x&&x.config){D=Object.assign(vacio(),x);D.config=Object.assign(vacio().config,x.config);}}catch(e){}
  if(!D)D=vacio();
  try{DISP=JSON.parse(localStorage.getItem(LS_DISP));}catch(e){}
  if(!DISP||!DISP.id)DISP={id:uid(),kiosco:null,ult:{}};
  DISP.ult=DISP.ult||{};
  DISP.kiosco=null; // el modo checador dura mientras la pantalla siga abierta; al abrir la página siempre se pide el PIN
  try{localStorage.removeItem('gt-asistencia-nomina-disp');}catch(e){}
}
function guardar(){try{localStorage.setItem(LS,JSON.stringify(D));return true;}catch(e){toast('No hay espacio en este navegador para más datos.',true);return false;}}
function guardarDisp(){try{localStorage.setItem(LS_DISP,JSON.stringify(DISP));}catch(e){}}
const emp=id=>D.empleados.find(e=>e.id===id);
function bitacora(txt){D.bitacora.push({ts:Date.now(),quien:quienSoy(),txt});}
// Ejemplo: Jack y los residentes de Nómina con su código, y los primeros 6 trabajadores del catálogo
const CODIGOS_STAFF={jack:'1234',julian:'5678',omar:'5679',emilio:'5680',david:'5681'};
async function asegurarUsuarios(){
  await cargarUsuarios();
  if(USUARIOS.length<4&&NOM()&&NOM().bootstrap){try{await NOM().bootstrap();}catch(e){}await cargarUsuarios();}
}
async function sembrar(){
  if(D.sembrado)return;const cat=catEmps();if(!cat.length||!F()||!DBF())return;
  await asegurarUsuarios();
  for(let i=0;i<Math.min(6,cat.length);i++){const c=cat[i];if(emp(c.id))continue;
    D.empleados.push({id:c.id,nombre:c.name,num:String(101+i),codigo:await hashCodigo(String(4101+i)),salarioDiario:[520,480,450,600,430,500][i],ingreso:['2023-03-15','2021-07-01','2025-02-10','2019-11-04','2024-06-17','2022-01-24'][i],activo:true,descriptores:[],foto:null,consent:null,rol:'trabajador'});}
  for(const[u,cod]of Object.entries(CODIGOS_STAFF)){if(emp('u:'+u))continue;
    D.empleados.push({id:'u:'+u,nombre:u==='jack'?'JACK ALEJANDRO':nombreUsuario(u).toUpperCase(),num:u,codigo:await hashCodigo(cod),salarioDiario:u==='jack'?0:750,ingreso:u==='jack'?'':'2021-06-14',activo:true,descriptores:[],foto:null,rol:u==='jack'?'admin':'residente'});}
  D.sembrado=true;guardar();
}
const esStaff=e=>e&&(e.rol==='admin'||e.rol==='residente');
const trabajadores=()=>D.empleados.filter(e=>!esStaff(e));

/* ═════════ Reglas de ley y de horario ═════════ */
function diasVacaciones(a){if(a<1)return 0;return a<=5?10+2*a:20+2*Math.ceil((a-5)/5);} // art. 76 LFT
function antiguedad(e,ref=Date.now()){
  const ing=deIso(e.ingreso);let a=0;
  for(;;){const d=new Date(ing);d.setFullYear(d.getFullYear()+a+1);if(d.getTime()<=ref)a++;else break;}
  const aniv=new Date(ing);aniv.setFullYear(aniv.getFullYear()+a);const sig=new Date(ing);sig.setFullYear(sig.getFullYear()+a+1);
  const lim=new Date(aniv);lim.setMonth(lim.getMonth()+6);
  return{anios:a,aniv:aniv.getTime(),siguiente:sig.getTime(),limite:lim.getTime()};
}
function saldoVacaciones(e){
  const A=antiguedad(e),derecho=diasVacaciones(A.anios),del=D.solicitudes.filter(s=>s.tipo==='vacaciones'&&s.empId===e.id&&s.datos.periodo===A.anios);
  const usados=del.filter(s=>s.estado==='autorizada').reduce((a,s)=>a+s.datos.dias,0),pend=del.filter(s=>s.estado==='pendiente').reduce((a,s)=>a+s.datos.dias,0);
  return{...A,derecho,usados,pend,disp:derecho-usados-pend};
}
const esFestivo=t=>catFest().some(f=>f.d===iso(t));
function diasHabiles(desde,hasta){const out=[];for(let t=deIso(desde);t<=deIso(hasta);t=medianoche(t+DIA+3600e3)){const d=new Date(t);if(d.getDay()!==0&&!esFestivo(t))out.push(t);}return out;}
function siguienteHabil(t){let x=medianoche(t+DIA+3600e3);while(new Date(x).getDay()===0||esFestivo(x))x=medianoche(x+DIA+3600e3);return x;}
function saldoPrestamo(s){return Math.max(0,(s.datos.monto||0)-D.abonos.filter(a=>a.solId===s.id).reduce((x,a)=>x+a.monto,0));}
function limitesPrestamo(e){ // arts. 110 fr. I y 111 LFT (solo avisos para Jack)
  const mias=D.solicitudes.filter(s=>s.tipo==='prestamo'&&s.empId===e.id&&s.estado==='autorizada');
  const debe=mias.reduce((a,s)=>a+saldoPrestamo(s),0),maxDesc=Math.max(0,0.30*(e.salarioDiario-D.config.salarioMinimo)*7);
  const comprometido=mias.filter(s=>saldoPrestamo(s)>0).reduce((a,s)=>a+s.datos.descuento,0);
  return{debe,maxMonto:Math.max(0,e.salarioDiario*30-debe),maxDesc,descDisp:Math.max(0,maxDesc-comprometido)};
}
// Horario del día: entre semana 8:00–16:00 (8 h), sábado 8:00–13:00 (5 h), domingo sin horario
function horario(t){const dw=new Date(t).getDay(),C=D.config;if(dw===0)return null;
  const ini=enHora(t,C.ini),fin=enHora(t,dw===6?C.finSab:C.fin);return{ini,fin,base:Math.round((fin-ini)/3600e3)};}
// Horas para Nómina de una jornada: el retardo no se descuenta; llegar antes no es extra;
// la hora extra cuenta solo si pasa más de la tolerancia (40 min) después de la salida: 4:41 → 1 h, 5:41 → 2 h
function calcular(j){
  const r={horas:0,extra:0,retardo:0,temprano:0,flags:[]};if(!j.ent||!j.sal)return r;
  const E=j.ent.ts,S=j.sal.ts,H=horario(E);
  if(!H){r.horas=Math.max(0,Math.floor((S-E)/3600e3));r.flags.push('domingo');return r;}
  r.retardo=Math.max(0,Math.round((E-H.ini)/60000));
  if(S>=H.fin){const m=(S-H.fin)/60000;r.extra=m>D.config.tolExtra?Math.floor((m-D.config.tolExtra)/60)+1:0;r.horas=H.base+r.extra;}
  else{r.temprano=Math.round((H.fin-S)/60000);r.horas=Math.max(0,Math.min(H.base,Math.floor((S-H.ini)/3600e3)));r.flags.push('salió temprano');}
  r.horas=Math.min(14,r.horas);return r;
}

/* ═════════ Checadas, correcciones y jornadas ═════════ */
// D.checadas es el registro exacto: nunca se edita ni se borra. Las correcciones van aparte.
function efectivas(){
  const anul=new Set(D.correcciones.filter(c=>c.tipo==='anular').map(c=>c.checadaId));
  return D.checadas.filter(c=>!anul.has(c.id)).concat(D.correcciones.filter(c=>c.tipo==='agregar').map(c=>({id:c.id,empId:c.empId,tipo:c.tipoChecada,ts:c.ts,obra:c.obra,res:c.res,maq:c.maq,metodo:'corrección',corr:c}))).sort((a,b)=>a.ts-b.ts);
}
function jornadas(empId,lista){
  const out=[];let ab=null;
  for(const c of lista){if(c.empId!==empId)continue;
    if(c.tipo==='entrada'){if(ab)out.push({ent:ab,sal:null});ab=c;}else{if(ab){out.push({ent:ab,sal:c});ab=null;}else out.push({ent:null,sal:c});}}
  if(ab)out.push({ent:ab,sal:null});return out;
}
const ultimaChecada=id=>{const l=efectivas().filter(c=>c.empId===id);return l[l.length-1];};
const dentro=id=>{const u=ultimaChecada(id);return u&&u.tipo==='entrada'&&Date.now()-u.ts<16*3600e3?u:null;};
function resumenSemana(n,filtro){
  const ini=inicioSemana(n),fin=inicioSemana(n+1),lista=efectivas(),filas=[];
  for(const e of trabajadores()){
    const js=jornadas(e.id,lista).filter(j=>{const c=j.ent||j.sal;return c.ts>=ini&&c.ts<fin&&(!filtro||filtro(c));});
    if(!js.length)continue;
    const r={emp:e,dias:Array.from({length:7},()=>({h:0,js:[],flags:new Set()})),total:0,flags:new Set()};
    for(const j of js){const d=r.dias[diaDeSemana((j.ent||j.sal).ts)],k=calcular(j);d.js.push(j);d.h+=k.horas;
      if(!j.sal)d.flags.add(Date.now()-j.ent.ts<16*3600e3?'trabajando':'sin salida');if(!j.ent)d.flags.add('sin entrada');
      k.flags.forEach(f=>d.flags.add(f));if(k.extra)d.flags.add('hora extra');
      for(const c of[j.ent,j.sal])if(c){if(c.metodo==='código')d.flags.add('con código');if(c.metodo==='corrección')d.flags.add('corregida');}}
    r.dias.forEach(d=>{r.total+=d.h;d.flags.forEach(f=>{if(f!=='trabajando'&&f!=='domingo')r.flags.add(f);});});
    if(r.total>D.config.maxSemana)r.flags.add('pasa de '+D.config.maxSemana+' h');
    filas.push(r);
  }
  return{ini,filas:filas.sort((a,b)=>a.emp.nombre.localeCompare(b.emp.nombre))};
}

/* ═════════ Llenado automático de Nómina ═════════ */
const refDia=(w,emp,i)=>F().doc(DBF(),'semanas',String(w),'dias',emp+'_'+i);
async function leerDia(w,empId,i){try{const s=await F().getDoc(refDia(w,empId,i));return s.exists()?s.data():null;}catch(e){return null;}}
async function escribirDia(w,empId,i,datos,forzar){
  if(!F()||!DBF()||String(empId).startsWith('u:'))return;
  const prev=await leerDia(w,empId,i);
  // No se pisa lo que el residente capturó a mano; vacaciones y festivos solo los cambia una autorización
  if(prev&&!forzar&&prev.fuente!=='checador')return;
  try{await F().setDoc(refDia(w,empId,i),Object.assign({emp:empId,day:i,ts:F().serverTimestamp()},datos));}catch(e){console.error('[Asistencia] no se pudo llenar Nómina',e);}
}
// Recalcula el día de un trabajador a partir de sus checadas y lo escribe en Nómina
async function sincronizarDia(empId,t){
  const w=semanaDe(t),i=diaDeSemana(t),d0=medianoche(t);
  const js=jornadas(empId,efectivas()).filter(j=>{const c=j.ent||j.sal;return c.ts>=d0&&c.ts<d0+DIA;});
  if(!js.length)return;
  const ref=(js[0].ent||js[0].sal),abierta=js.some(j=>!j.ent||!j.sal);
  const h=abierta?'':String(Math.min(14,js.reduce((a,j)=>a+calcular(j).horas,0)));
  await escribirDia(w,empId,i,{res:ref.res||'jack',obra:ref.obra||'',h,fuente:'checador'});
}
async function llenarVacaciones(s){
  const e=emp(s.empId),u=ultimaChecada(s.empId)||{},ctx=DISP.ult[s.empId]||{};
  for(const t of diasHabiles(s.datos.desde,s.datos.hasta)){const H=horario(t);
    await escribirDia(semanaDe(t),s.empId,diaDeSemana(t),{res:u.res||ctx.res||'jack',obra:u.obra||ctx.obra||'',h:String(H?H.base:8),fuente:'vacaciones'},true);}
  bitacora('Vacaciones de '+(e?e.nombre:s.empId)+' cargadas en Nómina');
}
// Festivos: 8 horas a todos los trabajadores con alta en Asistencia (en amarillo en Nómina)
let _festHecho='';
async function llenarFestivos(){
  const hoy=Date.now(),clave=iso(hoy);if(_festHecho===clave||!F()||!DBF()||!catFest().length)return;_festHecho=clave;
  const desde=inicioSemana(semanaDe(hoy)),hasta=inicioSemana(semanaDe(hoy)+2);
  for(const f of catFest()){const t=deIso(f.d);if(t<desde||t>=hasta||new Date(t).getDay()===0)continue;
    for(const e of trabajadores().filter(x=>x.activo)){const u=ultimaChecada(e.id)||{},ctx=DISP.ult[e.id]||{};
      if(await leerDia(semanaDe(t),e.id,diaDeSemana(t)))continue;
      await escribirDia(semanaDe(t),e.id,diaDeSemana(t),{res:u.res||ctx.res||'jack',obra:u.obra||ctx.obra||'',h:'8',fuente:'festivo'});}}
}

/* ═════════ Cámara y reconocimiento ═════════ */
const FACE_LIB='https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/dist/face-api.js',FACE_MODELS='https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/model';
let stream=null,_modelos=null,detOpts=null;
function cargarScript(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('Sin internet para descargar el reconocimiento'));document.head.appendChild(s);});}
function cargarModelos(){
  if(_modelos)return _modelos;
  _modelos=(async()=>{if(typeof faceapi==='undefined')await cargarScript(FACE_LIB);
    try{if(!await faceapi.tf.setBackend('webgl'))throw 0;}catch(e){await faceapi.tf.setBackend('cpu');}await faceapi.tf.ready();
    await faceapi.nets.tinyFaceDetector.loadFromUri(FACE_MODELS);await faceapi.nets.faceLandmark68Net.loadFromUri(FACE_MODELS);await faceapi.nets.faceRecognitionNet.loadFromUri(FACE_MODELS);
    detOpts=new faceapi.TinyFaceDetectorOptions({inputSize:320,scoreThreshold:0.5});})();
  _modelos.catch(()=>{_modelos=null;});return _modelos;
}
async function prenderCamara(v){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('Este navegador no permite usar la cámara');
  if(!stream||!stream.active)stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false});
  v.srcObject=stream;await new Promise(r=>v.readyState>=2?r():v.onloadeddata=r);
}
function apagarCamara(){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}}
const detectar=v=>faceapi.detectSingleFace(v,detOpts).withFaceLandmarks().withFaceDescriptor();
function giro(lm){const c=p=>p.reduce((a,q)=>({x:a.x+q.x/p.length,y:a.y+q.y/p.length}),{x:0,y:0});const l=c(lm.getLeftEye()),r=c(lm.getRightEye()),n=lm.getNose()[3],d=Math.hypot(r.x-l.x,r.y-l.y)||1;return(n.x-(l.x+r.x)/2)/d;}
function foto(v,box){const c=document.createElement('canvas'),S=112;c.width=c.height=S;const x=c.getContext('2d');let s,sx,sy;
  if(box){s=Math.max(box.width,box.height)*1.6;sx=box.x+box.width/2-s/2;sy=box.y+box.height/2-s/2;}else{s=Math.min(v.videoWidth,v.videoHeight);sx=(v.videoWidth-s)/2;sy=(v.videoHeight-s)/2;}
  x.translate(S,0);x.scale(-1,1);x.drawImage(v,sx,sy,s,s,0,0,S,S);return c.toDataURL('image/jpeg',0.7);}
function mejor(desc,cand){let best=null,dist=9;for(const e of cand)for(const d of e.descriptores||[]){const x=faceapi.euclideanDistance(desc,d);if(x<dist){dist=x;best=e;}}return{emp:best,dist};}
// Reconocimiento con prueba de vida (girar la cabeza). cb(emp, foto) al confirmar.
let ACC=null;
function detenerAcceso(){if(ACC){ACC.vivo=false;ACC=null;}}
async function accesoFacial(v,cv,msg,candidatos,cb){
  detenerAcceso();const yo=ACC={vivo:true,est:null,sin:0,desc:0};
  const m=(t,mal)=>{if(yo.vivo)msg(t,mal);};
  if(!candidatos().length){m('Aún no hay rostros registrados. Entra con tu código.');return;}
  try{m('Encendiendo cámara…');await prenderCamara(v);if(!yo.vivo)return;cv.width=v.videoWidth;cv.height=v.videoHeight;m('Preparando reconocimiento…');await cargarModelos();if(!yo.vivo)return;m('Mira a la cámara');}
  catch(e){m(e&&e.name==='NotAllowedError'?'Permite la cámara o entra con tu código':(e&&e.message)||'No se pudo usar la cámara',true);return;}
  const g=cv.getContext('2d'),caja=(b,c)=>{g.clearRect(0,0,cv.width,cv.height);if(b){g.strokeStyle=c;g.lineWidth=4;g.strokeRect(b.x,b.y,b.width,b.height);}};
  while(yo.vivo){
    let r=null;try{r=await detectar(v);}catch(e){}if(!yo.vivo)break;
    const chica=r&&r.detection.box.width<v.videoWidth*0.18;
    if(!r||chica){caja(null);if(++yo.sin>6){yo.est=null;m(chica?'Acércate un poco más':'Mira a la cámara');}}
    else{yo.sin=0;const b=r.detection.box,mm=mejor(r.descriptor,candidatos()),y=giro(r.landmarks);
      if(!mm.emp||mm.dist>D.config.umbral){yo.est=null;caja(b,'#EF5350');m(++yo.desc>8?'No te reconozco. Entra con tu código.':'Identificando…',yo.desc>8);}
      else{yo.desc=0;
        if(!yo.est||yo.est.emp.id!==mm.emp.id){yo.est={emp:mm.emp,base:y,t0:Date.now(),hits:1,f:foto(v,b)};caja(b,'#C2AB74');m('Hola, '+titulo(primerNombre(mm.emp.nombre))+'. Gira un poco la cabeza');}
        else{yo.est.hits++;caja(b,'#C2AB74');
          if(yo.est.hits>=3&&Math.abs(y-yo.est.base)>0.13){caja(b,'#4CAF50');const e=yo.est.emp,f=yo.est.f;detenerAcceso();cb(e,f);return;}
          if(Date.now()-yo.est.t0>8000){m('Gira la cabeza un poco a un lado',true);yo.est.t0=Date.now();yo.est.base=y;}}}}
    await new Promise(s=>setTimeout(s,120));
  }
}

/* ═════════ Estilos ═════════ */
const CSS=`
#gt{--n:#0F0F0F;--g:#C2AB74;--gd:#A8924F;--gl:#EFE5CB;--bg:#F5F0E4;--sup:#fff;--sup2:#FAF6EE;--l:#E6DFD0;--t:#1A1A1A;--t2:#6B6458;--ok:#2E9E4F;--okb:#E3F4E8;--av:#C27A00;--avb:#FFF1D6;--mal:#D64541;--malb:#FDE6E5;font-family:Inter,'Segoe UI',system-ui,sans-serif;color:var(--t);font-size:15px;-webkit-tap-highlight-color:transparent}
#gt *{box-sizing:border-box}#gt [hidden]{display:none!important}
#gt h1,#gt h2,#gt h3,#gt p{margin:0}#gt h2{font-size:24px;font-weight:800;letter-spacing:-.01em;text-wrap:balance}#gt h3{font-size:17px;font-weight:800}
#gt .cap{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--gd);font-weight:800}
#gt button{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--l);border-radius:12px;padding:11px 16px;background:var(--sup)}
#gt button:hover{border-color:var(--g)}
#gt button.pri{background:var(--n);border-color:var(--n);color:#fff;font-weight:700}
#gt button.oro{background:linear-gradient(135deg,var(--g),var(--gd));border:0;color:#1A1608;font-weight:800}
#gt button.peligro{color:var(--mal);border-color:#F1B9B6}
#gt button.link{border:0;background:none;color:var(--gd);padding:4px 0;text-decoration:underline}
#gt button:disabled{opacity:.45;cursor:default}
#gt :focus-visible{outline:3px solid var(--g);outline-offset:2px}
#gt input,#gt select{font:inherit;color:var(--t);background:var(--sup);border:1px solid var(--l);border-radius:12px;padding:12px;width:100%}
#gt label{display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--t2);font-weight:600}
#gt .ic{flex:none}
.gt-num{font-variant-numeric:tabular-nums}
/* Acceso y checador (oscuro) */
.gt-osc{position:fixed;inset:0;z-index:60;overflow:auto;color:#F2EEE4;background:radial-gradient(120% 80% at 50% 30%,#2A251C 0%,#0F0D0A 70%)}
.gt-franja{height:6px;background:repeating-linear-gradient(-45deg,#111 0 10px,var(--g) 10px 20px)}
.gt-osc-in{min-height:calc(100% - 6px);max-width:980px;margin:0 auto;padding:18px max(16px,env(safe-area-inset-right,0px)) calc(24px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px));display:grid;grid-template-columns:1fr 380px;gap:28px;align-items:center;align-content:center}
.gt-osc-top{grid-column:1/-1;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.gt-badge{background:var(--g);color:#111;font-weight:800;font-size:11px;letter-spacing:.08em;padding:4px 8px;border-radius:6px}
.gt-chip{display:inline-flex;align-items:center;gap:6px;background:rgba(194,171,116,.14);border:1px solid rgba(194,171,116,.4);color:var(--g);font-size:12px;font-weight:700;padding:6px 11px;border-radius:99px}
.gt-reloj{text-align:center}.gt-reloj b{font-size:clamp(52px,9vw,84px);font-weight:800;letter-spacing:-.03em;display:block;line-height:1}.gt-reloj small{font-size:14px;color:#B6AE9E}
.gt-anillo{width:min(260px,64vw);aspect-ratio:1;margin:22px auto 0;border-radius:50%;padding:5px;background:conic-gradient(var(--g),#5a4d30,var(--g))}
.gt-anillo>div{width:100%;height:100%;border-radius:50%;overflow:hidden;position:relative;background:#1d1a14}
.gt-anillo video,.gt-anillo canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
.gt-msg{text-align:center;margin-top:18px;font-size:19px;font-weight:700;min-height:28px}.gt-msg.mal{color:#FFB4AE}
.gt-uno{grid-template-columns:minmax(0,440px);justify-content:center}.gt-uno .gt-osc-top{max-width:440px}
.gt-codigo{font-size:30px!important;letter-spacing:.5em;text-align:center;padding:14px!important;font-variant-numeric:tabular-nums}
#gt .gt-codigo.claro{background:#fff;color:#1A1A1A;border-color:var(--l)}
.gt-pts{display:flex;justify-content:center;gap:16px;margin:4px 0 16px}
.gt-pts i{width:18px;height:18px;border-radius:50%;border:2px solid #8F8571;transition:background .1s}.gt-pts i.on{background:var(--g);border-color:var(--g)}
.gt-tec{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
#gt .gt-tec button{font-size:26px;font-weight:700;padding:16px 0;border-radius:16px;display:flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums}
#gt .gt-osc .gt-tec button{background:rgba(255,255,255,.06);border-color:#3A3530;color:#F2EEE4}
#gt .gt-osc .gt-tec button:active{background:rgba(194,171,116,.3)}
#gt .claro .gt-pts i{border-color:#C9C1B0}
.gt-panel{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:22px;padding:22px;display:flex;flex-direction:column;gap:14px}
#gt .gt-osc input{background:rgba(0,0,0,.35);border-color:#3A3530;color:#F2EEE4}
#gt .gt-osc label{color:#B6AE9E}
.gt-demo{font-size:12.5px;color:#B6AE9E;line-height:1.75;border-top:1px dashed #3A3530;padding-top:12px}.gt-demo code{background:rgba(255,255,255,.08);color:#F2EEE4;padding:1px 6px;border-radius:6px}
#gt .gt-osc button:not(.oro){border-color:#3A3530;background:rgba(255,255,255,.04);color:#F2EEE4}
/* Confirmación */
.gt-conf{position:fixed;inset:0;z-index:70;overflow:auto;background:var(--bg);display:flex;flex-direction:column}
.gt-conf-hero{background:linear-gradient(160deg,#1F3B26,#0F2416);color:#fff;padding:calc(26px + env(safe-area-inset-top,0px)) 22px 44px;text-align:center}
.gt-conf-hero.sal{background:linear-gradient(160deg,#3B321F,#1A160D)}
.gt-conf-ok{width:74px;height:74px;border-radius:50%;background:var(--ok);display:inline-flex;align-items:center;justify-content:center;box-shadow:0 0 0 10px rgba(46,158,79,.25)}
.gt-conf-hero.sal .gt-conf-ok{background:var(--gd);box-shadow:0 0 0 10px rgba(194,171,116,.25)}
#gt .gt-conf-hero h2{font-size:14px;letter-spacing:.16em;margin-top:18px;color:#9FE0B0}#gt .gt-conf-hero.sal h2{color:var(--g)}
.gt-conf-h{font-size:72px;font-weight:800;letter-spacing:-.03em;line-height:1;margin-top:6px}
#gt .gt-conf-hero p{color:#CDE7D4;margin-top:8px}#gt .gt-conf-hero.sal p{color:#E8DCC0}
.gt-conf-body{max-width:520px;width:100%;margin:-24px auto 0;padding:0 16px 24px;display:flex;flex-direction:column;gap:12px}
/* Tarjetas */
.gt-card{background:var(--sup);border:1px solid var(--l);border-radius:18px;padding:18px;display:flex;flex-direction:column;gap:14px;min-width:0}
.gt-yo{display:flex;gap:12px;align-items:center;min-width:0}
.gt-av{width:52px;height:52px;border-radius:14px;object-fit:cover;background:linear-gradient(160deg,#C9B88E,#8E7B4F);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;flex:none}
.gt-yo>div>b{display:block;font-size:16px}.gt-yo small{color:var(--t2);font-size:13px}
.gt-barras{display:flex;gap:8px;align-items:flex-end;height:84px}
.gt-barras div{flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;font-size:11px;color:var(--t2);font-weight:600}
.gt-barras i{display:block;width:100%;border-radius:6px;background:var(--gl)}.gt-barras i.on{background:var(--gd)}.gt-barras i.hoy{background:var(--ok)}
.gt-medidor{height:9px;border-radius:99px;background:#EEE7D8;overflow:hidden}.gt-medidor i{display:block;height:100%;background:linear-gradient(90deg,var(--g),var(--gd))}.gt-medidor i.mal{background:var(--mal)}
.gt-fila{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.gt-entre{display:flex;justify-content:space-between;gap:10px;align-items:center}
.gt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.gt-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;align-items:end}
.gt-nota{font-size:13px;color:var(--t2);line-height:1.5}
#gt .gt-acc{display:flex;flex-direction:column;align-items:flex-start;gap:8px;text-align:left;padding:16px;border-radius:16px;min-height:104px}
.gt-acc .ib{width:38px;height:38px;border-radius:11px;background:var(--gl);color:var(--gd);display:flex;align-items:center;justify-content:center}
.gt-acc b{font-size:15px}.gt-acc small{font-size:12.5px;color:var(--t2)}
/* App del trabajador */
.gt-trab{position:fixed;inset:0;z-index:58;overflow:auto;background:var(--bg)}
.gt-tbar{position:sticky;top:0;z-index:2;background:var(--n);color:#F2EEE4;padding:calc(10px + env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) 10px max(16px,env(safe-area-inset-left,0px));display:flex;align-items:center;gap:12px}
.gt-tbar b{flex:1;min-width:0;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gt-tbar b small{display:block;font-weight:500;font-size:12px;color:#B6AE9E}
#gt .gt-tbar button{background:transparent;border-color:#3A3530;color:#F2EEE4;padding:8px 12px;font-size:13px;display:inline-flex;gap:6px;align-items:center}
.gt-tmain{max-width:720px;margin:0 auto;padding:18px max(16px,env(safe-area-inset-right,0px)) calc(32px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px));display:flex;flex-direction:column;gap:14px}
#gt .gt-big{font-size:20px;padding:22px;border-radius:18px;width:100%;display:flex;flex-direction:column;align-items:center;gap:4px}
.gt-big small{font-size:13px;font-weight:600;opacity:.85}
.gt-estado{display:inline-flex;align-items:center;gap:7px;font-size:13px;color:var(--t2)}.gt-estado i{width:9px;height:9px;border-radius:50%;background:#B9B1A0}.gt-estado i.on{background:var(--ok);box-shadow:0 0 0 4px rgba(46,158,79,.18)}
/* Sistema (Jack y residentes) */
body.gt-shell{padding-left:248px!important}
body.gt-shell .rp-ov{left:248px!important}
body.gt-shell #rp-fab,body.gt-shell .rp-hb{display:none!important}
.gt-side{position:fixed;left:0;top:0;bottom:0;width:248px;z-index:55;background:#FAF6EE;border-right:1px solid var(--l);display:flex;flex-direction:column;padding:0 10px 14px}
.gt-side .gt-franja{margin:0 -10px}
.gt-marca{display:flex;align-items:center;gap:10px;padding:16px 8px 14px}.gt-marca b{font-size:16px}.gt-marca small{display:block;font-size:11px;color:var(--t2);font-weight:600}
.gt-navs{display:flex;flex-direction:column;gap:2px;overflow:auto;flex:1}
.gt-navs .sep{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#A39A88;font-weight:800;padding:14px 12px 6px}
#gt .gt-nav{display:flex;align-items:center;gap:11px;border:0;background:none;border-radius:11px;padding:10px 12px;font-size:14px;font-weight:600;color:#4A443A;text-align:left;width:100%}
#gt .gt-nav:hover{background:#F1EADB}
#gt .gt-nav.act{background:var(--n);color:#F2EEE4}
.gt-nav .n{margin-left:auto;background:var(--mal);color:#fff;font-size:11px;font-weight:800;padding:1px 7px;border-radius:99px}
.gt-pie{border-top:1px solid var(--l);padding-top:12px;display:flex;flex-direction:column;gap:2px}
.gt-quien{display:flex;align-items:center;gap:10px;padding:6px 8px 8px}.gt-quien .gt-av{width:36px;height:36px;border-radius:10px;font-size:14px}
.gt-quien b{font-size:13px;display:block}.gt-quien small{font-size:11px;color:var(--t2)}
.gt-vista{position:fixed;top:0;right:0;bottom:0;left:248px;z-index:50;overflow:auto;background:#FBF9F4}
.gt-vin{max-width:1180px;margin:0 auto;padding:22px max(18px,env(safe-area-inset-right,0px)) calc(40px + env(safe-area-inset-bottom,0px)) 26px;display:flex;flex-direction:column;gap:16px}
.gt-cab{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}.gt-cab span{font-size:13px;color:var(--t2)}
.gt-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.gt-kpi{background:#fff;border:1px solid var(--l);border-radius:16px;padding:15px;position:relative;overflow:hidden}
.gt-kpi::after{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--c,var(--gd))}
.gt-kpi small{font-size:12.5px;color:var(--t2);font-weight:600}.gt-kpi b{display:block;font-size:30px;font-weight:800;letter-spacing:-.02em;margin-top:2px;font-variant-numeric:tabular-nums}.gt-kpi em{font-style:normal;font-size:12px;font-weight:700;color:var(--c,var(--gd))}
.gt-alerta{display:flex;gap:10px;align-items:center;background:var(--malb);color:#7A1F1B;border-radius:14px;padding:12px 14px;font-size:14px;line-height:1.45}
.gt-alerta.av{background:var(--avb);color:#6B4200}
.gt-dos{display:grid;grid-template-columns:1.35fr 1fr;gap:12px;align-items:start}
.gt-obra{display:grid;grid-template-columns:1fr 120px 44px;gap:12px;align-items:center;font-size:13px}.gt-obra b{display:block;font-size:13.5px}.gt-obra small{color:var(--t2);font-size:12px}
.gt-prog{height:8px;border-radius:99px;background:#EEE7D8;overflow:hidden}.gt-prog i{display:block;height:100%;background:var(--ok)}
.gt-sol{display:flex;gap:12px;align-items:center;padding:11px 12px;border-radius:14px;background:var(--sup2)}
.gt-sol>div:not(.gt-av){flex:1;min-width:0}.gt-sol b{display:block;font-size:14px}.gt-sol small{font-size:12px;color:var(--t2)}.gt-sol .gt-av{width:40px;height:40px;font-size:15px;border-radius:11px}
.gt-tag{display:inline-block;font-size:10.5px;font-weight:800;letter-spacing:.06em;padding:3px 8px;border-radius:99px;white-space:nowrap;background:var(--sup2);color:var(--t2)}
.gt-tag.ok{background:var(--okb);color:var(--ok)}.gt-tag.av{background:var(--avb);color:var(--av)}.gt-tag.mal{background:var(--malb);color:var(--mal)}.gt-tag.oro{background:var(--gl);color:#7A6630}
.gt-tabla{overflow-x:auto;border:1px solid var(--l);border-radius:14px;background:#fff}
#gt table{border-collapse:collapse;width:100%;font-size:13.5px}
#gt th,#gt td{padding:10px;text-align:left;border-bottom:1px solid var(--l);white-space:nowrap;vertical-align:middle}
#gt th{background:var(--sup2);font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--t2)}
#gt td.n,#gt th.n{text-align:right;font-variant-numeric:tabular-nums}#gt td.c,#gt th.c{text-align:center}
#gt tr:last-child td{border-bottom:0}#gt tr.exceso td{background:#FFF7F6}
.gt-mini{width:36px;height:36px;border-radius:9px;object-fit:cover;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#C9B88E,#8E7B4F);color:#fff;font-weight:800;font-size:14px;flex:none}
#gt .gt-celda{border:0;background:none;padding:5px 8px;border-radius:8px;font-weight:700;font-variant-numeric:tabular-nums;min-width:44px}
#gt .gt-celda:hover{background:var(--sup2)}
.gt-vacio{color:var(--t2);padding:22px;text-align:center;border:1px dashed var(--l);border-radius:14px;background:#fff}
.gt-ley{font-size:12.5px;line-height:1.55;background:var(--sup2);border-radius:12px;padding:12px 14px;color:#4A443A}
.gt-firma{border:2px dashed var(--l);border-radius:14px;background:#fff;touch-action:none;width:100%;height:170px;display:block}
.gt-firmaimg{background:#fff;border-radius:8px;max-width:240px;width:100%;border:1px solid var(--l)}
.gt-sems{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px}
#gt .gt-sem{display:flex;flex-direction:column;align-items:stretch;gap:5px;text-align:left;padding:18px 16px 16px;border-radius:16px;border:1px solid var(--l);background:#fff;position:relative;overflow:hidden;min-height:118px;box-shadow:0 2px 10px rgba(60,45,10,.05)}
#gt .gt-sem::before{content:"";position:absolute;left:0;right:0;top:0;height:6px;background:repeating-linear-gradient(-45deg,#111 0 7px,var(--g) 7px 14px)}
#gt .gt-sem b{font-size:18px}#gt .gt-sem:hover:not(:disabled){border-color:var(--g);transform:translateY(-2px)}
#gt .gt-sem.act{border:2px solid var(--gd);box-shadow:0 6px 18px rgba(168,146,79,.25)}
#gt .gt-sem:disabled{opacity:1;cursor:default}
.gt-sem-f{font-size:13px;font-weight:600;color:#5F584C}.gt-sem-e{font-size:12px;font-weight:700}.gt-sem-e.ok{color:var(--ok)}.gt-sem-e.gris{color:#9A9282}
.gt-lock{color:var(--gd)}.gt-lock.cerr{color:#A39A88}
.gt-tag.llena{background:var(--gd);color:#fff}
.gt-tabs{display:flex;gap:8px;flex-wrap:wrap}
#gt .gt-tabs button{display:inline-flex;align-items:center;gap:8px;border-radius:99px;padding:10px 18px;font-weight:700}
#gt .gt-tabs button.act{background:var(--n);border-color:var(--n);color:#fff}
.gt-tabs .n{background:var(--mal);color:#fff;font-size:11px;font-weight:800;padding:1px 7px;border-radius:99px}
.gt-candado{display:inline-flex;gap:6px;align-items:center;font-size:12px;font-weight:700;color:#7A6630;background:var(--gl);padding:6px 11px;border-radius:99px}
.gt-bot{display:none}
/* Modales y avisos */
.gt-modal{position:fixed;inset:0;z-index:80;background:rgba(15,13,10,.6);display:flex;align-items:center;justify-content:center;padding:16px}
.gt-caja{background:var(--sup);color:var(--t);border-radius:20px;padding:22px;width:100%;max-width:560px;max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:14px}
.gt-toast{position:fixed;left:50%;top:calc(16px + env(safe-area-inset-top,0px));transform:translateX(-50%);background:#1A1A1A;color:#fff;padding:12px 18px;border-radius:12px;z-index:90;font-weight:600;max-width:calc(100% - 32px);box-shadow:0 8px 30px rgba(0,0,0,.3)}
.gt-toast.err{background:var(--mal)}
.gt-comp{background:#fff;color:#111;border:1px solid var(--l);border-radius:14px;padding:16px;font-size:14px;line-height:1.5}.gt-comp h4{margin:0 0 6px;font-size:16px}
@media (max-width:900px){
  body.gt-shell{padding-left:0!important;padding-bottom:68px!important}
  body.gt-shell .rp-ov{left:0!important;bottom:68px!important}
  .gt-side{display:none}.gt-side.abierta{display:flex;z-index:75;width:280px;box-shadow:0 0 0 100vmax rgba(15,13,10,.45)}
  .gt-vista{left:0;bottom:68px}
  .gt-bot{display:grid;grid-template-columns:repeat(5,1fr);position:fixed;left:0;right:0;bottom:0;height:68px;z-index:56;background:#FAF6EE;border-top:1px solid var(--l);padding-bottom:env(safe-area-inset-bottom,0px)}
  #gt .gt-bot button{border:0;background:none;border-radius:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:10.5px;font-weight:700;color:#6B6458;padding:4px}
  #gt .gt-bot button.act{color:var(--n)}#gt .gt-bot button.act .ic{color:var(--gd)}
  .gt-dos{grid-template-columns:1fr}.gt-osc-in{grid-template-columns:1fr}.gt-vin{padding-left:16px}
}
@media print{body>*:not(#gt){display:none!important}.gt-side,.gt-bot,.gt-noprint{display:none!important}.gt-modal{position:static;background:none}}
@media (prefers-reduced-motion:reduce){#gt *{transition:none!important}}
`;

/* ═════════ Montaje ═════════ */
let root;const $=s=>root.querySelector(s);
function ocultar(sel){const el=$(sel);if(el){el.hidden=true;el.innerHTML='';}}
function montar(){
  if(root)return;
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  root=document.createElement('div');root.id='gt';
  root.innerHTML='<div id="gt-acceso" class="gt-osc" hidden></div><div id="gt-kiosco" class="gt-osc" hidden></div><div id="gt-trab" class="gt-trab" hidden></div>'+
    '<aside id="gt-side" class="gt-side" hidden></aside><nav id="gt-bot" class="gt-bot" hidden></nav><div id="gt-vista" class="gt-vista" hidden></div>'+
    '<div id="gt-conf" class="gt-conf" hidden></div><div id="gt-modal" class="gt-modal" hidden><div class="gt-caja" id="gt-caja"></div></div>';
  document.body.appendChild(root);
  root.addEventListener('click',e=>{const b=e.target.closest('[data-limpiar]');if(b&&FIRMAS[b.dataset.limpiar])FIRMAS[b.dataset.limpiar].limpiar();
    const v=e.target.closest('[data-ver]');if(v)verSolicitud(v.dataset.ver);});
  ['pointerdown','keydown'].forEach(ev=>root.addEventListener(ev,tocar,{passive:true}));
}
function toast(t,err){root.querySelectorAll('.gt-toast').forEach(x=>x.remove());const el=document.createElement('div');el.className='gt-toast'+(err?' err':'');el.textContent=t;root.appendChild(el);setTimeout(()=>el.remove(),err?6000:3000);}
function abrirModal(html){const c=$('#gt-caja');c.innerHTML=html;c.onclick=null;$('#gt-modal').hidden=false;return c;}
function cerrarModal(){$('#gt-modal').hidden=true;$('#gt-caja').innerHTML='';}
function confirmar(tit,txt,si='Sí, continuar'){return new Promise(res=>{const c=abrirModal(`<h3>${esc(tit)}</h3><p class="gt-nota">${esc(txt)}</p><div class="gt-fila"><button data-r="0">Cancelar</button><button class="pri" data-r="1">${esc(si)}</button></div>`);c.onclick=e=>{const b=e.target.closest('[data-r]');if(!b)return;cerrarModal();res(b.dataset.r==='1');};});}
const FIRMAS={};
function panelFirma(canvas){
  const g=canvas.getContext('2d');let trazo=false,hay=false,ult=null;
  const ajusta=()=>{const r=canvas.getBoundingClientRect(),k=window.devicePixelRatio||1;canvas.width=r.width*k;canvas.height=r.height*k;g.setTransform(k,0,0,k,0,0);g.lineWidth=2.4;g.lineCap='round';g.lineJoin='round';g.strokeStyle='#111';hay=false;};
  ajusta();const pos=e=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);trazo=true;ult=pos(e);g.beginPath();g.arc(ult.x,ult.y,1.1,0,7);g.fillStyle='#111';g.fill();hay=true;};
  canvas.onpointermove=e=>{if(!trazo)return;const p=pos(e);g.beginPath();g.moveTo(ult.x,ult.y);g.lineTo(p.x,p.y);g.stroke();ult=p;};
  canvas.onpointerup=canvas.onpointercancel=()=>{trazo=false;};
  return{vacio:()=>!hay,limpiar:ajusta,png:()=>{const c=document.createElement('canvas'),w=420,h=Math.round(w*canvas.height/canvas.width);c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(canvas,0,0,w,h);return c.toDataURL('image/png');}};
}
const htmlFirma=id=>`<canvas class="gt-firma" id="${id}" aria-label="Área para firmar"></canvas><div class="gt-entre"><span class="gt-nota">Firma con el dedo o el mouse.</span><button class="link" data-limpiar="${id}">Borrar firma</button></div>`;
const avatar=(e,cls='gt-av')=>e&&e.foto?`<img class="${cls}" src="${e.foto}" alt="">`:`<div class="${cls}">${esc((primerNombre(e&&e.nombre)||'?')[0])}</div>`;

/* ═════════ Estado de la sesión ═════════
   QUIEN: trabajador con sesión en este dispositivo. La sesión de Jack/residente es la de Nómina. */
let QUIEN=null,VISTA='inicio',PARAM=null,_idle=null;
const STAFF=()=>sesionNomina()?yoNomina():null;
const esJack=()=>STAFF()==='jack';
const staffEmp=()=>emp('u:'+STAFF());
function quienSoy(){if(QUIEN)return QUIEN.emp.nombre;const s=STAFF();return s?nombreUsuario(s):'sistema';}
function tocar(){clearTimeout(_idle);if(!QUIEN||QUIEN.enKiosco)return;_idle=setTimeout(()=>{toast('Sesión cerrada por inactividad');salirTrab();},3*60e3);}

/* ═════════ Pantalla de carga: tapa todo mientras se decide qué mostrar (evita el parpadeo) ═════════ */
function cargando(on,txt){const c=document.getElementById('gt-cargando');if(!c)return;if(txt){const t=c.querySelector('[data-txt]');if(t)t.textContent=txt;}c.style.display=on?'flex':'none';}

/* ═════════ Teclado de PIN (4 dígitos). También acepta el teclado de la computadora ═════════ */
let PAD=null;
function teclado(el,alTerminar,conRostro){
  let v='';
  el.innerHTML=`<div class="gt-pts">${'<i></i>'.repeat(4)}</div><div class="gt-tec">${[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" data-k="${n}">${n}</button>`).join('')}
    <button type="button" data-k="del" aria-label="Borrar">⌫</button><button type="button" data-k="0">0</button>${conRostro?`<button type="button" data-k="cara" aria-label="Entrar con mi rostro" title="Entrar con mi rostro">${ico('cara',24)}</button>`:'<span></span>'}</div>`;
  const pts=[...el.querySelectorAll('.gt-pts i')],pinta=()=>pts.forEach((p,i)=>p.classList.toggle('on',i<v.length));
  const pad={el,reset(){v='';pinta();},tecla(k){
    if(k==='del')v=v.slice(0,-1);else if(k==='cara'){conRostro&&conRostro();return;}
    else if(/^\d$/.test(k)&&v.length<4){v+=k;if(v.length===4){pinta();const c=v;setTimeout(()=>{v='';pinta();alTerminar(c);},140);return;}}
    pinta();}};
  el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>pad.tecla(b.dataset.k));
  PAD=pad;return pad;
}
document.addEventListener('keydown',e=>{if(!PAD||!PAD.el.isConnected||e.target&&/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  if(/^\d$/.test(e.key)){PAD.tecla(e.key);e.preventDefault();}else if(e.key==='Backspace'){PAD.tecla('del');e.preventDefault();}});

/* ═════════ ACCESO ÚNICO: primero el PIN de 4 dígitos; según el PIN se muestran los módulos ═════════ */
function pintarAcceso(){
  const a=$('#gt-acceso');a.hidden=false;
  a.innerHTML=`<div class="gt-franja"></div><div class="gt-osc-in gt-uno">
    <div class="gt-osc-top"><span class="gt-badge">TREGO</span><b>Grupo Trego · Asistencia y nómina</b><span style="flex:1"></span><span class="gt-chip">PROTOTIPO</span></div>
    <div class="gt-reloj"><b class="gt-num" id="gt-rel">--:--</b><small id="gt-fec"></small></div>
    <div class="gt-panel"><h3 style="text-align:center">Escribe tu PIN</h3>
      <div id="gt-cam" hidden><div class="gt-anillo" style="width:200px;margin-top:0"><div><video id="gt-v" playsinline muted autoplay></video><canvas id="gt-c"></canvas></div></div><div class="gt-msg" id="gt-m">Mira a la cámara</div></div>
      <div id="gt-pad"></div>
      <div class="gt-demo"><b style="color:#F2EEE4">PIN de ejemplo</b><br>Jack: <code>1234</code><br>Residentes: Julián <code>5678</code> · Omar <code>5679</code> · Emilio <code>5680</code> · David <code>5681</code><br>Trabajadores: <code>4101</code> a <code>4106</code></div>
    </div></div>`;
  reloj();
  const pad=teclado($('#gt-pad'),async cod=>{const e=await buscarPorCodigo(cod);if(!e){toast('PIN incorrecto',true);pad.reset();return;}entrarComo(e,'código',null);},()=>{
    $('#gt-cam').hidden=false;const m=(t,mal)=>{const el=$('#gt-m');if(el){el.textContent=t;el.classList.toggle('mal',!!mal);}};
    accesoFacial($('#gt-v'),$('#gt-c'),m,()=>D.empleados.filter(e=>e.activo&&e.descriptores&&e.descriptores.length),(e,f)=>entrarComo(e,'rostro',f));});
}
async function buscarPorCodigo(cod,filtro){await sembrar();if(!/^\d{4}$/.test(cod))return null;const h=await hashCodigo(cod);return D.empleados.find(x=>x.activo&&x.codigo===h&&(!filtro||filtro(x)))||null;}
async function entrarComo(e,metodo,f){
  detenerAcceso();apagarCamara();cargando(true,'Entrando…');
  if(esStaff(e)){
    try{await F().signInWithEmailAndPassword(NOM().auth,emailDe(e.rol==='admin'?'jack':e.num),'proto');}catch(x){cargando(false);toast('No se pudo entrar: '+(x.message||x),true);return;}
    ocultar('#gt-acceso');VISTA='inicio';_ultimo='';return; // el vigilante abre el sistema cuando Nómina termina de cargar
  }
  QUIEN={tipo:'trab',emp:e,metodo,foto:f};ocultar('#gt-acceso');await cargarUsuarios();_ultimo='trab';vistaTrab('inicio');tocar();cargando(false);
}
let _relT=null;
function reloj(){clearInterval(_relT);const pinta=()=>{root.querySelectorAll('#gt-rel').forEach(x=>x.textContent=hhmm(Date.now()));root.querySelectorAll('#gt-fec').forEach(x=>x.textContent=fHoy(Date.now()));};pinta();_relT=setInterval(pinta,1000);}

/* ═════════ App del TRABAJADOR (celular) ═════════ */
let TV='inicio',TP=null;
function salirTrab(){const k=QUIEN&&QUIEN.enKiosco;QUIEN=null;clearTimeout(_idle);cerrarModal();$('#gt-conf').hidden=true;if(!k)cargando(true);_ultimo='';vigilar(true);}
function vistaTrab(v,p){TV=v;TP=p;const t=$('#gt-trab');t.hidden=false;t.scrollTop=0;const e=QUIEN.emp;
  t.innerHTML=`<div class="gt-tbar"><span class="gt-badge">TREGO</span><b>${esc(titulo(e.nombre))}<small>No. ${esc(e.num)} · ${QUIEN.metodo==='rostro'?'entraste con tu rostro':'entraste con tu código'}</small></b>
    ${v!=='inicio'?`<button data-t="inicio">Inicio</button>`:''}<button data-t="salir">${ico('salir',16)}Salir</button></div><main class="gt-tmain" id="gt-tm"></main>`;
  t.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{if(b.dataset.t==='salir')salirTrab();else vistaTrab(b.dataset.t);});
  ({inicio:tInicio,vacaciones:tVacaciones,prestamos:tPrestamos,registros:tRegistros})[v]($('#gt-tm'),p);
}
function semanaBarras(empId){
  const n=semanaDe(Date.now()),ini=inicioSemana(n),js=jornadas(empId,efectivas()).filter(j=>{const c=j.ent||j.sal;return c.ts>=ini&&c.ts<inicioSemana(n+1);});
  const h=Array(7).fill(0);js.forEach(j=>{h[diaDeSemana((j.ent||j.sal).ts)]+=calcular(j).horas;});
  const hoy=diaDeSemana(Date.now()),tot=h.reduce((a,b)=>a+b,0),max=D.config.maxSemana;
  return`<div class="gt-card"><span class="cap">Tu semana ${n}</span>
    <div class="gt-barras">${DIAS_SEM.map((d,i)=>`<div><i class="${i===hoy?'hoy':h[i]?'on':''}" style="height:${Math.max(6,Math.min(76,h[i]*7))}px" title="${h[i]} h"></i>${d}</div>`).join('')}</div>
    <div class="gt-entre"><span class="gt-nota">Llevas</span><b class="gt-num">${tot} de ${max} h</b></div><div class="gt-medidor"><i class="${tot>max?'mal':''}" style="width:${Math.min(100,tot/max*100)}%"></i></div></div>`;
}
function tInicio(m){
  const e=QUIEN.emp,d=dentro(e.id),S=e.ingreso?saldoVacaciones(e):null,deuda=D.solicitudes.filter(s=>s.tipo==='prestamo'&&s.empId===e.id&&s.estado==='autorizada').reduce((a,s)=>a+saldoPrestamo(s),0);
  m.innerHTML=`<div class="gt-card"><div class="gt-yo">${avatar(e)}<div><b>Hola, ${esc(titulo(primerNombre(e.nombre)))}</b><span class="gt-estado"><i class="${d?'on':''}"></i>${d?'Dentro desde las '+hhmm(d.ts)+' · '+esc(obraNom(d.obra)):'Fuera de jornada'}</span></div></div>
    <button class="${d?'pri':'oro'} gt-big" id="gt-chk">${d?'Registrar SALIDA':'Registrar ENTRADA'}<small class="gt-num">${hhmm(Date.now())} · ${esc(d?obraNom(d.obra):'Te preguntaremos obra, residente y máquina')}</small></button></div>
  ${semanaBarras(e.id)}
  <div class="gt-grid" style="grid-template-columns:1fr 1fr">
    <button class="gt-acc" data-v="vacaciones"><span class="ib">${ico('sol')}</span><b>Vacaciones</b><small>${S?S.disp+' días disponibles':'Faltan tus datos'}</small></button>
    <button class="gt-acc" data-v="prestamos"><span class="ib">${ico('dinero')}</span><b>Préstamo</b><small>${deuda?'Saldo '+dinero(deuda):'Solicitar'}</small></button>
    <button class="gt-acc" data-v="registros" style="grid-column:1/-1;min-height:0;flex-direction:row;align-items:center"><span class="ib">${ico('lista')}</span><b style="flex:1">Mis entradas y salidas</b></button></div>`;
  m.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>vistaTrab(b.dataset.v));
  $('#gt-chk').onclick=()=>d?registrar('salida',{obra:d.obra,res:d.res,maq:d.maq}):pedirContexto();
}
// Al entrar: obra, residente y máquina (se recuerdan para la próxima vez; en modo checador obra y residente ya van puestos)
function pedirContexto(){
  const e=QUIEN.emp,ult=DISP.ult[e.id]||{},k=QUIEN.enKiosco?DISP.kiosco:null,obras=catObras(),maqs=catMaqs();
  const res=k?k.res:ult.res;
  const c=abrirModal(`<h3>Registrar entrada</h3><p class="gt-nota">${esc(titulo(e.nombre))} · ${hhmm(Date.now())}</p>
    <label>¿En qué obra estás?<select id="gt-co" ${k?'disabled':''}><option value="">— Elige la obra —</option>${obras.map(o=>`<option value="${esc(o.code)}" ${(k?k.obra:ult.obra)===o.code?'selected':''}>${esc(obraNom(o.code))}</option>`).join('')}</select></label>
    <label>¿Quién es tu residente?<select id="gt-cr" ${k?'disabled':''}><option value="">— Elige tu residente —</option>${USUARIOS.map(u=>`<option value="${esc(u.id)}" ${res===u.id?'selected':''}>${esc(u.name)}</option>`).join('')}<option value="jack" ${res==='jack'?'selected':''}>Jack Alejandro</option></select></label>
    <label>¿Estás en una máquina?<select id="gt-cm"><option value="">No, no estoy en máquina</option>${maqs.map(x=>`<option value="${esc(x.code)}" ${ult.maq===x.code?'selected':''}>${esc(maqNom(x.code))}</option>`).join('')}</select></label>
    <div class="gt-fila"><button data-r="no">Cancelar</button><button class="oro" data-r="si" style="flex:1">Registrar entrada</button></div>`);
  c.onclick=ev=>{const b=ev.target.closest('[data-r]');if(!b)return;if(b.dataset.r==='no'){cerrarModal();if(QUIEN&&QUIEN.enKiosco)salirTrab();return;}
    const ctx={obra:$('#gt-co').value,res:$('#gt-cr').value,maq:$('#gt-cm').value||null};
    if(!ctx.obra||!ctx.res){toast('Elige la obra y tu residente',true);return;}
    DISP.ult[e.id]=ctx;guardarDisp();cerrarModal();registrar('entrada',ctx);};
}
async function registrar(tipo,ctx){
  const e=QUIEN.emp,ahora=Date.now(),ult=ultimaChecada(e.id);
  if(ult&&ahora-ult.ts<60e3){toast('Ya registraste tu '+ult.tipo+' hace menos de un minuto',true);if(QUIEN.enKiosco)salirTrab();return;}
  const c={id:uid(),empId:e.id,tipo,ts:ahora,obra:ctx.obra,res:ctx.res,maq:ctx.maq||null,metodo:QUIEN.metodo,foto:QUIEN.foto,dispositivo:DISP.id,kiosco:!!QUIEN.enKiosco};
  D.checadas.push(c);if(!guardar()){D.checadas.pop();return;}
  if(tipo==='entrada'&&ctx.maq&&F()&&DBF()){try{await F().setDoc(F().doc(DBF(),'semanas',String(semanaDe(ahora)),'maquinas',ctx.maq),{emp:e.id,res:ctx.res,obra:ctx.obra,ts:F().serverTimestamp()});}catch(x){}}
  sincronizarDia(e.id,ahora);llenarFestivos();
  let sub=obraNom(c.obra)+(c.maq?' · '+c.maq:'')+(QUIEN.metodo==='código'?' · con código':''),det='';
  if(tipo==='salida'){const k=calcular({ent:ult,sal:c});sub+=' · '+fmtH((ahora-ult.ts)/3600e3)+' en obra';det=`para nómina: <b>${k.horas} h</b>${k.extra?` (incluye ${k.extra} h extra)`:''}`;}
  const conf=$('#gt-conf');conf.hidden=false;
  conf.innerHTML=`<div class="gt-conf-hero ${tipo==='salida'?'sal':''}"><span class="gt-conf-ok">${ico('ok',34)}</span><h2>${tipo.toUpperCase()} REGISTRADA</h2><div class="gt-conf-h gt-num">${hhmm(ahora)}</div><p>${esc(sub)}</p></div>
    <div class="gt-conf-body"><div class="gt-card" style="padding:12px"><div class="gt-yo">${QUIEN.foto?`<img class="gt-av" src="${QUIEN.foto}" alt="">`:avatar(e)}<div><b>${esc(titulo(e.nombre))}</b><small>No. ${esc(e.num)}${det?' · '+det:''}</small></div></div></div>
    ${semanaBarras(e.id)}<button class="pri" id="gt-cok" style="padding:15px">${QUIEN.enKiosco?'Listo':'Volver'}</button><p class="gt-nota" id="gt-cta" style="text-align:center"></p></div>`;
  let n=QUIEN.enKiosco?6:0,t=null;const fin=()=>{clearInterval(t);conf.hidden=true;if(QUIEN&&QUIEN.enKiosco)salirTrab();else if(QUIEN)vistaTrab('inicio');};
  if(n){$('#gt-cta').textContent='Regresa al checador en '+n+' s';t=setInterval(()=>{n--;const el=$('#gt-cta');if(el)el.textContent='Regresa al checador en '+n+' s';if(n<=0)fin();},1000);}
  $('#gt-cok').onclick=fin;
  try{navigator.vibrate&&navigator.vibrate(150);}catch(x){}
}
function tRegistros(m,p){
  const e=QUIEN.emp,n=+p||semanaDe(Date.now()),ini=inicioSemana(n),js=jornadas(e.id,efectivas()).filter(j=>{const c=j.ent||j.sal;return c.ts>=ini&&c.ts<inicioSemana(n+1);});
  m.innerHTML=`<div class="gt-entre"><h2>Semana ${n}</h2><div class="gt-fila"><button data-p="${n-1}">←</button>${n<semanaDe(Date.now())?`<button data-p="${n+1}">→</button>`:''}</div></div>
  <p class="gt-nota">${fCorta(ini)} al ${fCorta(ini+6*DIA)}</p>
  <div class="gt-tabla"><table><thead><tr><th>Día</th><th class="n">Entrada</th><th class="n">Salida</th><th class="n">Horas</th><th>Obra</th></tr></thead><tbody>
  ${js.length?js.map(j=>`<tr><td>${esc(fDia((j.ent||j.sal).ts))}</td><td class="n">${j.ent?hhmm(j.ent.ts):'—'}</td><td class="n">${j.sal?hhmm(j.sal.ts):'—'}</td><td class="n">${j.ent&&j.sal?calcular(j).horas+' h':'<span class="gt-tag av">EN CURSO</span>'}</td><td>${esc(obraNom((j.ent||j.sal).obra))}</td></tr>`).join(''):'<tr><td colspan="5" class="gt-vacio">Sin registros esta semana.</td></tr>'}
  </tbody></table></div>`;
  m.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>vistaTrab('registros',b.dataset.p));
}
function faltanDatos(m,e){if(e.salarioDiario>0&&e.ingreso)return false;m.insertAdjacentHTML('beforeend','<div class="gt-vacio">Faltan tu fecha de ingreso o tu salario. Pídele a Jack que los capture.</div>');return true;}
// Vacaciones: saldo, fechas, cuándo regresa, cuántos días le quedan, firma
function formVacaciones(m,e,alEnviar){
  if(faltanDatos(m,e))return;
  const S=saldoVacaciones(e),mias=D.solicitudes.filter(s=>s.tipo==='vacaciones'&&s.empId===e.id).sort((a,b)=>b.creado-a.creado);
  m.insertAdjacentHTML('beforeend',`<div class="gt-kpis"><div class="gt-kpi"><small>Antigüedad</small><b>${S.anios}</b><em>${S.anios===1?'año':'años'}</em></div><div class="gt-kpi"><small>Te corresponden</small><b>${S.derecho}</b><em>días por ley</em></div><div class="gt-kpi" style="--c:var(--av)"><small>Usados / en trámite</small><b>${S.usados} / ${S.pend}</b></div><div class="gt-kpi" style="--c:var(--ok)"><small>Disponibles</small><b>${S.disp}</b><em>días</em></div></div>
  <p class="gt-nota">${S.anios<1?'Tus vacaciones se generan al cumplir tu primer año, el '+fLarga(S.siguiente)+'.':'Periodo de tu año '+S.anios+'. Por ley se deben tomar antes del '+fLarga(S.limite)+'.'}</p>
  ${S.disp>0?`<div class="gt-card"><span class="cap">Pedir vacaciones</span><div class="gt-form"><label>Desde<input type="date" id="gt-vd" min="${iso(Date.now())}"></label><label>Hasta<input type="date" id="gt-vh" min="${iso(Date.now())}"></label></div>
    <div class="gt-alerta av" id="gt-vc">Elige las fechas. No cuentan domingos ni festivos.</div>
    <div class="gt-ley">Solicito disfrutar mis vacaciones en las fechas indicadas, a cuenta del periodo de mi año ${S.anios} de servicio (arts. 76 a 81 de la Ley Federal del Trabajo). La solicitud queda sujeta a autorización.</div>
    ${htmlFirma('gt-fv')}<button class="oro" id="gt-venv" style="padding:15px">Firmar y enviar</button></div>`:''}
  <div class="gt-card"><span class="cap">Mis solicitudes</span>${listaSolicitudes(mias)}</div>`);
  if(S.disp<=0)return;FIRMAS['gt-fv']=panelFirma($('#gt-fv'));
  const calc=()=>{const a=$('#gt-vd').value,b=$('#gt-vh').value,el=$('#gt-vc');if(!a||!b||b<a){el.className='gt-alerta av';el.textContent='Elige las fechas. No cuentan domingos ni festivos.';return 0;}
    const n=diasHabiles(a,b).length,queda=S.disp-n;
    el.className='gt-alerta '+(queda<0?'':'av');
    el.innerHTML=queda<0?`Son <b>${n} días</b> y solo tienes <b>${S.disp}</b>.`:`Te tomarías <b>${n} ${n===1?'día':'días'}</b> y <b>regresas el ${fHoy(siguienteHabil(deIso(b)))}</b>. Te quedarían <b>${queda} días</b>. Prima vacacional estimada: ${dinero(n*e.salarioDiario*0.25)}.`;
    return queda<0?-1:n;};
  $('#gt-vd').onchange=$('#gt-vh').onchange=calc;
  $('#gt-venv').onclick=()=>{const n=calc();if(n<=0){toast(n<0?'No tienes suficientes días':'Elige fechas válidas',true);return;}if(FIRMAS['gt-fv'].vacio()){toast('Falta tu firma',true);return;}
    crearSolicitud(e,'vacaciones',{desde:$('#gt-vd').value,hasta:$('#gt-vh').value,dias:n,periodo:S.anios,prima:+(n*e.salarioDiario*0.25).toFixed(2)},FIRMAS['gt-fv'].png());alEnviar();};
}
// Préstamo: cuánto pide y cuánto quiere que le descuenten por semana
function formPrestamo(m,e,alEnviar){
  const mios=D.solicitudes.filter(s=>s.tipo==='prestamo'&&s.empId===e.id).sort((a,b)=>b.creado-a.creado),deuda=mios.filter(s=>s.estado==='autorizada').reduce((a,s)=>a+saldoPrestamo(s),0);
  m.insertAdjacentHTML('beforeend',`<div class="gt-kpis"><div class="gt-kpi"><small>Adeudo actual</small><b>${dinero(deuda)}</b></div></div>
  <div class="gt-card"><span class="cap">Pedir préstamo</span><div class="gt-form"><label>¿Cuánto necesitas?<input type="number" id="gt-pm" min="1" step="50" inputmode="decimal"></label><label>¿Cuánto quieres que te descuenten por semana?<input type="number" id="gt-pd" min="1" step="50" inputmode="decimal"></label><label>Motivo (opcional)<input id="gt-pmo" maxlength="140"></label></div>
    <div class="gt-alerta av" id="gt-pc">Escribe el monto y el descuento semanal.</div>
    <div class="gt-ley">Solicito un anticipo de salario por el monto indicado y autorizo que el monto que la empresa apruebe se descuente de mi salario semanal, sin intereses, dentro de los límites de los artículos 110, fracción I, y 111 de la Ley Federal del Trabajo. Jack decide el monto y el descuento finales.</div>
    ${htmlFirma('gt-fp')}<button class="oro" id="gt-penv" style="padding:15px">Firmar y enviar</button></div>
  <div class="gt-card"><span class="cap">Mis préstamos</span>${listaSolicitudes(mios)}</div>`);
  FIRMAS['gt-fp']=panelFirma($('#gt-fp'));
  const calc=()=>{const mo=+$('#gt-pm').value,de=+$('#gt-pd').value,el=$('#gt-pc');if(!(mo>0)||!(de>0)){el.textContent='Escribe el monto y el descuento semanal.';return null;}
    const s=Math.ceil(mo/de);el.innerHTML=`Pides <b>${dinero(mo)}</b> y lo pagarías en <b>${s} ${s===1?'semana':'semanas'}</b> de ${dinero(Math.min(de,mo))}.`;return{solicitado:mo,descuentoPedido:de};};
  $('#gt-pm').oninput=$('#gt-pd').oninput=calc;
  $('#gt-penv').onclick=()=>{const r=calc();if(!r){toast('Escribe el monto y el descuento',true);return;}if(FIRMAS['gt-fp'].vacio()){toast('Falta tu firma',true);return;}
    r.motivo=$('#gt-pmo').value.trim();crearSolicitud(e,'prestamo',r,FIRMAS['gt-fp'].png());alEnviar();};
}
const tVacaciones=m=>{m.innerHTML='<h2>Vacaciones</h2>';formVacaciones(m,QUIEN.emp,()=>vistaTrab('vacaciones'));};
const tPrestamos=m=>{m.innerHTML='<h2>Préstamo</h2>';formPrestamo(m,QUIEN.emp,()=>vistaTrab('prestamos'));};
function crearSolicitud(e,tipo,datos,firma){
  const s={id:uid(),tipo,empId:e.id,creado:Date.now(),estado:'pendiente',firma,foto:QUIEN?QUIEN.foto:null,acceso:QUIEN?QUIEN.metodo:'cuenta',dispositivo:DISP.id,datos};
  D.solicitudes.push(s);bitacora('Solicitud de '+tipo+' de '+e.nombre);if(guardar())toast('Solicitud enviada. Jack la revisará.');
}
function listaSolicitudes(l,admin){
  if(!l.length)return'<div class="gt-vacio">Sin solicitudes.</div>';
  return'<div style="display:flex;flex-direction:column;gap:8px">'+l.map(s=>{const e=emp(s.empId)||{nombre:'?'};
    const est={pendiente:'<span class="gt-tag av">PENDIENTE</span>',autorizada:'<span class="gt-tag ok">AUTORIZADA</span>',rechazada:'<span class="gt-tag mal">RECHAZADA</span>'}[s.estado];
    const det=s.tipo==='vacaciones'?`${s.datos.dias} días · ${fCorta(deIso(s.datos.desde))} al ${fCorta(deIso(s.datos.hasta))}`:(s.estado==='autorizada'?`Autorizado ${dinero(s.datos.monto)} · ${dinero(s.datos.descuento)}/sem · saldo ${dinero(saldoPrestamo(s))}`:`Pide ${dinero(s.datos.solicitado)} · ${dinero(s.datos.descuentoPedido)}/sem`);
    return`<div class="gt-sol">${admin?avatar(e):''}<div><b>${s.tipo==='vacaciones'?'Vacaciones':'Préstamo'}${admin?' · '+esc(titulo(e.nombre)):''}</b><small>${det}</small></div>${est}<button data-ver="${s.id}">${admin&&s.estado==='pendiente'&&esJack()&&!QUIEN?'Revisar':'Ver'}</button></div>`;}).join('')+'</div>';
}

/* ═════════ MODO CHECADOR (dispositivo de obra) ═════════ */
function pintarKiosco(){
  const k=DISP.kiosco,a=$('#gt-kiosco');a.hidden=false;
  a.innerHTML=`<div class="gt-franja"></div><div class="gt-osc-in">
    <div class="gt-osc-top"><span class="gt-badge">TREGO</span><span class="gt-chip">● OBRA ${esc(obraNom(k.obra))}</span><span style="flex:1"></span><button id="gt-kmenu" style="font-size:13px;padding:8px 12px">Menú (residente)</button></div>
    <div><div class="gt-reloj"><b class="gt-num" id="gt-rel">--:--</b><small id="gt-fec"></small></div>
      <div class="gt-anillo"><div><video id="gt-v" playsinline muted autoplay></video><canvas id="gt-c"></canvas></div></div><div class="gt-msg" id="gt-m">Mira a la cámara para checar</div></div>
    <div class="gt-panel"><h3 style="text-align:center">Checa con tu PIN</h3><div id="gt-pad"></div>
      <p class="gt-nota" style="color:#B6AE9E">Residente: ${esc(nombreUsuario(k.res))}. Para vacaciones y préstamos entra desde tu celular.</p></div></div>`;
  reloj();
  const alTrab=async(e,metodo,f)=>{detenerAcceso();apagarCamara();await cargarUsuarios();QUIEN={tipo:'trab',emp:e,metodo,foto:f,enKiosco:true};
    const d=dentro(e.id);if(d)registrar('salida',{obra:d.obra,res:d.res,maq:d.maq});else pedirContexto();};
  const pad=teclado($('#gt-pad'),async cod=>{const e=await buscarPorCodigo(cod,x=>!esStaff(x));if(!e){toast('PIN incorrecto',true);pad.reset();return;}
    let f=null;try{const v=$('#gt-v');if(v&&v.readyState>=2)f=foto(v);}catch(x){}alTrab(e,'código',f);});
  const m=(t,mal)=>{const el=$('#gt-m');if(el){el.textContent=t;el.classList.toggle('mal',!!mal);}};
  accesoFacial($('#gt-v'),$('#gt-c'),m,()=>trabajadores().filter(e=>e.activo&&e.descriptores&&e.descriptores.length),(e,f)=>alTrab(e,'rostro',f));
  $('#gt-kmenu').onclick=salirKiosco;
}
// Para volver al menú se pide el código o el rostro del residente (o de Jack); no se cierra la sesión
function salirKiosco(){
  detenerAcceso();apagarCamara();
  const c=abrirModal(`<h3>Volver al menú principal</h3><p class="gt-nota">Solo un residente o Jack. Escribe tu PIN o mira a la cámara.</p>
    <div id="gt-pad2" class="claro"></div>
    <div class="gt-anillo" style="width:150px;margin:0 auto"><div><video id="gt-v2" playsinline muted autoplay></video><canvas id="gt-c2"></canvas></div></div><p class="gt-nota" id="gt-m2" style="text-align:center">Mira a la cámara</p>
    <div class="gt-fila"><button data-r="no" style="flex:1">Cancelar</button></div>`);
  const ok=()=>{detenerAcceso();apagarCamara();cerrarModal();bitacora('Sale del modo checador ('+obraNom(DISP.kiosco.obra)+')');DISP.kiosco=null;guardarDisp();guardar();cargando(true);_ultimo='';vigilar(true);};
  accesoFacial($('#gt-v2'),$('#gt-c2'),t=>{const el=$('#gt-m2');if(el)el.textContent=t;},()=>D.empleados.filter(e=>esStaff(e)&&e.activo&&e.descriptores&&e.descriptores.length),()=>ok());
  const pad=teclado($('#gt-pad2'),async cod=>{const e=await buscarPorCodigo(cod,esStaff);if(!e){toast('PIN incorrecto',true);pad.reset();return;}ok();});
  c.onclick=ev=>{const b=ev.target.closest('[data-r]');if(!b)return;detenerAcceso();apagarCamara();cerrarModal();pintarKiosco();};
}

/* ═════════ SISTEMA: Jack y residentes ═════════ */
function navItems(){
  const j=esJack(),pend=D.solicitudes.filter(s=>s.estado==='pendiente').length,porConf=filasPorConfirmar().length;
  const it=[{v:'inicio',t:'Inicio',i:'inicio'},{sep:'Operación'},{v:'hoy',t:'Panel del día',i:'hoy'},{v:'nomina',t:'Nómina semanal',i:'nomina'},{v:'repo',t:'Reposiciones',i:'repo'},
    {sep:'Asistencia'},{v:'confirmar',t:'Confirmar horas',i:'confirmar',n:porConf},{v:'kiosco',t:'Modo checador',i:'kiosco'}];
  if(j)it.push({v:'registro',t:'Registro exacto',i:'registro'},{v:'autoriza',t:'Autorizaciones',i:'autoriza',n:pend},{sep:'Administración'},{v:'trab',t:'Trabajadores',i:'trab'},{v:'reportes',t:'Reportes y Excel',i:'reporte'},{v:'ajustes',t:'Ajustes',i:'ajustes'});
  else it.push({v:'solic',t:'Mis vacaciones y préstamos',i:'solic'});
  return it;
}
function pintarSistema(){
  document.body.classList.add('gt-shell');
  const s=$('#gt-side'),b=$('#gt-bot'),yo=staffEmp()||{nombre:nombreUsuario(STAFF())};s.hidden=false;b.hidden=false;
  const items=navItems();
  s.innerHTML=`<div class="gt-franja"></div><div class="gt-marca"><span class="gt-badge">TREGO</span><div><b>Grupo Trego</b><small>Asistencia · Nómina · Reposiciones</small></div></div>
    <div class="gt-navs">${items.map(x=>x.sep?`<div class="sep">${x.sep}</div>`:`<button class="gt-nav ${VISTA===x.v?'act':''}" data-nav="${x.v}">${ico(x.i,19)}<span>${x.t}</span>${x.n?`<span class="n">${x.n}</span>`:''}</button>`).join('')}</div>
    <div class="gt-pie"><div class="gt-quien">${avatar(yo)}<div><b>${esc(titulo(yo.nombre))}</b><small>${esJack()?'Administrador · acceso total':'Residente'}</small></div></div>
      <button class="gt-nav ${VISTA==='rostro'?'act':''}" data-nav="rostro">${ico('cara',19)}<span>Mi rostro</span></button><button class="gt-nav" data-nav="salir">${ico('salir',19)}<span>Salir</span></button></div>`;
  b.innerHTML=['inicio','nomina','repo','confirmar'].map(v=>{const x=items.find(i=>i.v===v);return`<button class="${VISTA===v?'act':''}" data-nav="${v}">${ico(x.i,22)}<span>${x.t.split(' ')[0]}</span></button>`;}).join('')+`<button data-nav="mas">${ico('mas',22)}<span>Más</span></button>`;
  root.querySelectorAll('#gt-side [data-nav],#gt-bot [data-nav]').forEach(x=>x.onclick=()=>navegar(x.dataset.nav));
}
async function navegar(v,p){
  $('#gt-side').classList.remove('abierta');
  if(v==='mas'){$('#gt-side').classList.add('abierta');return;}
  if(v==='salir'){if(!await confirmar('Salir','Se cierra tu sesión en este dispositivo.','Salir'))return;cargando(true,'Saliendo…');ocultarSistema();try{await NOM().doLogout();}catch(e){}_ultimo='';return;}
  VISTA=v;PARAM=p;pintarSistema();
  if(v==='nomina'){$('#gt-vista').hidden=true;try{window.__repoCerrar&&window.__repoCerrar();}catch(e){}return;}
  if(v==='repo'){$('#gt-vista').hidden=true;try{window.__repoAbrir&&window.__repoAbrir(esJack()?'repo':'semanas');}catch(e){}return;}
  try{window.__repoCerrar&&window.__repoCerrar();}catch(e){}
  abrirVista();
}
function abrirVista(){const vw=$('#gt-vista');vw.hidden=false;vw.scrollTop=0;vw.innerHTML='<div class="gt-vin" id="gt-vin"></div>';(VS[VISTA]||VS.hoy)($('#gt-vin'),PARAM);}
function ocultarSistema(){document.body.classList.remove('gt-shell');['#gt-side','#gt-bot','#gt-vista'].forEach(s=>$(s).hidden=true);}
const VS={};
const cab=(t,s,der='')=>`<div class="gt-cab"><div><h2>${t}</h2>${s?`<span>${s}</span>`:''}</div>${der}</div>`;
const filtroMio=()=>esJack()?null:(c=>c.res===STAFF());
function filasPorConfirmar(){const w=semanaActiva();return resumenSemana(w,filtroMio()).filas.filter(f=>!D.confirmaciones[w+'_'+f.emp.id]).map(f=>({w,f}));}
const puedeEditar=n=>esJack()||n===semanaActiva();

// ── Inicio: los módulos para elegir ──
VS.inicio=m=>{
  const j=esJack(),pend=D.solicitudes.filter(s=>s.estado==='pendiente').length,porConf=filasPorConfirmar().length;
  const mods=navItems().filter(x=>!x.sep&&x.v!=='inicio');
  const desc={hoy:'Quién está trabajando y qué falta hoy',nomina:'Captura y cierre de la semana',repo:j?'Revisar y pagar gastos':'Subir facturas y gastos',confirmar:'Revisar y confirmar horas de la semana',kiosco:'Dejar este dispositivo como checador de obra',
    registro:'Entradas y salidas exactas, sin cambios',autoriza:'Vacaciones y préstamos por autorizar',trab:'Altas, códigos, salarios y rostro',reportes:'Horas de la semana y Excel',ajustes:'Horario, horas extra y salario mínimo',solic:'Pedir vacaciones o préstamo'};
  const hr=new Date(Date.now()).getHours(),saludo=hr<12?'Buenos días':hr<19?'Buenas tardes':'Buenas noches';
  m.innerHTML=cab(saludo+', '+esc(j?'Jack':titulo(nombreUsuario(STAFF()))),'¿Qué vas a hacer hoy?')+`
  ${pend&&j?`<div class="gt-alerta av">${ico('alerta')}<span>Tienes <b>${pend} ${pend===1?'solicitud':'solicitudes'}</b> por autorizar.</span></div>`:''}
  <div class="gt-grid gt-mods">${mods.map(x=>`<button class="gt-acc" data-ir="${x.v}"><span class="ib">${ico(x.i,22)}</span><b>${x.t}</b><small>${desc[x.v]||''}</small>${x.n?`<span class="gt-tag mal" style="margin-top:auto">${x.n} PENDIENTE${x.n===1?'':'S'}</span>`:''}</button>`).join('')}</div>`;
  m.querySelectorAll('[data-ir]').forEach(b=>b.onclick=()=>navegar(b.dataset.ir));
};

// ── Panel del día ──
VS.hoy=m=>{
  llenarFestivos();
  const ahora=Date.now(),hoy0=medianoche(ahora),mio=filtroMio(),lista=efectivas().filter(c=>!mio||mio(c));
  const tr=trabajadores().filter(e=>e.activo),presentes=tr.filter(e=>{const d=dentro(e.id);return d&&(!mio||mio(d));});
  const checaronHoy=new Set(lista.filter(c=>c.ts>=hoy0).map(c=>c.empId));
  const sinSalida=tr.filter(e=>jornadas(e.id,lista).some(j=>j.ent&&!j.sal&&ahora-j.ent.ts>=16*3600e3)).length;
  const n=semanaDe(ahora),R=resumenSemana(n,mio),pasan=R.filas.filter(f=>f.total>D.config.maxSemana),cerca=R.filas.filter(f=>f.total<=D.config.maxSemana&&f.total>=D.config.maxSemana-8);
  const pend=D.solicitudes.filter(s=>s.estado==='pendiente'),porConf=filasPorConfirmar().length;
  const obras={};lista.filter(c=>c.ts>=inicioSemana(n)).forEach(c=>{const o=obras[c.obra]=obras[c.obra]||{vistos:new Set(),hoy:new Set(),res:c.res};o.vistos.add(c.empId);if(c.ts>=hoy0)o.hoy.add(c.empId);});
  const hr=new Date().getHours(),saludo=hr<12?'Buenos días':hr<19?'Buenas tardes':'Buenas noches';
  m.innerHTML=cab(saludo+', '+esc(esJack()?'Jack':titulo(nombreUsuario(STAFF()))),fHoy(ahora)+' · semana '+n+(esJack()?' · todas las obras':' · tus trabajadores'))+`
  <div class="gt-kpis">
    <div class="gt-kpi" style="--c:var(--ok)"><small>Trabajando ahora</small><b>${presentes.length}</b><em>de ${tr.length} con alta</em></div>
    <div class="gt-kpi" style="--c:var(--gd)"><small>Checaron hoy</small><b>${checaronHoy.size}</b><em>${checaronHoy.size?'con entrada registrada':'nadie todavía'}</em></div>
    <div class="gt-kpi" style="--c:var(--av)"><small>Sin salida</small><b>${sinSalida}</b><em>${sinSalida?'por revisar':'todo en orden'}</em></div>
    ${esJack()?`<div class="gt-kpi" style="--c:var(--mal)"><small>Por autorizar</small><b>${pend.length}</b><em>${pend.filter(s=>s.tipo==='vacaciones').length} vacaciones · ${pend.filter(s=>s.tipo==='prestamo').length} préstamos</em></div>`
      :`<div class="gt-kpi" style="--c:var(--mal)"><small>Por confirmar</small><b>${porConf}</b><em>semanas de trabajadores</em></div>`}
  </div>
  ${pasan.length?`<div class="gt-alerta">${ico('alerta')}<span><b>${pasan.length} ${pasan.length===1?'trabajador pasa':'trabajadores pasan'} de ${D.config.maxSemana} h</b> esta semana: ${pasan.map(f=>esc(titulo(f.emp.nombre))).join(', ')}. Lo que pase de ${D.config.maxSemana} h es tiempo extra.</span></div>`:''}
  ${cerca.length?`<div class="gt-alerta av">${ico('alerta')}<span><b>${cerca.length} cerca del límite:</b> ${cerca.map(f=>esc(titulo(f.emp.nombre))+' ('+f.total+' h)').join(', ')}.</span></div>`:''}
  <div class="gt-dos">
    <div class="gt-card"><span class="cap">Asistencia por obra · hoy</span>${Object.keys(obras).length?Object.entries(obras).map(([c,o])=>{const p=Math.round(o.hoy.size/o.vistos.size*100);
      return`<div class="gt-obra"><div><b>${esc(obraNom(c))}</b><small>${esc(nombreUsuario(o.res))} · ${o.hoy.size} de ${o.vistos.size} de la semana</small></div><div class="gt-prog"><i style="width:${p}%;background:${p<80?'var(--av)':'var(--ok)'}"></i></div><b class="gt-num" style="text-align:right">${p}%</b></div>`;}).join(''):'<div class="gt-vacio">Todavía no hay checadas esta semana.</div>'}</div>
    <div class="gt-card"><span class="cap">${esJack()?'Por autorizar':'Trabajando ahora'}</span>
      ${esJack()?(pend.length?listaSolicitudes(pend.slice(0,5),true):'<div class="gt-vacio">Nada pendiente.</div>')
        :(presentes.length?presentes.map(e=>{const d=dentro(e.id);return`<div class="gt-sol">${avatar(e)}<div><b>${esc(titulo(e.nombre))}</b><small>Desde ${hhmm(d.ts)} · ${esc(obraNom(d.obra))}${d.maq?' · '+esc(d.maq):''}</small></div></div>`;}).join(''):'<div class="gt-vacio">Nadie ha checado entrada.</div>')}</div>
  </div>`;
};

// ── Confirmar horas (residente y Jack): primero las semanas en cuadros, luego la tabla ──
function cuadrosSemanas(m,vista,titulo,sub){
  const act=semanaActiva(),cur=semanaDe(Date.now()),desde=Math.max(1,act-9),hasta=cur+3;
  const tieneFest=n=>catFest().some(f=>{const t=deIso(f.d);return t>=inicioSemana(n)&&t<inicioSemana(n+1);});
  let html='';
  for(let n=desde;n<=hasta;n++){
    const ini=inicioSemana(n),pend=n<=cur?resumenSemana(n,filtroMio()).filas.filter(f=>!D.confirmaciones[n+'_'+f.emp.id]).length:0;
    const est=n===act?['Abierta hasta el vie '+new Date(cierreSemana(n)).getDate()+', 6 pm','ok']:n>cur?['Próxima','gris']:n===cur?['Se abre el vie '+new Date(cierreSemana(n-1)).getDate()+', 6 pm','gris']:[esJack()?'Cerrada · puedes editar':'Cerrada · solo ver','gris'];
    const abierta=n===act||(esJack()&&n<=cur);
    html+=`<button class="gt-sem ${n===act?'act':''}" data-sem="${n}" ${n>cur?'disabled':''}><span class="gt-entre"><b>Semana ${n}</b><span class="gt-lock ${abierta?'':'cerr'}">${ico(abierta?'abierto':'cerrado',20)}</span></span>
      <span class="gt-sem-f">${esc(fSem(ini))} – ${esc(fSem(ini+6*DIA))}</span><span class="gt-sem-e ${est[1]}">${esc(est[0])}</span>
      <span class="gt-fila" style="gap:6px">${n===act?`<span class="gt-tag oro llena">${esc(vista==='confirmar'?'SEMANA A CONFIRMAR':'SEMANA ACTIVA')}</span>`:''}${n===cur&&n!==act?'<span class="gt-tag oro">EN CURSO</span>':''}${tieneFest(n)?'<span class="gt-tag oro">TIENE FESTIVO</span>':''}${pend&&vista==='confirmar'?`<span class="gt-tag av">${pend} POR CONFIRMAR</span>`:''}</span></button>`;
  }
  m.innerHTML=cab(titulo,sub)+`<div class="gt-sems">${html}</div>`;
  m.querySelectorAll('[data-sem]').forEach(b=>b.onclick=()=>navegar(vista,b.dataset.sem));
}
VS.confirmar=(m,p)=>{
  if(!p)return cuadrosSemanas(m,'confirmar','¿Qué semana deseas confirmar?','Semanas de jueves a miércoles · la semana se cierra el viernes a las 6 pm y se abre la siguiente');
  const n=+p,ed=puedeEditar(n),{ini,filas}=resumenSemana(n,filtroMio());
  m.innerHTML=cab('Confirmar horas · semana '+n,fCorta(ini)+' al '+fCorta(ini+6*DIA)+' (jueves a miércoles)',`<button data-volver>← Semanas</button>`)+`
  ${ed?`<p class="gt-nota">Estas horas ya se cargaron solas en Nómina semanal. Revisa las marcas, toca un día para ver el detalle o corregir, y confirma a cada trabajador.${n===semanaActiva()?' Tienes hasta el <b>viernes '+new Date(cierreSemana(n)).getDate()+' a las 6 pm</b>.':''}</p>`
    :`<div class="gt-alerta av">${ico('cerrado')}<span>${n>semanaActiva()?'Esta semana se abre el viernes a las 6 pm.':'Esta semana ya está cerrada: solo puedes verla.'}</span></div>`}
  ${filas.length?`<div class="gt-tabla"><table><thead><tr><th>Trabajador</th>${DIAS_SEM.map((d,i)=>`<th class="c">${d} ${new Date(ini+i*DIA).getDate()}</th>`).join('')}<th class="n">Total</th><th>Revisar</th><th></th></tr></thead><tbody>
  ${filas.map(f=>{const k=n+'_'+f.emp.id,cf=D.confirmaciones[k];
    return`<tr class="${f.total>D.config.maxSemana?'exceso':''}"><td><div class="gt-yo">${avatar(f.emp,'gt-mini')}<span>${esc(titulo(f.emp.nombre))}</span></div></td>${f.dias.map((d,i)=>{const inc=d.flags.has('sin salida')||d.flags.has('sin entrada'),cur=d.flags.has('trabajando');
      const col=inc?'var(--av)':d.flags.has('con código')||d.flags.has('corregida')||d.flags.has('salió temprano')?'var(--gd)':'inherit';
      return`<td class="c">${d.js.length?`<button class="gt-celda" data-e="${esc(f.emp.id)}" data-d="${i}" style="color:${col}" title="${esc([...d.flags].join(', '))}">${inc?'?':cur?'…':d.h}</button>`:'<span style="color:#C9C1B0">—</span>'}</td>`;}).join('')}
      <td class="n"><b>${f.total} h</b>${f.total>D.config.maxSemana?`<br><small style="color:var(--mal)">${f.total-D.config.maxSemana} h extra</small>`:''}</td>
      <td style="white-space:normal;max-width:240px">${[...f.flags].map(x=>`<span class="gt-tag ${x.startsWith('pasa')?'mal':x.startsWith('sin')?'av':x==='hora extra'?'oro':''}">${esc(x.toUpperCase())}</span>`).join(' ')}</td>
      <td>${cf?`<span class="gt-tag ok" title="${esc(nombreUsuario(cf.por))} · ${fCorta(cf.ts)} ${hhmm(cf.ts)}">CONFIRMADO</span>${esJack()?` <button class="link" data-des="${esc(k)}">quitar</button>`:''}`:ed?`<button class="pri" data-conf="${esc(k)}">Confirmar</button>`:'<span class="gt-tag av">SIN CONFIRMAR</span>'}</td></tr>`;}).join('')}
  </tbody></table></div>
  ${ed?'<div class="gt-fila"><button class="oro" id="gt-confall">Confirmar a todos los que no tienen marcas</button></div>':''}`:'<div class="gt-vacio">Sin checadas en esta semana.</div>'}`;
  m.querySelector('[data-volver]').onclick=()=>navegar('confirmar');
  m.querySelectorAll('[data-conf]').forEach(b=>b.onclick=()=>{D.confirmaciones[b.dataset.conf]={por:STAFF(),ts:Date.now()};bitacora('Confirma horas '+b.dataset.conf);guardar();navegar('confirmar',n);});
  m.querySelectorAll('[data-des]').forEach(b=>b.onclick=()=>{delete D.confirmaciones[b.dataset.des];bitacora('Quita confirmación '+b.dataset.des);guardar();navegar('confirmar',n);});
  m.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>detalleDia(b.dataset.e,+b.dataset.d,n));
  const all=$('#gt-confall');if(all)all.onclick=()=>{let c=0;filas.forEach(f=>{const k=n+'_'+f.emp.id;if(!D.confirmaciones[k]&&!f.flags.size){D.confirmaciones[k]={por:STAFF(),ts:Date.now()};c++;}});bitacora('Confirma '+c+' trabajadores semana '+n);guardar();toast(c?c+' confirmados':'Todos tienen marcas por revisar',!c);navegar('confirmar',n);};
};
function detalleDia(empId,dia,n){
  const e=emp(empId),d0=inicioSemana(n)+dia*DIA,d1=inicioSemana(n)+(dia+1)*DIA,anul=new Set(D.correcciones.filter(c=>c.tipo==='anular').map(c=>c.checadaId));
  const orig=D.checadas.filter(c=>c.empId===empId&&c.ts>=d0&&c.ts<d1),agr=efectivas().filter(c=>c.corr&&c.empId===empId&&c.ts>=d0&&c.ts<d1);
  const js=jornadas(empId,efectivas()).filter(j=>{const c=j.ent||j.sal;return c.ts>=d0&&c.ts<d1;});
  const k=js.map(calcular).reduce((a,x)=>({h:a.h+x.horas,ex:a.ex+x.extra,re:a.re+x.retardo}),{h:0,ex:0,re:0});
  const ed=puedeEditar(n);
  const c=abrirModal(`<h3>${esc(titulo(e.nombre))}</h3><p class="gt-nota">${fLarga(d0)} · para nómina: <b>${k.h} h</b>${k.ex?' · '+k.ex+' h extra':''}${k.re?' · llegó '+fmtMin(k.re)+' tarde (no se descuenta)':''}</p>
    <div class="gt-tabla"><table><thead><tr><th></th><th>Tipo</th><th class="n">Hora</th><th>Cómo</th><th></th></tr></thead><tbody>
    ${orig.concat(agr).sort((a,b)=>a.ts-b.ts).map(x=>`<tr${anul.has(x.id)?' style="opacity:.5;text-decoration:line-through"':''}><td>${x.foto?`<img class="gt-mini" src="${x.foto}" alt="">`:''}</td><td>${x.tipo}</td><td class="n">${hhmm(x.ts)}</td><td style="white-space:normal">${esc(x.metodo)}${x.maq?' · '+esc(x.maq):''}${x.corr?' · '+esc(x.corr.motivo)+' ('+esc(nombreUsuario(x.corr.por))+')':''}</td><td>${ed&&!x.corr&&!anul.has(x.id)?`<button class="link" data-anular="${x.id}">Anular</button>`:''}</td></tr>`).join('')||'<tr><td colspan="5" class="gt-vacio">Sin checadas</td></tr>'}
    </tbody></table></div>
    ${ed?`<span class="cap">Agregar checada que faltó</span>
    <div class="gt-form"><label>Tipo<select id="gt-ct"><option value="entrada">Entrada</option><option value="salida">Salida</option></select></label><label>Hora<input type="time" id="gt-ch"></label></div>
    <label>Motivo (también para anular)<input id="gt-cm" placeholder="Ej. olvidó checar salida, confirmado en obra"></label>
    <p class="gt-nota">La checada original nunca se borra: queda en el Registro exacto de Jack.</p>
    <div class="gt-fila"><button data-r="cerrar">Cerrar</button><button class="pri" data-r="agregar" style="flex:1">Agregar corrección</button></div>`:'<p class="gt-nota">Semana cerrada: solo se puede ver.</p><div class="gt-fila"><button data-r="cerrar">Cerrar</button></div>'}`);
  c.onclick=async ev=>{const an=ev.target.closest('[data-anular]');
    if(an){const mot=$('#gt-cm').value.trim();if(!mot){toast('Escribe el motivo',true);$('#gt-cm').focus();return;}
      D.correcciones.push({id:uid(),tipo:'anular',checadaId:an.dataset.anular,empId,motivo:mot,por:STAFF(),creado:Date.now()});bitacora('Anula checada de '+e.nombre+': '+mot);guardar();await sincronizarDia(empId,d0+12*3600e3);detalleDia(empId,dia,n);return;}
    const b=ev.target.closest('[data-r]');if(!b)return;if(b.dataset.r==='cerrar'){cerrarModal();abrirVista();return;}
    const h=$('#gt-ch').value,mot=$('#gt-cm').value.trim();if(!h||!mot){toast('Pon la hora y el motivo',true);return;}
    const[hh,mm]=h.split(':').map(Number),t=new Date(d0);t.setHours(hh,mm,0,0);const ref=orig[0]||{},ctx=DISP.ult[empId]||{};
    D.correcciones.push({id:uid(),tipo:'agregar',tipoChecada:$('#gt-ct').value,ts:t.getTime(),obra:ref.obra||ctx.obra||'',res:ref.res||STAFF(),maq:ref.maq||null,empId,motivo:mot,por:STAFF(),creado:Date.now()});
    bitacora('Agrega '+$('#gt-ct').value+' '+h+' a '+e.nombre+': '+mot);guardar();await sincronizarDia(empId,t.getTime());detalleDia(empId,dia,n);};
}

// ── Registro exacto (solo Jack; nadie lo puede modificar) ──
VS.registro=(m,p)=>{
  if(!esJack())return navegar('hoy');
  const n=+p||semanaDe(Date.now()),ini=inicioSemana(n),anul=new Set(D.correcciones.filter(c=>c.tipo==='anular').map(c=>c.checadaId));
  const l=D.checadas.filter(c=>c.ts>=ini&&c.ts<inicioSemana(n+1)).sort((a,b)=>b.ts-a.ts);
  m.innerHTML=cab('Registro exacto · semana '+n,'Cada checada al segundo, tal como se registró',`<div class="gt-fila"><span class="gt-candado">🔒 Nadie lo puede modificar ni borrar</span><button data-s="${n-1}">←</button>${n<semanaDe(Date.now())?`<button data-s="${n+1}">→</button>`:''}<button class="pri" id="gt-rxls">Excel</button></div>`)+`
  ${l.length?`<div class="gt-tabla"><table><thead><tr><th></th><th>Fecha</th><th>Trabajador</th><th>Tipo</th><th class="n">Hora exacta</th><th>Retardo / extra</th><th>Obra</th><th>Residente</th><th>Máquina</th><th>Cómo</th><th>Nota</th></tr></thead><tbody>
  ${l.map(c=>{const e=emp(c.empId)||{nombre:'?'},H=horario(c.ts);let rx='';
    if(H&&c.tipo==='entrada'&&c.ts>H.ini+59e3)rx='<span class="gt-tag av">'+fmtMin(Math.round((c.ts-H.ini)/60000))+' tarde</span>';
    if(H&&c.tipo==='salida'&&c.ts>H.fin+59e3)rx='<span class="gt-tag oro">'+fmtMin(Math.round((c.ts-H.fin)/60000))+' después</span>';
    if(H&&c.tipo==='salida'&&c.ts<H.fin-59e3)rx='<span class="gt-tag">'+fmtMin(Math.round((H.fin-c.ts)/60000))+' antes</span>';
    return`<tr><td>${c.foto?`<img class="gt-mini" src="${c.foto}" alt="">`:''}</td><td>${esc(fDia(c.ts))}</td><td>${esc(titulo(e.nombre))}</td><td>${c.tipo}</td><td class="n"><b>${hhmmss(c.ts)}</b></td><td>${rx}</td><td>${esc(c.obra)}</td><td>${esc(nombreUsuario(c.res))}</td><td>${esc(c.maq||'—')}</td><td>${esc(c.metodo)}${c.kiosco?' · checador de obra':''}</td><td>${anul.has(c.id)?'<span class="gt-tag mal">ANULADA EN REVISIÓN</span>':''}</td></tr>`;}).join('')}</tbody></table></div>`:'<div class="gt-vacio">Sin checadas esta semana.</div>'}
  <p class="gt-nota">Las correcciones de residentes no cambian este registro: si una checada se anuló, aquí sigue con su marca. En la versión real el candado también se pone en el servidor.</p>`;
  m.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>navegar('registro',b.dataset.s));
  $('#gt-rxls').onclick=()=>excel('registro_exacto_semana_'+n,{'Registro exacto':l.map(c=>{const e=emp(c.empId)||{};return{Fecha:iso(c.ts),Hora:hhmmss(c.ts),'No.':e.num,Nombre:e.nombre,Tipo:c.tipo,Obra:c.obra,Residente:nombreUsuario(c.res),Maquina:c.maq||'',Metodo:c.metodo,Anulada:anul.has(c.id)?'sí':''};})});
};

// ── Autorizaciones (solo Jack): separadas en Vacaciones y Préstamos ──
VS.autoriza=(m,p)=>{
  if(!esJack())return navegar('inicio');
  const tipo=p==='prestamo'?'prestamo':'vacaciones',de=t=>D.solicitudes.filter(s=>s.tipo===t);
  const pend=de(tipo).filter(s=>s.estado==='pendiente').sort((a,b)=>a.creado-b.creado),hist=de(tipo).filter(s=>s.estado!=='pendiente').sort((a,b)=>(b.resolucion?b.resolucion.ts:0)-(a.resolucion?a.resolucion.ts:0));
  const np=t=>de(t).filter(s=>s.estado==='pendiente').length;
  m.innerHTML=cab('Autorizaciones','Solo tú puedes autorizar. Cada decisión queda firmada.')+`
  <div class="gt-tabs">${[['vacaciones','Vacaciones','sol'],['prestamo','Préstamos','dinero']].map(([v,t,i])=>`<button class="${tipo===v?'act':''}" data-tab="${v}">${ico(i,18)}${t}${np(v)?`<span class="n">${np(v)}</span>`:''}</button>`).join('')}</div>
  <div class="gt-card"><span class="cap">${tipo==='vacaciones'?'Vacaciones':'Préstamos'} pendientes (${pend.length})</span>${listaSolicitudes(pend,true)}</div>
  <div class="gt-card"><span class="cap">Resueltas</span>${listaSolicitudes(hist,true)}</div>`;
  m.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>navegar('autoriza',b.dataset.tab));
};
function verSolicitud(id){
  const s=D.solicitudes.find(x=>x.id===id);if(!s)return;
  const e=emp(s.empId)||{nombre:'?',num:'?'},vac=s.tipo==='vacaciones',j=esJack()&&!QUIEN,puede=j&&s.estado==='pendiente',abonos=D.abonos.filter(a=>a.solId===s.id);
  const c=abrirModal(`<div class="gt-comp"><h4>${vac?'Solicitud de vacaciones':'Solicitud de préstamo'} · ${esc(D.config.empresa)}</h4>
    <div><b>${esc(titulo(e.nombre))}</b> · No. ${esc(e.num)}</div><div class="gt-nota">Folio ${esc(s.id.toUpperCase())} · ${fLarga(s.creado)} ${hhmm(s.creado)}</div><hr>
    ${vac?`<div>Del <b>${fLarga(deIso(s.datos.desde))}</b> al <b>${fLarga(deIso(s.datos.hasta))}</b>: <b>${s.datos.dias} días</b> (año ${s.datos.periodo}). Regresa el ${fHoy(siguienteHabil(deIso(s.datos.hasta)))}. Prima vacacional estimada: ${dinero(s.datos.prima)}.</div>`
    :`<div>Pide <b>${dinero(s.datos.solicitado)}</b> con descuento de <b>${dinero(s.datos.descuentoPedido)}</b> por semana${s.datos.motivo?' · '+esc(s.datos.motivo):''}.</div>${s.estado==='autorizada'?`<div>Autorizado: <b>${dinero(s.datos.monto)}</b>, descuento <b>${dinero(s.datos.descuento)}</b>/sem (${s.datos.semanas} semanas), sin intereses.</div>`:''}`}
    <div class="gt-fila" style="margin-top:10px;align-items:flex-end"><div><small>Firma del trabajador</small><br><img class="gt-firmaimg" src="${s.firma}" alt="Firma"></div>${s.foto?`<img src="${s.foto}" alt="" style="width:76px;height:76px;border-radius:10px;object-fit:cover">`:''}</div>
    ${s.resolucion?`<hr><div><b>${s.estado==='autorizada'?'Autorizada':'Rechazada'}</b> por Jack Alejandro el ${fLarga(s.resolucion.ts)}${s.resolucion.nota?' · '+esc(s.resolucion.nota):''}</div>${s.resolucion.firma?`<img class="gt-firmaimg" src="${s.resolucion.firma}" alt="Firma">`:''}`:''}
    ${!vac&&s.estado==='autorizada'?`<hr><div><b>Descuentos:</b> ${abonos.length?abonos.map(a=>'Sem. '+a.semana+': '+dinero(a.monto)).join(' · '):'ninguno'} · <b>Saldo ${dinero(saldoPrestamo(s))}</b></div>`:''}</div>
    ${puede&&!vac?`<div class="gt-form"><label>Monto que autorizas<input type="number" id="gt-am" value="${s.datos.solicitado}"></label><label>Descuento por semana<input type="number" id="gt-ad" value="${s.datos.descuentoPedido}"></label></div><div class="gt-alerta av" id="gt-ac"></div>`:''}
    ${puede?`<label>Nota (opcional)<input id="gt-an"></label>${htmlFirma('gt-fa')}`:''}
    <div class="gt-fila gt-noprint">${puede?'<button class="peligro" data-a="rechazar">Rechazar</button><button class="oro" data-a="autorizar" style="flex:1">Firmar y autorizar</button>':''}
      ${j&&!vac&&s.estado==='autorizada'&&saldoPrestamo(s)>0?'<button data-a="abono">Registrar descuento de esta semana</button>':''}
      ${j?'<button class="peligro" data-a="borrar">Borrar</button>':''}<button data-a="imprimir">Imprimir</button><button class="pri" data-a="cerrar">Cerrar</button></div>`);
  if(puede)FIRMAS['gt-fa']=panelFirma($('#gt-fa'));
  const term=()=>{const mo=+$('#gt-am').value,de=+$('#gt-ad').value;if(!(mo>0)||!(de>0)){$('#gt-ac').textContent='Escribe el monto y el descuento.';return null;}
    const se=Math.ceil(mo/de),L=e.salarioDiario?limitesPrestamo(e):null,av=[];if(L){if(mo>L.maxMonto)av.push('el adeudo pasaría de un mes de salario ('+dinero(L.maxMonto)+' disponibles)');if(de>L.descDisp)av.push('el descuento pasa del 30% del excedente del salario mínimo ('+dinero(L.descDisp)+'/sem)');}
    $('#gt-ac').innerHTML=`Se pagaría en <b>${se} semanas</b>.`+(av.length?' <b>Aviso de ley:</b> '+esc(av.join(' y '))+'.':'');return{monto:mo,descuento:de,semanas:se};};
  if(puede&&!vac){$('#gt-am').oninput=$('#gt-ad').oninput=term;term();}
  c.onclick=async ev=>{const b=ev.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
    if(a==='cerrar'){cerrarModal();refrescar();}else if(a==='imprimir')window.print();
    else if(a==='borrar'){if(!await confirmar('Borrar solicitud','Se borra para siempre. Si ya estaba autorizada, lo cargado en Nómina no se quita solo.','Borrar'))return;D.solicitudes=D.solicitudes.filter(x=>x!==s);D.abonos=D.abonos.filter(x=>x.solId!==s.id);bitacora('Borra solicitud de '+e.nombre);guardar();refrescar();}
    else if(a==='abono'){const sem=semanaDe(Date.now());if(abonos.some(x=>x.semana===sem)){toast('Ya se registró el descuento de la semana '+sem,true);return;}
      D.abonos.push({id:uid(),solId:s.id,monto:+Math.min(s.datos.descuento,saldoPrestamo(s)).toFixed(2),semana:sem,ts:Date.now()});bitacora('Descuento de préstamo de '+e.nombre+' semana '+sem);guardar();verSolicitud(s.id);}
    else if(a==='autorizar'||a==='rechazar'){
      if(a==='autorizar'&&FIRMAS['gt-fa'].vacio()){toast('Falta tu firma',true);return;}
      if(a==='autorizar'&&!vac){const t=term();if(!t){toast('Escribe el monto y el descuento',true);return;}Object.assign(s.datos,t);}
      s.estado=a==='autorizar'?'autorizada':'rechazada';s.resolucion={por:'jack',ts:Date.now(),nota:$('#gt-an').value.trim(),firma:FIRMAS['gt-fa'].vacio()?null:FIRMAS['gt-fa'].png()};
      bitacora(s.estado+' '+s.tipo+' de '+e.nombre);guardar();
      if(s.estado==='autorizada'&&vac){await llenarVacaciones(s);toast('Autorizada y cargada en Nómina (en verde)');}else toast('Solicitud '+s.estado);
      verSolicitud(s.id);}};
}
function refrescar(){if(QUIEN){vistaTrab(TV,TP);return;}if(STAFF()){pintarSistema();if(!$('#gt-vista').hidden)abrirVista();}}

// ── Trabajadores (solo Jack) ──
VS.trab=(m,p)=>{
  if(!esJack())return navegar('hoy');
  const cat=catEmps(),lista=D.empleados.filter(esStaff).concat(cat.map(c=>emp(c.id)||{id:c.id,nombre:c.name,nuevo:true}),D.empleados.filter(e=>!esStaff(e)&&!cat.some(c=>c.id===e.id)));
  const ed=p?(emp(p)||lista.find(x=>x.id===p)):null;
  m.innerHTML=cab('Trabajadores','La lista sale del catálogo de Nómina; aquí se completan sus datos de asistencia')+`
  ${ed?`<div class="gt-card"><span class="cap">${ed.nuevo?'Dar de alta':'Editar'} · ${esc(titulo(ed.nombre))}</span><form id="gt-fe" class="gt-form">
    <label>${esStaff(ed)?'Usuario':'Número de empleado'}<input id="gt-en" required value="${esc(ed.num||'')}" ${esStaff(ed)?'readonly':''}></label>
    <label>Salario diario<input id="gt-es" type="number" step="0.01" min="0" value="${ed.salarioDiario||''}"></label>
    <label>Fecha de ingreso<input id="gt-ei" type="date" value="${esc(ed.ingreso||'')}"></label>
    <label>${ed.codigo?'Nuevo PIN (vacío = igual)':'PIN de 4 dígitos'}<input id="gt-ec" inputmode="numeric" maxlength="4"></label>
    <div class="gt-fila"><button type="button" id="gt-ecan">Cancelar</button><button class="pri" type="submit">Guardar</button></div></form></div>`:''}
  <div class="gt-tabla"><table><thead><tr><th>Persona</th><th>No.</th><th class="n">Salario</th><th>Ingreso</th><th>Acceso</th><th></th></tr></thead><tbody>
  ${lista.map(e=>`<tr><td><div class="gt-yo">${avatar(e,'gt-mini')}<span>${esc(titulo(e.nombre))}${esStaff(e)?` <span class="gt-tag oro">${e.rol==='admin'?'ADMIN':'RESIDENTE'}</span>`:''}</span></div></td><td>${esc(e.num||'—')}</td><td class="n">${e.salarioDiario?dinero(e.salarioDiario):'—'}</td><td>${esc(e.ingreso||'—')}</td>
    <td>${e.nuevo||!e.codigo?'<span class="gt-tag">SIN ALTA</span>':e.descriptores&&e.descriptores.length?'<span class="gt-tag ok">ROSTRO Y CÓDIGO</span>':'<span class="gt-tag av">SOLO CÓDIGO</span>'}</td>
    <td><div class="gt-fila" style="flex-wrap:nowrap"><button data-ed="${esc(e.id)}">${e.nuevo?'Dar de alta':'Editar'}</button>${!e.nuevo&&e.codigo?`<button data-ro="${esc(e.id)}">${e.descriptores&&e.descriptores.length?'Rehacer rostro':'Registrar rostro'}</button>`:''}${!e.nuevo&&!esStaff(e)?`<button class="peligro" data-del="${esc(e.id)}">Quitar alta</button>`:''}</div></td></tr>`).join('')}
  </tbody></table></div>`;
  m.querySelectorAll('[data-ed]').forEach(b=>b.onclick=()=>navegar('trab',b.dataset.ed));
  m.querySelectorAll('[data-ro]').forEach(b=>b.onclick=()=>consentimiento(emp(b.dataset.ro)));
  m.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{const e=emp(b.dataset.del);if(!await confirmar('Quitar alta',titulo(e.nombre)+' ya no podrá checar. Su registro exacto y sus solicitudes se conservan.','Quitar alta'))return;
    D.empleados=D.empleados.filter(x=>x!==e);bitacora('Quita alta de '+e.nombre);guardar();navegar('trab');});
  const f=$('#gt-fe');if(f){$('#gt-ecan').onclick=()=>navegar('trab');f.onsubmit=async ev=>{ev.preventDefault();
    const num=$('#gt-en').value.trim().toLowerCase(),cod=$('#gt-ec').value.trim();
    if(D.empleados.some(x=>x.num===num&&x.id!==ed.id)){toast('Ese número ya lo tiene otra persona',true);return;}
    if(cod&&!/^\d{4}$/.test(cod)){toast('El PIN debe tener 4 dígitos',true);return;}
    if(cod){const h=await hashCodigo(cod);if(D.empleados.some(x=>x.codigo===h&&x.id!==ed.id)){toast('Ese PIN ya lo tiene otra persona; elige otro',true);return;}}
    if(!emp(ed.id)&&!cod){toast('Ponle un PIN',true);return;}
    let x=emp(ed.id);if(!x){x={id:ed.id,nombre:ed.nombre,activo:true,descriptores:[],foto:null,rol:'trabajador'};D.empleados.push(x);}
    x.num=num;x.salarioDiario=+$('#gt-es').value||0;x.ingreso=$('#gt-ei').value;if(cod)x.codigo=await hashCodigo(cod);
    bitacora('Datos de '+x.nombre);guardar();toast('Guardado');navegar('trab');};}
};
function consentimiento(e){
  const c=abrirModal(`<h3>Rostro · ${esc(titulo(e.nombre))}</h3>
    <div class="gt-ley"><b>Consentimiento para uso de datos biométricos.</b> ${esc(D.config.empresa)} usará una plantilla numérica de mi rostro solo para identificarme al registrar asistencia y al firmar solicitudes. No se compartirá salvo requerimiento de autoridad, se conservará mientras dure mi relación laboral y el plazo legal, y puedo revocarlo y seguir usando mi código. <i>Texto de ejemplo: debe revisarlo un abogado.</i></div>
    <label style="flex-direction:row;gap:10px;align-items:flex-start;color:var(--t)"><input type="checkbox" id="gt-cok" style="width:22px;height:22px;flex:none"> Leí el aviso y doy mi consentimiento.</label>
    ${htmlFirma('gt-fc')}<div class="gt-fila"><button data-r="no">Cancelar</button><button class="pri" data-r="si" style="flex:1">Firmar y registrar rostro</button></div>`);
  FIRMAS['gt-fc']=panelFirma($('#gt-fc'));
  c.onclick=ev=>{const b=ev.target.closest('[data-r]');if(!b)return;if(b.dataset.r==='no'){cerrarModal();return;}
    if(!$('#gt-cok').checked||FIRMAS['gt-fc'].vacio()){toast('Falta el consentimiento y la firma',true);return;}enrolar(e,{ts:Date.now(),firma:FIRMAS['gt-fc'].png()});};
}
async function enrolar(e,consent){
  const c=abrirModal(`<h3>Registrar rostro · ${esc(titulo(e.nombre))}</h3><div class="gt-anillo" style="width:220px;margin:0 auto"><div><video id="gt-ve" playsinline muted autoplay></video></div></div><p class="gt-nota" id="gt-em" style="text-align:center">Encendiendo cámara…</p>
    <div class="gt-medidor"><i id="gt-eb" style="width:0"></i></div><div class="gt-fila"><button data-r="no">Cancelar</button></div>`);
  let cancel=false;c.onclick=ev=>{if(ev.target.closest('[data-r]')){cancel=true;cerrarModal();apagarCamara();}};
  const v=$('#gt-ve'),m=t=>{const el=$('#gt-em');if(el)el.textContent=t;};
  try{await prenderCamara(v);m('Preparando reconocimiento…');await cargarModelos();}catch(x){m('No se pudo usar la cámara: '+(x.message||x.name));return;}
  const pasos=['Mira de frente','Gira un poco a la izquierda','Gira un poco a la derecha','Levanta un poco la barbilla','Mira de frente otra vez'],ds=[];let f=null,k=0;
  while(ds.length<5&&!cancel&&k++<150){m(pasos[ds.length]);let r=null;try{r=await detectar(v);}catch(x){}
    if(r&&r.detection.score>0.7&&r.detection.box.width>v.videoWidth*0.22){ds.push(Array.from(r.descriptor,x=>+x.toFixed(4)));if(!f)f=foto(v,r.detection.box);$('#gt-eb').style.width=ds.length*20+'%';await new Promise(s=>setTimeout(s,700));}
    else await new Promise(s=>setTimeout(s,150));}
  if(cancel)return;if(ds.length<5){m('No se vio bien la cara. Busca mejor luz.');return;}apagarCamara();
  const media=new Float32Array(128);ds.forEach(d=>d.forEach((x,i)=>media[i]+=x/5));const otro=mejor(media,D.empleados.filter(x=>x.id!==e.id&&x.activo));
  if(otro.emp&&otro.dist<0.45&&!await confirmar('Posible duplicado','Este rostro se parece al de '+titulo(otro.emp.nombre)+'. ¿Es otra persona?','Sí, es otra persona'))return;
  e.descriptores=ds;e.foto=f;e.consent=consent;bitacora('Registra rostro de '+e.nombre);if(guardar())toast('Rostro registrado');cerrarModal();refrescar();
}

// ── Reportes (solo Jack) ──
VS.reportes=(m,p)=>{
  if(!esJack())return navegar('hoy');
  const n=+p||semanaDe(Date.now()),{ini,filas}=resumenSemana(n,null);
  m.innerHTML=cab('Reportes · semana '+n,fCorta(ini)+' al '+fCorta(ini+6*DIA),`<div class="gt-fila"><button data-s="${n-1}">←</button>${n<semanaDe(Date.now())?`<button data-s="${n+1}">→</button>`:''}<button class="pri" id="gt-xls">Descargar Excel</button></div>`)+`
  ${filas.length?`<div class="gt-tabla"><table><thead><tr><th>Trabajador</th>${DIAS_SEM.map((d,i)=>`<th class="c">${d} ${new Date(ini+i*DIA).getDate()}</th>`).join('')}<th class="n">Total</th><th class="n">Extra (más de ${D.config.maxSemana})</th><th>Confirmó</th></tr></thead><tbody>
  ${filas.map(f=>{const cf=D.confirmaciones[n+'_'+f.emp.id];return`<tr class="${f.total>D.config.maxSemana?'exceso':''}"><td>${esc(titulo(f.emp.nombre))}</td>${f.dias.map(d=>`<td class="c">${d.js.length?d.h:'—'}</td>`).join('')}<td class="n"><b>${f.total}</b></td><td class="n">${Math.max(0,f.total-D.config.maxSemana)}</td><td>${cf?esc(nombreUsuario(cf.por)):'<span class="gt-tag av">PENDIENTE</span>'}</td></tr>`;}).join('')}</tbody></table></div>`:'<div class="gt-vacio">Sin checadas esta semana.</div>'}
  <div class="gt-card"><span class="cap">Bitácora de movimientos</span><div class="gt-tabla"><table><tbody>${D.bitacora.slice(-25).reverse().map(b=>`<tr><td>${fCorta(b.ts)} ${hhmm(b.ts)}</td><td>${esc(titulo(b.quien))}</td><td style="white-space:normal">${esc(b.txt)}</td></tr>`).join('')||'<tr><td class="gt-vacio">Sin movimientos.</td></tr>'}</tbody></table></div></div>`;
  m.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>navegar('reportes',b.dataset.s));
  $('#gt-xls').onclick=()=>excel('asistencia_semana_'+n,{
    Resumen:filas.map(f=>{const o={'No.':f.emp.num,Nombre:f.emp.nombre};f.dias.forEach((d,i)=>o[DIAS_SEM[i]+' '+iso(ini+i*DIA)]=d.h);o.Total=f.total;o['Extra']=Math.max(0,f.total-D.config.maxSemana);o.Marcas=[...f.flags].join(', ');return o;}),
    Solicitudes:D.solicitudes.map(s=>{const e=emp(s.empId)||{};return{Folio:s.id.toUpperCase(),Tipo:s.tipo,Nombre:e.nombre,Estado:s.estado,Fecha:iso(s.creado),Detalle:s.tipo==='vacaciones'?s.datos.dias+' días '+s.datos.desde+' a '+s.datos.hasta:'Pide '+s.datos.solicitado+(s.datos.monto?' · autorizado '+s.datos.monto:''),Saldo:s.tipo==='prestamo'&&s.estado==='autorizada'?saldoPrestamo(s):''};})});
};
async function excel(nombre,hojas){
  try{if(!window.XLSX)await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');const wb=XLSX.utils.book_new();
    for(const[k,v]of Object.entries(hojas))XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(v.length?v:[{Sin:'datos'}]),k.slice(0,31));XLSX.writeFile(wb,nombre+'.xlsx');}
  catch(e){toast('No se pudo generar el Excel: '+(e.message||e),true);}
}

// ── Ajustes (solo Jack) ──
VS.ajustes=m=>{
  if(!esJack())return navegar('hoy');const C=D.config;
  m.innerHTML=cab('Ajustes','Reglas de horario y de la empresa')+`
  <div class="gt-card"><span class="cap">Horario y horas extra</span><form id="gt-fa2" class="gt-form">
    <label>Entrada<input type="time" id="a-ini" value="${C.ini}"></label><label>Salida lunes a viernes<input type="time" id="a-fin" value="${C.fin}"></label><label>Salida sábado<input type="time" id="a-sab" value="${C.finSab}"></label>
    <label>Tolerancia para hora extra (min)<input type="number" id="a-tol" value="${C.tolExtra}" min="0"></label><label>Límite semanal (h)<input type="number" id="a-max" value="${C.maxSemana}"></label>
    <label>Salario mínimo diario<input type="number" step="0.01" id="a-sm" value="${C.salarioMinimo}"></label><label>Exigencia del reconocimiento <span id="a-uv">${C.umbral.toFixed(2)}</span><input type="range" id="a-um" min="0.35" max="0.6" step="0.01" value="${C.umbral}"></label>
    <button class="pri" type="submit">Guardar</button></form>
    <p class="gt-nota">Con estas reglas: llegar tarde no se descuenta (queda en el registro exacto); llegar antes no es extra; una hora extra cuenta solo si se pasa más de ${C.tolExtra} min de la salida (de 4:41 a 5:40 → 1 h, desde 5:41 → 2 h). Lo que pase de ${C.maxSemana} h a la semana es tiempo extra en Nómina.</p></div>
  <div class="gt-card"><span class="cap">Datos de prueba</span><p class="gt-nota">${D.empleados.length} personas con alta · ${D.checadas.length} checadas · ${D.solicitudes.length} solicitudes. Todo vive solo en este navegador.</p>
    <div class="gt-fila"><button class="peligro" id="a-reset">Borrar todo y empezar de nuevo</button></div></div>`;
  $('#a-um').oninput=e=>$('#a-uv').textContent=(+e.target.value).toFixed(2);
  $('#gt-fa2').onsubmit=ev=>{ev.preventDefault();Object.assign(C,{ini:$('#a-ini').value||C.ini,fin:$('#a-fin').value||C.fin,finSab:$('#a-sab').value||C.finSab,tolExtra:Math.max(0,+$('#a-tol').value||0),maxSemana:+$('#a-max').value||C.maxSemana,salarioMinimo:+$('#a-sm').value||C.salarioMinimo,umbral:+$('#a-um').value});bitacora('Cambia ajustes');guardar();toast('Guardado');};
  $('#a-reset').onclick=async()=>{if(!await confirmar('Borrar todo','Se borran asistencia, nómina y reposiciones de prueba de este navegador.','Borrar todo'))return;window.__GT_PROTO&&window.__GT_PROTO.borrarTodo();};
};
// ── Mis vacaciones y préstamos (residente) ──
VS.solic=m=>{const e=staffEmp();m.innerHTML=cab('Mis vacaciones y préstamos','Los residentes también pueden pedirlos');if(!e){m.insertAdjacentHTML('beforeend','<div class="gt-vacio">Sin datos.</div>');return;}
  const a=document.createElement('div'),b=document.createElement('div');a.style.cssText=b.style.cssText='display:flex;flex-direction:column;gap:14px';a.innerHTML='<h3>Vacaciones</h3>';b.innerHTML='<h3>Préstamo</h3>';m.append(a,b);
  formVacaciones(a,e,()=>navegar('solic'));formPrestamo(b,e,()=>navegar('solic'));};
// ── Modo checador ──
VS.kiosco=m=>{
  m.innerHTML=cab('Modo checador','Para la tablet, laptop o celular que se queda en la obra')+`<div class="gt-card" style="max-width:640px">
  <p class="gt-nota">La pantalla queda solo para checar. Los trabajadores entran con su rostro o su código; la obra y el residente ya van puestos y solo se les pregunta la máquina. Para volver al menú se pide tu código o tu rostro, y tu sesión no se cierra.</p>
  <label>Obra<select id="k-o">${catObras().map(o=>`<option value="${esc(o.code)}">${esc(obraNom(o.code))}</option>`).join('')}</select></label>
  <button class="oro" id="k-go" style="padding:15px">Activar modo checador</button></div>`;
  $('#k-go').onclick=()=>{DISP.kiosco={obra:$('#k-o').value,res:STAFF(),ts:Date.now()};guardarDisp();bitacora('Activa modo checador en '+obraNom(DISP.kiosco.obra));guardar();VISTA='inicio';cargando(true);_ultimo='';vigilar(true);};
};
VS.rostro=m=>{const e=staffEmp();m.innerHTML=cab('Mi rostro','Para entrar y para salir del modo checador sin escribir tu código');if(!e)return;
  m.insertAdjacentHTML('beforeend',`<div class="gt-card" style="max-width:520px"><div class="gt-yo">${avatar(e)}<div><b>${esc(titulo(e.nombre))}</b><small>${e.descriptores&&e.descriptores.length?'Rostro registrado':'Sin rostro registrado'}</small></div></div><button class="pri" id="r-go">${e.descriptores&&e.descriptores.length?'Volver a registrar':'Registrar mi rostro'}</button></div>`);
  $('#r-go').onclick=()=>consentimiento(e);};

/* ═════════ Vigilante: decide qué pantalla se ve ═════════ */
let _ultimo='',_listo=false;
async function vigilar(forzar){
  if(!document.body)return;montar();
  const n=NOM();if(!n||!n.state||!F()||!DBF())return;
  const staff=sesionNomina(),paso=n.state.step;
  // Mientras Nómina verifica la sesión no se decide nada (la pantalla de carga sigue arriba)
  if((paso==='loading'||(n.state.uid&&!staff))&&!DISP.kiosco&&!QUIEN)return;
  if(!D.sembrado)await sembrar();
  const estado=DISP.kiosco?'kiosco':QUIEN?'trab':staff?'sistema':'acceso';
  if(estado===_ultimo&&!forzar){if(!_listo){_listo=true;cargando(false);}return;}
  _ultimo=estado;
  if(estado!=='acceso')ocultar('#gt-acceso');
  if(estado!=='kiosco')ocultar('#gt-kiosco');
  if(estado!=='trab')ocultar('#gt-trab');
  if(estado!=='sistema')ocultarSistema();
  if(estado==='kiosco'){if(!QUIEN){await cargarUsuarios();pintarKiosco();}}
  else if(estado==='acceso'){detenerAcceso();pintarAcceso();}
  else if(estado==='sistema'){detenerAcceso();apagarCamara();await cargarUsuarios();llenarFestivos();if(VISTA==='kiosco')VISTA='inicio';if(['nomina','repo'].includes(VISTA))navegar(VISTA);else{pintarSistema();abrirVista();}}
  // Se quita la pantalla de carga hasta que la nueva pantalla ya se pintó
  requestAnimationFrame(()=>requestAnimationFrame(()=>{_listo=true;cargando(false);}));
}
cargar();
setInterval(()=>vigilar(false),300);
window.GTAsistencia={abrir:()=>vigilar(true),datos:()=>D};
})();
