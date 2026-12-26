/** Two records of one shop, as two people came to write them. `brings` is what hangs on each: it moves when the other one stays. */
export const CUSTOMERS = [
  {
    path: '/customers/northwind-trading',
    name: 'Northwind Trading',
    phone: '+82 2 555 0142',
    owner: 'Yi-ching Lin',
    office: 'Seoul',
    emails: ['seoyeon@northwind.example'],
    tags: ['Asia', 'Beta'],
    brings: { conversation: 2, task: 3, invoice: 34, note: 9 },
  },
  {
    path: '/customers/northwind-trading-co',
    name: 'Northwind Trading Co.',
    phone: '+64 4 555 0118',
    owner: 'Po-han Chen',
    office: 'Wellington',
    emails: ['ap@northwind.example'],
    tags: ['Migration'],
    brings: { quotation: 1, invoice: 1, note: 2 },
  },
]
