# Asesor de fragancias para DTFragancias

## Objetivo

Ayudar a clientes y al dueño a elegir entre los productos vigentes del catálogo mediante consultas en lenguaje cotidiano. El asesor debe responder pedidos combinados, por ejemplo «masculino fresco para la oficina en verano hasta $50.000» o «algo para una fiesta de noche», y explicar cada sugerencia con datos de su ficha. Debe mejorar el orden de sus recomendaciones con correcciones y ventas marcadas por el dueño.

## Alcance de la primera versión

- Un panel público de conversación dentro del catálogo, accesible en celular y computadora. El mismo panel sirve al dueño cuando inició sesión.
- Campo de texto libre y ejemplos iniciales. El asesor conserva las preferencias durante la charla y permite cambiarlas con un mensaje posterior.
- Interpretación local por reglas y sinónimos conocidos de género, temporada o clima, momento del día, ocasión, perfil aromático, notas nombradas y precio máximo. Las dimensiones se pueden combinar. No usa una API de IA y no promete entender cualquier redacción.
- Una repregunta por vez cuando falta un dato que cambie materialmente las opciones. Respuestas rápidas mediante botones y posibilidad de contestar por texto.
- Hasta cinco productos vigentes, con nombre, foto, precio o «Consultar», motivo verificable, estado «Por pedido» y acceso al detalle o WhatsApp.
- Perfumes de todas las líneas en consultas de uso personal. Productos Home solo cuando se pidan aromas para ambientes; accesorios solo cuando se pidan accesorios. Los probadores pueden recomendarse si el pedido menciona probar, tamaño chico o presupuesto compatible.
- Controles exclusivos de la sesión administrativa: «Encaja», «No encaja» y «Se vendió». No se infiere una venta a partir de clics públicos.
- Sin API de IA ni entrenamiento de un modelo. «Aprender» significa incorporar automáticamente los productos nuevos del catálogo y ajustar el ranking con las señales del dueño.

## Conversación

El mensaje inicial invita a describir la necesidad sin obligar a seguir un formulario. Ejemplos: «fresco para verano», «para oficina», «dulce para una fiesta», «regalo de menos de $50.000».

El intérprete reconoce expresiones habituales y sus sinónimos mediante reglas locales. Si recibe «para verano» sin género, pregunta «¿Masculino, femenino o unisex?» antes de recomendar. Si recibe varios datos suficientes, muestra productos directamente. Una corrección como «mejor algo menos dulce» modifica las preferencias anteriores y vuelve a buscar. Cuando no puede interpretar la consulta, lo dice y ofrece ejemplos concretos. No simula comprender preguntas fuera del vocabulario previsto.

Las restricciones explícitas de presupuesto y tipo de producto se respetan. Cuando no hay coincidencias, el asesor explica qué restricción impide encontrar opciones y propone ampliar una preferencia; no incluye silenciosamente artículos que la incumplen.

## Selección y explicación

Un módulo puro e independiente de React interpreta la consulta y puntúa productos del catálogo ya cargado. No modifica las fichas. Para cada producto considera:

1. Menciones explícitas de temporada, clima y ocasión en la descripción.
2. Familia olfativa y notas de salida, corazón y fondo, con reglas de afinidad por contexto. Por ejemplo, frescura cítrica o acuática suma para calor; una consulta de noche de verano combina frescura con carácter, sin tratar «noche» como sinónimo automático de invierno.
3. Coincidencias de género, perfil solicitado y presupuesto.
4. Señales del dueño registradas para ese producto y contexto, con influencia limitada para que una sola marca no desplace toda la evidencia de la ficha.

La etiqueta derivada `season` puede sumar como señal secundaria, pero no determina sola la elección: hoy se calcula por heurística amplia. Tampoco se usan `isBestSeller` ni `longevity` derivados como prueba de ventas o duración real. La explicación de cada resultado cita únicamente información presente en su ficha y no promete stock ni fecha de entrega. El resultado dice «Por pedido» cuando corresponde.

## Aprendizaje con la experiencia del dueño

Cada acción interna guarda producto, contexto interpretado, señal y fecha. «Encaja» sube moderadamente la prioridad en contextos similares; «No encaja» la baja; «Se vendió» la sube más.

El vínculo entre feedback y producto usa una clave estable independiente del ID de la fila de Supabase. Para artículos importados de Red Yves, la clave se basa en el identificador del proveedor; para artículos manuales, en una clave persistida al crearlos. Esto conserva las señales si una sincronización reemplaza las filas de productos. Si un producto deja de estar en el catálogo, no se recomienda aunque tenga feedback histórico.

El feedback crudo solo puede insertarlo el dueño autenticado. Los clientes reciben únicamente los puntajes agregados necesarios para ordenar resultados. La cantidad de señales se limita en el cálculo para evitar que unas pocas ventas dominen todas las recomendaciones.

## Datos y límites operativos

El catálogo vigente de Supabase es la fuente para los productos; el modo local de revisión usa los datos de `src/data`. La sincronización con Red Yves incorpora productos vigentes sin volver a entrenar nada. Si el catálogo no carga, el panel informa que no puede recomendar en ese momento. Si las señales de aprendizaje no cargan, el asesor sigue funcionando con las fichas y muestra recomendaciones base. Al carecer de IA generativa, las consultas que no coincidan con el vocabulario previsto piden reformulación.

No existe hoy un registro histórico de ventas por producto. El aprendizaje empieza con las marcas que haga el dueño desde esta función. La primera versión no atribuye ventas automáticamente ni cobra dentro del chat.

## Componentes y flujo

- **Panel de conversación:** entrada, mensajes, repreguntas, tarjetas de resultados y controles internos cuando hay sesión administrativa.
- **Intérprete de consultas:** convierte texto y respuestas rápidas en preferencias estructuradas; identifica cuándo pedir un dato más.
- **Motor de recomendaciones:** filtra, puntúa y devuelve productos con razones basadas en la ficha.
- **Repositorio de feedback:** guarda las acciones del dueño y obtiene las señales agregadas; el control de acceso se aplica en Supabase.
- **Identidad estable de producto:** mantiene la relación entre señales y artículos a través de sincronizaciones.

## Criterios de aceptación

- «Masculino para verano», «para oficina en primavera», «dulce para fiesta» y «noche de verano hasta $50.000» producen opciones pertinentes de las líneas personales y razones específicas.
- Un pedido ambiguo genera una sola repregunta útil; una aclaración posterior conserva el contexto anterior.
- Los resultados respetan presupuesto y tipo de producto, y permiten abrir la ficha o consultar por WhatsApp.
- Los clientes no ven ni pueden enviar controles de aprendizaje. Una sesión administrativa puede marcar las tres señales y estas afectan consultas similares posteriores.
- Una sincronización que reemplace IDs de Supabase no desconecta el feedback de productos que sigan presentes.
- Sin feedback o sin red para cargarlo, las recomendaciones basadas en el catálogo continúan disponibles.

## Referencia visual

La maqueta aprobada de una conversación en celular está en `docs/superpowers/mockups/asesor-fragancias-conversacion.svg`. Sus ejemplos de verano ilustran el flujo, no limitan los contextos compatibles.
