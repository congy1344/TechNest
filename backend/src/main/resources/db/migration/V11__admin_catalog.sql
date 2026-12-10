ALTER TABLE products ADD COLUMN archived boolean NOT NULL DEFAULT false;

CREATE TABLE stock_adjustments (
    variant_id bigint NOT NULL REFERENCES product_variants(id),
    client_request_id uuid NOT NULL,
    delta integer NOT NULL CHECK (delta <> 0),
    stock integer NOT NULL CHECK (stock >= 0),
    PRIMARY KEY (variant_id, client_request_id)
);

CREATE INDEX order_items_variant_id_idx ON order_items (variant_id);
