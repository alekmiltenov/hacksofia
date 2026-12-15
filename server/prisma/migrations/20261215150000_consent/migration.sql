-- AlterTable
ALTER TABLE "user" ADD COLUMN     "allergiesConsentAt" TIMESTAMP(3),
ADD COLUMN     "termsAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "termsVersion" TEXT;
