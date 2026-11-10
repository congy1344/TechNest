CREATE TABLE cart_items (
    user_id bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    variant_id bigint NOT NULL REFERENCES product_variants ON DELETE CASCADE,
    quantity int NOT NULL CHECK (quantity BETWEEN 1 AND 10),
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, variant_id)
);
