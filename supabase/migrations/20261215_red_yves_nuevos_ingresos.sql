-- Add the nine reviewed RED YVES products without changing existing rows.
begin;
insert into public.perfumes
  (supplier_product_id, supplier_availability, name, brand, price, gender, category, size, image_url, description, notes, collection, is_featured)
select r.supplier_product_id, r.supplier_availability, r.name, r.brand, r.price, r.gender, r.category, r.size, r.image_url, r.description, r.notes, r.collection, r.is_featured
from jsonb_to_recordset($dtfragancias$
[
  {
    "supplier_product_id": 1216,
    "supplier_availability": "available",
    "name": "Eve 70ml",
    "brand": "Yves Dorgeval",
    "price": 50000,
    "gender": "femenino",
    "category": "floral frutal",
    "size": "70ml",
    "image_url": "/imagenes/redyves/regular/eve-70ml-1216.webp",
    "description": "Fragancia floral frutal con mango, jazmín y un fondo suave de ámbar. Inspirada en Fame de Paco Rabanne. Recomendada para todo el año.",
    "notes": {
      "top": [
        "Mango",
        "Bergamota",
        "Pomelo"
      ],
      "middle": [
        "Jazmín",
        "Nardo",
        "Flor de naranjo"
      ],
      "base": [
        "Almizcle",
        "Madera",
        "Ámbar suave"
      ]
    },
    "collection": "regular",
    "is_featured": false
  },
  {
    "supplier_product_id": 4263,
    "supplier_availability": "available",
    "name": "Turin 24 120ml",
    "brand": "Yves Dorgeval",
    "price": 55000,
    "gender": "unisex",
    "category": "frutal",
    "size": "120ml",
    "image_url": "/imagenes/redyves/regular/turin-24-120ml-4263.webp",
    "description": "Apertura frutal de mango y cítricos, con flores y un fondo de pachulí. Inspirado en Torino 24 de Xerjoff.",
    "notes": {
      "top": [
        "Mango",
        "Bergamota",
        "Mandarina",
        "Ciruela"
      ],
      "middle": [
        "Flor de azahar del naranjo",
        "Flor de loto rosa",
        "Styrax"
      ],
      "base": [
        "Almizcle blanco",
        "Musgo",
        "Pachulí"
      ]
    },
    "collection": "regular",
    "is_featured": false
  },
  {
    "supplier_product_id": 4264,
    "supplier_availability": "available",
    "name": "Summer Bomb 100ml",
    "brand": "Yves Dorgeval",
    "price": 55000,
    "gender": "unisex",
    "category": "frutal",
    "size": "100ml",
    "image_url": "/imagenes/redyves/regular/summer-bomb-100ml-4264.webp",
    "description": "Fragancia tropical de mango, piña y coco. Por sus notas frescas y tropicales, se recomienda para primavera y verano.",
    "notes": {
      "top": [
        "Mango",
        "Piña",
        "Coco",
        "Bergamota",
        "Ron blanco"
      ],
      "middle": [
        "Leche de coco",
        "Flores blancas",
        "Notas marinas"
      ],
      "base": [
        "Almizcle",
        "Sándalo",
        "Ámbar",
        "Vetiver"
      ]
    },
    "collection": "regular",
    "is_featured": false
  },
  {
    "supplier_product_id": 4265,
    "supplier_availability": "available",
    "name": "Probador Turin 24 10ml",
    "brand": "Yves Dorgeval",
    "price": 10000,
    "gender": "unisex",
    "category": "frutal",
    "size": "10ml",
    "image_url": "/imagenes/redyves/probador/probador-turin-24-10ml-4265.webp",
    "description": "Probador de Turin 24. Apertura frutal de mango y cítricos, con flores y un fondo de pachulí. Inspirado en Torino 24 de Xerjoff.",
    "notes": {
      "top": [
        "Mango",
        "Bergamota",
        "Mandarina",
        "Ciruela"
      ],
      "middle": [
        "Flor de azahar del naranjo",
        "Flor de loto rosa",
        "Styrax"
      ],
      "base": [
        "Almizcle blanco",
        "Musgo",
        "Pachulí"
      ]
    },
    "collection": "probador",
    "is_featured": false
  },
  {
    "supplier_product_id": 4266,
    "supplier_availability": "available",
    "name": "Probador Summer Bomb 10ml",
    "brand": "Yves Dorgeval",
    "price": 10000,
    "gender": "unisex",
    "category": "frutal",
    "size": "10ml",
    "image_url": "/imagenes/redyves/probador/probador-summer-bomb-10ml-4266.webp",
    "description": "Probador de Summer Bomb. Fragancia tropical de mango, piña y coco. Por sus notas frescas y tropicales, se recomienda para primavera y verano.",
    "notes": {
      "top": [
        "Mango",
        "Piña",
        "Coco",
        "Bergamota",
        "Ron blanco"
      ],
      "middle": [
        "Leche de coco",
        "Flores blancas",
        "Notas marinas"
      ],
      "base": [
        "Almizcle",
        "Sándalo",
        "Ámbar",
        "Vetiver"
      ]
    },
    "collection": "probador",
    "is_featured": false
  },
  {
    "supplier_product_id": 4267,
    "supplier_availability": "available",
    "name": "Livre 100ml",
    "brand": "Yves Dorgeval",
    "price": 50000,
    "gender": "femenino",
    "category": "aromático amaderado",
    "size": "100ml",
    "image_url": "/imagenes/redyves/regular/livre-100ml-4267.webp",
    "description": "Combina lavanda y mandarina con azahar, jazmín y vainilla de Madagascar.",
    "notes": {
      "top": [
        "Lavanda",
        "Mandarina",
        "Grosellas negras",
        "Petit grain"
      ],
      "middle": [
        "Flor de azahar del naranjo",
        "Jazmín",
        "Lavanda"
      ],
      "base": [
        "Vainilla de Madagascar",
        "Almizcle",
        "Cedro",
        "Ámbar gris"
      ]
    },
    "collection": "regular",
    "is_featured": false
  },
  {
    "supplier_product_id": 4268,
    "supplier_availability": "available",
    "name": "Probador Livre 10ml",
    "brand": "Yves Dorgeval",
    "price": 10000,
    "gender": "femenino",
    "category": "aromático amaderado",
    "size": "10ml",
    "image_url": "/imagenes/redyves/probador/probador-livre-10ml-4268.webp",
    "description": "Probador de Livre. Combina lavanda y mandarina con azahar, jazmín y vainilla de Madagascar.",
    "notes": {
      "top": [
        "Lavanda",
        "Mandarina",
        "Grosellas negras",
        "Petit grain"
      ],
      "middle": [
        "Flor de azahar del naranjo",
        "Jazmín",
        "Lavanda"
      ],
      "base": [
        "Vainilla de Madagascar",
        "Almizcle",
        "Cedro",
        "Ámbar gris"
      ]
    },
    "collection": "probador",
    "is_featured": false
  },
  {
    "supplier_product_id": 4270,
    "supplier_availability": "available",
    "name": "Optimus in Red 100ml",
    "brand": "Yves Dorgeval",
    "price": 55000,
    "gender": "masculino",
    "category": "perfumería",
    "size": "100ml",
    "image_url": "/imagenes/redyves/regular/optimus-in-red-100ml-4270.webp",
    "description": "Fragancia Yves Dorgeval de 100 ml. Consultá por sus notas olfativas.",
    "notes": {
      "top": [],
      "middle": [],
      "base": []
    },
    "collection": "regular",
    "is_featured": false
  },
  {
    "supplier_product_id": 4271,
    "supplier_availability": "available",
    "name": "Tonka Orientale 100ml",
    "brand": "Yves Dorgeval",
    "price": 55000,
    "gender": "masculino",
    "category": "perfumería",
    "size": "100ml",
    "image_url": "/imagenes/redyves/regular/tonka-orientale-100ml-4271.webp",
    "description": "Fragancia Yves Dorgeval de 100 ml. Consultá por sus notas olfativas.",
    "notes": {
      "top": [],
      "middle": [],
      "base": []
    },
    "collection": "regular",
    "is_featured": false
  }
]
$dtfragancias$::jsonb) as r(
  supplier_product_id bigint, supplier_availability text, name text, brand text, price numeric,
  gender text, category text, size text, image_url text, description text, notes jsonb, collection text, is_featured boolean
)
where not exists (
  select 1 from public.perfumes p
  where p.supplier_product_id = r.supplier_product_id
     or lower(trim(p.name)) = lower(trim(r.name))
);
commit;
