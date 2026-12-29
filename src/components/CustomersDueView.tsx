import React, { useMemo, useState } from 'react';
import {
  Banknote,
  ChevronDown,
  ChevronUp,
  Edit2,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { Customer, PaymentType, Sale } from '../types/store';
import { useStore } from '../context/StoreContext';
import { formatBDT, formatDateTime } from '../utils/format';

interface CustomersDueViewProps {
  onOpenInvoice: (sale: Sale) => void;
}

export function CustomersDueView({ onOpenInvoice }: CustomersDueViewProps) {
  const { state, addCustomer, updateCustomer, recordDuePayment, notify } = useStore();
  const { customers, sales, duePayments, customerOrders = [] } = state;

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'due'>('all');
  const [expandedCustomerId, setExpandedCustomerId] = useState<string | null>(null);

  const [paymentModalCustomer, setPaymentModalCustomer] = useState<Customer | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<Exclude<PaymentType, 'Due'>>('Cash');
  const [paymentNote, setPaymentNote] = useState('');

  const [addCustomerOpen, setAddCustomerOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');

  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editCustName, setEditCustName] = useState('');
  const [editCustPhone, setEditCustPhone] = useState('');
  const [editCustAddress, setEditCustAddress] = useState('');

  const summary = useMemo(() => {
    const totalDue = customers.reduce((sum, c) => sum + c.totalDue, 0);
    const dueCount = customers.filter((c) => c.totalDue > 0).length;
    const totalCollected = duePayments.reduce((sum, p) => sum + p.amount, 0);
    return { totalDue, dueCount, totalCollected };
  }, [customers, duePayments]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (filterMode === 'due' && c.totalDue <= 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          (c.address ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.totalDue - a.totalDue);
  }, [customers, search, filterMode]);

  const openPaymentModal = (customer: Customer) => {
    setPaymentModalCustomer(customer);
    setPaymentAmount(String(customer.totalDue));
    setPaymentMethod('Cash');
    setPaymentNote('');
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalCustomer) return;
    const amt = Number(paymentAmount);
    const res = recordDuePayment({
      customerId: paymentModalCustomer.id,
      amount: amt,
      paymentMethod,
      note: paymentNote,
    });
    if (res.ok === false) {
      notify(res.error, 'error');
      return;
    }
    setPaymentModalCustomer(null);
  };

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim() || !newCustPhone.trim()) {
      notify('Customer name and phone are required.', 'error');
      return;
    }
    addCustomer({
      name: newCustName,
      phone: newCustPhone,
      address: newCustAddress,
    });
    setAddCustomerOpen(false);
    setNewCustName('');
    setNewCustPhone('');
    setNewCustAddress('');
  };

  const openEditCustomer = (c: Customer) => {
    setEditingCustomer(c);
    setEditCustName(c.name);
    setEditCustPhone(c.phone);
    setEditCustAddress(c.address ?? '');
  };

  const handleSaveCustomerEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    if (!editCustName.trim() || !editCustPhone.trim()) {
      notify('Customer name and phone are required.', 'error');
      return;
    }
    updateCustomer(editingCustomer.id, {
      name: editCustName.trim(),
      phone: editCustPhone.trim(),
      address: editCustAddress.trim() || undefined,
    });
    setEditingCustomer(null);
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Receivable</p>
          <p
            className={`text-2xl font-bold font-mono-num mt-1.5 ${
              summary.totalDue > 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {formatBDT(summary.totalDue)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            Customers with Due
          </p>
          <p className="text-2xl font-bold font-mono-num text-slate-900 mt-1.5">
            {summary.dueCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">
            Due Collected
          </p>
          <p className="text-2xl font-bold font-mono-num text-blue-700 mt-1.5">
            {formatBDT(summary.totalCollected)}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name or phone..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('due')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                filterMode === 'due'
                  ? 'bg-white text-red-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Due Only ({summary.dueCount})
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAddCustomerOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Customer</span>
        </button>
      </div>

      {/* Customer List */}
      {filteredCustomers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-700">No customers found</p>
          <p className="text-xs text-slate-500">
            Customers are automatically saved when orders are delivered and added to Sales.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
          {filteredCustomers.map((customer) => {
            const isExpanded = expandedCustomerId === customer.id;
            const custPhoneNorm = customer.phone.replace(/\D/g, '');
            const customerSales = sales.filter(
              (s) =>
                s.customerId === customer.id ||
                (custPhoneNorm.length >= 6 &&
                  s.customerPhone.replace(/\D/g, '') === custPhoneNorm)
            );
            const linkedOrderHistory = customerOrders.filter(
              (o) =>
                custPhoneNorm.length >= 6 &&
                o.customerPhone.replace(/\D/g, '') === custPhoneNorm &&
                !o.saleId
            );
            const customerPayments = duePayments.filter(
              (p) => p.customerId === customer.id
            );

            return (
              <div key={customer.id} className="transition-colors">
                <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50">
                  <div
                    className="min-w-0 cursor-pointer"
                    onClick={() =>
                      setExpandedCustomerId(isExpanded ? null : customer.id)
                    }
                  >
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{customer.name}</h4>
                      <span className="text-xs text-slate-400 font-mono-num">
                        · {customer.phone}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Total Purchases: {formatBDT(customer.totalPurchases)} ·{' '}
                      {customerSales.length + linkedOrderHistory.length} orders
                      {customer.address ? ` · ${customer.address}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="sm:text-right">
                      <p className="text-xs text-slate-500">Due Balance</p>
                      <p
                        className={`text-sm font-bold font-mono-num ${
                          customer.totalDue > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {customer.totalDue > 0 ? formatBDT(customer.totalDue) : 'Settled (৳0)'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditCustomer(customer)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                        aria-label={`Edit ${customer.name}`}
                        title="Edit Customer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {customer.totalDue > 0 && (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(customer)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>Receive Due Payment</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCustomerId(isExpanded ? null : customer.id)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                        aria-label="Toggle customer page"
                      >
                        <span>{isExpanded ? 'Hide' : 'Orders'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Customer Page / Expanded Ledger */}
                {isExpanded && (
                  <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 space-y-4 text-xs">
                    {/* Customer Page Header & Receive Due Payment Action */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-3.5">
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-slate-900">
                          {customer.name}{' '}
                          <span className="font-mono-num text-xs font-normal text-slate-500">
                            ({customer.phone})
                          </span>
                        </p>
                        <p className="text-slate-500">
                          Total Purchases:{' '}
                          <span className="font-mono-num font-bold text-slate-800">
                            {formatBDT(customer.totalPurchases)}
                          </span>{' '}
                          · Due Balance:{' '}
                          <span
                            className={`font-mono-num font-bold ${
                              customer.totalDue > 0 ? 'text-red-600' : 'text-emerald-700'
                            }`}
                          >
                            {formatBDT(customer.totalDue)}
                          </span>
                        </p>
                      </div>
                      {customer.totalDue > 0 && (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(customer)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer shrink-0"
                        >
                          <Banknote className="w-4 h-4" />
                          <span>Receive Due Payment</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <h5 className="font-semibold text-slate-700 mb-2">
                          Order &amp; Invoice History (
                          {customerSales.length + linkedOrderHistory.length})
                        </h5>
                        {customerSales.length === 0 && linkedOrderHistory.length === 0 ? (
                          <p className="text-slate-400">No orders or invoices yet.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {linkedOrderHistory.map((ord) => (
                              <div
                                key={ord.id}
                                className="flex items-center justify-between bg-white border border-amber-200 rounded-lg px-3 py-2"
                              >
                                <div>
                                  <span className="font-mono-num font-semibold text-slate-800">
                                    #{ord.orderNumber}
                                  </span>
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    {ord.status}
                                  </span>
                                  <span className="block text-slate-400 mt-0.5">
                                    {formatDateTime(ord.date)} ·{' '}
                                    {ord.items.reduce((s, i) => s + i.quantity, 0)} items
                                  </span>
                                </div>
                                <span className="font-mono-num font-semibold text-slate-900">
                                  {formatBDT(ord.total)}
                                </span>
                              </div>
                            ))}
                            {customerSales.map((s) => (
                              <div
                                key={s.id}
                                className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3 py-2"
                              >
                                <div>
                                  <span className="font-mono-num font-semibold text-slate-800">
                                    {s.invoiceNumber}
                                  </span>
                                  <span className="text-slate-400 ml-2">
                                    {formatDateTime(s.date)}
                                  </span>
                                  <span className="block text-[11px] text-slate-500 mt-0.5">
                                    {s.paymentType} ·{' '}
                                    {s.dueAmount > 0
                                      ? `Due ${formatBDT(s.dueAmount)}`
                                      : 'Paid'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-3">
                                  <span className="font-mono-num font-semibold text-slate-900">
                                    {formatBDT(s.total)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onOpenInvoice(s)}
                                    className="text-blue-600 font-semibold hover:underline cursor-pointer"
                                  >
                                    View Invoice
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <h5 className="font-semibold text-slate-700 mb-2">
                          Due Payment History ({customerPayments.length})
                        </h5>
                        {customerPayments.length === 0 ? (
                          <p className="text-slate-400">No due payments recorded yet.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {customerPayments.map((p) => (
                              <div
                                key={p.id}
                                className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3 py-2"
                              >
                                <div>
                                  <span className="font-semibold text-emerald-700">
                                    Paid via {p.paymentMethod}
                                  </span>
                                  <span className="text-slate-400 ml-2">
                                    {formatDateTime(p.date)}
                                  </span>
                                  {p.note && (
                                    <p className="text-slate-500 mt-0.5">{p.note}</p>
                                  )}
                                </div>
                                <span className="font-mono-num font-bold text-emerald-700">
                                  {formatBDT(p.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Record Due Payment Modal */}
      {paymentModalCustomer && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setPaymentModalCustomer(null)}
        >
          <div
            className="bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Record Due Payment
              </h3>
              <button
                type="button"
                onClick={() => setPaymentModalCustomer(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="p-5 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm">
                <p className="font-semibold text-slate-900">
                  {paymentModalCustomer.name}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Current Due:{' '}
                  <span className="font-mono-num font-bold text-red-600">
                    {formatBDT(paymentModalCustomer.totalDue)}
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Received Amount (৳) *
                </label>
                <input
                  type="number"
                  min="1"
                  max={paymentModalCustomer.totalDue}
                  required
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Method *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Cash', 'bKash', 'Nagad'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                        paymentMethod === method
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="e.g., Paid via bKash TrxID..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalCustomer(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {addCustomerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setAddCustomerOpen(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Add Customer
              </h3>
              <button
                type="button"
                onClick={() => setAddCustomerOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddCustomer} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  placeholder="017XX-XXXXXX"
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Address (Optional)
                </label>
                <input
                  type="text"
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  placeholder="Area / District"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAddCustomerOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setEditingCustomer(null)}
        >
          <div
            className="bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Edit Customer
              </h3>
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCustomerEdit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={editCustName}
                  onChange={(e) => setEditCustName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={editCustPhone}
                  onChange={(e) => setEditCustPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Address (Optional)
                </label>
                <input
                  type="text"
                  value={editCustAddress}
                  onChange={(e) => setEditCustAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCustomer(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
