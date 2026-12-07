-- Ejecutar solo en el proyecto gratuito del grupo 50, después de 001 y 002.
-- La demostración publica datos ficticios. El registro requiere una cuenta autorizada.
BEGIN;

DO $guardia$
BEGIN
  IF to_regnamespace('nexo_private') IS NOT NULL
     OR EXISTS (SELECT 1 FROM public.deportista)
     OR EXISTS (SELECT 1 FROM public.test)
     OR EXISTS (SELECT 1 FROM public.protocolo)
     OR EXISTS (SELECT 1 FROM public.metrica)
     OR EXISTS (SELECT 1 FROM public.evaluacion)
     OR EXISTS (SELECT 1 FROM public.medicion) THEN
    RAISE EXCEPTION 'Prepara un proyecto de aula vacío antes de instalar estos ejemplos.';
  END IF;
END;
$guardia$;

DO $semilla$
BEGIN
  PERFORM public.nexo_ec_mutar('importar_ec', $datos$
{
  "deportista": [
    {"id_deportista":"aula-dep-leo","alias":"Leo","fecha_alta":"2026-11-17T12:00:00.000Z","activo":true},
    {"id_deportista":"aula-dep-ines","alias":"Inés","fecha_alta":"2026-11-17T12:00:00.000Z","activo":true}
  ],
  "test": [
    {"id_test":"aula-test-flexibilidad","nombre":"Sit and reach","capacidad_principal":"Flexibilidad","admite_registro":true},
    {"id_test":"aula-test-sprint","nombre":"Sprint de 20 m","capacidad_principal":"Velocidad","admite_registro":true}
  ],
  "protocolo": [
    {"id_protocolo":"aula-pro-flex-v1","id_test":"aula-test-flexibilidad","version":"1.0","instrucciones":"Siéntate con las piernas extendidas. Mide en centímetros hasta dónde alcanzas. Usa la línea de los pies como cero.","referencia_fuente":"Protocolo de ejemplo del grupo 50","estado":"vigente"},
    {"id_protocolo":"aula-pro-flex-v2","id_test":"aula-test-flexibilidad","version":"2.0","instrucciones":"Tras un calentamiento, siéntate con las piernas extendidas. Toma la lectura después de mantener la posición dos segundos.","referencia_fuente":"Protocolo de ejemplo del grupo 50","estado":"vigente"},
    {"id_protocolo":"aula-pro-sprint-v1","id_test":"aula-test-sprint","version":"1.0","instrucciones":"Corre 20 metros desde parado. Cronometra cada intento desde la salida hasta cruzar la meta.","referencia_fuente":"Protocolo de ejemplo del grupo 50","estado":"vigente"}
  ],
  "metrica": [
    {"id_metrica":"aula-met-flex-v1","id_protocolo":"aula-pro-flex-v1","nombre":"Distancia alcanzada","unidad":"cm","sentido_mejora":"mayor","tipo_valor":"decimal","obligatoria":true},
    {"id_metrica":"aula-met-flex-v2","id_protocolo":"aula-pro-flex-v2","nombre":"Distancia alcanzada","unidad":"cm","sentido_mejora":"mayor","tipo_valor":"decimal","obligatoria":true},
    {"id_metrica":"aula-met-sprint-v1","id_protocolo":"aula-pro-sprint-v1","nombre":"Tiempo","unidad":"s","sentido_mejora":"menor","tipo_valor":"decimal","obligatoria":true}
  ],
  "evaluacion": [
    {"id_evaluacion":"aula-eva-flex-a","id_deportista":"aula-dep-leo","id_protocolo":"aula-pro-flex-v1","fecha_creacion":"2026-11-18T12:00:00.000Z","fecha_realizacion":"2026-11-18T12:00:00.000Z","estado":"completada"},
    {"id_evaluacion":"aula-eva-flex-b","id_deportista":"aula-dep-leo","id_protocolo":"aula-pro-flex-v1","fecha_creacion":"2026-11-25T12:00:00.000Z","fecha_realizacion":"2026-11-25T12:00:00.000Z","estado":"completada"},
    {"id_evaluacion":"aula-eva-flex-c","id_deportista":"aula-dep-leo","id_protocolo":"aula-pro-flex-v1","fecha_creacion":"2026-12-02T12:00:00.000Z","fecha_realizacion":"2026-12-02T12:00:00.000Z","estado":"completada"},
    {"id_evaluacion":"aula-eva-flex-d","id_deportista":"aula-dep-leo","id_protocolo":"aula-pro-flex-v2","fecha_creacion":"2026-12-05T12:00:00.000Z","fecha_realizacion":"2026-12-05T12:00:00.000Z","estado":"completada"},
    {"id_evaluacion":"aula-eva-sprint-a","id_deportista":"aula-dep-leo","id_protocolo":"aula-pro-sprint-v1","fecha_creacion":"2026-11-24T12:00:00.000Z","fecha_realizacion":"2026-11-24T12:00:00.000Z","estado":"completada"},
    {"id_evaluacion":"aula-eva-sprint-b","id_deportista":"aula-dep-leo","id_protocolo":"aula-pro-sprint-v1","fecha_creacion":"2026-12-01T12:00:00.000Z","fecha_realizacion":"2026-12-01T12:00:00.000Z","estado":"completada"},
    {"id_evaluacion":"aula-eva-ines-a","id_deportista":"aula-dep-ines","id_protocolo":"aula-pro-flex-v1","fecha_creacion":"2026-12-02T12:00:00.000Z","fecha_realizacion":"2026-12-02T12:00:00.000Z","estado":"completada"}
  ],
  "medicion": [
    {"id_medicion":"aula-eva-flex-a-m1","id_evaluacion":"aula-eva-flex-a","id_metrica":"aula-met-flex-v1","valor":-3,"numero_intento":1,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-flex-a-m2","id_evaluacion":"aula-eva-flex-a","id_metrica":"aula-met-flex-v1","valor":-2,"numero_intento":2,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-flex-b-m1","id_evaluacion":"aula-eva-flex-b","id_metrica":"aula-met-flex-v1","valor":-2,"numero_intento":1,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-flex-b-m2","id_evaluacion":"aula-eva-flex-b","id_metrica":"aula-met-flex-v1","valor":-1,"numero_intento":2,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-flex-c-m1","id_evaluacion":"aula-eva-flex-c","id_metrica":"aula-met-flex-v1","valor":0,"numero_intento":1,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-flex-c-m2","id_evaluacion":"aula-eva-flex-c","id_metrica":"aula-met-flex-v1","valor":1,"numero_intento":2,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-flex-d-m1","id_evaluacion":"aula-eva-flex-d","id_metrica":"aula-met-flex-v2","valor":1,"numero_intento":1,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-flex-d-m2","id_evaluacion":"aula-eva-flex-d","id_metrica":"aula-met-flex-v2","valor":2,"numero_intento":2,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-sprint-a-m1","id_evaluacion":"aula-eva-sprint-a","id_metrica":"aula-met-sprint-v1","valor":4.1,"numero_intento":1,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-sprint-a-m2","id_evaluacion":"aula-eva-sprint-a","id_metrica":"aula-met-sprint-v1","valor":4.02,"numero_intento":2,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-sprint-b-m1","id_evaluacion":"aula-eva-sprint-b","id_metrica":"aula-met-sprint-v1","valor":3.95,"numero_intento":1,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-sprint-b-m2","id_evaluacion":"aula-eva-sprint-b","id_metrica":"aula-met-sprint-v1","valor":3.92,"numero_intento":2,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-ines-a-m1","id_evaluacion":"aula-eva-ines-a","id_metrica":"aula-met-flex-v1","valor":2,"numero_intento":1,"lado":"no_aplica","origen":"manual"},
    {"id_medicion":"aula-eva-ines-a-m2","id_evaluacion":"aula-eva-ines-a","id_metrica":"aula-met-flex-v1","valor":3,"numero_intento":2,"lado":"no_aplica","origen":"manual"}
  ]
}
  $datos$::jsonb);
