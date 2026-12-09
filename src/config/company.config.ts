/**
 * Centralized company branding, tax defaults, numbering prefixes,
 * and service categories. Edit this file to rebrand the starter template
 * for any consulting or B2B services business in minutes.
 */

export interface ServiceCategoryOption {
  id: string;
  label: string;
  defaultUnitRateCents: number;
}

export interface CompanyConfig {
  companyName: string;
  legalName: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  taxId: string;
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  branding: {
    primaryHex: string;
    accentHex: string;
    monogram: string;
  };
  defaults: {
    currency: 'USD';
    currencySymbol: '$';
    taxRateBps: number; // Basis points: 825 = 8.25%
    quoteValidityDays: number;
    invoicePaymentTermDays: number;
    quotePrefix: string;
    invoicePrefix: string;
    receiptPrefix: string;
    quoteNotes: string;
    invoiceNotes: string;
    receiptNotes: string;
  };
  serviceCategories: ServiceCategoryOption[];
  bootstrappedAdminEmail: string;
}

export const companyConfig: CompanyConfig = {
  companyName: 'Northbridge Systems',
  legalName: 'Northbridge Systems Consulting LLC',
  tagline: 'Cloud Infrastructure & Custom Software Engineering',
  email: 'billing@northbridgesystems.io',
  phone: '+1 (415) 890-4420',
  website: 'https://northbridgesystems.io',
  taxId: 'EIN 84-3910482',
  address: {
    line1: '548 Market Street, Suite 41200',
    city: 'San Francisco',
    state: 'CA',
    postalCode: '94104',
    country: 'United States',
  },
  branding: {
    primaryHex: '#0F172A',
    accentHex: '#2563EB',
    monogram: 'NS',
  },
  defaults: {
    currency: 'USD',
    currencySymbol: '$',
    taxRateBps: 850, // 8.50%
    quoteValidityDays: 30,
    invoicePaymentTermDays: 14,
    quotePrefix: 'QT',
    invoicePrefix: 'INV',
    receiptPrefix: 'RCPT',
    quoteNotes:
      'Pricing valid through the expiration date listed above. Infrastructure provisioning begins upon signed acceptance and initial milestone clearance.',
    invoiceNotes:
      'Please remit payment by the due date referencing the invoice number. ACH / Wire instructions available upon request.',
    receiptNotes:
      'Payment received in full and applied to the referenced consulting engagement. Retain this receipt for tax and accounting records.',
  },
  serviceCategories: [
    {
      id: 'infrastructure-setup',
      label: 'Infrastructure Setup',
      defaultUnitRateCents: 19500,
    },
    {
      id: 'software-solution',
      label: 'Software Solution',
      defaultUnitRateCents: 22500,
    },
    {
      id: 'cloud-migration',
      label: 'Cloud Migration',
      defaultUnitRateCents: 21000,
    },
    {
      id: 'security-audit',
      label: 'Security & Compliance Audit',
      defaultUnitRateCents: 25000,
    },
    {
      id: 'managed-retainer',
      label: 'Managed Retainer',
      defaultUnitRateCents: 350000,
    },
  ],
  bootstrappedAdminEmail: 'saradaryal65@gmail.com',
};
