-- ============================================================
-- 0089_rondas_matematicas_banco_rejilla.sql
-- GENERADO por scripts/build-rondas.mjs — no editar a mano.
--
-- Matemáticas cambia de banco de preguntas (nov 2026): 226 preguntas de
-- dificultad media o alta de los productos CEINFES, clasificadas con la
-- rejilla «códigos guía 2022» (competencia, componente, tema…), reemplazan a
-- TODO el banco anterior. Los módulos 4 (primera ronda, dificultad media) y 6
-- (ronda final, dificultad difícil) cambian sus preguntas por:
--   primera ronda: mt-006, mt-023, mt-056, mt-083, mt-093, mt-112, mt-117, mt-141, mt-209, mt-219
--   ronda final:   mt-003, mt-010, mt-016, mt-043, mt-055, mt-137, mt-144, mt-155, mt-198, mt-217
-- Ambas cumplen la distribución por competencias de la Guía Saber 11 (4/4/2).
--
-- Qué toca, en la familia COMPLETA del curso (base, copias por colegio y
-- copias de copias):
--   - Ronda cuyas preguntas vienen TODAS de un banco anterior de Matemáticas
--     (ids "mat-NN" o "mate-NN", predeterminadas o elegidas por el tutor)
--     → REEMPLAZADA. Solo cambia challenge_data.questions: título, orden, XP,
--     progreso de los estudiantes y la guía del bloque se conservan.
--   - Ronda con preguntas propias del tutor → NO TOCADO (se informa).
--   - Ronda que ya tiene el banco nuevo ("mt-NNN") → YA APLICADA.
-- Ids nuevos a propósito: el análisis de ítems agrupa por id y no debe
-- mezclar respuestas de preguntas distintas.
-- No cambia funciones: el snapshot de la clase en vivo (0080) ya lleva
-- questionAfter, optionImages y el texto de apoyo (passage).
-- Requiere 0080 y 0084. Idempotente. EJECUTAR en Supabase SQL Editor.
-- ============================================================

drop table if exists _0089_estado;
create temp table _0089_estado (estado text, curso text, detalle text);

