-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "autoStartAt" TIMESTAMP(3),
ADD COLUMN     "waitingTime" INTEGER NOT NULL DEFAULT 300;
