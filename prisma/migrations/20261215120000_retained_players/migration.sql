-- AlterEnum
ALTER TYPE "PurseTxType" ADD VALUE 'RETENTION';

-- AlterTable
ALTER TABLE "AuctionPlayer" ADD COLUMN "retained" BOOLEAN NOT NULL DEFAULT false;
