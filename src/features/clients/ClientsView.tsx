import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Client } from '../../types/operations';
import { useOperations } from '../../context/OperationsContext';
import { ClientFormModal } from './ClientFormModal';

export function ClientsView() {
  const { clients, quotes, invoices } = useOperations();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.companyName.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [clients, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Clients</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Organizations and billing contacts linked to quotes, invoices, and receipts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingClient(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New Client
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="relative max-w-sm">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search clients"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, contact, or email..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <p className="text-sm font-medium text-slate-900">No clients match your filter</p>
          <p className="text-xs text-slate-500 mt-1">
            Add an IT consulting client to begin issuing quotes and invoices.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4">Primary Contact</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4 text-right">Quotes / Invoices</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((c) => {
                  const qCount = quotes.filter((q) => q.clientId === c.id).length;
                  const iCount = invoices.filter((i) => i.clientId === c.id).length;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">{c.companyName}</td>
                      <td className="py-3 px-4 text-slate-700">{c.name}</td>
                      <td className="py-3 px-4 text-slate-600 font-mono text-xs">{c.email}</td>
                      <td className="py-3 px-4 text-slate-600 font-mono text-xs tabular-nums">
                        {c.phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600">
                        {qCount} QT / {iCount} INV
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingClient(c);
                            setModalOpen(true);
                          }}
                          className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <ClientFormModal
          open={modalOpen}
          initialClient={editingClient}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
