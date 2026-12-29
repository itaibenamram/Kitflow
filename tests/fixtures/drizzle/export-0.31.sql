CREATE TYPE "public"."reason" AS ENUM('fit', 'damaged');
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	CONSTRAINT "customers_email_unique" UNIQUE("email")
);

CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"customer_id" uuid NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"why" "reason",
	"at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "positive" CHECK ("orders"."total" >= 0)
);

ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;
CREATE INDEX "by_customer" ON "orders" USING btree ("customer_id");
