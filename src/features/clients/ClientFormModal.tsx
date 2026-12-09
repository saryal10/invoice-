import React, { useState } from 'react';
import { X } from 'lucide-react';
import { z } from 'zod';
import { Client } from '../../types/operations';
import { useOperations } from '../../context/OperationsContext';

const clientSchema = z.object({
  name: z.string().trim().min(1, 'Contact name is required').max(160),
  companyName: z.string().trim().min(1, 'Company name is required').max(160),
  email: z.string().trim().email('Valid email is required').max(200),
  phone: z.string().trim().max(40),
  billingAddress: z.string().trim().max(400),
});

interface ClientFormModalProps {
  open: boolean;
  initialClient?: Client | null;
  onClose: () => void;
  onSaved?: (client: Client) => void;
}

export function ClientFormModal({
  open,
  initialClient,
  onClose,
  onSaved,
}: ClientFormModalProps) {
  const { saveClient } = useOperations();

  const [name, setName] = useState(initialClient?.name || '');
  const [companyName, setCompanyName] = useState(initialClient?.companyName || '');
  const [email, setEmail] = useState(initialClient?.email || '');
  const [phone, setPhone] = useState(initialClient?.phone || '');
  const [billingAddress, setBillingAddress] = useState(initialClient?.billingAddress || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = clientSchema.safeParse({
      name,
      companyName,
      email,
      phone,
      billingAddress,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Invalid client details');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveClient({
        id: initialClient?.id,
        name: parsed.data.name,
        companyName: parsed.data.companyName,
        email: parsed.data.email,
        phone: parsed.data.phone,
        billingAddress: parsed.data.billingAddress,
      });
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save client.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 id="client-modal-title" className="text-base font-semibold text-slate-900">
            {initialClient ? 'Edit Client' : 'New Client'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close client modal"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="cli-company" className="block text-xs font-medium text-slate-700 mb-1">
              Company Name
            </label>
            <input
              id="cli-company"
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Acme Systems Inc."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="cli-name" className="block text-xs font-medium text-slate-700 mb-1">
              Primary Contact Name
            </label>
            <input
              id="cli-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jordan Patel"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="cli-email" className="block text-xs font-medium text-slate-700 mb-1">
              Billing Email
            </label>
            <input
              id="cli-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ap@acmesystems.com"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="cli-phone" className="block text-xs font-medium text-slate-700 mb-1">
              Phone
            </label>
            <input
              id="cli-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (415) 555-0142"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="cli-address" className="block text-xs font-medium text-slate-700 mb-1">
              Billing Address
            </label>
            <textarea
              id="cli-address"
              rows={2}
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              placeholder="500 Howard St, San Francisco, CA 94105"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
