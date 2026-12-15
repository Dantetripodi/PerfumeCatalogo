# DT Fragancias — diagnóstico y plan del asesor V2

Estado: propuesta para revisión, 15 de diciembre de 2026. Este documento no implica migración, commit, push ni despliegue.

## Alcance corregido para el primer MVP

El chat asesorará exclusivamente sobre perfumes personales en frasco grande. La base de conocimiento y el informe de cobertura se construirán a partir de los candidatos elegibles, no de todo el catálogo. No responderá consultas comerciales sobre Home, difusores, cremas, jabones, accesorios, minis ni probadores. Si alguien pregunta por esas líneas, explicará brevemente que el asesor por ahora se dedica a perfumes grandes y ofrecerá volver a la búsqueda normal del catálogo.

Los 180 perfumes son solo una foto del catálogo local al planificar el MVP. La elegibilidad se calculará cada vez sobre los productos que ya recibe el chat desde el repositorio de Supabase. El motor no guardará una lista fija de IDs ni requerirá una migración o una edición de reglas para reconocer un perfume nuevo. Cada nueva carga hecha por el flujo administrativo actual entrará automáticamente al conjunto de candidatos si cumple los criterios de línea y presentación, incluyendo futuros Yves regulares, Arabic, árabes y Jacques Ryon. Agregar perfumes no debe alterar el flujo de carga existente.

La regla acordada de tamaño es 100 ml o más para `regular` (Yves), `arabe` y `arabic`, por lo que 105, 110, 120 y 130 ml siguen siendo frascos grandes. Se filtra por `collection` y se interpreta el campo `size`, que hoy es texto; un tamaño ambiguo se informa para revisión y no se supone a partir del nombre. Se incluyen además los perfumes `jacques` (Jacques Ryon) como excepción explícita, aunque sus 36 frascos locales sean de 50 ml. Quedan fuera otras líneas de frascos pequeños, como probadores y minis.

La etiqueta comercial «mini» puede ser ambigua: se incluirá un nuevo Jacques Ryon pequeño por pertenecer a `jacques`, pero un producto clasificado en `mini` o `probador` no entrará por tener un nombre parecido. Si un producto nuevo carece de notas reconocibles, podrá encontrarse por su nombre; no se promocionará como el mejor para verano, invierno o cita sin suficiente evidencia. El informe de auditoría señalará las notas nuevas que haya que añadir al diccionario. Así, la aparición de un producto es automática, mientras que una regla olfativa nueva se revisa antes de atribuirle propiedades.

Inventario indicativo de `src/data` local: 117 `regular` de 100 ml o más, 9 `arabe` de 100 ml o más, 18 `arabic` de 100 ml o más y 36 `jacques` de 50 ml, 180 candidatos en total antes de comprobar disponibilidad. Hay 171 fichas con las tres etapas de notas, 4 sin notas y 397 cadenas de nota diferentes sin consolidar alias; 155 figuran disponibles en proveedor, 16 agotados y 9 con disponibilidad desconocida. Estos números no son un conteo de la base remota, que requiere una consulta de solo lectura. Algunas filas de la línea `regular` llevan tamaños distintos o desconocidos y no se incluirán por inferencia.

Yves regular y Arabic serán la prioridad para revisar fuentes y ejemplos del asesor, porque son las líneas que Dante está vendiendo actualmente. La línea `arabe` sigue siendo elegible y Jacques Ryon sigue disponible como alternativa más pequeña. La prioridad de trabajo no agrega una bonificación comercial oculta al ranking: si un árabe coincide mejor con los gustos y restricciones del cliente, puede aparecer primero.

## Diagnóstico comprobado

