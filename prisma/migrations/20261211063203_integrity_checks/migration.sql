-- Database-level safety nets: purse can never be negative or overspent, counts never negative.
ALTER TABLE "Team" ADD CONSTRAINT "team_spent_non_negative" CHECK ("spent" >= 0);
ALTER TABLE "Team" ADD CONSTRAINT "team_spent_within_purse" CHECK ("spent" <= "initialPurse");
ALTER TABLE "Team" ADD CONSTRAINT "team_counts_non_negative" CHECK ("playerCount" >= 0 AND "indianCount" >= 0 AND "overseasCount" >= 0);
ALTER TABLE "PurseTransaction" ADD CONSTRAINT "purse_tx_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "Bid" ADD CONSTRAINT "bid_amount_positive" CHECK ("amount" > 0);
