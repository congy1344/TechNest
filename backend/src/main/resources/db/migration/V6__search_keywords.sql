-- Product names rarely contain their category ("Xiaomi 14", not "Điện thoại Xiaomi 14"), so a search
-- for "điện thoại" used to rank watches whose descriptions mention phones above actual phones.
-- Keywords (category name + synonyms) and the name get weight A, the description weight B.
ALTER TABLE products ADD COLUMN keywords text NOT NULL DEFAULT '';

ALTER TABLE products DROP COLUMN search_vector;
ALTER TABLE products ADD COLUMN search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', immutable_unaccent(lower(name || ' ' || keywords))), 'A')
    || setweight(to_tsvector('simple', immutable_unaccent(lower(description))), 'B')
) STORED;
CREATE INDEX products_search_vector_idx ON products USING gin (search_vector);

UPDATE products p
SET keywords = c.name || ' ' || CASE c.slug
        WHEN 'laptop' THEN 'máy tính xách tay notebook'
        WHEN 'dien-thoai' THEN 'smartphone di động'
        WHEN 'tai-nghe' THEN 'headphone earbuds'
        WHEN 'dong-ho' THEN 'smartwatch'
        WHEN 'phu-kien' THEN 'accessories'
        ELSE ''
    END
FROM categories c
WHERE c.id = p.category_id;
