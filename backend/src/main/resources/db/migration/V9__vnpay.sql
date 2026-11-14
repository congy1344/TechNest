ALTER TABLE orders
	ADD payment_expires_at timestamptz,
	ADD payment_transaction_no varchar(20);

CREATE INDEX orders_pending_payment_expires_at_idx
	ON orders (payment_expires_at) WHERE status = 'PENDING_PAYMENT';