- El proyecto es React + Vite + TypeScript. `PerfumeAdvisor.tsx` recibe los productos ya cargados por el catálogo, muestra un chat modal, chips de ejemplo y tarjetas con foto, precio y detalle. No hay endpoint propio ni una API de IA para recomendar.
- `src/advisor/recommend.ts` interpreta texto con búsquedas de substrings, conserva preferencias entre mensajes, filtra algunos productos y asigna puntos por coincidencias en categoría, descripción y notas. Devuelve hasta cinco. Actualmente acepta perfumes de 30 ml o más y puede entrar en una rama Home. `needsAdvisorGender` pregunta género aun cuando la persona no lo pidió.
- El parser puede acumular contextos contradictorios. La coincidencia `vainilla` se interpreta como deseo de dulce incluso en una negación. El ranking usa palabras como `oud` o `ámbar` para inferir intensidad. Las explicaciones pueden afirmar rasgos no respaldados. Un producto con disponibilidad desconocida sigue siendo elegible y recibe una razón de respaldo poco informativa.
- `src/advisor/feedback.ts` lee puntuaciones de una función SQL y permite que el administrador registre encaja, no encaja y se vendió. El puntaje histórico altera el orden actual. Se conservará el feedback, pero se desacoplará del puntaje olfativo inicial hasta poder validar su calidad y su estado en producción.
- El modelo `Perfume` ya tiene nombre, precio, imagen, género, categoría, notas por salida/corazón/fondo, variantes y disponibilidad del proveedor. `supabase/schema.sql` define `public.perfumes` con `notes jsonb`, `variants jsonb`, `supplier_availability` y la tabla/función de feedback. No existe columna documentada de acordes principales, intensidad o proyección. El código de esquema no prueba por sí solo qué políticas o datos están activos en producción.
- `normalize.ts` genera `season`, `occasion`, `intensity` y `longevity` a partir de palabras de categoría o descripción. Esos campos derivados no son mediciones verificadas y no deben convertirse en evidencia del nuevo motor. El chat V2 construirá su propio perfil con procedencia y cobertura, sin cambiar el catálogo general en este MVP.
- Auditoría reproducible de `src/data` local: 474 productos, 354 con las tres etapas de notas, 101 sin ninguna, 476 textos de notas distintos tras normalizar tildes y mayúsculas. Son cadenas, no 476 ingredientes verificados. El último conteo remoto observado en Supabase fue 493 productos después de la carga de diciembre. Falta ejecutar una consulta de solo lectura sobre la cobertura de notas de esa base. El entorno local tiene `VITE_USE_LOCAL_CATALOG=true` y no contiene credenciales remotas.
- No hay tests específicos del asesor. Los tests actuales comprueban búsqueda, carrito e ingresos de RED YVES.

## Decisiones para el MVP

1. Conservar `PerfumeAdvisor.tsx`, el repositorio de productos, `Perfume` y la apertura de ficha. Crear funciones puras en `src/advisor/` para interpretación, conocimiento, perfiles, elegibilidad, puntuación y motivos. Alimentar el motor con el arreglo actualizado de productos que ya usa el chat y recalcular los perfiles cuando se recargue el catálogo, sin mantener una segunda base de productos. El navegador ya tiene el catálogo completo, así que no se necesita endpoint nuevo ni IA paga para esta versión.
2. Versionar un diccionario de notas y alias con fuente y revisión. Empezar por las notas más frecuentes de Yves regular, Arabic y Jacques, y cubrir también la línea árabe elegible. Medir cobertura ponderada por ocurrencias, además de contar cadenas únicas. Registrar desconocidos en un informe. Separar familia olfativa de frescura, dulzura y calidez. Las cifras de afinidad por verano/oficina son reglas editoriales revisables.
3. Calcular perfiles en memoria a partir de notas declaradas y, cuando existan datos fiables del producto exacto, acordes principales. Dejar intensidad, proyección y duración como desconocidas si no hay fuente. Usar pesos entre salida, corazón y fondo como heurística explícita, con renormalización cuando falten etapas. No escribir perfiles calculados en Supabase durante el MVP. Un comando local de auditoría en modo lectura reportará cobertura y anomalías.
4. Interpretar precio en ARS, clima, estación, ocasión, momento del día, gustos, negaciones y correcciones entre turnos. Resolver una búsqueda exacta de producto dentro de los perfumes elegibles antes de recomendar por aroma. No exigir género si no fue pedido. Si se solicita masculino o femenino, definir y explicar la inclusión de productos unisex. Retirar del asesor el camino Home ya existente.
5. Aplicar primero restricciones duras sobre precio real, notas excluidas declaradas y disponibilidad cuando se exija entrega inmediata. Si la información no permite verificar una condición dura, pedir aclaración o marcar el candidato como no verificable. El proveedor disponible significa posibilidad de pedido, no stock propio. En el contrato actual las variantes no tienen precio individual; usan el precio de su producto. Si esto cambia en el futuro, adaptar el contrato antes de afirmar precios por variante.
6. Puntuar solo las preferencias solicitadas, con ponderaciones iniciales del documento (40 gustos, 30 ocasión, 20 clima/estación, 10 intensidad). Los datos desconocidos aportan neutralidad y reducen cobertura. Conservar razones trazables, desempate estable por ID y diversidad entre los tres resultados. Ningún feedback de usuario cambiará reglas automáticamente.
7. Mostrar hasta tres tarjetas con nombre, foto, precio y disponibilidad vigentes del objeto `Perfume`. Conservar Ver detalle y chips. Incorporar Ver más, aclaraciones cuando falten datos y estados accesibles de error o sin coincidencias. Reutilizar el flujo de carrito existente si el producto y su variante son elegibles.

