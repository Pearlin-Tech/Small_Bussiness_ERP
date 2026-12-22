import React, { useState } from 'react';
import { DashIcon } from './IconsDash';
import { QrCodeSvg } from './ProductVisual';
import { ROLE_MODULES } from '../data/demoData';
import { todayISO } from '../utils/format';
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
  onClose: () => void;
  onAddInvoice: (inv: Invoice) => void;
  onAddCustomer: (c: Customer) => void;
  onAddProduct: (p: Product) => void;
  onAddPurchase: (po: Purchase) => void;
  onAddPayment: (pay: Payment) => void;
  onAddExpense: (exp: Expense) => void;
  onAddTeamMember: (m: TeamMember) => void;
}

export function ActionModals({
  kind,
  dataset,
  onClose,
  onAddInvoice,
  onAddCustomer,
  onAddProduct,
  onAddPurchase,
  onAddPayment,
  onAddExpense,
  onAddTeamMember,
}: Props) {
  const [err, setErr] = useState('');

  // Invoice
  const [custId, setCustId] = useState(dataset.customers[0]?.id || '');
  const [prodId, setProdId] = useState(dataset.products[0]?.id || '');
  const [qty, setQty] = useState('5');
  const [invStatus, setInvStatus] = useState<'Draft' | 'Unpaid' | 'Paid'>('Unpaid');

  // Customer
  const [cName, setCName] = useState('');
  const [cContact, setCContact] = useState('');
  const [cCity, setCCity] = useState(dataset.business.city);
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');

  // Product
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCat, setPCat] = useState('General');
  const [pPrice, setPPrice] = useState('1000');
  const [pStock, setPStock] = useState('20');
  const [pThresh, setPThresh] = useState('10');
  const [pImageUrl, setPImageUrl] = useState<string | undefined>(undefined);
  const [pQrCode, setPQrCode] = useState('');

  // Purchase
  const [supId, setSupId] = useState(dataset.suppliers[0]?.id || '');
  const [poQty, setPoQty] = useState('25');
  const [poTotal, setPoTotal] = useState('28000');
  const [poSummary, setPoSummary] = useState('Stock replenishment order');

  // Payment
  const [payParty, setPayParty] = useState(dataset.customers[0]?.name || '');
  const [payType, setPayType] = useState<'Incoming' | 'Outgoing'>('Incoming');
  const [payAmount, setPayAmount] = useState('15000');
  const [payMethod, setPayMethod] = useState<'UPI' | 'Bank Transfer' | 'Cash' | 'Card'>('Bank Transfer');

  // Expense
  const [expCat, setExpCat] = useState<Expense['category']>('Logistics');
  const [expVendor, setExpVendor] = useState('');
  const [expAmt, setExpAmt] = useState('2500');
  const [expNote, setExpNote] = useState('');
  const [expStatus, setExpStatus] = useState<'Posted' | 'Draft'>('Posted');

  // Team Member
  const [tName, setTName] = useState('');
  const [tEmail, setTEmail] = useState('');
  const [tRole, setTRole] = useState<RoleKey>('sales');
  const [tModules, setTModules] = useState<ModuleId[]>(ROLE_MODULES.sales);

  if (!kind) return null;

  const titles: Record<Exclude<QuickActionKind, null>, string> = {
    invoice: 'Create invoice',
    customer: 'Add customer',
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
      const customer = dataset.customers.find((c) => c.id === custId);
      const product = dataset.products.find((p) => p.id === prodId);
      const q = Number(qty);
      if (!customer || !product || !Number.isFinite(q) || q <= 0) {
        setErr('Select a customer, product, and valid quantity.');
        return;
      }
      const subtotal = Math.round(product.unitPrice * q);
      const tax = Math.round(subtotal * (product.taxRate / 100));
      const total = subtotal + tax;
      const num = `${dataset.business.invoicePrefix}-${String(150 + dataset.invoices.length).padStart(4, '0')}`;
      onAddInvoice({
        id: `inv-${Date.now()}`,
        number: num,
        customerId: customer.id,
        customerName: customer.name,
        date,
        dueDate: '2027-01-06',
        items: [{ productId: product.id, productName: product.name, qty: q, unitPrice: product.unitPrice, taxRate: product.taxRate }],
        subtotal,
        tax,
        total,
        paidAmount: invStatus === 'Paid' ? total : 0,
        status: invStatus,
      });
      onClose();
      return;
    }

    if (kind === 'customer') {
      if (!cName.trim() || !cContact.trim()) {
        setErr('Customer name and contact person are required.');
        return;
      }
      onAddCustomer({
        id: `cust-${Date.now()}`,
        name: cName.trim(),
        contact: cContact.trim(),
        phone: cPhone.trim() || '+91 98000 00000',
        email: cEmail.trim() || 'accounts@example.in',
        city: cCity.trim() || dataset.business.city,
        creditLimit: 200000,
        createdAt: date,
      });
      onClose();
      return;
    }

    if (kind === 'product') {
      const price = Number(pPrice);
      const stock = Number(pStock);
      const threshold = Number(pThresh);
      if (!pName.trim() || !Number.isFinite(price) || price <= 0) {
        setErr('Product name and positive selling price are required.');
        return;
      }
      const finalSku = pSku.trim() || `SKU-${Math.floor(100 + Math.random() * 900)}`;
      onAddProduct({
        id: `prod-${Date.now()}`,
        sku: finalSku,
        name: pName.trim(),
        category: pCat.trim() || 'General',
        unitPrice: price,
        costPrice: Math.round(price * 0.72),
        taxRate: dataset.business.defaultTaxRate,
        stock: Math.max(0, Math.round(stock)),
        threshold: Math.max(1, Math.round(threshold)),
        unit: 'Unit',
        imageUrl: pImageUrl,
        qrCode: pQrCode.trim() || finalSku,
      });
      onClose();
      return;
    }

    if (kind === 'purchase') {
      const supplier = dataset.suppliers.find((s) => s.id === supId);
      const tot = Number(poTotal);
      const q = Number(poQty);
      if (!supplier || !Number.isFinite(tot) || tot <= 0) {
        setErr('Select a supplier and enter a valid purchase amount.');
        return;
      }
      onAddPurchase({
        id: `po-${Date.now()}`,
        number: `PO-26-${String(93 + dataset.purchases.length).padStart(4, '0')}`,
        supplierId: supplier.id,
        supplierName: supplier.name,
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
      onAddPayment({
        id: `pay-${Date.now()}`,
        ref: `${payType === 'Incoming' ? 'RCPT' : 'PYMT'}-${420 + dataset.payments.length}`,
        date,
        partyName: payParty.trim(),
        type: payType,
        method: payMethod,
        amount: Math.round(amt),
        allocation: 'Manual entry (demo)',
        status: 'Completed',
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
        note: expNote.trim() || `${expCat} entry`,
        amount: Math.round(amt),
        status: expStatus,
      });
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
                  {dataset.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-prod">Product</label>
                <select id="m-prod" className="erp-input" value={prodId} onChange={(e) => setProdId(e.target.value)}>
                  {dataset.products.map((p) => <option key={p.id} value={p.id}>{p.name} (₹{p.unitPrice})</option>)}
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-qty">Quantity</label>
                <input id="m-qty" type="number" min="1" className="erp-input" value={qty} onChange={(e) => setQty(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-istatus">Status</label>
                <select id="m-istatus" className="erp-input" value={invStatus} onChange={(e) => setInvStatus(e.target.value as 'Draft' | 'Unpaid' | 'Paid')}>
                  <option value="Draft">Draft</option>
                  <option value="Unpaid">Issued (Unpaid)</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>
            </>
          )}

          {kind === 'customer' && (
            <>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-cname">Business name</label>
                <input id="m-cname" className="erp-input" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Shreeji Projects" />
              </div>
              <div className="erp-field">
                <label htmlFor="m-ccontact">Contact person</label>
                <input id="m-ccontact" className="erp-input" value={cContact} onChange={(e) => setCContact(e.target.value)} placeholder="Rajesh Patel" />
              </div>
              <div className="erp-field">
                <label htmlFor="m-ccity">City</label>
                <input id="m-ccity" className="erp-input" value={cCity} onChange={(e) => setCCity(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-cphone">Phone</label>
                <input id="m-cphone" className="erp-input" value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="+91 98..." />
              </div>
              <div className="erp-field">
                <label htmlFor="m-cemail">Email</label>
                <input id="m-cemail" type="email" className="erp-input" value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="billing@..." />
              </div>
            </>
          )}

          {kind === 'product' && (
            <>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-pname">Product name</label>
                <input id="m-pname" className="erp-input" value={pName} onChange={(e) => setPName(e.target.value)} placeholder="63A Changeover Switch" />
              </div>
              <div className="erp-field">
                <label htmlFor="m-psku">SKU</label>
                <input id="m-psku" className="erp-input" value={pSku} onChange={(e) => setPSku(e.target.value)} placeholder="EL-CH-63" />
              </div>
              <div className="erp-field">
                <label htmlFor="m-pcat">Category</label>
                <input id="m-pcat" className="erp-input" value={pCat} onChange={(e) => setPCat(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-pprice">Selling price (₹)</label>
                <input id="m-pprice" type="number" className="erp-input" value={pPrice} onChange={(e) => setPPrice(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-pstock">Opening stock</label>
                <input id="m-pstock" type="number" className="erp-input" value={pStock} onChange={(e) => setPStock(e.target.value)} />
              </div>
              <div className="erp-field">
                <label htmlFor="m-pthresh">Reorder threshold</label>
                <input id="m-pthresh" type="number" className="erp-input" value={pThresh} onChange={(e) => setPThresh(e.target.value)} />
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
                      Stored in demo session · Live QR generated from SKU/code
                    </span>
                    <input
                      id="m-pimg"
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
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
                <select id="m-ptype" className="erp-input" value={payType} onChange={(e) => setPayType(e.target.value as 'Incoming' | 'Outgoing')}>
                  <option value="Incoming">Incoming (Customer)</option>
                  <option value="Outgoing">Outgoing (Supplier)</option>
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-pmeth">Method</label>
                <select id="m-pmeth" className="erp-input" value={payMethod} onChange={(e) => setPayMethod(e.target.value as Payment['method'])}>
                  <option>Bank Transfer</option>
                  <option>UPI</option>
                  <option>Cash</option>
                  <option>Card</option>
                </select>
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-pamt">Amount (₹)</label>
                <input id="m-pamt" type="number" className="erp-input" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              </div>
            </>
          )}

          {kind === 'expense' && (
            <>
              <div className="erp-field">
                <label htmlFor="m-ecat">Category</label>
                <select id="m-ecat" className="erp-input" value={expCat} onChange={(e) => setExpCat(e.target.value as Expense['category'])}>
                  <option>Logistics</option>
                  <option>Utilities</option>
                  <option>Rent</option>
                  <option>Payroll</option>
                  <option>Maintenance</option>
                  <option>Marketing</option>
                  <option>Supplies</option>
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-estatus">Status</label>
                <select id="m-estatus" className="erp-input" value={expStatus} onChange={(e) => setExpStatus(e.target.value as 'Posted' | 'Draft')}>
                  <option value="Posted">Posted</option>
                  <option value="Draft">Draft</option>
                </select>
              </div>
              <div className="erp-field">
                <label htmlFor="m-evendor">Vendor</label>
                <input id="m-evendor" className="erp-input" value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder="Torrent Power" />
              </div>
              <div className="erp-field">
                <label htmlFor="m-eamt">Amount (₹)</label>
                <input id="m-eamt" type="number" className="erp-input" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} />
              </div>
              <div className="erp-field erp-field--full">
                <label htmlFor="m-enote">Note</label>
                <input id="m-enote" className="erp-input" value={expNote} onChange={(e) => setExpNote(e.target.value)} placeholder="Description" />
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

        {err && <span className="erp-form-err" role="alert">{err}</span>}

        <div className="erp-modal__foot">
          <button type="button" className="erp-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="erp-btn erp-btn--primary">Save entry</button>
        </div>
      </form>
    </div>
  );
}
