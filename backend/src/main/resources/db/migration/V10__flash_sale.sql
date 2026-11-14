CREATE TABLE flash_sales (
	id bigserial PRIMARY KEY,
	name varchar(100) NOT NULL,
	starts_at timestamptz NOT NULL,
	ends_at timestamptz NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	CHECK (ends_at > starts_at)
);

CREATE TABLE flash_sale_items (
	id bigserial PRIMARY KEY,
	flash_sale_id bigint NOT NULL REFERENCES flash_sales(id) ON DELETE CASCADE,
	variant_id bigint NOT NULL REFERENCES product_variants(id),
	sale_price bigint NOT NULL CHECK (sale_price > 0),
	quota int NOT NULL CHECK (quota > 0),
	sold int NOT NULL DEFAULT 0 CHECK (sold >= 0 AND sold <= quota),
	per_user_limit int NOT NULL CHECK (per_user_limit BETWEEN 1 AND 5),
	UNIQUE (flash_sale_id, variant_id)
);

CREATE INDEX flash_sale_items_variant_id_idx ON flash_sale_items (variant_id);

CREATE TABLE flash_sale_usages (
	flash_sale_item_id bigint NOT NULL REFERENCES flash_sale_items(id) ON DELETE CASCADE,
	user_id bigint NOT NULL REFERENCES users(id),
	quantity int NOT NULL CHECK (quantity >= 0),
	PRIMARY KEY (flash_sale_item_id, user_id)
);

ALTER TABLE order_items ADD flash_sale_item_id bigint REFERENCES flash_sale_items(id);