## Contrato de consultas del cliente

El motor recibe el mensaje y las preferencias confirmadas en turnos anteriores. Devuelve criterios estructurados, candidatos filtrados, puntuaciones, motivos basados en datos y una respuesta breve. Cada criterio conserva si fue explícito o inferido. Los cambios posteriores sustituyen el criterio anterior del mismo tipo. Nunca se deduce género por ocasión.

| Consulta | Interpretación obligatoria | Respuesta esperada |
| --- | --- | --- |
| `40 verano`, `de 40 para verano`, `40 mil verano`, `$40.000 verano` | Precio exacto ARS 40.000 y verano | Solo productos a $40.000 con evidencia estival suficiente; si no hay, comunicarlo |
| `55 verano`, `55k para el calor` | Precio exacto ARS 55.000 y verano/calor | Solo productos a $55.000; ordenar por compatibilidad con calor |
| `hasta 55`, `máximo 55 lucas` | Tope inclusivo ARS 55.000 | Admitir precios menores o iguales al tope |
| `entre 45 y 55` | Rango inclusivo ARS 45.000–55.000 | No admitir valores fuera del rango |
| `más barato que 55` | Menor estricto a ARS 55.000 | No incluir uno a $55.000 |
| `verano para la tarde, algo casual` | Verano + tarde + uso casual | Afinidad por frescura y perfil moderado solo si hay evidencia |
| `para una comida al mediodía` | Comida + día | Prioridad editorial por aroma agradable y discreto, sin garantizar proyección |
| `cita de noche en invierno` | Cita + noche + invierno | Equilibrar ocasión y frío; género abierto |
| `no, mejor otoño y de 50` | Reemplazar estación y precio exacto anterior | Recalcular con catálogo vigente |

Las cifras abreviadas `40` y `55` se interpretan como miles de pesos solo en contexto de precio de este catálogo, según la preferencia expresa del propietario; `40 pesos` mantiene su valor literal. Si el número puede ser tamaño, edad o un nombre de perfume, se pide aclaración. `Consultar` no satisface un precio exacto ni un límite. La comparación es exacta en pesos, sin tolerancia arbitraria. Un precio cambiado en Supabase cambia el resultado al recargar el catálogo. Si no hay coincidencia exacta, el asesor no muestra productos de otro precio como si cumplieran: indica que no hay y ofrece buscar otro precio o ampliar el rango si la persona lo acepta. En la foto local hay 0 elegibles a $40.000 y 39 a $55.000 antes de evaluar aroma o disponibilidad.

## Contextos fijos del MVP y reglas de afinidad

El vocabulario de contexto está versionado y limitado, pero los perfumes elegibles se leen del catálogo cada vez. Una estación o situación no es un filtro excluyente salvo que el cliente lo diga explícitamente. Los puntajes de esta tabla son hipótesis editoriales de afinidad para ordenar perfiles comprobados, no afirmaciones sobre la formulación o duración de un frasco.

