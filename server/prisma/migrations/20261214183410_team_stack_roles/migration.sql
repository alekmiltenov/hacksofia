-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "openRoles" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "stack" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "targetSize" INTEGER;