END;
$semilla$;

GRANT SELECT ON public.deportista, public.test, public.protocolo, public.metrica,
  public.evaluacion, public.medicion TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nexo_ec_estado() TO anon, authenticated;

CREATE POLICY aula_lectura ON public.deportista FOR SELECT TO anon, authenticated
  USING (id_deportista IN ('aula-dep-leo', 'aula-dep-ines'));
CREATE POLICY aula_lectura ON public.test FOR SELECT TO anon, authenticated
  USING (id_test IN ('aula-test-flexibilidad', 'aula-test-sprint'));
CREATE POLICY aula_lectura ON public.protocolo FOR SELECT TO anon, authenticated
  USING (id_protocolo IN ('aula-pro-flex-v1', 'aula-pro-flex-v2', 'aula-pro-sprint-v1'));
CREATE POLICY aula_lectura ON public.metrica FOR SELECT TO anon, authenticated
  USING (id_metrica IN ('aula-met-flex-v1', 'aula-met-flex-v2', 'aula-met-sprint-v1'));
CREATE POLICY aula_lectura ON public.evaluacion FOR SELECT TO anon, authenticated
  USING (starts_with(id_evaluacion, 'aula-eva-') AND estado = 'completada'
    AND EXISTS (SELECT 1 FROM public.deportista d WHERE d.id_deportista = evaluacion.id_deportista)
    AND EXISTS (SELECT 1 FROM public.protocolo p WHERE p.id_protocolo = evaluacion.id_protocolo));
CREATE POLICY aula_lectura ON public.medicion FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.evaluacion e WHERE e.id_evaluacion = medicion.id_evaluacion)
    AND EXISTS (SELECT 1 FROM public.metrica m WHERE m.id_metrica = medicion.id_metrica));

