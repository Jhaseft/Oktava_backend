-- Reutilización de grupos de opciones (biblioteca M:N) + combos.
-- 100% ADITIVO: afloja un NOT NULL, agrega 2 columnas y 2 tablas. No borra datos.

-- option_groups: permitir grupos de biblioteca (sin producto) + estado + marca de biblioteca
ALTER TABLE "option_groups" ALTER COLUMN "product_id" DROP NOT NULL;
ALTER TABLE "option_groups" ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "option_groups" ADD COLUMN IF NOT EXISTS "is_library" BOOLEAN NOT NULL DEFAULT false;

-- Puente M:N producto <-> grupo de biblioteca
CREATE TABLE IF NOT EXISTS "product_option_groups" (
  "id" TEXT PRIMARY KEY,
  "product_id" TEXT NOT NULL,
  "option_group_id" TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "pog_product_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
  CONSTRAINT "pog_group_fkey" FOREIGN KEY ("option_group_id") REFERENCES "option_groups"("id") ON DELETE CASCADE,
  CONSTRAINT "pog_unique" UNIQUE ("product_id", "option_group_id")
);

-- Combos: producto (parent) compuesto por otros productos (child)
CREATE TABLE IF NOT EXISTS "product_components" (
  "id" TEXT PRIMARY KEY,
  "parent_product_id" TEXT NOT NULL,
  "child_product_id" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "pc_parent_fkey" FOREIGN KEY ("parent_product_id") REFERENCES "products"("id") ON DELETE CASCADE,
  CONSTRAINT "pc_child_fkey" FOREIGN KEY ("child_product_id") REFERENCES "products"("id") ON DELETE RESTRICT,
  CONSTRAINT "pc_unique" UNIQUE ("parent_product_id", "child_product_id")
);
