import type { BusinessDataset, BusinessId, DateRangeKey, ModuleId, RoleKey } from '../types';

export const ALL_MODULES: { id: ModuleId; label: string; group: 'workspace' | 'sales' | 'operations' | 'finance' | 'admin' }[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'workspace' },
  { id: 'assistant', label: 'Ask Bizora', group: 'workspace' },
  { id: 'group', label: 'All businesses', group: 'workspace' },
  { id: 'invoices', label: 'Sales & Invoices', group: 'sales' },
  { id: 'customers', label: 'Customers', group: 'sales' },
  { id: 'products', label: 'Products', group: 'sales' },
  { id: 'scanner', label: 'Scan & sell', group: 'sales' },
  { id: 'alerts', label: 'Alerts & campaigns', group: 'sales' },
  { id: 'inventory', label: 'Inventory', group: 'operations' },
  { id: 'warehouses', label: 'Warehouses & BOM', group: 'operations' },
  { id: 'purchases', label: 'Purchases', group: 'operations' },
  { id: 'suppliers', label: 'Suppliers', group: 'operations' },
  { id: 'payments', label: 'Payments', group: 'finance' },
  { id: 'expenses', label: 'Expenses', group: 'finance' },
  { id: 'reports', label: 'Reports', group: 'finance' },
  { id: 'accounting', label: 'Accounting & GL', group: 'finance' },
  { id: 'gst', label: 'GST & e-invoice', group: 'finance' },
  { id: 'payroll', label: 'HR & Payroll', group: 'admin' },
  { id: 'imports', label: 'Data import', group: 'admin' },
  { id: 'integrations', label: 'Setup centre', group: 'admin' },
  { id: 'devices', label: 'Devices', group: 'admin' },
  { id: 'settings', label: 'Settings', group: 'admin' },
  { id: 'activity', label: 'Activity log', group: 'admin' },
  { id: 'team', label: 'Team Members', group: 'admin' },
];

export const ROLE_MODULES: Record<RoleKey, ModuleId[]> = {
  owner: ['dashboard', 'invoices', 'customers', 'products', 'inventory', 'warehouses', 'purchases', 'suppliers', 'payments', 'expenses', 'reports', 'accounting', 'payroll', 'settings', 'team', 'activity', 'assistant', 'scanner', 'devices', 'gst', 'alerts', 'imports', 'integrations', 'group'],
  manager: ['dashboard', 'invoices', 'customers', 'products', 'inventory', 'warehouses', 'purchases', 'suppliers', 'payments', 'expenses', 'reports', 'accounting', 'payroll', 'activity', 'assistant', 'scanner', 'devices', 'gst', 'alerts', 'imports'],
  sales: ['dashboard', 'invoices', 'customers', 'products', 'payments', 'assistant', 'scanner', 'devices'],
  purchasing: ['dashboard', 'products', 'inventory', 'warehouses', 'purchases', 'suppliers', 'expenses', 'assistant', 'scanner', 'devices'],
};

export const ROLE_LABEL: Record<RoleKey, string> = {
  owner: 'Business Owner',
  manager: 'Manager',
  sales: 'Sales Staff',
  purchasing: 'Purchasing Staff',
};

