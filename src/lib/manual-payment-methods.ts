// How money collected outside the website was paid. One list for the staff enrollment form,
// the Record payment dialog and the server routes, so a method offered is a method accepted.
// No server imports here: client components load it too.

export const MANUAL_PAYMENT_METHODS = ['bank_transfer', 'cash', 'cheque', 'mpesa'] as const;
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number];

export const MANUAL_PAYMENT_METHOD_OPTIONS: { value: ManualPaymentMethod; label: string }[] = [
  { value: 'mpesa', label: 'M-Pesa (paid to the till or paybill directly)' },
  { value: 'bank_transfer', label: 'Bank deposit or transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
];
