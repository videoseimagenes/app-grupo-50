# NEXO Performance: proyecto del grupo 50

## Qué queremos hacer

NEXO Performance permite registrar evaluaciones físicas y consultar el historial
de cada deportista. Se elige una prueba y la versión de sus instrucciones y se
guardan los resultados de los distintos intentos. Así sabemos quién hizo la
prueba, qué instrucciones siguió y qué obtuvo.

El planificador reparte los turnos de una clase y recalcula los pendientes
cuando cambia el tiempo, la asistencia, el personal o el material.

## Integrantes

- Pablo Martínez Ferro.
- Sergio Pérez Barrientos.
- Daniel Mato Gómez.

La asignación de los roles A, B y C no está confirmada en este repositorio.

## Tecnología y estado comprobado

| Parte | Situación actual |
| --- | --- |
| Modelo | `docs/modelo-er.json` es el archivo del Editor E-R. `docs/modelo-er.png` muestra el diseño original de las evaluaciones. |
| Datos de aula | PostgreSQL en el proyecto `app-grupo-50` de Supabase. Los ejemplos públicos son ficticios. |
| Interfaz académica | `index.html`, CSS y JavaScript sin compilación. |
| Acceso del equipo | Supabase Auth y permiso `nexo_aula_editor` para guardar en el aula. |
| Publicación | Cloudflare Pages despliega la rama `main` en `https://app-grupo-50.pages.dev/`. |

El historial consulta Supabase con la clave publicable. La simulación del
planificador se calcula en el navegador. Su guardado requiere el SQL 004
en el proyecto de aula y una cuenta autorizada.

## Modelo de datos aprobado

| Entidad | Para qué sirve | Atributos propios |
| --- | --- | ---: |
| deportista | Persona evaluada. | 4 |
| test | Ficha de la prueba física. | 4 |
| protocolo | Una versión de las instrucciones de un test. | 5 |
| evaluacion | Una ocasión de evaluación de una persona según un protocolo. | 4 |
| metrica | Qué se mide, su unidad y las condiciones del valor. | 6 |
| medicion | Valor obtenido en un intento. | 5 |

Son seis entidades, 28 atributos propios y seis correspondencias binarias 1:n.
Al transformar el modelo se obtienen seis tablas: los 28 campos propios más
seis claves ajenas. No existen relaciones N:M en este modelo aprobado.

Cada test tiene uno o más protocolos. Cada protocolo pertenece a un test y
define una o más métricas, con alguna obligatoria. Cada evaluación corresponde
a un deportista y a un protocolo, y contiene una o más mediciones. Cada medición
corresponde a una evaluación y a una métrica del protocolo de esa evaluación.
Un deportista puede existir sin evaluaciones; un protocolo y una métrica pueden
existir antes de registrar resultados.

Un formulario vacío es un borrador en pantalla. La evaluación se guarda junto
con su primera medición. Los protocolos utilizados conservan sus instrucciones
y métricas; un cambio de procedimiento requiere otra versión.

La ampliación añade Sesión, Participación, Estación y Turno. Cada turno indica
a quién le toca y en qué estación. Al guardar el resultado, la correspondencia
opcional uno a uno se guarda en la tabla `turno_evaluacion`. El archivo
`supabase/demo/004_planificador_sesiones.sql` define las cinco tablas nuevas.

## Migraciones verificadas en el proyecto original

- `supabase/migraciones/001_tablas.sql`: esquema, restricciones, validaciones
  y operaciones conjuntas. Si las tablas ya existen, verifica su estructura
  completa y las conserva; una estructura parcial o diferente hace abortar.
- `supabase/migraciones/002_seguridad.sql`: RLS y permisos del servidor,
  compatible con las seis políticas existentes y sin duplicarlas.
- `docs/guia-tablas-y-seguridad.md`: explicación para revisar las decisiones.

Las dos migraciones adaptadas se aplicaron y verificaron el 31/10/2026 en el
proyecto existente. El esquema ya coincidía: se conservaron tablas, datos,
restricciones, índices, funciones y triggers. El ajuste efectivo fue limitar
los permisos explícitos del servidor a SELECT, INSERT, UPDATE y DELETE.
Los recuentos de las once tablas del proyecto se mantuvieron.

La verificación aislada pasó 30 comprobaciones; el asesor de seguridad de
Supabase devolvió cero avisos. El informe con las versiones aplicadas está en
`docs/aplicacion-supabase.md`. Cualquier cambio futuro necesita su propia
aprobación; este cierre no autoriza cambios adicionales.

El catálogo documental y otras funciones antiguas de la app están fuera de las
seis entidades de evaluación; no se copian sus datos ni se recrea esa
infraestructura en estos dos archivos.

## Reglas de trabajo

1. Explicar los cambios para principiantes y justificar cada clave ajena.
2. Pedir aprobación expresa antes de modificar Supabase real.
3. No usar nunca la secret key de Supabase; no pedirla, copiarla ni publicarla.
4. Mantener el modelo, el SQL y la documentación coherentes entre sí.
5. Guardar las propuestas en ramas y Pull Requests que el grupo pueda revisar.
6. Separar lo preparado, lo aprobado y lo aplicado; no dar una fase por
   aplicada solo porque sus archivos estén escritos.

La infraestructura existente utiliza internamente el rol técnico `service_role`
en una función del servidor de Supabase. Ese rol puede saltarse RLS: la
autorización del propietario se comprueba antes, en el servidor. Esta
aplicación de las migraciones no obtiene ni utiliza una clave de ese rol. Ese funcionamiento
debe explicarse como una diferencia respecto a una página que acceda
directamente desde el navegador con una clave pública.

## Conexiones de Supabase

La edición de aula usa el proyecto **app-grupo-50**, dentro de **grupo-50**.
Su URL y su clave publicable están en `assets/config.mjs`.

El proyecto original **NEXO Performance**, ID `wkgatoyuddpmvsjrugor`, está en
la organización **Pablo Martínez Ferro**, en `eu-west-3` y en el plan **Free**.
Es el proyecto al que corresponden las comprobaciones del 31/10/2026.

- Project URL: `https://wkgatoyuddpmvsjrugor.supabase.co`.
- Publishable key activa: `sb_publishable_m-aFeMCCQFRmJRpk-cHlyw_Q5hINc6n`.

Esta clave publicable identifica el proyecto y puede estar en documentación
o código de navegador. No es una contraseña ni permite acceder a las seis
tablas con sus permisos actuales. Una petición de prueba sin usuario obtuvo
HTTP 401 / PostgreSQL 42501. Esa comprobación corresponde al proyecto
original, cuyo acceso a datos se realiza a través de su servidor privado.
