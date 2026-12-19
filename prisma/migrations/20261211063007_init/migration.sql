-- CreateEnum
CREATE TYPE "AuctionStatus" AS ENUM ('SETUP', 'LIVE', 'PAUSED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "LotStatus" AS ENUM ('UPCOMING', 'IN_AUCTION', 'SOLD', 'UNSOLD');

-- CreateEnum
CREATE TYPE "PlayerRole" AS ENUM ('BATSMAN', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER');

-- CreateEnum
CREATE TYPE "PurseTxType" AS ENUM ('PURCHASE', 'REFUND');

-- CreateTable
CREATE TABLE "AuctionSession" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "season" TEXT NOT NULL,
    "status" "AuctionStatus" NOT NULL DEFAULT 'SETUP',
    "isActiveDisplay" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 0,
    "eventSeq" INTEGER NOT NULL DEFAULT 0,
    "currentLotId" TEXT,
    "biddingOpen" BOOLEAN NOT NULL DEFAULT false,
    "biddingEndsAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuctionSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuctionSettings" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "initialPurse" INTEGER NOT NULL DEFAULT 0,
    "minSquad" INTEGER NOT NULL DEFAULT 18,
    "maxSquad" INTEGER NOT NULL DEFAULT 25,
    "overseasLimit" INTEGER NOT NULL DEFAULT 8,
    "incrementRules" JSONB NOT NULL,
    "basePriceCategories" JSONB NOT NULL,
    "timerSeconds" INTEGER NOT NULL DEFAULT 0,
    "retentionEnabled" BOOLEAN NOT NULL DEFAULT false,
    "rtmEnabled" BOOLEAN NOT NULL DEFAULT false,
    "roundNumber" INTEGER NOT NULL DEFAULT 1,
    "roundNotes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuctionSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Team" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,
    "logoUrl" TEXT,
    "color" TEXT NOT NULL DEFAULT '#d4af37',
    "initialPurse" INTEGER NOT NULL,
    "spent" INTEGER NOT NULL DEFAULT 0,
    "squadCapacity" INTEGER NOT NULL,
    "overseasLimit" INTEGER NOT NULL,
    "playerCount" INTEGER NOT NULL DEFAULT 0,
    "indianCount" INTEGER NOT NULL DEFAULT 0,
    "overseasCount" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "photoUrl" TEXT,
    "nationality" TEXT NOT NULL,
    "age" INTEGER,
    "role" "PlayerRole" NOT NULL,
    "battingStyle" TEXT,
    "bowlingStyle" TEXT,
    "basePrice" INTEGER NOT NULL,
    "category" TEXT,
    "isOverseas" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuctionPlayer" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "lotNumber" INTEGER NOT NULL,
    "status" "LotStatus" NOT NULL DEFAULT 'UPCOMING',
    "currentBid" INTEGER,
    "currentTeamId" TEXT,
    "bidCount" INTEGER NOT NULL DEFAULT 0,
    "soldTeamId" TEXT,
    "finalPrice" INTEGER,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuctionPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bid" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "lotId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bid_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamSquad" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamSquad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurseTransaction" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "lotId" TEXT,
    "type" "PurseTxType" NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurseTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuctionEvent" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "requestId" TEXT,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuctionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "detail" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AuctionSession_currentLotId_key" ON "AuctionSession"("currentLotId");

-- CreateIndex
CREATE INDEX "AuctionSession_isActiveDisplay_idx" ON "AuctionSession"("isActiveDisplay");

-- CreateIndex
CREATE UNIQUE INDEX "AuctionSettings_auctionId_key" ON "AuctionSettings"("auctionId");

-- CreateIndex
CREATE INDEX "Team_auctionId_idx" ON "Team"("auctionId");

-- CreateIndex
CREATE UNIQUE INDEX "Team_auctionId_shortName_key" ON "Team"("auctionId", "shortName");

-- CreateIndex
CREATE INDEX "Player_auctionId_idx" ON "Player"("auctionId");

-- CreateIndex
CREATE UNIQUE INDEX "Player_auctionId_name_nationality_key" ON "Player"("auctionId", "name", "nationality");

-- CreateIndex
CREATE UNIQUE INDEX "AuctionPlayer_playerId_key" ON "AuctionPlayer"("playerId");

-- CreateIndex
CREATE INDEX "AuctionPlayer_auctionId_status_idx" ON "AuctionPlayer"("auctionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AuctionPlayer_auctionId_lotNumber_key" ON "AuctionPlayer"("auctionId", "lotNumber");

-- CreateIndex
CREATE INDEX "Bid_auctionId_idx" ON "Bid"("auctionId");

-- CreateIndex
CREATE UNIQUE INDEX "Bid_lotId_seq_key" ON "Bid"("lotId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "TeamSquad_playerId_key" ON "TeamSquad"("playerId");

-- CreateIndex
CREATE INDEX "TeamSquad_auctionId_teamId_idx" ON "TeamSquad"("auctionId", "teamId");

-- CreateIndex
CREATE INDEX "PurseTransaction_auctionId_teamId_idx" ON "PurseTransaction"("auctionId", "teamId");

-- CreateIndex
CREATE INDEX "AuctionEvent_auctionId_type_idx" ON "AuctionEvent"("auctionId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "AuctionEvent_auctionId_seq_key" ON "AuctionEvent"("auctionId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "AuctionEvent_auctionId_requestId_key" ON "AuctionEvent"("auctionId", "requestId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "AuctionSettings" ADD CONSTRAINT "AuctionSettings_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "AuctionSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "AuctionSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "AuctionSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuctionPlayer" ADD CONSTRAINT "AuctionPlayer_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "AuctionSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuctionPlayer" ADD CONSTRAINT "AuctionPlayer_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuctionPlayer" ADD CONSTRAINT "AuctionPlayer_currentTeamId_fkey" FOREIGN KEY ("currentTeamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "AuctionSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "AuctionPlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamSquad" ADD CONSTRAINT "TeamSquad_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "AuctionSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamSquad" ADD CONSTRAINT "TeamSquad_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamSquad" ADD CONSTRAINT "TeamSquad_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurseTransaction" ADD CONSTRAINT "PurseTransaction_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "AuctionSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurseTransaction" ADD CONSTRAINT "PurseTransaction_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuctionEvent" ADD CONSTRAINT "AuctionEvent_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "AuctionSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
