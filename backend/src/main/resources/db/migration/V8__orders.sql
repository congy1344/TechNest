CREATE TABLE orders (
	id bigserial PRIMARY KEY,
	code varchar(10) NOT NULL UNIQUE,
	user_id bigint NOT NULL REFERENCES users(id),
	status varchar(20) NOT NULL CHECK (status IN ('PENDING_PAYMENT', 'PAID', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'CANCELLED')),
	payment_method varchar(10) NOT NULL CHECK (payment_method IN ('COD', 'VNPAY')),
	subtotal bigint NOT NULL,
	shipping_fee bigint NOT NULL,
	total bigint NOT NULL,
	recipient_name varchar(100) NOT NULL,
	phone varchar(10) NOT NULL,
	province varchar(100) NOT NULL,
	ward varchar(100) NOT NULL,
	address_line varchar(200) NOT NULL,
	note varchar(500),
	client_request_id uuid NOT NULL,
	version bigint NOT NULL DEFAULT 0,
	created_at timestamptz NOT NULL DEFAULT now(),
	paid_at timestamptz,
	shipped_at timestamptz,
	delivered_at timestamptz,
	cancelled_at timestamptz,
	CHECK (subtotal >= 0 AND shipping_fee >= 0 AND total = subtotal + shipping_fee),
	UNIQUE (user_id, client_request_id)
);

CREATE INDEX orders_user_id_created_at_idx ON orders (user_id, created_at DESC);

CREATE TABLE order_items (
	id bigserial PRIMARY KEY,
	order_id bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
	variant_id bigint NOT NULL REFERENCES product_variants(id),
	product_slug varchar(160) NOT NULL,
	product_name varchar(200) NOT NULL,
	variant_name varchar(120) NOT NULL,
	sku varchar(60) NOT NULL,
	thumbnail_url text,
	unit_price bigint NOT NULL CHECK (unit_price >= 0),
	quantity int NOT NULL CHECK (quantity BETWEEN 1 AND 10),
	UNIQUE (order_id, variant_id)
);
