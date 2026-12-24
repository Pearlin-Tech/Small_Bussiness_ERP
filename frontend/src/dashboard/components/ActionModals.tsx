import React, { useEffect, useState } from 'react';
import { DashIcon } from './IconsDash';
import { QrCodeSvg } from './ProductVisual';
import { ROLE_MODULES } from '../data/demoData';
import { todayISO } from '../utils/format';
import { workspaceApi } from '../../lib/workspaceApi';
import { clearDraft, readDraft, saveDraft, useOnlineStatus } from '../../lib/pwa';
import type {
  BusinessDataset,
  Customer,
  Expense,
  Invoice,
  ModuleId,
  Payment,
  Product,
  Purchase,
  QuickActionKind,
  RoleKey,
  TeamMember,
} from '../types';

interface Props {
  kind: QuickActionKind;
  dataset: BusinessDataset;
  editingCustomer?: Customer | null;
  onClose: () => void;
  onAddInvoice: (inv: Invoice) => void;
  onAddCustomer: (c: Customer) => void;
  onUpdateCustomer?: (id: string, patch: Partial<Customer>) => void;
  onAddProduct: (p: Product) => void;
  onAddPurchase: (po: Purchase) => void;
  onAddPayment: (pay: Payment) => void;
  onAddExpense: (exp: Expense) => void;
  onAddTeamMember: (m: TeamMember) => void;
}

