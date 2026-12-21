import {evaluar as original} from './gate_original.mjs';
export function evaluar(f,fase='arranque') {
 const r=original(f,fase); if(r.estado!=='GO') return r;
 const faltan=[]; const required=['revisionAprobada','revisionEjecutada','idAutorizacion','idEvidencia','ejecutor'];
 for(const k of required) if(typeof f[k]!=='string'||!f[k].trim()) faltan.push(k);
 if(f.revisionAprobada!==f.revisionEjecutada) faltan.push('revision distinta');
 if(f.referenciaConforme!==true) faltan.push('referencia no conforme');
 if(!Number.isInteger(f.erroresRepetidos)||f.erroresRepetidos<0||f.erroresRepetidos>=2) faltan.push('reintentos');
 if(fase==='cierre') {if(!f.revisor||f.revisor===f.ejecutor) faltan.push('revisor separado');if(f.readback!==true) faltan.push('readback');}
 return {...r,estado:faltan.length?'NO-GO':'GO',faltan};
}
