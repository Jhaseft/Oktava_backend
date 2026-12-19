INSERT INTO "delivery_zones" ("max_km", "cost", "sort_order", "updated_at")
SELECT
  km,
  ROUND(10 + GREATEST(0, km - 2) * 2),
  (ROW_NUMBER() OVER (ORDER BY km))::int - 1,
  CURRENT_TIMESTAMP
FROM generate_series(2.0, 21.0, 0.5) AS km
WHERE NOT EXISTS (SELECT 1 FROM "delivery_zones");