| Contexto reconocido | Ejemplos de lenguaje | Señales para priorizar, sujetas a evidencia |
| --- | --- | --- |
| Verano / calor | `verano`, `hace calor`, `día caluroso` | Fresco, cítrico, acuático, verde, frutal fresco; moderar perfiles muy cálidos si predominan |
| Primavera | `primavera`, `tarde primaveral` | Floral, verde, cítrico, frutal fresco |
| Otoño | `otoño`, `tarde fresca` | Aromático, maderas, especias o dulzor moderado |
| Invierno / frío | `invierno`, `hace frío` | Ambarado, gourmand, amaderado y especiado, si los datos lo sostienen |
| Tarde / día casual | `para la tarde`, `plan de día`, `salida casual` | Perfil versátil, fresco o equilibrado; no afirmar baja proyección sin dato |
| Cita / cena | `cita`, `salir a cenar`, `comida con alguien` | Floral, amaderado, especiado o dulce moderado según gustos, clima y horario |
| Comida / restaurante | `almuerzo`, `comida`, `restaurante` | Evitar priorizar perfiles muy invasivos si hay intensidad documentada; si falta, reconocer incertidumbre |
| Trabajo / estudio | `oficina`, `laburo`, `facultad` | Fresco, limpio o aromático y perfil discreto cuando haya evidencia |
| Fiesta / noche | `fiesta`, `boliche`, `salir de noche` | Permitir facetas cálidas o dulces, ajustadas por estación y preferencia expresa |

Separar estación (`summer`, `spring`, `autumn`, `winter`), clima explícito (`hot`, `mild`, `cold`), ocasión (`casual`, `date`, `meal`, `office`, `party`) y momento (`day`, `afternoon`, `night`). Si se dice `invierno pero hace calor`, manda el clima explícito en la parte térmica y se evita sumar dos veces la señal. Si no se menciona estación, no inventar meteorología actual; inferir estación por fecha argentina solo si se identifica como inferencia y es útil. `tarde` por sí sola no permite afirmar duración o intensidad.

Si el cliente pide una faceta específica que se aparta de la regla estacional, su gusto pesa más. `Dulce para verano` debe poder devolver opciones dulces apropiadas si hay evidencia, y explicar las limitaciones. Una sola nota de fondo cálida no vuelve inadecuado un perfume entero para el calor. Si no hay suficiente información olfativa para recomendar para un contexto, responder con incertidumbre y ofrecer una pregunta útil, nunca completar huecos con texto libre de marketing.

## Orden de ejecución por consulta

1. Normalizar texto, detectar precio y corregir preferencias anteriores. Identificar búsqueda directa de nombre antes de aplicar reglas genéricas.
2. Tomar los productos actuales del chat y seleccionar líneas/tamaños del alcance. Tratar `out-of-stock` y `not-listed` como sin stock del proveedor; no convertir `available` en stock propio.
3. Aplicar precio exacto, tope o rango, restricciones expresas y exclusiones de notas declaradas. Registrar por qué se descarta cada producto para explicar resultados vacíos.
4. Construir perfiles desde notas conocidas y reglas versionadas. Dejar nulas las propiedades que no consten en la ficha. La cobertura de evidencia determina si se puede explicar una recomendación de estación u ocasión.
5. Calcular afinidad para gustos, ocasión y clima/estación una sola vez por concepto. Desempatar por evidencia y luego ID estable. Evitar tres variantes del mismo aroma cuando haya alternativas de calidad semejante.
6. Mostrar hasta tres resultados. `Ver más` continúa el mismo ranking. La tarjeta hidrata precio, imagen y disponibilidad del catálogo vigente; al abrir detalle o carrito se respetan los controles ya existentes.

## Fases verificables