do $$
declare
  v_base uuid := (select coalesce(parent_course_id, id) from public.courses where id = '88136e1a-4564-45bd-b514-0ad6690b182c'::uuid);
  v_r1 jsonb := $mt1${"bank":"matematicas","bankRound":1,"passingScore":0,"questions":[{"id":"mt-006","question":"Todo número racional es de la forma p/q donde p y q son números enteros, además se puede escribir como un número decimal periódico. La manera correcta de escribir en forma p/q el número decimal periódico \\( 2{,}3\\overline{5} \\) es","options":["235/100","47/45","106/45","47/20"],"correct":2,"hint":"Lo que debes hacer: asociar la expresión decimal correspondiente a un número racional.","difficulty":"media","timeLimit":60,"evidencia":"1.1","componente":"Álgebra y cálculo","explanation":"Componente: Álgebra y cálculo · Tema: Número Real, propiedades y operaciones. Qué evalúa: expresa un número racional de diferentes maneras."},{"id":"mt-023","question":"El tiempo empleado por algunos corredores en una competencia para recorrer cierta distancia se registra de la siguiente manera:","options":["1","2","3","4"],"correct":2,"hint":"Lo que debes hacer: resolver problemas utilizando diferentes unidades de medida.","difficulty":"media","timeLimit":75,"evidencia":"2.3","image":"/preguntas/matematicas/mt-023.jpg","imagePosition":"between","questionAfter":"Quien gana la competencia por registrar el menor tiempo es el corredor","componente":"Geometría","explanation":"Componente: Geometría · Tema: Medida. Qué evalúa: compara los diferentes sistemas de medida para diferentes atributos medibles."},{"id":"mt-056","question":"La suma de las edades de dos hermanos es 58 años, el hermano mayor nació 14 años antes que el menor. Las edades actuales de cada uno de los hermanos son","options":["30 años y 28 años.","31 años y 27 años.","34 años y 20 años.","36 años y 22 años."],"correct":3,"hint":"Lo que debes hacer: resolver ecuaciones algebraicas para dar solución a un problema.","difficulty":"media","timeLimit":60,"evidencia":"2.3","componente":"Álgebra y cálculo","explanation":"Componente: Álgebra y cálculo · Tema: Ecuaciones algebraicas. Qué evalúa: resuelve ecuaciones algebraicas."},{"id":"mt-083","question":"Una persona quiere comprar una boleta para una rifa en la que tenga una probabilidad de ganar mayor al 1%. Para que se cumpla con la condición requerida por esta persona, el número de boletas que debería tener la rifa es de","options":["99","200","1.000","2.000"],"correct":0,"hint":"Lo que debes hacer: interpretar un experimento aleatorio que cumpla con las condiciones dadas.","difficulty":"media","timeLimit":60,"evidencia":"2.3","componente":"Estadística","explanation":"Componente: Estadística · Tema: Medidas de dispersión. Qué evalúa: reconoce los elementos que debe tener un experimento aleatorio."},{"id":"mt-093","question":"El número de años de experiencia laboral de un grupo de personas elegidas al azar es: 3; 5; 7; 7; 10; 10; 10; 12. Se puede afirmar que la media aritmética correspondiente a este conjunto de datos es de","options":["9","8","7","6"],"correct":1,"hint":"Lo que debes hacer: hallar la varianza de una serie de datos.","difficulty":"media","timeLimit":60,"evidencia":"1.1","componente":"Estadística","explanation":"Componente: Estadística · Tema: Medidas de dispersión. Qué evalúa: representa de ser posible cada una de las medidas de dispersión en forma gráfica, para determinar cuál es la más apropiada de acuerdo a los datos presentados."},{"id":"mt-112","question":"Para el tratamiento de una patología especial, un paciente debe inyectarse un medicamento con una concentración de 15/42 mg, tres veces al día. La cantidad de medicamento inyectado diariamente es aproximadamente de","options":["1,0735 mg","1,0726 mg","1,0714 mg","1,0702 mg"],"correct":2,"hint":"Lo que debes hacer: asociar la expresión decimal correspondiente a un número racional.","difficulty":"media","timeLimit":60,"evidencia":"1.1","componente":"Álgebra y cálculo","explanation":"Componente: Álgebra y cálculo · Tema: Número Real, propiedades y operaciones. Qué evalúa: expresa un número racional de diferentes maneras."},{"id":"mt-117","question":"En una apuesta, dos personas han planteado un reto en el que ganará la primera persona en obtener dos números iguales, luego de lanzar un dado dos veces. El espacio muestral de esta apuesta está compuesto por","options":["12 sucesos, ya que corresponde a 2 · 6","18 sucesos, ya que corresponde a 3 · 6","36 sucesos, ya que corresponde a 6²","64 sucesos, ya que corresponde a 2⁶"],"correct":2,"hint":"Lo que debes hacer: identificar el espacio muestral para eventos aleatorios.","difficulty":"media","timeLimit":75,"evidencia":"3.1","componente":"Estadística","explanation":"Componente: Estadística · Tema: Modelo probabilístico. Qué evalúa: halla el espacio muestral y la asignación de probabilidades para eventos aleatorios."},{"id":"mt-141","question":"En una finca lechera hay un tanque en forma de cilindro, con las dimensiones que se muestran a continuación:","options":["","","",""],"correct":2,"hint":"Lo que debes hacer: resolver problemas que requieran calcular la capacidad de cuerpos geométricos.","difficulty":"media","timeLimit":75,"evidencia":"3.2","image":"/preguntas/matematicas/mt-141.jpg","imagePosition":"between","questionAfter":"La cantidad de leche máxima que cabe en este cilindro, es","componente":"Geometría","optionImages":["/preguntas/matematicas/mt-141-a.jpg","/preguntas/matematicas/mt-141-b.jpg","/preguntas/matematicas/mt-141-c.jpg","/preguntas/matematicas/mt-141-d.jpg"],"explanation":"Componente: Geometría · Tema: Capacidad de cuerpos geométricos. Qué evalúa: usa diferentes estrategias para calcular la capacidad de un cuerpo geométrico."},{"id":"mt-209","question":"Una hectárea (ha) es una unidad para medir áreas de terrenos y equivale a 10.000 m². El área de unterreno es de A = 128.000 m²; al expresar esta área en ha se obtiene","options":["12,8 ha","1,28 ha","0,128 ha","0,0128 ha"],"correct":0,"hint":"Lo que debes hacer: expresar la misma medida con diferentes unidades.","difficulty":"media","timeLimit":60,"evidencia":"1.2","componente":"Geometría","explanation":"Componente: Geometría. Qué evalúa: compara los diferentes sistemas de medida para diferentes atributos medibles."},{"id":"mt-219","question":"Se tiene una canasta de frutas con 12 manzanas y 8 naranjas. La probabilidad de sacar una manzana y una naranja, respectivamente, es de","options":["3/5 y 2/5","2/3 y 1/3","5/3 y 5/2","3/2 y 3/1"],"correct":0,"hint":"Lo que debes hacer: hallar la probabilidad de eventos simples.","difficulty":"media","timeLimit":60,"evidencia":"2.3","componente":"Estadística","explanation":"Componente: Estadística. Qué evalúa: plantea y resuelve problemas de probabilidad."}]}$mt1$::jsonb;
  v_r2 jsonb := $mt2${"bank":"matematicas","bankRound":2,"passingScore":0,"questions":[{"id":"mt-003","question":"La cantidad de una droga en mg, que permanece en la sangre t horas después de haber sido inyectada, está dada por la función f(t) = 15t / (t²+1)\nLa cantidad de droga en la sangre, cuando el tiempo se está acercando a las dos horas es de","options":["9 mg","6 mg","3 mg","1 mg"],"correct":1,"hint":"Lo que debes hacer: resolver problemas con límites de funciones reales.","difficulty":"dificil","timeLimit":60,"evidencia":"2.3","componente":"Álgebra y cálculo","explanation":"Componente: Álgebra y cálculo · Tema: Límites. Qué evalúa: calcula mediante diversos métodos los límites de funciones en los reales."},{"id":"mt-010","question":"Tenemos un cono dentro de un cilindro que tiene la misma base y altura, como se muestra en la siguiente ilustración:","options":["","","",""],"correct":3,"hint":"Lo que debes hacer: explicar la relación entre el volumen del cono y del cilindro con la misma base y la misma altura.","difficulty":"dificil","timeLimit":75,"evidencia":"3.2","image":"/preguntas/matematicas/mt-010.jpg","imagePosition":"between","componente":"Geometría","optionImages":["/preguntas/matematicas/mt-010-a.jpg","/preguntas/matematicas/mt-010-b.jpg","/preguntas/matematicas/mt-010-c.jpg","/preguntas/matematicas/mt-010-d.jpg"],"explanation":"Componente: Geometría · Tema: Volumen de cuerpos geométricos. Qué evalúa: utiliza diversas estrategias para calcular el volumen de un cilindro y un cono."},{"id":"mt-016","question":"Se desea hallar el volumen del siguiente cilindro:","options":["","","",""],"correct":2,"hint":"Lo que debes hacer: calcular el volumen de un cilindro.","difficulty":"dificil","timeLimit":75,"evidencia":"2.1","image":"/preguntas/matematicas/mt-016.jpg","imagePosition":"between","questionAfter":"La forma correcta de hacerlo es","componente":"Geometría","optionImages":["/preguntas/matematicas/mt-016-a.jpg","/preguntas/matematicas/mt-016-b.jpg","/preguntas/matematicas/mt-016-c.jpg","/preguntas/matematicas/mt-016-d.jpg"],"explanation":"Componente: Geometría · Tema: Volumen de cuerpos geométricos. Qué evalúa: utiliza diversas estrategias para calcular el volumen de un cilindro y un cono."},{"id":"mt-043","question":"En un restaurante ofrecen ensaladas con tres ingredientes diferentes. Los ingredientes disponibles son: tomate, zanahoria, brócoli, cebolla y espinaca. El número de maneras que se puede escoger los 3 ingredientes de la ensalada es","options":["60","15","10","5"],"correct":2,"hint":"Lo que debes hacer: resolver problemas con combinaciones.","difficulty":"dificil","timeLimit":60,"evidencia":"2.3","componente":"Estadística","explanation":"Componente: Estadística · Tema: Técnicas de conteo. Qué evalúa: halla el número de elementos de una permutación o una combinación."},{"id":"mt-055","question":"El teatro de una ciudad tiene 40 sillas en la primera fila y 35 filas en total, cada fila tiene dos sillas más que en la fila anterior. El número de sillas que tiene el teatro es","options":["2.000","2.430","2.560","2.590"],"correct":3,"hint":"Convierte todas las medidas a la misma unidad antes de comparar.","difficulty":"dificil","timeLimit":60,"evidencia":"2.3","componente":"Álgebra y cálculo","explanation":"Componente: Álgebra y cálculo · Tema: Límites. Qué evalúa: identifica regularidades y propiedades de los números y los representa en una tabla."},{"id":"mt-137","question":"Una compañía realizó una encuesta a sus usuarios para determinar el tiempo de uso de un plan de datos. se muestran a continuación:","options":["","","",""],"correct":3,"hint":"Lo que debes hacer: categorizar la información obtenida de diversas fuentes en diagramas circulares.","difficulty":"dificil","timeLimit":75,"evidencia":"1.2","image":"/preguntas/matematicas/mt-137.jpg","imagePosition":"between","questionAfter":"La representación correcta de esta información es:","componente":"Estadística","optionImages":["/preguntas/matematicas/mt-137-a.jpg","/preguntas/matematicas/mt-137-b.jpg","/preguntas/matematicas/mt-137-c.jpg","/preguntas/matematicas/mt-137-d.jpg"],"explanation":"Componente: Estadística · Tema: Tablas y gráficas estadísticas. Qué evalúa: diferencia qué tipo de gráfica es la más adecuada para representar una información estadística, dependiendo del tipo de variable."},{"id":"mt-144","question":"La parte superior de un embudo tiene las siguientes características:","options":["","","",""],"correct":0,"hint":"Lo que debes hacer: encontrar la capacidad de un recipiente dado y expresarla en diferentes unidades de medida.","difficulty":"dificil","timeLimit":75,"evidencia":"1.2","image":"/preguntas/matematicas/mt-144.jpg","imagePosition":"between","questionAfter":"Si se sabe que su capacidad equivale a 67,5 π cm³, ¿cuál es su equivalencia en litros?","componente":"Geometría","optionImages":["/preguntas/matematicas/mt-144-a.jpg","/preguntas/matematicas/mt-144-b.jpg","/preguntas/matematicas/mt-144-c.jpg","/preguntas/matematicas/mt-144-d.jpg"],"explanation":"Componente: Geometría · Tema: Capacidad de cuerpos geométricos. Qué evalúa: utiliza conversiones entre unidades de capacidad."},{"id":"mt-155","question":"Observa las siguientes figuras enumeradas del 1 al 4:","options":["1 y 2.","2 y 3.","1 y 3.","2 y 4."],"correct":2,"hint":"Lo que debes hacer: asociar dos figuras congruentes.","difficulty":"dificil","timeLimit":75,"evidencia":"1.1","image":"/preguntas/matematicas/mt-155.jpg","imagePosition":"between","questionAfter":"De las anteriores figuras, las que son congruentes son","componente":"Geometría","explanation":"Componente: Geometría · Tema: Congruencia y semejanza. Qué evalúa: caracteriza congruencia y semejanza entre figuras planas."},{"id":"mt-198","question":"El producto entre la suma y la resta de las edades de dos personas se representa a continuación:\n\\( (E_{1}+E_{2})*(E_{1}-E_{2}) \\)\nUna expresión equivalente a esta es:","options":["(E₁)² + (E₂)²","(E₁ + E₂)²","(E₁)² – (E₂)²","(E₁ – E₂)²"],"correct":2,"hint":"Lo que debes hacer: encontrar una expresión algebraica equivalente, valiéndose de productos notables.","difficulty":"dificil","timeLimit":60,"evidencia":"1.2","componente":"Álgebra y cálculo","explanation":"Componente: Álgebra y cálculo · Tema: Productos notables. Qué evalúa: utiliza el cálculo de productos notables o factorización para resolver problemas en diversos contextos."},{"id":"mt-217","question":"Alejandra ha bloqueado su teléfono móvil y para poder realizar el desbloqueo debe introducir un número de tres dígitos diferentes (sin repetirlos). Para saber cuántos números diferentes son posibles, ella sabe que la situación es","options":["una combinación, porque no importa el orden.","una permutación, porque importa el orden.","una repetición, porque se suman los números repetidos.","una multiplicación, porque se multiplican los números repetidos."],"correct":1,"hint":"Lo que debes hacer: explicar por qué una situación dada es una permutación.","difficulty":"dificil","timeLimit":75,"evidencia":"3.1","componente":"Estadística","explanation":"Componente: Estadística. Qué evalúa: establece diferencias entre permutaciones y combinaciones de los elementos de un conjunto."}]}$mt2$::jsonb;
  c record; m record; v_ronda int; v_new jsonb; v_nombre text;
  v_total int; v_viejas int; v_nuevas int;
