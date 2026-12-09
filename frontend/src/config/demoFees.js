// Single config file for simulated Stage 5 payment breakdown.
// Clearly labeled "Demo fees" — does NOT use real stamp duty or registration rates.

export const DEMO_FEE_CONFIG = {
  label: 'Demo fees (Simulated — not official stamp duty or registration rates)',
  currency: 'INR',
  items: [
    { id: 'processing', label: 'Demo Application Processing Fee', amount: 150 },
    { id: 'verification', label: 'Demo Document & Boundary Check Fee', amount: 100 },
    { id: 'ledger', label: 'Demo Digital Record & Ledger Fee', amount: 50 },
  ],
};

export function getDemoFeeTotal() {
  return DEMO_FEE_CONFIG.items.reduce((sum, item) => sum + item.amount, 0);
}
