CREATE TYPE "reason" AS ENUM('fit', 'damaged');
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"email" text NOT NULL UNIQUE
);

CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY,
	"customer_id" uuid NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"why" "reason",
	"at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "positive" CHECK ("total" >= 0)
);

CREATE INDEX "by_customer" ON "orders" ("customer_id");
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_customers_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id");
