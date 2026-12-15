# Auditoría local del asesor V2

## Alcance y reproducción

Ejecutar `npm run audit:advisor` para obtener JSON por stdout. Lee `src/data` y no realiza escrituras ni consultas remotas. Ejecutar `npm run test:advisor` para las pruebas del motor.

La foto local del 15/12/2026 contiene 474 productos y 180 candidatos. Hay 117 regular, 9 arabe, 18 arabic y 36 jacques. Los primeros tres requieren un tamaño textual inequívoco de al menos 100 ml. Jacques se incluye por colección, con exclusión de probadores identificados como tales. Las colecciones home, mini, probador y accesorio quedan fuera. El motor vuelve a evaluar el catálogo recibido por el chat en cada consulta.

Entre los candidatos hay 155 disponibles en proveedor, 16 agotados y 9 desconocidos. No se encontraron variantes. Hay 171 fichas con las tres etapas de notas y 4 sin notas. El catálogo tiene 0 candidatos a $40.000 y 39 a $55.000 antes de aplicar disponibilidad y afinidad. El conteo remoto no se verificó porque no hay credenciales de lectura configuradas en este entorno.

## Cobertura

La versión 1.0.0 del diccionario reconoce 1.419 de 1.710 ocurrencias de notas locales, un 82,98 %. El cálculo deduplica textos iguales dentro de cada etapa de cada ficha. El informe enumera los textos desconocidos por frecuencia y los tamaños ambiguos. Los textos sin reconocer se conservan como desconocidos y no generan facetas.

Las fuentes generales y sus límites constan en `src/advisor/knowledge.json`. The Perfume Society aporta vocabulario general sobre familias y etapas, además de una ficha específica de bergamota. Las asociaciones individuales entre notas y facetas son hipótesis editoriales provisionales. Requieren revisión olfativa y no prueban composición química, intensidad, proyección, duración ni idoneidad universal. No se transfieren notas de perfumes originales a productos inspirados.

## Funcionamiento

El perfil usa únicamente notas declaradas. Las etapas pesan 40 %, 35 % y 25 %. Si faltan etapas, los pesos disponibles se renormalizan. La cobertura mide la proporción de textos reconocidos. La afinidad utiliza los pesos editoriales de gustos 40, ocasión 30, clima 20 e intensidad 10. Solo se activan las preferencias solicitadas. La intensidad queda desconocida en el contrato actual y no recibe puntos por suposición.

El clima explícito prevalece sobre la estación. Los momentos del día se combinan con la ocasión dentro del mismo peso. Las exclusiones comparan notas declaradas y no garantizan ausencia de ingredientes. La disponibilidad del proveedor indica posibilidad de pedido. El catálogo no permite verificar stock propio ni entrega inmediata. Los precios de variantes usan el precio del producto según el contrato vigente.

Las búsquedas por nombre se resuelven antes de interpretar preferencias. Los precios exactos, topes inclusivos, límites estrictos y rangos se aplican en pesos. El ranking desempata por cobertura e ID y favorece nombres distintos entre candidatos de puntuación semejante. Las tarjetas se actualizan desde el catálogo recibido y abren la ficha existente, desde donde se puede usar el carrito. El feedback administrativo conserva su flujo explícito y no modifica el ranking.

## Corrección de consultas consecutivas

Una consulta independiente de estación, clima u ocasión inicia una búsqueda nueva. Por ejemplo, después de «40 verano», «verano» vuelve a buscar sin precio. Las frases que empiezan con «y», «pero» o «no, mejor» conservan los demás filtros. Al cambiar de estación se elimina el clima anterior, y viceversa.

La afinidad de clima y ocasión considera las notas de cada etapa, incluyendo las que aportan características opuestas. Una temporada específica indicada en la descripción suma prioridad y las temporadas explícitamente incompatibles se excluyen. «Todo el año» y las fichas sin temporada específica se evalúan por sus notas. La etiqueta de temporada generada a partir de la categoría no se usa como evidencia. Son criterios editoriales que pueden requerir ajuste olfativo.

Las pruebas incluyen las secuencias de las capturas, precios exactos, filtros de género y la preferencia por una temporada declarada.

El botón «Limpiar chat» borra la conversación y sus filtros en la sesión actual. Cerrar el asesor conserva la conversación hasta que se limpie. Los ejemplos iniciales muestran precios completos en pesos.

## Límites

El parser reconoce un vocabulario acotado de español rioplatense. Las frases ambiguas pueden requerir aclaración. Las afinidades son heurísticas y todavía necesitan evaluación con clientes. No se ejecutaron migraciones, escrituras remotas, publicación ni despliegue.
