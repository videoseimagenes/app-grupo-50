export const entidades=Object.freeze({
 deportista:{label:'DEPORTISTA',pk:'id_deportista',fields:['id_deportista','alias','fecha_alta','activo']},
 test:{label:'TEST',pk:'id_test',fields:['id_test','nombre','capacidad_principal','admite_registro']},
 protocolo:{label:'PROTOCOLO',pk:'id_protocolo',fields:['id_protocolo','version','instrucciones','referencia_fuente','estado','id_test']},
 evaluacion:{label:'EVALUACION',pk:'id_evaluacion',fields:['id_evaluacion','fecha_creacion','fecha_realizacion','estado','id_deportista','id_protocolo']},
 metrica:{label:'METRICA',pk:'id_metrica',fields:['id_metrica','nombre','unidad','tipo_valor','obligatoria','sentido_mejora','id_protocolo']},
 medicion:{label:'MEDICION',pk:'id_medicion',fields:['id_medicion','valor','numero_intento','lado','origen','id_evaluacion','id_metrica']}
});
export const clavesAjenas=Object.freeze({
 'protocolo.id_test':'test.id_test','evaluacion.id_deportista':'deportista.id_deportista',
 'evaluacion.id_protocolo':'protocolo.id_protocolo','metrica.id_protocolo':'protocolo.id_protocolo',
 'medicion.id_evaluacion':'evaluacion.id_evaluacion','medicion.id_metrica':'metrica.id_metrica'
});
export const acciones=new Set(['guardar_deportista','guardar_test','crear_test_completo','crear_protocolo','estado_protocolo','crear_evaluacion','guardar_mediciones','estado_evaluacion','eliminar_medicion','importar_ec']);
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const only=(x,keys)=>object(x)&&Object.keys(x).every(k=>keys.includes(k));
const row=(x,table)=>only(x,entidades[table].fields)&&typeof x[entidades[table].pk]==='string'&&x[entidades[table].pk].length>0&&x[entidades[table].pk].length<=240;
const measurements=(list,id)=>Array.isArray(list)&&list.length>0&&list.length<=200&&list.every(m=>row(m,'medicion')&&Number.isFinite(m.valor)&&Number.isInteger(m.numero_intento)&&m.numero_intento>0&&m.id_evaluacion===id);
export function validarPeticionEc(value){
 if(!only(value,['accion','datos'])||!acciones.has(value.accion)||!object(value.datos))return false;
 const d=value.datos;
 switch(value.accion){
  case 'guardar_deportista':return row(d,'deportista')&&typeof d.alias==='string'&&typeof d.activo==='boolean';
  case 'guardar_test':return row(d,'test')&&typeof d.nombre==='string'&&typeof d.capacidad_principal==='string'&&typeof d.admite_registro==='boolean';
  case 'crear_test_completo':return only(d,['test','protocolo','metricas'])&&row(d.test,'test')&&typeof d.test.admite_registro==='boolean'&&row(d.protocolo,'protocolo')&&d.protocolo.id_test===d.test.id_test&&Array.isArray(d.metricas)&&d.metricas.length>0&&d.metricas.length<=40&&d.metricas.every(m=>row(m,'metrica')&&m.id_protocolo===d.protocolo.id_protocolo)&&d.metricas.some(m=>m.obligatoria===true);
  case 'crear_protocolo':return only(d,['protocolo','metricas','habilitar_registro'])&&row(d.protocolo,'protocolo')&&Array.isArray(d.metricas)&&d.metricas.length>0&&d.metricas.length<=40&&d.metricas.every(m=>row(m,'metrica'));
  case 'estado_protocolo':return only(d,['id_protocolo','estado'])&&typeof d.id_protocolo==='string'&&['vigente','retirado'].includes(d.estado);
  case 'crear_evaluacion':return only(d,['evaluacion','mediciones','completar'])&&row(d.evaluacion,'evaluacion')&&typeof d.evaluacion.id_deportista==='string'&&typeof d.evaluacion.id_protocolo==='string'&&measurements(d.mediciones,d.evaluacion.id_evaluacion);
  case 'guardar_mediciones':return only(d,['id_evaluacion','mediciones','fecha_realizacion','completar'])&&typeof d.id_evaluacion==='string'&&measurements(d.mediciones,d.id_evaluacion);
  case 'estado_evaluacion':return only(d,['id_evaluacion','estado','fecha_realizacion'])&&typeof d.id_evaluacion==='string'&&['pendiente','en_curso','completada','cancelada'].includes(d.estado);
  case 'eliminar_medicion':return only(d,['id_medicion'])&&typeof d.id_medicion==='string';
  case 'importar_ec':return only(d,Object.keys(entidades))&&Object.keys(entidades).every(t=>Array.isArray(d[t])&&d[t].length<=10000&&d[t].every(x=>row(x,t)));
  default:return false;
 }
}
export function validarEstadoEc(x){return object(x)&&Object.keys(entidades).every(t=>Array.isArray(x[t])&&x[t].every(r=>row(r,t)));}
