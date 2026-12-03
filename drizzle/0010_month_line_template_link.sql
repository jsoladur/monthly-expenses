-- ============================================================================
-- 0010 — UC-34 align fixed expenses with months already created (PRD C34).
-- Adds the nullable link month_fixed_line.template_id → template.id
-- (ON DELETE SET NULL, so the UC-20 hard delete keeps past copies). No
-- backfill: older lines are found by the folded-name fallback (UC-34 §3.2).
-- ============================================================================
ALTER TABLE "month_fixed_line" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "month_fixed_line" ADD CONSTRAINT "month_fixed_line_template_id_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."template"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "month_fixed_line_template_idx" ON "month_fixed_line" USING btree ("template_id");