const GSTIN_RE = /^[0-9A-Z]{15}$/;
const PHONE_RE = /^[+\d][\d\s\-()]{6,22}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ActionModals({
  kind,
  dataset,
  editingCustomer = null,
  onClose,
  onAddInvoice,
  onAddCustomer,
  onUpdateCustomer,
  onAddProduct,
  onAddPurchase,
  onAddPayment,
  onAddExpense,
  onAddTeamMember,
}: Props) {
  const isOnline = useOnlineStatus();
  const [err, setErr] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Invoice
  const [custId, setCustId] = useState(dataset.customers[0]?.id || '');
  const [prodId, setProdId] = useState(dataset.products[0]?.id || '');
  const [qty, setQty] = useState('5');
  const [invDiscount, setInvDiscount] = useState('0');
  const [invDueDate, setInvDueDate] = useState('2027-01-06');
  const [invNotes, setInvNotes] = useState('');
  const [invStatus, setInvStatus] = useState<'Draft' | 'Unpaid' | 'Paid'>('Unpaid');

  // Customer
  const [cName, setCName] = useState('');
  const [cContact, setCContact] = useState('');
  const [cCity, setCCity] = useState(dataset.business.city);
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cGstin, setCGstin] = useState('');
  const [cCreditLimit, setCCreditLimit] = useState('200000');
  const [cOpeningBal, setCOpeningBal] = useState('0');
  const [cNotes, setCNotes] = useState('');

  useEffect(() => {
    setErr('');
    setFieldErrors({});
    if (kind === 'invoice') {
      setCustId((prev) =>
        dataset.customers.some((c) => c.id === prev) ? prev : dataset.customers[0]?.id || ''
      );
      setProdId((prev) =>
        dataset.products.some((p) => p.id === prev) ? prev : dataset.products[0]?.id || ''
      );
    }
    if (kind === 'purchase') {
      setSupId((prev) =>
        dataset.suppliers.some((s) => s.id === prev) ? prev : dataset.suppliers[0]?.id || ''
      );
    }
    if (kind === 'payment') {
      setPayParty((prev) => prev || dataset.customers[0]?.name || '');
    }
    if (kind === 'customer') {
      if (editingCustomer) {
        setCName(editingCustomer.name || '');
        setCContact(editingCustomer.contact || '');
        setCCity(editingCustomer.city || dataset.business.city);
        setCPhone(editingCustomer.phone || '');
        setCEmail(editingCustomer.email || '');
        setCAddress(editingCustomer.address || '');
        setCGstin(editingCustomer.gstin || '');
        setCCreditLimit(String(editingCustomer.creditLimit ?? 200000));
        setCOpeningBal(String(editingCustomer.openingBalance ?? 0));
        setCNotes(editingCustomer.notes || '');
      } else {
        setCName('');
        setCContact('');
        setCCity(dataset.business.city);
        setCPhone('');
        setCEmail('');
        setCAddress('');
        setCGstin('');
        setCCreditLimit('200000');
        setCOpeningBal('0');
        setCNotes('');
      }
    }
  }, [kind, editingCustomer, dataset.business.city, dataset.customers, dataset.products, dataset.suppliers]);

  // Product
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCat, setPCat] = useState('General');
  const [pUnit, setPUnit] = useState('Pcs');
  const [pCost, setPCost] = useState('720');
  const [pPrice, setPPrice] = useState('1000');
  const [pTax, setPTax] = useState(String(dataset.business.defaultTaxRate || 18));
  const [pStock, setPStock] = useState('20');
  const [pThresh, setPThresh] = useState(String(dataset.business.defaultLowStockThreshold ?? 5));
  const [pActive, setPActive] = useState(true);
  const [pWarehouseId, setPWarehouseId] = useState('');
  const [warehouses, setWarehouses] = useState<{ id: string; name: string; isDefault: boolean }[]>([]);

  useEffect(() => {
    if (kind !== 'product') return;
    workspaceApi
      .warehousesOverview()
      .then((res: any) => {
        const list = res?.warehouses || [];
        setWarehouses(list);
        const def = list.find((w: any) => w.isDefault) || list[0];
        if (def) setPWarehouseId(def.id);
      })
      .catch(() => setWarehouses([]));
  }, [kind]);
  const [pImageUrl, setPImageUrl] = useState<string | undefined>(undefined);
  const [pQrCode, setPQrCode] = useState('');

  // Purchase
  const [supId, setSupId] = useState(dataset.suppliers[0]?.id || '');
  const [poQty, setPoQty] = useState('25');
  const [poTotal, setPoTotal] = useState('28000');
  const [poSummary, setPoSummary] = useState('Stock replenishment order');
  const [poProductId, setPoProductId] = useState(dataset.products[0]?.id || '');

  // Payment
  const [payParty, setPayParty] = useState(dataset.customers[0]?.name || '');
  const [payType, setPayType] = useState<'Incoming' | 'Outgoing'>('Incoming');
  const [payAmount, setPayAmount] = useState('15000');
  const [payMethod, setPayMethod] = useState<string>('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payLinkId, setPayLinkId] = useState('');
  // Open documents this payment can be allocated to: unpaid/partial invoices for receipts, open purchase orders for payments out.
  const payTargets = payType === 'Incoming'
    ? dataset.invoices
        .filter((i) => i.status === 'Unpaid' || i.status === 'Partial')
        .map((i) => ({ id: i.id, label: `${i.number} · ${i.customerName} · balance ₹${Math.round(i.total - i.paidAmount).toLocaleString('en-IN')}`, party: i.customerName, balance: i.total - i.paidAmount }))
    : dataset.purchases
        .filter((p) => p.status !== 'Draft' && p.status !== 'Cancelled' && p.total - p.paidAmount > 0)
        .map((p) => ({ id: p.id, label: `${p.number} · ${p.supplierName} · balance ₹${Math.round(p.total - p.paidAmount).toLocaleString('en-IN')}`, party: p.supplierName, balance: p.total - p.paidAmount }));
  const selectedPayTarget = payTargets.find((t) => t.id === payLinkId);

  // Expense
  const [expCat, setExpCat] = useState<string>('Logistics');
  const [expVendor, setExpVendor] = useState('');
  const [expMethod, setExpMethod] = useState('Bank Transfer');
  const [expRef, setExpRef] = useState('');
  const [expAmt, setExpAmt] = useState('2500');
  const [expNote, setExpNote] = useState('');
  const [expAttachment, setExpAttachment] = useState<string | undefined>(undefined);
  const [expStatus, setExpStatus] = useState<'Posted' | 'Draft'>('Posted');

  const paymentMethodOptions = Array.from(
    new Set([
      'Bank Transfer', 'UPI', 'Cash', 'Card', 'Cheque', 'Other',
      ...(dataset.masterItems || []).filter((m) => m.kind === 'PAYMENT_METHOD').map((m) => m.value),
    ])
  );

  const expenseCategories = Array.from(
    new Set([
      ...(dataset.masterItems || []).filter((m) => m.kind === 'EXPENSE_CATEGORY').map((m) => m.value),
      'Logistics', 'Utilities', 'Rent', 'Payroll', 'Maintenance', 'Marketing', 'Supplies',
    ])
  );

  // Preserve unsaved Invoice & Expense form drafts across offline/refresh interruptions
  useEffect(() => {
    if (kind === 'invoice') {
      const saved = readDraft(`invoice_${dataset.business.id}`);
      if (saved) {
        if (saved.custId) setCustId(saved.custId);
        if (saved.prodId) setProdId(saved.prodId);
        if (saved.qty) setQty(saved.qty);
        if (saved.invDiscount !== undefined) setInvDiscount(saved.invDiscount);
        if (saved.invNotes !== undefined) setInvNotes(saved.invNotes);
        if (saved.invDueDate) setInvDueDate(saved.invDueDate);
      }
    } else if (kind === 'expense') {
      const saved = readDraft(`expense_${dataset.business.id}`);
      if (saved) {
        if (saved.expCat) setExpCat(saved.expCat);
        if (saved.expVendor !== undefined) setExpVendor(saved.expVendor);
        if (saved.expAmt) setExpAmt(saved.expAmt);
        if (saved.expRef !== undefined) setExpRef(saved.expRef);
        if (saved.expNote !== undefined) setExpNote(saved.expNote);
      }
    }
  }, [kind, dataset.business.id]);

  useEffect(() => {
    if (kind !== 'invoice') return;
    saveDraft(`invoice_${dataset.business.id}`, { custId, prodId, qty, invDiscount, invNotes, invDueDate });
  }, [kind, dataset.business.id, custId, prodId, qty, invDiscount, invNotes, invDueDate]);

  useEffect(() => {
    if (kind !== 'expense') return;
    saveDraft(`expense_${dataset.business.id}`, { expCat, expVendor, expAmt, expRef, expNote });
  }, [kind, dataset.business.id, expCat, expVendor, expAmt, expRef, expNote]);

  // Team Member
  const [tName, setTName] = useState('');
  const [tEmail, setTEmail] = useState('');
  const [tRole, setTRole] = useState<RoleKey>('sales');
  const [tModules, setTModules] = useState<ModuleId[]>(ROLE_MODULES.sales);

  if (!kind) return null;

  const titles: Record<Exclude<QuickActionKind, null>, string> = {
    invoice: 'Create invoice',
    customer: editingCustomer ? 'Edit customer' : 'Add customer',
    product: 'Add product',
    purchase: 'Create purchase order',
    payment: 'Record payment',
    expense: 'Add expense',
    team: 'Invite team member',
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const date = todayISO();

    if (kind === 'invoice') {
      const customer =
        dataset.customers.find((c) => c.id === custId) ||
        dataset.customers.find((c) => !c.archived) ||
        dataset.customers[0];
      const product = dataset.products.find((p) => p.id === prodId) || dataset.products[0];
      const q = Number(qty);
      const disc = Math.max(0, Number(invDiscount) || 0);
      if (!customer || !product || !Number.isFinite(q) || q <= 0) {
        setErr('Select a customer, product, and valid quantity.');
        return;
      }
      const subtotal = Math.round(product.unitPrice * q);
      const cappedDisc = Math.min(subtotal, Math.round(disc));
      const taxable = Math.max(0, subtotal - cappedDisc);
      const tax = Math.round(taxable * (product.taxRate / 100));
      const total = taxable + tax;
      const num = `${dataset.business.invoicePrefix}-${String(Math.max(150 + dataset.invoices.length, dataset.business.invoiceNextNumber || 1)).padStart(4, '0')}`;
      onAddInvoice({
        id: `inv-${Date.now()}`,
        number: num,
        customerId: customer.id,
        customerName: customer.name,
        date,
        dueDate: invDueDate || '2027-01-06',
        items: [{ productId: product.id, productName: product.name, qty: q, unitPrice: product.unitPrice, discount: 0, taxRate: product.taxRate }],
        subtotal,
        discount: cappedDisc,
        tax,
        total,
        paidAmount: invStatus === 'Paid' ? total : 0,
        status: invStatus,
        notes: invNotes.trim() || undefined,
      });
      clearDraft(`invoice_${dataset.business.id}`);
      onClose();
      return;
    }

    if (kind === 'customer') {
      const fe: Record<string, string> = {};
      const cleanName = cName.trim();
      const cleanContact = cContact.trim();
      const cleanPhone = cPhone.trim();
      const cleanEmail = cEmail.trim();
      const cleanGstin = cGstin.trim().toUpperCase();
      const cleanAddress = cAddress.trim();
      const cleanNotes = cNotes.trim();
      const parsedLimit = cCreditLimit.trim() === '' ? 0 : Number(cCreditLimit);
      const parsedOpening = cOpeningBal.trim() === '' ? 0 : Number(cOpeningBal);

      if (cleanName.length < 2) fe.name = 'Enter at least 2 characters for the customer or business name.';
      if (!cleanContact) fe.contact = 'Contact person is required.';
      if (cleanPhone && !PHONE_RE.test(cleanPhone)) fe.phone = 'Enter a valid phone number (7–22 digits, +, spaces or hyphens).';
      if (cleanEmail && !EMAIL_RE.test(cleanEmail)) fe.email = 'Enter a valid email address.';
      if (cleanGstin && !GSTIN_RE.test(cleanGstin)) fe.gstin = 'GSTIN must be exactly 15 alphanumeric characters.';
      if (!Number.isFinite(parsedLimit) || parsedLimit < 0) fe.creditLimit = 'Credit limit must be 0 or greater.';
      if (!Number.isFinite(parsedOpening) || parsedOpening < 0) fe.openingBalance = 'Opening balance must be 0 or greater.';
      if (cleanAddress.length > 300) fe.address = 'Address must be 300 characters or fewer.';
      if (cleanNotes.length > 500) fe.notes = 'Notes must be 500 characters or fewer.';

      if (Object.keys(fe).length > 0) {
        setFieldErrors(fe);
        setErr('Please fix the highlighted fields below.');
        return;
      }

      const payload: Partial<Customer> = {
        name: cleanName,
        contact: cleanContact,
        phone: cleanPhone,
        email: cleanEmail,
        address: cleanAddress,
        city: cCity.trim() || dataset.business.city,
        gstin: cleanGstin,
        notes: cleanNotes,
        creditLimit: Math.round(parsedLimit),
        openingBalance: Math.round(parsedOpening),
      };

      if (editingCustomer && onUpdateCustomer) {
        onUpdateCustomer(editingCustomer.id, payload);
      } else {
        onAddCustomer({
          id: `cust-${Date.now()}`,
          name: payload.name!,
          contact: payload.contact!,
          phone: payload.phone || '',
          email: payload.email || '',
          address: payload.address || '',
          city: payload.city || dataset.business.city,
          gstin: payload.gstin || '',
          notes: payload.notes || '',
          creditLimit: payload.creditLimit ?? 200000,
          openingBalance: payload.openingBalance ?? 0,
          archived: false,
          createdAt: date,
        });
      }
      onClose();
      return;
    }

    if (kind === 'product') {
      const price = Number(pPrice);
      const cost = Number(pCost);
      const tax = Number(pTax);
      const stock = Number(pStock);
      const threshold = Number(pThresh);
      const fe: Record<string, string> = {};
      if (!pName.trim() || pName.trim().length < 2) fe.pName = 'Product name must be at least 2 characters.';
      if (!Number.isFinite(price) || price <= 0) fe.pPrice = 'Selling price must be greater than zero.';
      if (!Number.isFinite(cost) || cost < 0) fe.pCost = 'Purchase cost cannot be negative.';
      if (!Number.isFinite(tax) || tax < 0 || tax > 28) fe.pTax = 'Tax rate must be between 0% and 28%.';
      if (!Number.isFinite(stock) || stock < 0) fe.pStock = 'Opening stock cannot be negative.';
      if (!Number.isFinite(threshold) || threshold < 0) fe.pThresh = 'Reorder threshold cannot be negative.';
      if (Object.keys(fe).length > 0) {
        setFieldErrors(fe);
        setErr('Please fix the highlighted product fields.');
        return;
      }
      const finalSku = pSku.trim() || `SKU-${Math.floor(100 + Math.random() * 900)}`;
      onAddProduct({
        id: `prod-${Date.now()}`,
        sku: finalSku,
        name: pName.trim(),
        category: pCat.trim() || 'General',
        unitPrice: price,
        costPrice: cost,
        taxRate: Math.round(tax),
        stock: Math.max(0, Math.round(stock)),
        threshold: Math.max(0, Math.round(threshold)),
        unit: pUnit.trim() || 'Pcs',
        active: pActive,
        warehouseId: pWarehouseId || undefined,
        imageUrl: pImageUrl,
        qrCode: pQrCode.trim() || finalSku,
      } as Product);
      onClose();
      return;
    }

    if (kind === 'purchase') {
      const supplier = dataset.suppliers.find((s) => s.id === supId) || dataset.suppliers[0];
      const tot = Number(poTotal);
      const q = Number(poQty);
      if (!supplier || !Number.isFinite(tot) || tot <= 0) {
        setErr('Select a supplier and enter a valid purchase amount.');
        return;
      }
      const poProduct = dataset.products.find((p) => p.id === poProductId);
      if (!poProduct) {
        setErr('Select a product for this purchase.');
        return;
      }
      onAddPurchase({
        id: `po-${Date.now()}`,
        number: `PO-26-${String(93 + dataset.purchases.length).padStart(4, '0')}`,
        supplierId: supplier.id,
        supplierName: supplier.name,
        productId: poProduct.id,
        date,
        total: Math.round(tot),
        paidAmount: 0,
        orderedQty: Math.max(1, Math.round(q)),
        receivedQty: 0,
        status: 'Ordered',
        summary: poSummary.trim() || 'Replenishment order',
      });
      onClose();
      return;
    }

    if (kind === 'payment') {
      const amt = Number(payAmount);
      if (!payParty.trim() || !Number.isFinite(amt) || amt <= 0) {
        setErr('Enter a party name and positive payment amount.');
        return;
      }
      if (selectedPayTarget && amt > selectedPayTarget.balance + 0.5) {
        setErr('Payment is more than the outstanding balance of the selected document.');
        return;
      }
      onAddPayment({
        id: `pay-${Date.now()}`,
        ref: `${payType === 'Incoming' ? 'RCPT' : 'PYMT'}-${420 + dataset.payments.length}`,
        date,
        partyName: payParty.trim(),
        type: payType,
        method: payMethod,
        amount: Math.round(amt),
        allocation: selectedPayTarget ? selectedPayTarget.label.split(' · ')[0] : 'Manual entry',
        reference: payRef.trim() || undefined,
        notes: payNotes.trim() || undefined,
        status: 'Completed',
        invoiceId: payType === 'Incoming' ? payLinkId || undefined : undefined,
        purchaseId: payType === 'Outgoing' ? payLinkId || undefined : undefined,
      });
      onClose();
      return;
    }

    if (kind === 'expense') {
      const amt = Number(expAmt);
      if (!expVendor.trim() || !Number.isFinite(amt) || amt <= 0) {
        setErr('Vendor name and positive amount are required.');
        return;
      }
      onAddExpense({
        id: `exp-${Date.now()}`,
        number: `EXP-26-${String(83 + dataset.expenses.length).padStart(3, '0')}`,
        date,
        category: expCat,
        vendor: expVendor.trim(),
        method: expMethod,
        reference: expRef.trim() || undefined,
        note: expNote.trim() || `${expCat} entry`,
        attachmentUrl: expAttachment,
        amount: Math.round(amt),
        status: expStatus,
      });
      clearDraft(`expense_${dataset.business.id}`);
      onClose();
      return;
    }

    if (kind === 'team') {
      if (!tName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tEmail.trim())) {
        setErr('Enter a valid employee name and work email.');
        return;
      }
      onAddTeamMember({
        id: `tm-${Date.now()}`,
        name: tName.trim(),
        email: tEmail.trim(),
        role: tRole,
        modules: tModules.length ? tModules : ROLE_MODULES[tRole],
        status: 'Invited',
        lastActive: 'Invite sent (demo)',
      });
      onClose();
    }
  };

  return (
    <div className="erp-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title" onClick={onClose}>
      <form className="erp-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="erp-modal__head">
          <h2 id="modal-title">{titles[kind]}</h2>
          <button type="button" className="erp-icon-btn" onClick={onClose} aria-label="Close modal">
            {DashIcon.x(18)}
          </button>
        </div>

        <div className="erp-form-grid">
          {kind === 'invoice' && (
            <>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-cust">Customer</label>
                <select id="m-cust" className="erp-input" value={custId} onChange={(e) => setCustId(e.target.value)}>
                  {dataset.customers.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-prod">Product</label>
                <select id="m-prod" className="erp-input" value={prodId} onChange={(e) => setProdId(e.target.value)}>
                  {dataset.products.filter((p) => p.active !== false).map((p) => <option key={p.id} value={p.id}>{p.name} (₹{p.unitPrice} · {p.stock} in stock)</option>)}
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-qty">Quantity</label>
                <input id="m-qty" type="number" min="1" className="erp-input" value={qty} onChange={(e) => setQty(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-idisc">Discount (₹)</label>
                <input id="m-idisc" type="number" min="0" className="erp-input" value={invDiscount} onChange={(e) => setInvDiscount(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-idue">Due date</label>
                <input id="m-idue" type="date" className="erp-input" value={invDueDate} onChange={(e) => setInvDueDate(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-istatus">Status</label>
                <select id="m-istatus" className="erp-input" value={invStatus} onChange={(e) => setInvStatus(e.target.value as 'Draft' | 'Unpaid' | 'Paid')}>
                  <option value="Draft">Draft (editable, no stock change)</option>
                  <option value="Unpaid">Issued (Unpaid)</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-inotes">Notes (optional)</label>
                <input id="m-inotes" className="erp-input" value={invNotes} onChange={(e) => setInvNotes(e.target.value)} placeholder="Delivery terms, PO reference, or payment instructions..." />
              </div>
              {(() => {
                const p = dataset.products.find((x) => x.id === prodId) || dataset.products[0];
                const q = Math.max(0, Number(qty) || 0);
                if (!p || q <= 0) return null;
                const sub = Math.round(p.unitPrice * q);
                const d = Math.min(sub, Math.max(0, Math.round(Number(invDiscount) || 0)));
                const tax = Math.round((sub - d) * (p.taxRate / 100));
                const grand = sub - d + tax;
                return (
                  <div className="erp-field erp-field--full" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 12px', fontSize: 12.5, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <span>Subtotal: <strong>₹{sub.toLocaleString('en-IN')}</strong></span>
                    {d > 0 && <span>Discount: <strong>-₹{d.toLocaleString('en-IN')}</strong></span>}
                    <span>{dataset.business.taxLabel || 'GST'} ({p.taxRate}%): <strong>₹{tax.toLocaleString('en-IN')}</strong></span>
                    <span>Grand total: <strong style={{ color: '#0f766e' }}>₹{grand.toLocaleString('en-IN')}</strong></span>
                  </div>
                );
              })()}
            </>
          )}

          {kind === 'customer' && (
            <>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-cname">Customer / business name *</label>
                <input
                  id="m-cname"
                  className="erp-input"
                  aria-invalid={Boolean(fieldErrors.name)}
                  value={cName}
                  onChange={(e) => {
                    setCName(e.target.value);
                    if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
                  }}
                  placeholder="Shreeji Projects"
                />
                {fieldErrors.name && <span className="erp-form-err">{fieldErrors.name}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-ccontact">Contact person *</label>
                <input
                  id="m-ccontact"
                  className="erp-input"
                  aria-invalid={Boolean(fieldErrors.contact)}
                  value={cContact}
                  onChange={(e) => {
                    setCContact(e.target.value);
                    if (fieldErrors.contact) setFieldErrors((p) => ({ ...p, contact: '' }));
                  }}
                  placeholder="Rajesh Patel"
                />
                {fieldErrors.contact && <span className="erp-form-err">{fieldErrors.contact}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-ccity">City</label>
                <input id="m-ccity" className="erp-input" value={cCity} onChange={(e) => setCCity(e.target.value)} placeholder="Ahmedabad" />
              </div>
              <div className="erp-field">
                <label htmlFor="m-cphone">Phone</label>
                <input
                  id="m-cphone"
                  className="erp-input"
                  aria-invalid={Boolean(fieldErrors.phone)}
                  value={cPhone}
                  onChange={(e) => {
                    setCPhone(e.target.value);
                    if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
                  }}
                  placeholder="+91 98250 12345"
                />
                {fieldErrors.phone && <span className="erp-form-err">{fieldErrors.phone}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-cemail">Email</label>
                <input
                  id="m-cemail"
                  type="email"
                  className="erp-input"
                  aria-invalid={Boolean(fieldErrors.email)}
                  value={cEmail}
                  onChange={(e) => {
                    setCEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                  }}
                  placeholder="billing@company.in"
                />
                {fieldErrors.email && <span className="erp-form-err">{fieldErrors.email}</span>}
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-caddr">Billing address</label>
                <input
                  id="m-caddr"
                  className="erp-input"
                  aria-invalid={Boolean(fieldErrors.address)}
                  value={cAddress}
                  onChange={(e) => setCAddress(e.target.value)}
                  placeholder="Plot 12, GIDC Industrial Estate"
                />
                {fieldErrors.address && <span className="erp-form-err">{fieldErrors.address}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-cgstin">GSTIN (optional)</label>
                <input
                  id="m-cgstin"
                  className="erp-input"
                  maxLength={15}
                  aria-invalid={Boolean(fieldErrors.gstin)}
                  value={cGstin}
                  onChange={(e) => {
                    setCGstin(e.target.value.toUpperCase());
                    if (fieldErrors.gstin) setFieldErrors((p) => ({ ...p, gstin: '' }));
                  }}
                  placeholder="24ABCDE1234F1Z5"
                />
                {fieldErrors.gstin && <span className="erp-form-err">{fieldErrors.gstin}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-copen">Opening balance (₹)</label>
                <input
                  id="m-copen"
                  type="number"
                  min="0"
                  step="1"
                  className="erp-input"
                  aria-invalid={Boolean(fieldErrors.openingBalance)}
                  value={cOpeningBal}
                  onChange={(e) => {
                    setCOpeningBal(e.target.value);
                    if (fieldErrors.openingBalance) setFieldErrors((p) => ({ ...p, openingBalance: '' }));
                  }}
                  placeholder="0"
                />
                {fieldErrors.openingBalance && <span className="erp-form-err">{fieldErrors.openingBalance}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-climit">Credit limit (₹)</label>
                <input
                  id="m-climit"
                  type="number"
                  min="0"
                  step="1"
                  className="erp-input"
                  aria-invalid={Boolean(fieldErrors.creditLimit)}
                  value={cCreditLimit}
                  onChange={(e) => {
                    setCCreditLimit(e.target.value);
                    if (fieldErrors.creditLimit) setFieldErrors((p) => ({ ...p, creditLimit: '' }));
                  }}
                  placeholder="200000"
                />
                {fieldErrors.creditLimit && <span className="erp-form-err">{fieldErrors.creditLimit}</span>}
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-cnotes">Notes (optional)</label>
                <textarea
                  id="m-cnotes"
                  className="erp-input"
                  rows={2}
                  maxLength={500}
                  value={cNotes}
                  onChange={(e) => setCNotes(e.target.value)}
                  placeholder="Payment preferences, delivery instructions, or account remarks..."
                  style={{ resize: 'vertical', minHeight: 56 }}
                />
                {fieldErrors.notes && <span className="erp-form-err">{fieldErrors.notes}</span>}
              </div>
            </>
          )}

          {kind === 'product' && (
            <>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-pname">Product name *</label>
                <input id="m-pname" className="erp-input" value={pName} onChange={(e) => setPName(e.target.value)} placeholder="63A Changeover Switch" />
                {fieldErrors.pName && <span className="erp-form-err">{fieldErrors.pName}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-psku">SKU / code</label>
                <input id="m-psku" className="erp-input" value={pSku} onChange={(e) => setPSku(e.target.value)} placeholder="EL-CH-63" />
              </div>
              <div className="erp-field">
                <label htmlFor="m-pcat">Category</label>
                <input id="m-pcat" className="erp-input" value={pCat} onChange={(e) => setPCat(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-punit">Unit of measure</label>
                <input id="m-punit" className="erp-input" value={pUnit} onChange={(e) => setPUnit(e.target.value)} placeholder="Pcs / Box / Coil" />
              </div>
              <div className="erp-field">
                <label htmlFor="m-ptax">Tax rate (GST %)</label>
                <input id="m-ptax" type="number" min="0" max="28" className="erp-input" value={pTax} onChange={(e) => setPTax(e.target.value)} />
                {fieldErrors.pTax && <span className="erp-form-err">{fieldErrors.pTax}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-pcost">Purchase cost (₹)</label>
                <input id="m-pcost" type="number" min="0" className="erp-input" value={pCost} onChange={(e) => setPCost(e.target.value)} />
                {fieldErrors.pCost && <span className="erp-form-err">{fieldErrors.pCost}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-pprice">Selling price (₹) *</label>
                <input id="m-pprice" type="number" min="0" className="erp-input" value={pPrice} onChange={(e) => setPPrice(e.target.value)} />
                {fieldErrors.pPrice && <span className="erp-form-err">{fieldErrors.pPrice}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-pstock">Opening stock</label>
                <input id="m-pstock" type="number" min="0" className="erp-input" value={pStock} onChange={(e) => setPStock(e.target.value)} />
                {fieldErrors.pStock && <span className="erp-form-err">{fieldErrors.pStock}</span>}
              </div>
              <div className="erp-field">
                <label htmlFor="m-pthresh">Reorder threshold (default 5)</label>
                <input id="m-pthresh" type="number" min="0" className="erp-input" value={pThresh} onChange={(e) => setPThresh(e.target.value)} />
                {fieldErrors.pThresh && <span className="erp-form-err">{fieldErrors.pThresh}</span>}
              </div>
              {warehouses.length > 0 && (
                <div className="erp-field erp-field--full">
                  <label htmlFor="m-pwh">Opening stock warehouse</label>
                  <select id="m-pwh" className="erp-input" value={pWarehouseId} onChange={(e) => setPWarehouseId(e.target.value)}>
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}{w.isDefault ? ' (Default)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="erp-field erp-field--full">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textTransform: 'none', letterSpacing: 0 }}>
                  <input type="checkbox" checked={pActive} onChange={(e) => setPActive(e.target.checked)} />
                  <span>Active product (available for invoices & purchase orders)</span>
                </label>
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-pqr">QR / Barcode value (optional)</label>
                <input id="m-pqr" className="erp-input" value={pQrCode} onChange={(e) => setPQrCode(e.target.value)} placeholder="Auto-uses SKU if left empty" />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-pimg">Product image or QR tag</label>
                <div className="erp-upload-row">
                  {pImageUrl ? (
                    <img src={pImageUrl} alt="Uploaded preview" style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover' }} />
                  ) : (
                    <QrCodeSvg value={pQrCode.trim() || pSku.trim() || 'BIZORA-SKU'} size={52} />
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <label htmlFor="m-pimg" className="erp-upload-label">
                      {pImageUrl ? 'Change product image' : 'Upload product image (PNG/JPG)'}
                    </label>
                    <span style={{ fontSize: 11.5, color: '#64748b' }}>
                      Attach an image or auto-generate a QR code from the SKU
                    </span>
                    <input
                      id="m-pimg"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 300_000) { window.alert('Choose a PNG, JPEG or WebP picture under 300 KB.'); return; }
                        const reader = new FileReader();
                        reader.onload = () => setPImageUrl(typeof reader.result === 'string' ? reader.result : undefined);
                        reader.readAsDataURL(file);
                      }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {kind === 'purchase' && (
            <>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-sup">Supplier</label>
                <select id="m-sup" className="erp-input" value={supId} onChange={(e) => setSupId(e.target.value)}>
                  {dataset.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-poprod">Product</label>
                <select id="m-poprod" className="erp-input" value={poProductId} onChange={(e) => setPoProductId(e.target.value)}>
                  {dataset.products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-poqty">Ordered qty</label>
                <input id="m-poqty" type="number" className="erp-input" value={poQty} onChange={(e) => setPoQty(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-potot">Total amount (₹)</label>
                <input id="m-potot" type="number" className="erp-input" value={poTotal} onChange={(e) => setPoTotal(e.target.value)} />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-posum">Summary</label>
                <input id="m-posum" className="erp-input" value={poSummary} onChange={(e) => setPoSummary(e.target.value)} />
              </div>
            </>
          )}

          {kind === 'payment' && (
            <>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-party">Party name</label>
                <input id="m-party" className="erp-input" value={payParty} onChange={(e) => setPayParty(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-ptype">Direction</label>
                <select id="m-ptype" className="erp-input" value={payType} onChange={(e) => { setPayType(e.target.value as 'Incoming' | 'Outgoing'); setPayLinkId(''); }}>
                  <option value="Incoming">Incoming (Customer)</option>
                  <option value="Outgoing">Outgoing (Supplier)</option>
                </select>
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-plink">Allocate to {payType === 'Incoming' ? 'invoice' : 'purchase order'}</label>
                <select
                  id="m-plink"
                  className="erp-input"
                  value={payLinkId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPayLinkId(id);
                    const target = payTargets.find((t) => t.id === id);
                    if (target) {
                      setPayAmount(String(Math.round(target.balance)));
                      setPayParty(target.party);
                    }
                  }}
                >
                  <option value="">Not linked (manual entry)</option>
                  {payTargets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-pmeth">Method</label>
                <select id="m-pmeth" className="erp-input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                  {paymentMethodOptions.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-pamt">Amount (₹)</label>
                <input id="m-pamt" type="number" className="erp-input" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-pref">Reference (UTR / Cheque #)</label>
                <input id="m-pref" className="erp-input" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Optional" />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-pnotes">Notes (optional)</label>
                <input id="m-pnotes" className="erp-input" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="Remarks or allocation note" />
              </div>
            </>
          )}

          {kind === 'expense' && (
            <>
              <div className="erp-field">
                <label htmlFor="m-ecat">Category</label>
                <select id="m-ecat" className="erp-input" value={expCat} onChange={(e) => setExpCat(e.target.value)}>
                  {expenseCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-estatus">Status</label>
                <select id="m-estatus" className="erp-input" value={expStatus} onChange={(e) => setExpStatus(e.target.value as 'Posted' | 'Draft')}>
                  <option value="Posted">Posted</option>
                  <option value="Draft">Draft (editable)</option>
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-evendor">Vendor / Payee</label>
                <input id="m-evendor" className="erp-input" value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder="Torrent Power" />
              </div>
              <div className="erp-field">
                <label htmlFor="m-eamt">Amount (₹)</label>
                <input id="m-eamt" type="number" className="erp-input" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-emethod">Payment method</label>
                <select id="m-emethod" className="erp-input" value={expMethod} onChange={(e) => setExpMethod(e.target.value)}>
                  {paymentMethodOptions.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-eref">Reference (Bill / UTR #)</label>
                <input id="m-eref" className="erp-input" value={expRef} onChange={(e) => setExpRef(e.target.value)} placeholder="Optional" />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-enote">Description</label>
                <input id="m-enote" className="erp-input" value={expNote} onChange={(e) => setExpNote(e.target.value)} placeholder="Description" />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-eatt">Bill / receipt photo (optional, max 250 KB)</label>
                <div className="erp-upload-row">
                  {expAttachment ? (
                    <img src={expAttachment} alt="Receipt preview" style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', border: '1px solid #e2e8f0' }} />
                  ) : (
                    <div style={{ width: 48, height: 48, borderRadius: 8, background: '#f1f5f9', display: 'grid', placeItems: 'center', fontSize: 10, color: '#64748b' }}>Bill</div>
                  )}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <label htmlFor="m-eatt" className="erp-upload-label">{expAttachment ? 'Change photo' : 'Attach bill image (PNG/JPG/WebP)'}</label>
                    {expAttachment && <button type="button" className="erp-btn erp-btn--sm" onClick={() => setExpAttachment(undefined)}>Remove</button>}
                    <input
                      id="m-eatt"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 250 * 1024) {
                          setErr('Bill attachment must be under 250 KB.');
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => setExpAttachment(typeof reader.result === 'string' ? reader.result : undefined);
                        reader.readAsDataURL(file);
                      }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {kind === 'team' && (
            <>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-tname">Employee name</label>
                <input id="m-tname" className="erp-input" value={tName} onChange={(e) => setTName(e.target.value)} placeholder="Aarav Desai" />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-temail">Work email</label>
                <input id="m-temail" type="email" className="erp-input" value={tEmail} onChange={(e) => setTEmail(e.target.value)} placeholder="aarav@company.in" />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-trole">Role</label>
                <select
                  id="m-trole"
                  className="erp-input"
                  value={tRole}
                  onChange={(e) => {
                    const next = e.target.value as RoleKey;
                    setTRole(next);
                    setTModules(ROLE_MODULES[next]);
                  }}
                >
                  <option value="sales">Sales Staff</option>
                  <option value="purchasing">Purchasing Staff</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
            </>
          )}
        </div>

        {!isOnline && (
          <div className="erp-field erp-field--full" role="status" style={{ fontSize: 12.5, padding: '8px 10px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e' }}>
            You are offline. Your form draft is saved on this device — reconnect to post financial or inventory changes.
          </div>
        )}
        {err && <span className="erp-form-err" role="alert">{err}</span>}

        <div className="erp-modal__foot">
          <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="erp-btn erp-btn--primary" disabled={!isOnline}>
            {!isOnline ? 'Reconnect to save' : kind === 'customer' && editingCustomer ? 'Save changes' : 'Save entry'}
          </button>
        </div>
      </form>
    </div>
  );
}