CREATE SCHEMA nexo_aula;
REVOKE ALL ON SCHEMA nexo_aula FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA nexo_aula TO authenticated;

CREATE FUNCTION nexo_aula.registrar(
  p_id uuid, p_deportista text, p_protocolo text, p_metrica text,
  p_fecha date, p_lado text, p_valores numeric[]
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  identificador text := 'aula-eva-' || p_id::text;
  mediciones jsonb;
BEGIN
  IF auth.uid() IS NULL OR (auth.jwt()->'app_metadata'->'nexo_aula_editor') IS DISTINCT FROM 'true'::jsonb THEN
    RAISE EXCEPTION 'Falta permiso de edición para el aula.' USING ERRCODE = '42501';
  END IF;

  IF p_id IS NULL OR p_fecha IS NULL OR p_fecha > (now() AT TIME ZONE 'Europe/Madrid')::date
     OR p_deportista IS NULL OR p_deportista NOT IN ('aula-dep-leo', 'aula-dep-ines')
     OR p_protocolo IS NULL OR p_protocolo NOT IN ('aula-pro-flex-v1', 'aula-pro-flex-v2', 'aula-pro-sprint-v1')
     OR p_metrica IS NULL OR p_metrica NOT IN ('aula-met-flex-v1', 'aula-met-flex-v2', 'aula-met-sprint-v1')
     OR p_lado IS NULL OR p_lado NOT IN ('no_aplica', 'izquierdo', 'derecho')
     OR coalesce(cardinality(p_valores), 0) NOT BETWEEN 1 AND 5
     OR EXISTS (SELECT 1 FROM unnest(p_valores) v WHERE v IS NULL OR v NOT BETWEEN -1000000 AND 1000000) THEN
    RAISE EXCEPTION 'Revisa la fecha, la serie y los valores.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.metrica WHERE id_metrica = p_metrica AND id_protocolo = p_protocolo) THEN
    RAISE EXCEPTION 'La métrica debe pertenecer al protocolo elegido.' USING ERRCODE = '23514';
  END IF;

  SELECT jsonb_agg(jsonb_build_object(
    'id_medicion', identificador || '-m' || n, 'id_evaluacion', identificador,
    'id_metrica', p_metrica, 'valor', v, 'numero_intento', n, 'lado', p_lado, 'origen', 'manual'
  ) ORDER BY n) INTO mediciones FROM unnest(p_valores) WITH ORDINALITY AS lista(v, n);

  -- La función del modelo guarda la evaluación y sus intentos juntos. El UUID permite reintentar.
  SET CONSTRAINTS public.ec_integridad_evaluacion, public.ec_integridad_medicion DEFERRED;
  PERFORM public.nexo_ec_mutar('crear_evaluacion', jsonb_build_object(
    'evaluacion', jsonb_build_object('id_evaluacion', identificador, 'id_deportista', p_deportista,
      'id_protocolo', p_protocolo, 'fecha_realizacion', (p_fecha + time '12:00') AT TIME ZONE 'UTC'),
    'mediciones', mediciones, 'completar', true
  ));
  -- Ejecuta las comprobaciones diferidas antes de devolver el control al visitante autenticado.
  SET CONSTRAINTS public.ec_integridad_evaluacion, public.ec_integridad_medicion IMMEDIATE;
  SET CONSTRAINTS public.ec_integridad_evaluacion, public.ec_integridad_medicion DEFERRED;
  IF NOT EXISTS (
    SELECT 1 FROM public.evaluacion e
    WHERE e.id_evaluacion = identificador AND e.id_deportista = p_deportista
      AND e.id_protocolo = p_protocolo AND (e.fecha_realizacion AT TIME ZONE 'UTC')::date = p_fecha
      AND p_valores = ARRAY(SELECT m.valor FROM public.medicion m WHERE m.id_evaluacion = identificador
        AND m.id_metrica = p_metrica AND m.lado = p_lado ORDER BY m.numero_intento)
  ) THEN
    RAISE EXCEPTION 'Ese identificador corresponde a un registro distinto.' USING ERRCODE = '23505';
  END IF;
  RETURN identificador;
END;
$fn$;

CREATE FUNCTION public.nexo_aula_registrar(
  p_id uuid, p_deportista text, p_protocolo text, p_metrica text,
  p_fecha date, p_lado text, p_valores numeric[]
) RETURNS text
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $fn$
  SELECT nexo_aula.registrar(p_id, p_deportista, p_protocolo, p_metrica, p_fecha, p_lado, p_valores);
$fn$;

REVOKE ALL ON FUNCTION nexo_aula.registrar(uuid,text,text,text,date,text,numeric[]),
  public.nexo_aula_registrar(uuid,text,text,text,date,text,numeric[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION nexo_aula.registrar(uuid,text,text,text,date,text,numeric[]),
  public.nexo_aula_registrar(uuid,text,text,text,date,text,numeric[]) TO authenticated;

COMMIT;
