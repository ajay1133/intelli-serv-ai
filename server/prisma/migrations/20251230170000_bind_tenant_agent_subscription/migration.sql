-- Add optional binding from TenantAgent -> VendorTenantSubscription
ALTER TABLE "TenantAgent" ADD COLUMN "vendorSubscriptionId" TEXT;

-- Index for lookups
CREATE INDEX "TenantAgent_vendorSubscriptionId_idx" ON "TenantAgent"("vendorSubscriptionId");

-- Foreign key (optional; set NULL if subscription is deleted)
ALTER TABLE "TenantAgent"
ADD CONSTRAINT "TenantAgent_vendorSubscriptionId_fkey"
FOREIGN KEY ("vendorSubscriptionId") REFERENCES "VendorTenantSubscription"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;