export const INITIAL_DATASETS: Record<BusinessId, BusinessDataset> = {
  aarav: {
    business: {
      id: 'aarav',
      name: 'Aarav Traders',
      city: 'Ahmedabad',
      currency: 'INR',
      gstin: '24AABCA4812M1Z4',
      invoicePrefix: 'AT-26',
      defaultTaxRate: 18,
      industry: 'Electrical & Industrial Supplies',
    },
    customers: [
      { id: 'c1', name: 'Narmada Infra Works', contact: 'Rakesh Solanki', phone: '+91 98250 11204', email: 'accounts@narmadainfra.in', city: 'Ahmedabad', creditLimit: 450000, createdAt: '2026-04-12' },
      { id: 'c2', name: 'Kaveri Electricals', contact: 'Pooja Shah', phone: '+91 98981 44512', email: 'pooja@kaverielec.in', city: 'Vadodara', creditLimit: 300000, createdAt: '2026-05-03' },
      { id: 'c3', name: 'Surya Builders LLP', contact: 'Vikram Joshi', phone: '+91 98241 77890', email: 'billing@suryabuilders.in', city: 'Gandhinagar', creditLimit: 500000, createdAt: '2026-05-19' },
      { id: 'c4', name: 'Lotus Cold Storage', contact: 'Deepak Nair', phone: '+91 97230 66211', email: 'ops@lotuscold.in', city: 'Anand', creditLimit: 220000, createdAt: '2026-06-28' },
      { id: 'c5', name: 'Shakti Fabricators', contact: 'Hitesh Parmar', phone: '+91 98255 90122', email: 'hitesh@shaktifab.in', city: 'Rajkot', creditLimit: 350000, createdAt: '2026-07-14' },
      { id: 'c6', name: 'Verma Agro Mills', contact: 'Sunita Verma', phone: '+91 99090 33145', email: 'finance@vermaagro.in', city: 'Mehsana', creditLimit: 180000, createdAt: '2026-09-02' },
      { id: 'c7', name: 'Crescent Interiors', contact: 'Arjun Dave', phone: '+91 98791 55410', email: 'arjun@crescentint.in', city: 'Ahmedabad', creditLimit: 200000, createdAt: '2026-10-18' },
      { id: 'c8', name: 'Deccan Pumps & Motors', contact: 'Manish Kulkarni', phone: '+91 98220 71805', email: 'purchase@deccanpumps.in', city: 'Pune', creditLimit: 400000, createdAt: '2026-11-05' },
    ],
    suppliers: [
      { id: 's1', name: 'Havells Regional Depot', contact: 'Amit Kulkarni', phone: '+91 79 4012 8820', email: 'dispatch@havells-west.in', city: 'Ahmedabad', paymentTerms: 'Net 30' },
      { id: 's2', name: 'Polycab Cable Hub', contact: 'Sneha Rao', phone: '+91 265 234 7710', email: 'orders@polycabhub.in', city: 'Vadodara', paymentTerms: 'Net 21' },
      { id: 's3', name: 'Finolex Conduit Supply', contact: 'Gaurav Mehta', phone: '+91 20 6621 4409', email: 'sales@finolexsupply.in', city: 'Pune', paymentTerms: 'Net 30' },
      { id: 's4', name: 'Anchor Switchgear Co.', contact: 'Kiran Desai', phone: '+91 22 4099 1230', email: 'billing@anchorsg.in', city: 'Mumbai', paymentTerms: 'Net 15' },
      { id: 's5', name: 'Apex Fasteners Guild', contact: 'Nitin Gandhi', phone: '+91 281 245 6602', email: 'supply@apexfasteners.in', city: 'Rajkot', paymentTerms: 'Net 15' },
    ],
    products: [
      { id: 'p1', sku: 'EL-CBL-25', name: 'Copper Armoured Cable 2.5mm (90m)', category: 'Cables', unitPrice: 3450, costPrice: 2780, taxRate: 18, stock: 64, threshold: 20, unit: 'Coil' },
      { id: 'p2', sku: 'EL-MCB-32', name: '32A Double Pole MCB Breaker', category: 'Switchgear', unitPrice: 680, costPrice: 490, taxRate: 18, stock: 12, threshold: 25, unit: 'Pcs' },
      { id: 'p3', sku: 'EL-LED-40', name: '40W Commercial LED Panel Light', category: 'Lighting', unitPrice: 1290, costPrice: 920, taxRate: 18, stock: 86, threshold: 24, unit: 'Pcs' },
      { id: 'p4', sku: 'EL-DB-08', name: '8-Way Metal Distribution Box', category: 'Switchgear', unitPrice: 1850, costPrice: 1380, taxRate: 18, stock: 7, threshold: 15, unit: 'Unit' },
      { id: 'p5', sku: 'EL-CON-25', name: 'Heavy PVC Conduit Pipe 25mm', category: 'Conduits', unitPrice: 145, costPrice: 98, taxRate: 18, stock: 340, threshold: 100, unit: 'Length' },
      { id: 'p6', sku: 'EL-FAN-12', name: '1200mm Industrial Exhaust Fan', category: 'Appliances', unitPrice: 2950, costPrice: 2210, taxRate: 18, stock: 0, threshold: 10, unit: 'Unit' },
      { id: 'p7', sku: 'EL-SW-MOD', name: 'Modular 16A Power Socket Set', category: 'Accessories', unitPrice: 420, costPrice: 285, taxRate: 18, stock: 195, threshold: 60, unit: 'Box' },
      { id: 'p8', sku: 'EL-UPS-2K', name: '2kVA Line-Interactive UPS', category: 'Power', unitPrice: 11400, costPrice: 8900, taxRate: 18, stock: 4, threshold: 8, unit: 'Unit' },
      { id: 'p9', sku: 'EL-EAR-KT', name: 'Copper Earthing Electrode Kit', category: 'Safety', unitPrice: 2150, costPrice: 1620, taxRate: 18, stock: 28, threshold: 12, unit: 'Kit' },
      { id: 'p10', sku: 'EL-TAPE-5', name: 'FR Insulation Tape Pack (10s)', category: 'Accessories', unitPrice: 260, costPrice: 175, taxRate: 12, stock: 0, threshold: 30, unit: 'Pack' },
    ],
    invoices: [
      { id: 'i1', number: 'AT-26-0148', customerId: 'c1', customerName: 'Narmada Infra Works', date: '2026-12-22', dueDate: '2027-01-06', items: [{ productId: 'p1', productName: 'Copper Armoured Cable 2.5mm (90m)', qty: 14, unitPrice: 3450, taxRate: 18 }], subtotal: 48300, tax: 8694, total: 56994, paidAmount: 56994, status: 'Paid' },
      { id: 'i2', number: 'AT-26-0147', customerId: 'c3', customerName: 'Surya Builders LLP', date: '2026-12-21', dueDate: '2027-01-05', items: [{ productId: 'p3', productName: '40W Commercial LED Panel Light', qty: 30, unitPrice: 1290, taxRate: 18 }], subtotal: 38700, tax: 6966, total: 45666, paidAmount: 20000, status: 'Partial' },
      { id: 'i3', number: 'AT-26-0146', customerId: 'c2', customerName: 'Kaveri Electricals', date: '2026-12-19', dueDate: '2027-01-03', items: [{ productId: 'p8', productName: '2kVA Line-Interactive UPS', qty: 3, unitPrice: 11400, taxRate: 18 }], subtotal: 34200, tax: 6156, total: 40356, paidAmount: 0, status: 'Unpaid' },
      { id: 'i4', number: 'AT-26-0145', customerId: 'c5', customerName: 'Shakti Fabricators', date: '2026-12-17', dueDate: '2027-01-01', items: [{ productId: 'p1', productName: 'Copper Armoured Cable 2.5mm (90m)', qty: 20, unitPrice: 3450, taxRate: 18 }], subtotal: 69000, tax: 12420, total: 81420, paidAmount: 81420, status: 'Paid' },
      { id: 'i5', number: 'AT-26-0144', customerId: 'c7', customerName: 'Crescent Interiors', date: '2026-12-15', dueDate: '2026-12-30', items: [{ productId: 'p7', productName: 'Modular 16A Power Socket Set', qty: 45, unitPrice: 420, taxRate: 18 }], subtotal: 18900, tax: 3402, total: 22302, paidAmount: 22302, status: 'Paid' },
      { id: 'i6', number: 'AT-26-0143', customerId: 'c4', customerName: 'Lotus Cold Storage', date: '2026-12-11', dueDate: '2026-12-26', items: [{ productId: 'p9', productName: 'Copper Earthing Electrode Kit', qty: 12, unitPrice: 2150, taxRate: 18 }], subtotal: 25800, tax: 4644, total: 30444, paidAmount: 0, status: 'Unpaid' },
      { id: 'i7', number: 'AT-26-0142', customerId: 'c8', customerName: 'Deccan Pumps & Motors', date: '2026-12-08', dueDate: '2026-12-23', items: [{ productId: 'p1', productName: 'Copper Armoured Cable 2.5mm (90m)', qty: 18, unitPrice: 3450, taxRate: 18 }], subtotal: 62100, tax: 11178, total: 73278, paidAmount: 40000, status: 'Partial' },
      { id: 'i8', number: 'AT-26-0141', customerId: 'c6', customerName: 'Verma Agro Mills', date: '2026-12-04', dueDate: '2026-12-19', items: [{ productId: 'p5', productName: 'Heavy PVC Conduit Pipe 25mm', qty: 120, unitPrice: 145, taxRate: 18 }], subtotal: 17400, tax: 3132, total: 20532, paidAmount: 20532, status: 'Paid' },
      { id: 'i9', number: 'AT-26-0140', customerId: 'c1', customerName: 'Narmada Infra Works', date: '2026-12-02', dueDate: '2026-12-17', items: [{ productId: 'p3', productName: '40W Commercial LED Panel Light', qty: 40, unitPrice: 1290, taxRate: 18 }], subtotal: 51600, tax: 9288, total: 60888, paidAmount: 60888, status: 'Paid' },
      { id: 'i10', number: 'AT-26-0139', customerId: 'c3', customerName: 'Surya Builders LLP', date: '2026-11-24', dueDate: '2026-12-09', items: [{ productId: 'p8', productName: '2kVA Line-Interactive UPS', qty: 4, unitPrice: 11400, taxRate: 18 }], subtotal: 45600, tax: 8208, total: 53808, paidAmount: 53808, status: 'Paid' },
      { id: 'i11', number: 'AT-26-0138', customerId: 'c2', customerName: 'Kaveri Electricals', date: '2026-11-12', dueDate: '2026-11-27', items: [{ productId: 'p1', productName: 'Copper Armoured Cable 2.5mm (90m)', qty: 16, unitPrice: 3450, taxRate: 18 }], subtotal: 55200, tax: 9936, total: 65136, paidAmount: 65136, status: 'Paid' },
      { id: 'i12', number: 'AT-26-0149', customerId: 'c5', customerName: 'Shakti Fabricators', date: '2026-12-22', dueDate: '2027-01-06', items: [{ productId: 'p4', productName: '8-Way Metal Distribution Box', qty: 6, unitPrice: 1850, taxRate: 18 }], subtotal: 11100, tax: 1998, total: 13098, paidAmount: 0, status: 'Draft' },
    ],
    purchases: [
      { id: 'po1', number: 'PO-26-0092', supplierId: 's2', supplierName: 'Polycab Cable Hub', date: '2026-12-20', total: 111200, paidAmount: 60000, orderedQty: 40, receivedQty: 25, status: 'Partial', summary: 'Copper Armoured Cable 2.5mm (40 coils)' },
      { id: 'po2', number: 'PO-26-0091', supplierId: 's1', supplierName: 'Havells Regional Depot', date: '2026-12-16', total: 73600, paidAmount: 73600, orderedQty: 80, receivedQty: 80, status: 'Received', summary: '40W LED Panel Lights (80 pcs)' },
      { id: 'po3', number: 'PO-26-0090', supplierId: 's4', supplierName: 'Anchor Switchgear Co.', date: '2026-12-14', total: 44850, paidAmount: 0, orderedQty: 65, receivedQty: 0, status: 'Ordered', summary: '32A MCB & 8-Way DB replenishment' },
      { id: 'po4', number: 'PO-26-0089', supplierId: 's3', supplierName: 'Finolex Conduit Supply', date: '2026-12-06', total: 29400, paidAmount: 29400, orderedQty: 300, receivedQty: 300, status: 'Received', summary: 'PVC Conduit Pipes 25mm' },
      { id: 'po5', number: 'PO-26-0088', supplierId: 's5', supplierName: 'Apex Fasteners Guild', date: '2026-11-28', total: 18500, paidAmount: 10000, orderedQty: 50, receivedQty: 50, status: 'Received', summary: 'Earthing hardware & clamps' },
      { id: 'po6', number: 'PO-26-0087', supplierId: 's1', supplierName: 'Havells Regional Depot', date: '2026-11-18', total: 55250, paidAmount: 55250, orderedQty: 25, receivedQty: 25, status: 'Received', summary: 'Industrial Exhaust Fans (25 units)' },
    ],
    payments: [
      { id: 'pay1', ref: 'RCPT-412', date: '2026-12-22', partyName: 'Narmada Infra Works', type: 'Incoming', method: 'Bank Transfer', amount: 56994, allocation: 'AT-26-0148', status: 'Completed' },
      { id: 'pay2', ref: 'RCPT-411', date: '2026-12-21', partyName: 'Surya Builders LLP', type: 'Incoming', method: 'UPI', amount: 20000, allocation: 'AT-26-0147 (part)', status: 'Completed' },
      { id: 'pay3', ref: 'PYMT-219', date: '2026-12-20', partyName: 'Polycab Cable Hub', type: 'Outgoing', method: 'Bank Transfer', amount: 60000, allocation: 'PO-26-0092 (part)', status: 'Completed' },
      { id: 'pay4', ref: 'RCPT-410', date: '2026-12-18', partyName: 'Shakti Fabricators', type: 'Incoming', method: 'Bank Transfer', amount: 81420, allocation: 'AT-26-0145', status: 'Completed' },
      { id: 'pay5', ref: 'PYMT-218', date: '2026-12-16', partyName: 'Havells Regional Depot', type: 'Outgoing', method: 'Bank Transfer', amount: 73600, allocation: 'PO-26-0091', status: 'Completed' },
      { id: 'pay6', ref: 'RCPT-409', date: '2026-12-15', partyName: 'Crescent Interiors', type: 'Incoming', method: 'UPI', amount: 22302, allocation: 'AT-26-0144', status: 'Completed' },
      { id: 'pay7', ref: 'RCPT-408', date: '2026-12-10', partyName: 'Deccan Pumps & Motors', type: 'Incoming', method: 'Bank Transfer', amount: 40000, allocation: 'AT-26-0142 (part)', status: 'Completed' },
      { id: 'pay8', ref: 'RCPT-407', date: '2026-12-07', partyName: 'Kaveri Electricals', type: 'Incoming', method: 'Card', amount: 12500, allocation: 'Duplicate entry', status: 'Reversed' },
    ],
    expenses: [
      { id: 'e1', number: 'EXP-26-081', date: '2026-12-22', category: 'Logistics', vendor: 'BlueDart Freight', note: 'Same-day site delivery to Gandhinagar', amount: 4250, status: 'Posted' },
      { id: 'e2', number: 'EXP-26-080', date: '2026-12-20', category: 'Utilities', vendor: 'Torrent Power', note: 'Godown & office electricity bill', amount: 8900, status: 'Posted' },
      { id: 'e3', number: 'EXP-26-079', date: '2026-12-18', category: 'Rent', vendor: 'Naroda Industrial Estate', note: 'Monthly warehouse lease', amount: 38000, status: 'Posted' },
      { id: 'e4', number: 'EXP-26-078', date: '2026-12-15', category: 'Payroll', vendor: 'Monthly Staff Payroll', note: 'Sales & dispatch team salary advance', amount: 64000, status: 'Posted' },
      { id: 'e5', number: 'EXP-26-077', date: '2026-12-12', category: 'Maintenance', vendor: 'Kisan Forklift Service', note: 'Hydraulic oil & pallet jack repair', amount: 5600, status: 'Posted' },
      { id: 'e6', number: 'EXP-26-076', date: '2026-12-09', category: 'Marketing', vendor: 'TradeIndia Listing', note: 'Q4 wholesale catalog boost', amount: 12000, status: 'Posted' },
      { id: 'e7', number: 'EXP-26-075', date: '2026-12-05', category: 'Supplies', vendor: 'Metro Packaging', note: 'Strapping tape & dispatch cartons', amount: 3400, status: 'Posted' },
      { id: 'e8', number: 'EXP-26-074', date: '2026-11-26', category: 'Logistics', vendor: 'VRL Logistics', note: 'Inbound Pune shipment freight', amount: 14200, status: 'Posted' },
      { id: 'e9', number: 'EXP-26-082', date: '2026-12-22', category: 'Supplies', vendor: 'City Print House', note: 'Invoice book & label rolls (draft)', amount: 2800, status: 'Draft' },
    ],
    team: [
      { id: 't1', name: 'Ananya Mehta', email: 'owner@demo.local', role: 'owner', modules: ROLE_MODULES.owner, status: 'Active', lastActive: 'Just now' },
      { id: 't2', name: 'Karan Desai', email: 'manager@demo.local', role: 'manager', modules: ROLE_MODULES.manager, status: 'Active', lastActive: '18 mins ago' },
      { id: 't3', name: 'Neha Joshi', email: 'sales@demo.local', role: 'sales', modules: ROLE_MODULES.sales, status: 'Active', lastActive: '1 hour ago' },
      { id: 't4', name: 'Rohan Patel', email: 'purchasing@demo.local', role: 'purchasing', modules: ROLE_MODULES.purchasing, status: 'Active', lastActive: '3 hours ago' },
      { id: 't5', name: 'Tanvi Bhatt', email: 'tanvi@aaravtraders.in', role: 'sales', modules: ROLE_MODULES.sales, status: 'Invited', lastActive: 'Pending setup' },
    ],
    alerts: [
      { id: 'a1', tone: 'danger', title: '2 products out of stock', detail: 'Exhaust Fan (1200mm) and FR Tape Pack reached 0 units.', time: '14m ago', module: 'inventory', unread: true },
      { id: 'a2', tone: 'warning', title: '3 items below reorder level', detail: '32A MCB, 8-Way DB, and 2kVA UPS need restocking.', time: '1h ago', module: 'inventory', unread: true },
      { id: 'a3', tone: 'warning', title: 'Partial receipt pending', detail: 'PO-26-0092 has 15 coils awaiting delivery from Polycab.', time: '4h ago', module: 'purchases', unread: true },
      { id: 'a4', tone: 'info', title: 'Draft invoice ready', detail: 'AT-26-0149 (₹13,098) for Shakti Fabricators is waiting to issue.', time: 'Today', module: 'invoices', unread: false },
    ],
  },
  mehta: {
    business: {
      id: 'mehta',
      name: 'Mehta Hardware',
      city: 'Surat',
      currency: 'INR',
      gstin: '24AAECM9124K1Z8',
      invoicePrefix: 'MH-26',
      defaultTaxRate: 18,
      industry: 'Tools, Locks & Architectural Hardware',
    },
    customers: [
      { id: 'mc1', name: 'Diamond City Homes', contact: 'Bhavesh Desai', phone: '+91 98251 88101', email: 'bhavesh@dchomes.in', city: 'Surat', creditLimit: 250000, createdAt: '2026-03-10' },
      { id: 'mc2', name: 'Tapi Woodcraft Studio', contact: 'Ritika Jain', phone: '+91 98982 11904', email: 'ritika@tapiwood.in', city: 'Surat', creditLimit: 180000, createdAt: '2026-05-22' },
      { id: 'mc3', name: 'Navsari Builders Co.', contact: 'Parth Modi', phone: '+91 97270 55421', email: 'accounts@navsaribuild.in', city: 'Navsari', creditLimit: 220000, createdAt: '2026-07-08' },
      { id: 'mc4', name: 'Rander Interior Hub', contact: 'Imran Shaikh', phone: '+91 98244 61209', email: 'imran@randerhub.in', city: 'Surat', creditLimit: 140000, createdAt: '2026-08-30' },
      { id: 'mc5', name: 'Vapi Industrial Park', contact: 'Suresh Nair', phone: '+91 99099 44123', email: 'stores@vapipark.in', city: 'Vapi', creditLimit: 300000, createdAt: '2026-10-12' },
    ],
    suppliers: [
      { id: 'ms1', name: 'Godrej Locking Systems', contact: 'Ashok Verma', phone: '+91 22 2518 8010', email: 'dealer@godrejlocks.in', city: 'Mumbai', paymentTerms: 'Net 30' },
      { id: 'ms2', name: 'Hettich West Distribution', contact: 'Neha Kapoor', phone: '+91 261 224 9001', email: 'west@hettichdist.in', city: 'Surat', paymentTerms: 'Net 21' },
      { id: 'ms3', name: 'Bosch Power Tools Hub', contact: 'Kunal Shah', phone: '+91 79 4088 2211', email: 'orders@boschhub.in', city: 'Ahmedabad', paymentTerms: 'Net 15' },
      { id: 'ms4', name: 'Royal Brass Fittings', contact: 'Devendra Patel', phone: '+91 288 256 7710', email: 'sales@royalbrass.in', city: 'Jamnagar', paymentTerms: 'Net 30' },
    ],
    products: [
      { id: 'mp1', sku: 'HW-LCK-MORT', name: 'Mortise Door Lock Set (SS)', category: 'Locks', unitPrice: 1890, costPrice: 1320, taxRate: 18, stock: 42, threshold: 15, unit: 'Set' },
      { id: 'mp2', sku: 'HW-HNG-SC', name: 'Soft-Close Concealed Hinge Pair', category: 'Fittings', unitPrice: 340, costPrice: 225, taxRate: 18, stock: 14, threshold: 40, unit: 'Pair' },
      { id: 'mp3', sku: 'HW-DRL-13', name: '13mm Impact Drill Kit', category: 'Power Tools', unitPrice: 4650, costPrice: 3590, taxRate: 18, stock: 9, threshold: 10, unit: 'Kit' },
      { id: 'mp4', sku: 'HW-HDL-BR', name: 'Brushed Brass Cabinet Handle 160mm', category: 'Handles', unitPrice: 280, costPrice: 175, taxRate: 18, stock: 210, threshold: 50, unit: 'Pcs' },
      { id: 'mp5', sku: 'HW-SLD-18', name: '18" Telescopic Drawer Channel', category: 'Fittings', unitPrice: 520, costPrice: 360, taxRate: 18, stock: 0, threshold: 25, unit: 'Pair' },
      { id: 'mp6', sku: 'HW-CLD-DR', name: 'Hydraulic Door Closer (60kg)', category: 'Locks', unitPrice: 1450, costPrice: 1010, taxRate: 18, stock: 26, threshold: 12, unit: 'Unit' },
      { id: 'mp7', sku: 'HW-SCR-SS', name: 'SS Wood Screw Box (200 pcs)', category: 'Fasteners', unitPrice: 390, costPrice: 240, taxRate: 12, stock: 88, threshold: 25, unit: 'Box' },
    ],
    invoices: [
      { id: 'mi1', number: 'MH-26-0084', customerId: 'mc1', customerName: 'Diamond City Homes', date: '2026-12-22', dueDate: '2027-01-06', items: [{ productId: 'mp1', productName: 'Mortise Door Lock Set (SS)', qty: 18, unitPrice: 1890, taxRate: 18 }], subtotal: 34020, tax: 6124, total: 40144, paidAmount: 40144, status: 'Paid' },
      { id: 'mi2', number: 'MH-26-0083', customerId: 'mc2', customerName: 'Tapi Woodcraft Studio', date: '2026-12-20', dueDate: '2027-01-04', items: [{ productId: 'mp4', productName: 'Brushed Brass Cabinet Handle 160mm', qty: 80, unitPrice: 280, taxRate: 18 }], subtotal: 22400, tax: 4032, total: 26432, paidAmount: 10000, status: 'Partial' },
      { id: 'mi3', number: 'MH-26-0082', customerId: 'mc5', customerName: 'Vapi Industrial Park', date: '2026-12-16', dueDate: '2026-12-31', items: [{ productId: 'mp3', productName: '13mm Impact Drill Kit', qty: 8, unitPrice: 4650, taxRate: 18 }], subtotal: 37200, tax: 6696, total: 43896, paidAmount: 0, status: 'Unpaid' },
      { id: 'mi4', number: 'MH-26-0081', customerId: 'mc3', customerName: 'Navsari Builders Co.', date: '2026-12-12', dueDate: '2026-12-27', items: [{ productId: 'mp6', productName: 'Hydraulic Door Closer (60kg)', qty: 16, unitPrice: 1450, taxRate: 18 }], subtotal: 23200, tax: 4176, total: 27376, paidAmount: 27376, status: 'Paid' },
      { id: 'mi5', number: 'MH-26-0080', customerId: 'mc4', customerName: 'Rander Interior Hub', date: '2026-12-07', dueDate: '2026-12-22', items: [{ productId: 'mp2', productName: 'Soft-Close Concealed Hinge Pair', qty: 50, unitPrice: 340, taxRate: 18 }], subtotal: 17000, tax: 3060, total: 20060, paidAmount: 20060, status: 'Paid' },
      { id: 'mi6', number: 'MH-26-0079', customerId: 'mc1', customerName: 'Diamond City Homes', date: '2026-11-28', dueDate: '2026-12-13', items: [{ productId: 'mp3', productName: '13mm Impact Drill Kit', qty: 6, unitPrice: 4650, taxRate: 18 }], subtotal: 27900, tax: 5022, total: 32922, paidAmount: 32922, status: 'Paid' },
      { id: 'mi7', number: 'MH-26-0078', customerId: 'mc2', customerName: 'Tapi Woodcraft Studio', date: '2026-11-15', dueDate: '2026-11-30', items: [{ productId: 'mp1', productName: 'Mortise Door Lock Set (SS)', qty: 12, unitPrice: 1890, taxRate: 18 }], subtotal: 22680, tax: 4082, total: 26762, paidAmount: 26762, status: 'Paid' },
      { id: 'mi8', number: 'MH-26-0085', customerId: 'mc4', customerName: 'Rander Interior Hub', date: '2026-12-22', dueDate: '2027-01-06', items: [{ productId: 'mp7', productName: 'SS Wood Screw Box (200 pcs)', qty: 20, unitPrice: 390, taxRate: 12 }], subtotal: 7800, tax: 936, total: 8736, paidAmount: 0, status: 'Draft' },
    ],
    purchases: [
      { id: 'mpo1', number: 'MPO-26-041', supplierId: 'ms2', supplierName: 'Hettich West Distribution', date: '2026-12-19', total: 42500, paidAmount: 20000, orderedQty: 120, receivedQty: 60, status: 'Partial', summary: 'Concealed hinges & drawer channels' },
      { id: 'mpo2', number: 'MPO-26-040', supplierId: 'ms1', supplierName: 'Godrej Locking Systems', date: '2026-12-14', total: 52800, paidAmount: 52800, orderedQty: 40, receivedQty: 40, status: 'Received', summary: 'Mortise lock sets (SS)' },
      { id: 'mpo3', number: 'MPO-26-039', supplierId: 'ms3', supplierName: 'Bosch Power Tools Hub', date: '2026-12-09', total: 35900, paidAmount: 0, orderedQty: 10, receivedQty: 0, status: 'Ordered', summary: '13mm Impact Drill Kits' },
      { id: 'mpo4', number: 'MPO-26-038', supplierId: 'ms4', supplierName: 'Royal Brass Fittings', date: '2026-11-22', total: 26250, paidAmount: 26250, orderedQty: 150, receivedQty: 150, status: 'Received', summary: 'Brushed brass cabinet handles' },
    ],
    payments: [
      { id: 'mpay1', ref: 'MRCPT-192', date: '2026-12-22', partyName: 'Diamond City Homes', type: 'Incoming', method: 'UPI', amount: 40144, allocation: 'MH-26-0084', status: 'Completed' },
      { id: 'mpay2', ref: 'MRCPT-191', date: '2026-12-20', partyName: 'Tapi Woodcraft Studio', type: 'Incoming', method: 'Bank Transfer', amount: 10000, allocation: 'MH-26-0083 (part)', status: 'Completed' },
      { id: 'mpay3', ref: 'MPYMT-088', date: '2026-12-19', partyName: 'Hettich West Distribution', type: 'Outgoing', method: 'Bank Transfer', amount: 20000, allocation: 'MPO-26-041 (part)', status: 'Completed' },
      { id: 'mpay4', ref: 'MRCPT-190', date: '2026-12-13', partyName: 'Navsari Builders Co.', type: 'Incoming', method: 'Bank Transfer', amount: 27376, allocation: 'MH-26-0081', status: 'Completed' },
      { id: 'mpay5', ref: 'MPYMT-087', date: '2026-12-14', partyName: 'Godrej Locking Systems', type: 'Outgoing', method: 'Bank Transfer', amount: 52800, allocation: 'MPO-26-040', status: 'Completed' },
    ],
    expenses: [
      { id: 'me1', number: 'MEXP-26-044', date: '2026-12-21', category: 'Rent', vendor: 'Ring Road Plaza', note: 'Showroom monthly rent', amount: 28000, status: 'Posted' },
      { id: 'me2', number: 'MEXP-26-043', date: '2026-12-18', category: 'Payroll', vendor: 'Store Team', note: 'Staff salaries', amount: 42000, status: 'Posted' },
      { id: 'me3', number: 'MEXP-26-042', date: '2026-12-15', category: 'Utilities', vendor: 'DGVCL Power', note: 'Showroom electricity', amount: 5400, status: 'Posted' },
      { id: 'me4', number: 'MEXP-26-041', date: '2026-12-10', category: 'Logistics', vendor: 'Surat Local Tempo', note: 'Bulk door-closer drop', amount: 2200, status: 'Posted' },
      { id: 'me5', number: 'MEXP-26-040', date: '2026-11-29', category: 'Marketing', vendor: 'Local Signage', note: 'Display board update', amount: 7500, status: 'Posted' },
      { id: 'me6', number: 'MEXP-26-045', date: '2026-12-22', category: 'Supplies', vendor: 'Paper & Bags Co.', note: 'Counter carry bags (draft)', amount: 1850, status: 'Draft' },
    ],
    team: [
      { id: 'mt1', name: 'Priya Sharma', email: 'multi@demo.local', role: 'manager', modules: ROLE_MODULES.manager, status: 'Active', lastActive: 'Just now' },
      { id: 'mt2', name: 'Siddharth Mehta', email: 'siddharth@mehtahw.in', role: 'owner', modules: ROLE_MODULES.owner, status: 'Active', lastActive: '42 mins ago' },
      { id: 'mt3', name: 'Kavita Rana', email: 'kavita@mehtahw.in', role: 'sales', modules: ROLE_MODULES.sales, status: 'Active', lastActive: '2 hours ago' },
    ],
    alerts: [
      { id: 'ma1', tone: 'danger', title: '1 product out of stock', detail: '18" Telescopic Drawer Channel is at 0 pairs.', time: '22m ago', module: 'inventory', unread: true },
      { id: 'ma2', tone: 'warning', title: '2 items low on stock', detail: 'Soft-Close Hinge and 13mm Impact Drill Kit below threshold.', time: '3h ago', module: 'inventory', unread: true },
    ],
  },
};

export function getRangeStart(range: DateRangeKey, customStart?: string): string {
  if (range === 'custom' && customStart) return customStart;
  switch (range) {
    case 'today':
      return '2026-12-22';
    case 'week':
      return '2026-12-16';
    case 'month':
      return '2026-12-01';
    case 'quarter':
    default:
      return '2026-10-01';
  }
}

export function getRangeLabel(range: DateRangeKey): string {
  switch (range) {
    case 'today':
      return 'Today';
    case 'week':
      return 'Last 7 days';
    case 'month':
      return 'This month';
    case 'quarter':
      return 'This quarter';
    case 'custom':
      return 'Custom range';
  }
}