| Fase | Trabajo en el repositorio | Criterio de cierre |
| --- | --- | --- |
| 0. Auditoría | Consulta remota de solo lectura, validación de tamaños y mapa de notas desconocidas, variantes y disponibilidad solo para perfumes elegibles | Cobertura real del conjunto elegible y lista priorizada de huecos |
| 1. Conocimiento | JSON de notas, alias, fuentes y reglas con validador | IDs, alias y pesos íntegros, fuentes trazables, desconocidos explícitos |
| 2. Perfiles | Constructor puro y comando de auditoría sin escrituras | Perfil y cobertura reproducibles por producto; sin perfiles inventados |
| 3. Motor | Parser conversacional, filtros, puntuación, ranking y motivos | Mismo catálogo + consulta + versión dan el mismo resultado |
| 4. Integración | Actualización del chat y tarjetas existentes | Tres resultados reales, ficha/carrito, correcciones y estados claros |
| 5. Validación | Tests unitarios e integración, lint, build y revisión visual local | Casos combinados y límites comprobados sin red ni IA |

La instrumentación de feedback ampliada y la calibración quedan para una fase posterior. Si la auditoría remota demuestra que falta un dato imprescindible, se preparará una migración aditiva para revisión. No hay migración prevista para el primer corte.

## Casos de prueba imprescindibles

- `dulce para salir de noche en verano` conserva dulce y modera el peso del calor.
- `sin vainilla` excluye coincidencias declaradas y no asegura ausencia química. `no empalagoso` es preferencia blanda.
- `40 verano` significa exactamente $40.000; no devuelve otros precios en silencio. `55 verano` significa exactamente $55.000 y debe ordenar candidatos de ese precio por afinidad estival. `hasta 40 lucas` incluye precios menores o iguales a $40.000.
- `no, mejor invierno` reemplaza verano. Una consulta sin género recibe opciones válidas sin pregunta obligatoria.
- Un perfume sin notas, sin intensidad verificada o con disponibilidad desconocida nunca obtiene una explicación ficticia.
- Un producto agotado no se presenta como disponible. Los datos de tarjetas provienen del catálogo recibido, incluso tras cambios de precio.
- Se prueban alias y tildes, empates, consultas por nombre, ausencia de resultados y teclado en el chat.
- Se simula una carga posterior con un Yves, un Arabic, un árabe y un Jacques nuevos: aparecen como candidatos sin tocar el motor ni una lista de IDs. Se simulan también un Home y un probador nuevos: quedan fuera. Un producto nuevo con una nota desconocida aparece en la auditoría y no recibe razones olfativas inventadas.
- Una matriz de consultas cubre las cuatro estaciones, calor y frío explícitos, tarde casual, almuerzo, cita de día y noche, oficina, fiesta, gustos y negaciones. Se combina cada contexto con precio exacto y con límite, e incluye resultados vacíos, cambio de precio y correcciones de turno. Se verifican límites duros, orden relativo razonable y motivos respaldados, sin fijar IDs concretos que se vuelvan obsoletos al añadir perfumes.

## Fuentes y límites de la investigación

- The Perfume Society, familias olfativas: https://perfumesociety.org/discover-perfume/an-introduction/fragrance-families/
- The Perfume Society, notas de salida/corazón/fondo, variación por piel y ambiente: https://perfumesociety.org/frequently-asked-questions/
- The Perfume Society, ficha de bergamota: https://perfumesociety.org/ingredients-post/bergamot/
- Michael Edwards, rueda de familias: https://www.fragrancesoftheworld.com/Docs/Fragrance-Wheels-2024.pdf

Estas fuentes respaldan vocabulario y familias generales. No certifican que un perfume inspirado de Yves tenga las notas del original, ni que una nota determine por sí sola intensidad, duración o idoneidad estacional. Cada dato atribuido a un producto se tomará de su ficha exacta o de los datos ya registrados, con revisión de procedencia. Las reglas de contexto son hipótesis de producto para probar y ajustar editorialmente.

## Límites y próximo corte

No se ejecutó una consulta nueva a Supabase en esta revisión porque la sesión visible remite a inicio de sesión. Tampoco se ejecutó migración o despliegue. Después de revisar este plan, el primer cambio implementable es la fase 0 con consulta de lectura y un informe de cobertura, seguida del diccionario mínimo que cubra la mayoría de las notas observadas.
