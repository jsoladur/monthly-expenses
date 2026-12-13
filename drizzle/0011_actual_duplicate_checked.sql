-- ============================================================================
-- 0011 — UC-38 possible duplicate tickets (PRD C37), approved by the PO on
-- 2026-12-13. The "Not a duplicate" mark on a ticket; false for every
-- existing ticket, so current repeats show up once in the Review tab.
-- ============================================================================
ALTER TABLE "month_actual_expense" ADD COLUMN "duplicate_checked" boolean DEFAULT false NOT NULL;