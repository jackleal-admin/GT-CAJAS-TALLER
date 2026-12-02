// ══════════ Firebase simulado para el PROTOTIPO ══════════
// La app de Nómina toma sus funciones de Firebase de window.__FB_MOCK__ si existe (así está hecha su
// copia de pruebas). Aquí se implementan solo las que usan Nómina, Reposiciones y Asistencia, guardando
// todo en localStorage de este navegador: nada sale a internet ni toca los datos reales.
// Cuentas de ejemplo: Jack (código 1234) y Residente (código 5678).
(function(){
'use strict';
if(window.__FB_MOCK__)return;
const LS_DB='gt-proto-db-v1',LS_AUTH='gt-proto-auth-v1';
// Por usuario (la parte antes de la @ del correo con que la app inicia sesión)
const CUENTAS={'jack.leal':'1234','residente':'5678'};
const usuarioDe=email=>String(email||'').toLowerCase().split('@')[0];
const TS='__ts';

/* ───── Almacén: { 'ruta/del/doc': datos } ───── */
let DB={};
try{DB=JSON.parse(localStorage.getItem(LS_DB))||{};}catch(e){DB={};}
if(!DB['usuarios/residente'])DB['usuarios/residente']={nombre:'Residente Ejemplo',activo:true};
function persistir(){try{localStorage.setItem(LS_DB,JSON.stringify(DB));}catch(e){console.error('[simulado] sin espacio',e);}}
persistir();

class Timestamp{constructor(ms){this._ms=ms;}toMillis(){return this._ms;}toDate(){return new Date(this._ms);}get seconds(){return Math.floor(this._ms/1000);}get nanoseconds(){return(this._ms%1000)*1e6;}}
const SENTINELA={__serverTimestamp:true};
// Al guardar: serverTimestamp → {__ts: ms}. Al leer: {__ts: ms} → Timestamp
function aGuardar(v){
  if(v===SENTINELA)return{[TS]:Date.now()};
  if(v instanceof Timestamp)return{[TS]:v.toMillis()};
  if(Array.isArray(v))return v.map(aGuardar);
  if(v&&typeof v==='object'){const o={};for(const k in v)if(v[k]!==undefined)o[k]=aGuardar(v[k]);return o;}
  return v;
}
function aLeer(v){
  if(Array.isArray(v))return v.map(aLeer);
  if(v&&typeof v==='object'){if(TS in v&&Object.keys(v).length===1)return new Timestamp(v[TS]);const o={};for(const k in v)o[k]=aLeer(v[k]);return o;}
  return v;
}

/* ───── Referencias ───── */
const unir=(base,segs)=>[base,...segs].filter(s=>s!==''&&s!=null).join('/');
function doc(padre,...segs){
  const base=padre&&padre.path!==undefined?padre.path:'';
  if(padre&&padre.type==='collection'&&!segs.length)segs=[Math.random().toString(36).slice(2,12)];
  const path=unir(base,segs);
  return{type:'document',path,id:path.split('/').pop(),get parent(){return{type:'collection',path:path.split('/').slice(0,-1).join('/')};}};
}
function collection(padre,...segs){const base=padre&&padre.path!==undefined?padre.path:'';const path=unir(base,segs);return{type:'collection',path,id:path.split('/').pop()};}
function where(campo,op,valor){return{campo,op,valor};}
function query(col,...filtros){return{type:'query',path:col.path,filtros};}

/* ───── Instantáneas ───── */
function snapDoc(ref){
  const d=DB[ref.path];
  return{id:ref.id,ref,exists:()=>d!==undefined,data:()=>d===undefined?undefined:aLeer(JSON.parse(JSON.stringify(d))),get:k=>d===undefined?undefined:aLeer(d[k]),metadata:{hasPendingWrites:false,fromCache:false}};
}
function cumple(d,f){
  const v=d[f.campo];
  switch(f.op){
    case '==':return f.valor===null?(v===null||v===undefined):v===f.valor;
    case '!=':return v!==f.valor;
    case 'in':return(f.valor||[]).includes(v);
    case '>':return v>f.valor;case '>=':return v>=f.valor;case '<':return v<f.valor;case '<=':return v<=f.valor;
    case 'array-contains':return Array.isArray(v)&&v.includes(f.valor);
    default:return true;
  }
}
function snapLista(target){
  const pref=target.path+'/',filtros=target.filtros||[];
  const docs=Object.keys(DB).filter(p=>p.startsWith(pref)&&!p.slice(pref.length).includes('/')).sort()
    .filter(p=>filtros.every(f=>cumple(DB[p],f))).map(p=>snapDoc(doc({path:''},...p.split('/'))));
  return{docs,size:docs.length,empty:!docs.length,forEach:fn=>docs.forEach(fn),docChanges:()=>docs.map(d=>({type:'added',doc:d})),metadata:{hasPendingWrites:false,fromCache:false}};
}
const snap=t=>t.type==='document'?snapDoc(t):snapLista(t);

/* ───── Escuchas en tiempo real (también entre pestañas del mismo navegador) ───── */
const escuchas=new Set();
function avisar(){escuchas.forEach(l=>{try{l.next(snap(l.target));}catch(e){console.error(e);}});}
let _pend=false;
function cambio(){persistir();if(_pend)return;_pend=true;queueMicrotask(()=>{_pend=false;avisar();});}
window.addEventListener('storage',e=>{if(e.key===LS_DB){try{DB=JSON.parse(e.newValue)||{};}catch(x){}avisar();}});
function onSnapshot(target,a,b,c){
  let next=a,err=b;if(a&&typeof a==='object'&&typeof a!=='function'){next=b;err=c;}
  if(next&&typeof next==='object'){err=next.error;next=next.next;}
  const l={target,next,err};escuchas.add(l);
  setTimeout(()=>{if(escuchas.has(l))try{next(snap(target));}catch(e){console.error(e);}},0);
  return()=>escuchas.delete(l);
}

/* ───── Lectura y escritura ───── */
const getDoc=ref=>Promise.resolve(snapDoc(ref));
const getDocs=t=>Promise.resolve(snapLista(t));
function escribir(ref,datos,opts){
  const nuevo=aGuardar(datos);
  DB[ref.path]=opts&&opts.merge&&DB[ref.path]?Object.assign({},DB[ref.path],nuevo):nuevo;
}
function actualizar(ref,datos){
  if(DB[ref.path]===undefined){const e=new Error('No existe el documento '+ref.path);e.code='not-found';throw e;}
  const o=Object.assign({},DB[ref.path]),n=aGuardar(datos);for(const k in n)o[k]=n[k];DB[ref.path]=o;
}
const setDoc=(ref,d,o)=>{escribir(ref,d,o);cambio();return Promise.resolve();};
const updateDoc=(ref,d)=>{try{actualizar(ref,d);}catch(e){return Promise.reject(e);}cambio();return Promise.resolve();};
const deleteDoc=ref=>{delete DB[ref.path];cambio();return Promise.resolve();};
const addDoc=(col,d)=>{const r=doc(col);escribir(r,d);cambio();return Promise.resolve(r);};
function writeBatch(){
  const ops=[];const b={set(r,d,o){ops.push(()=>escribir(r,d,o));return b;},update(r,d){ops.push(()=>actualizar(r,d));return b;},delete(r){ops.push(()=>{delete DB[r.path];});return b;},
    commit(){try{ops.forEach(f=>f());}catch(e){return Promise.reject(e);}cambio();return Promise.resolve();}};
  return b;
}
function runTransaction(db,fn){const tx={get:getDoc,set(r,d,o){escribir(r,d,o);return tx;},update(r,d){actualizar(r,d);return tx;},delete(r){delete DB[r.path];return tx;}};
  return Promise.resolve(fn(tx)).then(v=>{cambio();return v;});}

/* ───── Sesión ───── */
const auth={currentUser:null};
const authEsc=new Set();
try{const u=JSON.parse(localStorage.getItem(LS_AUTH));if(u&&u.email)auth.currentUser=u;}catch(e){}
function avisarAuth(){authEsc.forEach(cb=>{try{cb(auth.currentUser);}catch(e){console.error(e);}});}
function onAuthStateChanged(a,cb){authEsc.add(cb);setTimeout(()=>cb(auth.currentUser),0);return()=>authEsc.delete(cb);}
function signInWithEmailAndPassword(a,email,pass){
  email=String(email||'').toLowerCase();
  if(CUENTAS[usuarioDe(email)]!==String(pass)){const e=new Error('Usuario o contraseña incorrectos');e.code='auth/invalid-credential';return Promise.reject(e);}
  auth.currentUser={uid:'proto-'+usuarioDe(email),email};
  try{localStorage.setItem(LS_AUTH,JSON.stringify(auth.currentUser));}catch(e){}
  setTimeout(avisarAuth,0);return Promise.resolve({user:auth.currentUser});
}
function signOut(){auth.currentUser=null;try{localStorage.removeItem(LS_AUTH);}catch(e){}setTimeout(avisarAuth,0);return Promise.resolve();}

window.__FB_MOCK__={
  initializeApp:()=>({name:'prototipo'}),getAuth:()=>auth,
  initializeFirestore:()=>({type:'firestore',path:''}),getFirestore:()=>({type:'firestore',path:''}),
  persistentLocalCache:()=>({}),persistentMultipleTabManager:()=>({}),memoryLocalCache:()=>({}),
  doc,collection,query,where,getDoc,getDocs,setDoc,updateDoc,deleteDoc,addDoc,writeBatch,runTransaction,onSnapshot,
  serverTimestamp:()=>SENTINELA,Timestamp:{now:()=>new Timestamp(Date.now()),fromMillis:ms=>new Timestamp(ms)},
  onAuthStateChanged,signInWithEmailAndPassword,signOut,
};
// Para el módulo de Asistencia y para borrar los datos de prueba
window.__GT_PROTO={codigo:email=>CUENTAS[usuarioDe(email)]||'',borrarTodo(){DB={};persistir();signOut();try{localStorage.removeItem('gt-asistencia-nomina-v1');localStorage.removeItem('gt-asistencia-nomina-disp');}catch(e){}location.reload();}};
})();