begin
  if v_base is null then
    insert into _0089_estado values ('CURSO NO ENCONTRADO', '—', 'No existe el curso de Matemáticas en esta base de datos.');
    return;
  end if;

  for c in
    with recursive fam as (
      select id from public.courses where id = v_base
      union
      select ch.id from public.courses ch join fam on ch.parent_course_id = fam.id
    )
    select co.id, co.name, co.draft_modules is not null as has_draft
      from public.courses co join fam on fam.id = co.id
     order by co.parent_course_id nulls first, co.name
  loop
    -- El borrador guarda los módulos con las preguntas VIEJAS: publicarlo
    -- deshace esta migración en ese curso.
    if c.has_draft then
      insert into _0089_estado values ('BORRADOR PENDIENTE', c.name,
        'Tiene un borrador sin publicar en el editor de ruta: descartarlo antes de publicar, o volverán las preguntas anteriores.');
    end if;
    foreach v_ronda in array array[4, 6] loop
      v_new := case when v_ronda = 4 then v_r1 else v_r2 end;
      v_nombre := case when v_ronda = 4 then 'primera ronda' else 'ronda final' end;
      select * into m from public.course_modules where course_id = c.id and "order" = v_ronda;
      if m.id is null then
        insert into _0089_estado values ('SIN MÓDULO ' || v_ronda, c.name, 'La ruta no tiene módulo en esa posición.');
        continue;
      end if;
      if not (m.type = 'challenge' and m.challenge_data->>'bank' = 'matematicas') then
        insert into _0089_estado values ('NO ES RONDA', c.name,
          format('%s (%s): no es una ronda del banco (%s). No se cambió.', m.title, v_nombre, m.type));
        continue;
      end if;
      select count(*),
             count(*) filter (where e->>'id' ~ '^mate?-[0-9]+$'),
             count(*) filter (where e->>'id' ~ '^mt-[0-9]{3}$')
        into v_total, v_viejas, v_nuevas
        from jsonb_array_elements(coalesce(m.challenge_data->'questions', '[]'::jsonb)) as t(e);
      if v_total > 0 and v_nuevas = v_total then
        insert into _0089_estado values ('YA APLICADA', c.name, m.title || ' (' || v_nombre || ')');
      elsif v_viejas = v_total then
        update public.course_modules
           set challenge_data = jsonb_set(m.challenge_data, '{questions}', v_new->'questions'),
               updated_at = now()
         where id = m.id;
        insert into _0089_estado values ('REEMPLAZADA', c.name,
          format('%s (%s): %s preguntas del banco anterior → %s del nuevo.', m.title, v_nombre, v_total, jsonb_array_length(v_new->'questions')));
      else
        insert into _0089_estado values ('NO TOCADO', c.name,
          format('%s (%s): tiene %s preguntas propias del tutor, %s del banco anterior y %s del nuevo. Cámbialas desde el editor de ruta ("Elegir del banco").',
                 m.title, v_nombre, v_total - v_viejas - v_nuevas, v_viejas, v_nuevas));
      end if;
    end loop;
  end loop;
end $$;

select estado, curso, detalle from _0089_estado order by estado, curso;
