ALTER TABLE "executive_research_claim" DROP CONSTRAINT "executive_research_claim_claimed_by_api_key_id_mcp_api_key_id_fk";--> statement-breakpoint
ALTER TABLE "massive_universe_sync" DROP CONSTRAINT "massive_universe_sync_requested_by_api_key_id_mcp_api_key_id_fk";--> statement-breakpoint
ALTER TABLE "research_snapshot" DROP CONSTRAINT "research_snapshot_api_key_fk";--> statement-breakpoint
ALTER TABLE "reviewed_issuer_alias" DROP CONSTRAINT "reviewed_issuer_alias_reviewed_by_api_key_id_mcp_api_key_id_fk";--> statement-breakpoint
ALTER TABLE "executive_research_claim" DROP COLUMN "claimed_by_api_key_id";--> statement-breakpoint
ALTER TABLE "massive_universe_sync" DROP COLUMN "requested_by_api_key_id";--> statement-breakpoint
ALTER TABLE "research_snapshot" DROP COLUMN "submitted_by_api_key_id";--> statement-breakpoint
ALTER TABLE "reviewed_issuer_alias" DROP COLUMN "reviewed_by_api_key_id";--> statement-breakpoint
DROP TABLE "app_session";--> statement-breakpoint
DROP TABLE "mcp_api_key";--> statement-breakpoint
DROP TABLE "oidc_transaction";
