CREATE FUNCTION immutable_unaccent(text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

CREATE TABLE categories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug varchar(60) UNIQUE NOT NULL,
    name varchar(100) NOT NULL,
    position int NOT NULL DEFAULT 0,
    filterable_specs jsonb NOT NULL DEFAULT '[]'
);

CREATE TABLE brands (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug varchar(60) UNIQUE NOT NULL,
    name varchar(100) NOT NULL
);

CREATE TABLE products (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug varchar(160) UNIQUE NOT NULL,
    name varchar(200) NOT NULL,
    brand_id bigint NOT NULL REFERENCES brands,
    category_id bigint NOT NULL REFERENCES categories,
    description text NOT NULL,
    specs jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    search_vector tsvector GENERATED ALWAYS AS (
        to_tsvector('simple', immutable_unaccent(lower(name || ' ' || description)))
    ) STORED
);

CREATE TABLE product_images (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id bigint NOT NULL REFERENCES products ON DELETE CASCADE,
    url text NOT NULL,
    position int NOT NULL,
    UNIQUE (product_id, position)
);

CREATE TABLE product_variants (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id bigint NOT NULL REFERENCES products ON DELETE CASCADE,
    sku varchar(60) UNIQUE NOT NULL,
    name varchar(120) NOT NULL,
    attributes jsonb NOT NULL,
    price bigint NOT NULL CHECK (price > 0),
    compare_at_price bigint CHECK (compare_at_price IS NULL OR compare_at_price > price),
    stock int NOT NULL CHECK (stock >= 0)
);

CREATE INDEX products_search_vector_idx ON products USING gin (search_vector);
CREATE INDEX products_specs_idx ON products USING gin (specs jsonb_path_ops);
CREATE INDEX products_category_id_idx ON products (category_id);
CREATE INDEX products_brand_id_idx ON products (brand_id);
CREATE INDEX product_variants_product_id_price_idx ON product_variants (product_id, price);
