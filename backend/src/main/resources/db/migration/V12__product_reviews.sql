CREATE TABLE product_reviews (
	id bigserial PRIMARY KEY,
	product_id bigint NOT NULL REFERENCES products(id),
	user_id bigint NOT NULL REFERENCES users(id),
	rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
	comment varchar(1000),
	created_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (product_id, user_id)
);

CREATE INDEX product_reviews_recent_idx ON product_reviews (product_id, created_at DESC, id DESC);
