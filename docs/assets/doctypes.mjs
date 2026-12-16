// Wording shared by the invoice, estimate and receipt makers (build and browser).
export const DOCS = {
  invoice: { title: 'Invoice', to: 'Bill to', date: 'Invoice date', end: 'Due date', endDays: 30, total: 'Total due', notes: 'Payment details and notes', hint: 'Bank details, payment link, terms', number: '2026-001', next: 'receipt', nextLabel: 'Make the receipt', nextUrl: '/payment-receipt-generator/' },
  estimate: { title: 'Estimate', to: 'Prepared for', date: 'Estimate date', end: 'Valid until', endDays: 30, total: 'Estimated total', notes: 'Scope and terms', hint: 'What is included, revision rounds, deposit', number: 'EST-001', next: 'invoice', nextLabel: 'Turn into an invoice', nextUrl: '/invoice-generator/' },
  receipt: { title: 'Receipt', to: 'Received from', date: 'Payment date', total: 'Amount paid', notes: 'Notes', hint: 'Anything the client needs for their records', number: 'R-001' },
};
