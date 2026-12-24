import { PermissionsPanel } from '../../components/PermissionsPanel';
import React, { useMemo, useState } from 'react';
import { DashIcon } from '../components/IconsDash';
import { RiseHeading, SplitStatusBar, StockRing, ExpenseBars, SalesAreaChart } from '../components/MotionPrimitives';
import { ScrollSection } from '../components/ScrollReveal';
import { ProductThumb, QrCodeSvg } from '../components/ProductVisual';
import { UpiQrCode } from '../components/UpiQrCode';
import { buildUpiUri, detectUpiProvider, isValidUpiId } from '../utils/upiQr';
import { DangerZonePanel } from '../../pages/DangerZonePanel';
import { ALL_MODULES, ROLE_LABEL, ROLE_MODULES } from '../data/demoData';
import { downloadCSV, formatINR, formatShortDate, getInitials } from '../utils/format';
import { printInvoicePdf } from '../utils/invoicePdf';
import { printReportPdf } from '../utils/reportPdf';
import { PaginationBar } from '../components/PaginationBar';
import type {
  Business,
  BusinessDataset,
  Customer,
  CustomerProfilePayload,
  InventoryMovement,
  InventoryMovementType,
  Invoice,
  ModuleId,
  Product,
  QuickActionKind,
  RoleKey,
  Supplier,
} from '../types';
import { workspaceApi } from '../../lib/workspaceApi';

interface Props {
  module: Exclude<ModuleId, 'dashboard'>;
  dataset: BusinessDataset;
  role: RoleKey;
  isLive?: boolean;
  theme?: 'light' | 'dark';
  onThemeChange?: (next: 'light' | 'dark') => void;
  globalSearch: string;
  onOpenAction: (kind: QuickActionKind) => void;
  onEditCustomer?: (c: Customer) => void;
  onArchiveCustomer?: (id: string) => void;
  onRestoreCustomer?: (id: string) => void;
  onAddSupplier?: (s: Partial<Supplier>) => void;
  onUpdateSupplier?: (id: string, patch: Partial<Supplier>) => void;
  onArchiveSupplier?: (id: string) => void;
  onRestoreSupplier?: (id: string) => void;
  onIssueInvoice: (id: string, warehouseId?: string) => void;
  onCancelInvoice?: (id: string, reason?: string) => void;
  onDeleteDraftInvoice?: (id: string) => void;
  onQuickPayInvoice?: (id: string) => void;
  onAdjustStock?: (id: string, delta: number, reason?: string, type?: InventoryMovementType, warehouseId?: string) => void;
  onToggleProductActive?: (id: string, active: boolean) => void;
  onReceivePurchase: (id: string, mode: 'partial' | 'full', warehouseId?: string) => void;
  onOrderPurchase?: (id: string) => void;
  onCancelPurchase?: (id: string) => void;
  onPostExpense: (id: string) => void;
  onReversePayment: (id: string) => void;
  onToggleMemberStatus: (id: string) => void;
  onUpdateBusiness: (patch: Partial<Business>) => Promise<void> | void;
  onRefreshWorkspace?: () => Promise<void> | void;
  onAddMasterData?: (kind: 'CATEGORY' | 'UNIT' | 'PAYMENT_METHOD' | 'EXPENSE_CATEGORY', value: string) => void;
  onDeleteMasterData?: (id: string) => void;
}

const badgeClass = (s: string) => {
  if (['Paid', 'Received', 'Completed', 'Posted', 'Active'].includes(s)) return 'erp-badge--ok';
  if (['Partial', 'Ordered', 'Invited'].includes(s)) return 'erp-badge--warn';
  if (['Unpaid', 'Overdue', 'Cancelled', 'Reversed', 'Suspended', 'Out of stock'].includes(s)) return 'erp-badge--bad';
  return 'erp-badge--muted';
};

const stampClass = (s: string) => {
  if (s === 'Paid') return 'erp-paper__stamp--ok';
  if (s === 'Partial') return 'erp-paper__stamp--warn';
  if (s === 'Unpaid') return 'erp-paper__stamp--bad';
  return 'erp-paper__stamp--muted';
};

export function ModulesView({
  module,
  dataset,
  role,
  isLive = false,
  theme = 'light',
  onThemeChange,
  globalSearch,
  onOpenAction,
  onEditCustomer,
  onArchiveCustomer,
  onRestoreCustomer,
  onAddSupplier,
  onUpdateSupplier,
  onArchiveSupplier,
  onRestoreSupplier,
  onIssueInvoice,
  onCancelInvoice,
  onDeleteDraftInvoice,
  onQuickPayInvoice,
  onAdjustStock,
  onToggleProductActive,
  onReceivePurchase,
  onOrderPurchase,
  onCancelPurchase,
  onPostExpense,
  onReversePayment,
  onToggleMemberStatus,
  onUpdateBusiness,
  onRefreshWorkspace,
  onAddMasterData,
  onDeleteMasterData,
}: Props) {
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [reportTab, setReportTab] = useState<'sales' | 'purchases' | 'inventory' | 'receivables' | 'payables' | 'expenses'>('sales');
  const [printInv, setPrintInv] = useState<Invoice | null>(null);
  const [hoverInvId, setHoverInvId] = useState<string | null>(null);
  const [hoverCustId, setHoverCustId] = useState<string | null>(null);
  const [hoverSupId, setHoverSupId] = useState<string | null>(null);
  const [supDetailTab, setSupDetailTab] = useState<'purchases' | 'payments'>('purchases');
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSup, setEditingSup] = useState<Supplier | null>(null);
  const [supForm, setSupForm] = useState({ name: '', contact: '', phone: '', email: '', address: '', city: '', gstin: '', paymentTerms: 'Net 30', openingBalance: '0', notes: '' });
  const [supErr, setSupErr] = useState('');
  const [custDetailTab, setCustDetailTab] = useState<'ledger' | 'invoices' | 'receipts'>('ledger');
  const [custProfile, setCustProfile] = useState<CustomerProfilePayload | null>(null);
  const [custProfileLoading, setCustProfileLoading] = useState(false);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [movementsTotal, setMovementsTotal] = useState(0);
  // Live invoice list is paged by the server (one page at a time) instead of slicing the full workspace.
  const [liveInvoicePage, setLiveInvoicePage] = useState<{ items: Invoice[]; total: number } | null>(null);
  const [liveProductPage, setLiveProductPage] = useState<{ items: Product[]; total: number } | null>(null);
  const [liveCustomerPage, setLiveCustomerPage] = useState<{ items: Record<string, any>[]; total: number } | null>(null);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortKey, setSortKey] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const sortArrow = (key: string) => (sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ' ↕');

  const sortList = <T,>(list: T[], getter: (item: T) => string | number) => {
    if (!sortKey) return list;
    return [...list].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv), 'en-IN', { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  };
  const [adjustType, setAdjustType] = useState<InventoryMovementType>('MANUAL_ADJUSTMENT');
  const [adjustReason, setAdjustReason] = useState('');
  const [bizAllowNegative, setBizAllowNegative] = useState(Boolean(dataset.business.allowNegativeStock));

  React.useEffect(() => {
    setPage(1);
    setSortKey('');
  }, [module, statusFilter, categoryFilter, globalSearch]);

  React.useEffect(() => {
    setBizAllowNegative(Boolean(dataset.business.allowNegativeStock));
    setBizNameDraft(dataset.business.name);
    setBizCityDraft(dataset.business.city);
    setBizGstinDraft(dataset.business.gstin || '');
    setBizPrefixDraft(dataset.business.invoicePrefix);
    setBizTaxDraft(String(dataset.business.defaultTaxRate));
    setPoPrefixDraft(dataset.business.poPrefix || 'PO-26');
    setPayTermsDraft(dataset.business.paymentTerms || 'Net 15');
    setBizAddressDraft(dataset.business.address || '');
    setBizPhoneDraft(dataset.business.phone || '');
    setBizCurrencyDraft(dataset.business.currency || 'INR');
    setBizTimezoneDraft(dataset.business.timezone || 'Asia/Kolkata');
    setBizTaxLabelDraft(dataset.business.taxLabel || 'GST');
    setBizInvNextDraft(String(dataset.business.invoiceNextNumber ?? 1));
    setBizInvFooterDraft(dataset.business.invoiceFooter || '');
    setBizMinStockDraft(String(dataset.business.defaultLowStockThreshold ?? 5));
    setBizLogoDraft(dataset.business.logoUrl || '');
    setPayUpiDraft(dataset.business.upiId || '');
    setPayBankNameDraft(dataset.business.bankName || '');
    setPayBankAcctNameDraft(dataset.business.bankAccountName || '');
    setPayBankAcctNoDraft(dataset.business.bankAccountNo || '');
    setPayBankIfscDraft(dataset.business.bankIfsc || '');
    setPayRzpKeyDraft(dataset.business.razorpayKeyId || '');
    setPayAutoQrDraft(dataset.business.autoPayQrOnInvoice !== false);
    setPayAutoSettleDraft(Boolean(dataset.business.autoMarkPaidOnWebhook));
    // Only reset drafts when switching businesses — never wipe unsaved edits on background 15s/focus refresh!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataset.business.id]);

  React.useEffect(() => {
    if ((module !== 'inventory' && module !== 'products') || !isLive) return;
    let active = true;
    setMovementsLoading(true);
    workspaceApi
      .loadMovements({ page, pageSize })
      .then((res: { movements?: InventoryMovement[]; pagination?: { total: number } }) => {
        if (active) {
          setMovements(res.movements || []);
          setMovementsTotal(res.pagination?.total ?? (res.movements?.length || 0));
        }
      })
      .catch(() => {
        if (active) {
          setMovements([]);
          setMovementsTotal(0);
        }
      })
      .finally(() => {
        if (active) setMovementsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [module, isLive, dataset.products, statusFilter, page, pageSize]);

  React.useEffect(() => {
    if (module !== 'invoices' || !isLive || statusFilter === 'Overdue') return;
    let active = true;
    const serverStatus = ({ Paid: 'PAID', Unpaid: 'UNPAID', Partial: 'PARTIAL', Draft: 'DRAFT', Cancelled: 'CANCELLED' } as Record<string, string>)[statusFilter] || '';
    workspaceApi
      .listInvoices({ page, pageSize, status: serverStatus, search: globalSearch.trim() })
      .then((res: { invoices: Invoice[]; pagination: { total: number } }) => {
        if (active) setLiveInvoicePage({ items: res.invoices, total: res.pagination.total });
      })
      .catch(() => {
        if (active) setLiveInvoicePage(null);
      });
    return () => {
      active = false;
    };
  }, [module, isLive, statusFilter, page, pageSize, globalSearch, dataset.invoices]);

  React.useEffect(() => {
    if (module !== 'products' || !isLive) return;
    let active = true;
    const serverStatus = ({ Inactive: 'inactive', Low: 'low_stock', Out: 'out_of_stock', OK: 'in_stock' } as Record<string, string>)[statusFilter] || '';
    workspaceApi
      .listProducts({ page, pageSize, status: serverStatus || 'all', category: categoryFilter === 'All' ? '' : categoryFilter, search: globalSearch.trim() })
      .then((res: { products: Product[]; pagination: { total: number } }) => {
        if (active) setLiveProductPage({ items: res.products, total: res.pagination.total });
      })
      .catch(() => {
        if (active) setLiveProductPage(null);
      });
    return () => {
      active = false;
    };
  }, [module, isLive, statusFilter, categoryFilter, page, pageSize, globalSearch, dataset.products]);

  React.useEffect(() => {
    if (module !== 'customers' || !isLive) return;
    let active = true;
    const serverStatus = ({ Due: 'due', Settled: 'settled', Archived: 'archived' } as Record<string, string>)[statusFilter] || 'active';
    workspaceApi
      .listCustomers({ page, pageSize, status: serverStatus, search: globalSearch.trim() })
      .then((res: { customers: Record<string, any>[]; pagination: { total: number } }) => {
        if (active) setLiveCustomerPage({ items: res.customers, total: res.pagination.total });
      })
      .catch(() => {
        if (active) setLiveCustomerPage(null);
      });
    return () => {
      active = false;
    };
  }, [module, isLive, statusFilter, page, pageSize, globalSearch, dataset.customers, dataset.invoices, dataset.payments]);

  React.useEffect(() => {
    if (module !== 'customers' || !isLive) return;
    const targetId = hoverCustId || dataset.customers[0]?.id;
    if (!targetId) {
      setCustProfile(null);
      return;
    }
    let active = true;
    setCustProfileLoading(true);
    workspaceApi
      .getCustomerProfile(targetId)
      .then((res: CustomerProfilePayload) => {
        if (active) setCustProfile(res);
      })
      .catch(() => {
        if (active) setCustProfile(null);
      })
      .finally(() => {
        if (active) setCustProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [module, isLive, hoverCustId, dataset.customers, dataset.invoices.length, dataset.payments.length]);
  const [hoverProdId, setHoverProdId] = useState<string | null>(null);
  const [hoverPoId, setHoverPoId] = useState<string | null>(null);
  const [hoverPayId, setHoverPayId] = useState<string | null>(null);
  const [hoverExpId, setHoverExpId] = useState<string | null>(null);
  const [expCatFilter, setExpCatFilter] = useState<string>('All');

  const [bizNameDraft, setBizNameDraft] = useState(dataset.business.name);
  const [bizCityDraft, setBizCityDraft] = useState(dataset.business.city);
  const [bizGstinDraft, setBizGstinDraft] = useState(dataset.business.gstin || '');
  const [bizPrefixDraft, setBizPrefixDraft] = useState(dataset.business.invoicePrefix);
  const [bizTaxDraft, setBizTaxDraft] = useState(String(dataset.business.defaultTaxRate));
  const [poPrefixDraft, setPoPrefixDraft] = useState(dataset.business.poPrefix || 'PO-26');
  const [payTermsDraft, setPayTermsDraft] = useState(dataset.business.paymentTerms || 'Net 15');
  const [bizAddressDraft, setBizAddressDraft] = useState(dataset.business.address || '');
  const [bizPhoneDraft, setBizPhoneDraft] = useState(dataset.business.phone || '');
  const [bizCurrencyDraft, setBizCurrencyDraft] = useState(dataset.business.currency || 'INR');
  const [bizTimezoneDraft, setBizTimezoneDraft] = useState(dataset.business.timezone || 'Asia/Kolkata');
  const [bizTaxLabelDraft, setBizTaxLabelDraft] = useState(dataset.business.taxLabel || 'GST');
  const [bizInvNextDraft, setBizInvNextDraft] = useState(String(dataset.business.invoiceNextNumber ?? 1));
  const [bizInvFooterDraft, setBizInvFooterDraft] = useState(dataset.business.invoiceFooter || '');
  const [bizMinStockDraft, setBizMinStockDraft] = useState(String(dataset.business.defaultLowStockThreshold ?? 5));
  const [bizLogoDraft, setBizLogoDraft] = useState(dataset.business.logoUrl || '');
  const [bizLogoErr, setBizLogoErr] = useState('');
  const [fbKind, setFbKind] = useState<'REVIEW' | 'COMPLAINT'>('REVIEW');
  const [fbRating, setFbRating] = useState(5);
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbNotice, setFbNotice] = useState('');
  const [fbError, setFbError] = useState('');
  const [fbSending, setFbSending] = useState(false);
  const [payUpiDraft, setPayUpiDraft] = useState(dataset.business.upiId || '');
  const [payBankNameDraft, setPayBankNameDraft] = useState(dataset.business.bankName || '');
  const [payBankAcctNameDraft, setPayBankAcctNameDraft] = useState(dataset.business.bankAccountName || '');
  const [payBankAcctNoDraft, setPayBankAcctNoDraft] = useState(dataset.business.bankAccountNo || '');
  const [payBankIfscDraft, setPayBankIfscDraft] = useState(dataset.business.bankIfsc || '');
  const [payRzpKeyDraft, setPayRzpKeyDraft] = useState(dataset.business.razorpayKeyId || '');
  const [payAutoQrDraft, setPayAutoQrDraft] = useState(dataset.business.autoPayQrOnInvoice !== false);
  const [payAutoSettleDraft, setPayAutoSettleDraft] = useState(Boolean(dataset.business.autoMarkPaidOnWebhook));
  const [payCfgState, setPayCfgState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [payCfgMsg, setPayCfgMsg] = useState('');
  const payAutoSaveInitRef = React.useRef(true);
  const [upiModal, setUpiModal] = useState<{
    inv: Invoice;
    upiId: string;
    provider: string;
    upiUri: string;
    amount: string;
    utr: string;
    busy: boolean;
    error: string;
  } | null>(null);

  const savePaymentConfig = React.useCallback(async (patch: {
    upiId: string;
    bankName: string;
    bankAccountName: string;
    bankAccountNo: string;
    bankIfsc: string;
    razorpayKeyId: string;
    autoPayQrOnInvoice: boolean;
    autoMarkPaidOnWebhook: boolean;
  }) => {
    const cleanUpi = patch.upiId.trim();
    if (cleanUpi && !isValidUpiId(cleanUpi)) {
      setPayCfgState('error');
      setPayCfgMsg('Enter a valid UPI ID (e.g. name@ybl, name@okaxis, name@paytm).');
      return;
    }
    const cleanIfsc = patch.bankIfsc.trim().toUpperCase();
    if (cleanIfsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      setPayCfgState('error');
      setPayCfgMsg('Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
      return;
    }
    setPayCfgState('saving');
    setPayCfgMsg('');
    try {
      await onUpdateBusiness({
        upiId: cleanUpi,
        bankName: patch.bankName.trim(),
        bankAccountName: patch.bankAccountName.trim(),
        bankAccountNo: patch.bankAccountNo.trim(),
        bankIfsc: cleanIfsc,
        razorpayKeyId: patch.razorpayKeyId.trim(),
        autoPayQrOnInvoice: patch.autoPayQrOnInvoice,
        autoMarkPaidOnWebhook: patch.autoMarkPaidOnWebhook,
      });
      setPayCfgState('saved');
      setPayCfgMsg('Auto-saved to workspace.');
    } catch (err: any) {
      setPayCfgState('error');
      setPayCfgMsg(err?.message || 'Could not save payment details. Check format and retry.');
    }
  }, [onUpdateBusiness]);

  // Real-time debounced auto-save when user updates PhonePe / UPI / Bank / Auto-collection fields in Settings
  React.useEffect(() => {
    if (module !== 'settings') {
      payAutoSaveInitRef.current = true;
      return;
    }
    if (payAutoSaveInitRef.current) {
      payAutoSaveInitRef.current = false;
      return;
    }
    const same =
      payUpiDraft.trim() === (dataset.business.upiId || '') &&
      payBankNameDraft.trim() === (dataset.business.bankName || '') &&
      payBankAcctNameDraft.trim() === (dataset.business.bankAccountName || '') &&
      payBankAcctNoDraft.trim() === (dataset.business.bankAccountNo || '') &&
      payBankIfscDraft.trim().toUpperCase() === (dataset.business.bankIfsc || '').toUpperCase() &&
      payRzpKeyDraft.trim() === (dataset.business.razorpayKeyId || '') &&
      payAutoQrDraft === (dataset.business.autoPayQrOnInvoice !== false) &&
      payAutoSettleDraft === Boolean(dataset.business.autoMarkPaidOnWebhook);
    if (same) return;

    const timer = window.setTimeout(() => {
      void savePaymentConfig({
        upiId: payUpiDraft,
        bankName: payBankNameDraft,
        bankAccountName: payBankAcctNameDraft,
        bankAccountNo: payBankAcctNoDraft,
        bankIfsc: payBankIfscDraft,
        razorpayKeyId: payRzpKeyDraft,
        autoPayQrOnInvoice: payAutoQrDraft,
        autoMarkPaidOnWebhook: payAutoSettleDraft,
      });
    }, 750);
    return () => window.clearTimeout(timer);
  }, [
    module,
    payUpiDraft,
    payBankNameDraft,
    payBankAcctNameDraft,
    payBankAcctNoDraft,
    payBankIfscDraft,
    payRzpKeyDraft,
    payAutoQrDraft,
    payAutoSettleDraft,
    dataset.business,
    savePaymentConfig,
  ]);
  const [gwStatus, setGwStatus] = useState<{
    razorpayKeyIdEnvConfigured?: boolean;
    razorpayKeySecretConfigured?: boolean;
    razorpayWebhookSecretConfigured?: boolean;
    supportEmailConfigured?: boolean;
    emailProviderConfigured?: boolean;
    webhookPath?: string;
  } | null>(null);
  const [warehousesList, setWarehousesList] = useState<{ id: string; name: string; isDefault: boolean }[]>([]);
  const [selectedOpWh, setSelectedOpWh] = useState('');
  const [payLinkInfo, setPayLinkInfo] = useState<{ invId: string; upiId?: string; upiUri?: string; amount?: number; message?: string; tone?: 'ok' | 'err' } | null>(null);
  const [payLinkBusy, setPayLinkBusy] = useState(false);

  React.useEffect(() => {
    if (module !== 'settings' || !isLive || role !== 'owner') return;
    workspaceApi.getGatewayStatus().then((r: any) => setGwStatus(r)).catch(() => setGwStatus(null));
  }, [module, isLive, role]);

  React.useEffect(() => {
    if (!isLive || !['invoices', 'inventory', 'products', 'purchases'].includes(module)) return;
    let active = true;
    workspaceApi
      .warehousesOverview()
      .then((res: any) => {
        if (!active) return;
        const list = (res?.warehouses || []).map((w: any) => ({ id: w.id, name: w.name, isDefault: Boolean(w.isDefault) }));
        setWarehousesList(list);
        const def = list.find((w: any) => w.isDefault) || list[0];
        if (def) setSelectedOpWh((prev) => prev || def.id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isLive, module]);
  const [newCat, setNewCat] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [newPayMethod, setNewPayMethod] = useState('');
  const [newExpCat, setNewExpCat] = useState('');
  const [bizSaved, setBizSaved] = useState(false);

  const masterCats = (dataset.masterItems || []).filter((m) => m.kind === 'CATEGORY');
  const masterUnits = (dataset.masterItems || []).filter((m) => m.kind === 'UNIT');
  const masterPayMethods = (dataset.masterItems || []).filter((m) => m.kind === 'PAYMENT_METHOD');
  const masterExpCats = (dataset.masterItems || []).filter((m) => m.kind === 'EXPENSE_CATEGORY');
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'danger' | 'warning';
    onConfirm: () => void;
  } | null>(null);

  const q = globalSearch.trim().toLowerCase();
  const match = (s: string) => !q || s.toLowerCase().includes(q);

  const invoices = useMemo(
    () =>
      dataset.invoices.filter((i) => {
        if (!match(i.number) && !match(i.customerName)) return false;
        if (statusFilter === 'Overdue') return Boolean(i.isOverdue);
        return statusFilter === 'All' || i.status === statusFilter;
      }),
    [dataset.invoices, statusFilter, q]
  );

  const useLiveInvoices = isLive && statusFilter !== 'Overdue' && liveInvoicePage !== null;
  const invoiceSource: Invoice[] = useLiveInvoices ? liveInvoicePage!.items : invoices;
  const invoiceSliceStart = useLiveInvoices ? 0 : (page - 1) * pageSize;
  const invoiceSliceEnd = useLiveInvoices ? undefined : page * pageSize;

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(dataset.products.map((p) => p.category)))],
    [dataset.products]
  );

  const products = useMemo(
    () =>
      dataset.products.filter((p) => {
        if (!match(p.name) && !match(p.sku) && !match(p.category)) return false;
        if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
        if (statusFilter === 'Inactive') return p.active === false;
        if (p.active === false && statusFilter !== 'All') return false;
        if (statusFilter === 'Low') return p.stock > 0 && p.stock <= p.threshold;
        if (statusFilter === 'Out') return p.stock <= 0;
        if (statusFilter === 'OK') return p.stock > p.threshold;
        return true;
      }),
    [dataset.products, statusFilter, categoryFilter, q]
  );

  const useLiveProducts = isLive && liveProductPage !== null;
  const productSource: Product[] = useLiveProducts ? liveProductPage!.items : products;
  const productSliceStart = useLiveProducts ? 0 : (page - 1) * pageSize;
  const productSliceEnd = useLiveProducts ? undefined : page * pageSize;


  /* =====================================================================
   * 1. SALES & INVOICES — Split Pane + Live Paper Invoice Preview on Hover
   * ===================================================================== */
  if (module === 'invoices') {
    const validInvoices = dataset.invoices.filter((i) => i.status !== 'Draft' && i.status !== 'Cancelled');
    const totalBilled = validInvoices.reduce((s, i) => s + i.total, 0);
    const totalPaid = validInvoices.reduce((s, i) => s + i.paidAmount, 0);
    const totalDue = Math.max(0, totalBilled - totalPaid);
    const draftCount = dataset.invoices.filter((i) => i.status === 'Draft').length;
    const overdueCount = dataset.invoices.filter((i) => i.isOverdue).length;
    const previewInv = invoices.find((i) => i.id === hoverInvId) || invoices[0] || null;
    const paidPart = dataset.invoices.filter((i) => i.status === 'Paid').reduce((s, i) => s + i.total, 0);
    const partialPart = dataset.invoices.filter((i) => i.status === 'Partial').reduce((s, i) => s + i.total, 0);
    const unpaidPart = dataset.invoices.filter((i) => i.status === 'Unpaid').reduce((s, i) => s + i.total, 0);

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div>
            <RiseHeading text="Sales & Invoices" />
            <p>Hover any row to inspect the live formatted invoice sheet on the right.</p>
          </div>
          <div className="erp-actions-row">
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('invoice')}>
              {DashIcon.plus(15)} Create invoice
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <section className="erp-summary-strip" aria-label="Invoice totals">
          <div className="erp-mini-stat"><span>Total billed</span><strong className="erp-tabular">{formatINR(totalBilled)}</strong><small>{validInvoices.length} issued</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '40ms' }}><span>Collected</span><strong className="erp-tabular" style={{ color: '#047857' }}>{formatINR(totalPaid)}</strong><small>{totalBilled ? Math.round((totalPaid / totalBilled) * 100) : 0}% settled</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '80ms' }}><span>Outstanding</span><strong className="erp-tabular" style={{ color: '#b45309' }}>{formatINR(totalDue)}</strong><small>{overdueCount > 0 ? `${overdueCount} overdue` : 'Receivable balance'}</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '120ms' }}><span>Drafts</span><strong className="erp-tabular">{draftCount}</strong><small>Editable before issue</small></div>
        </section>

        <SplitStatusBar
          segments={[
            { label: 'Paid', value: paidPart, color: '#10B981' },
            { label: 'Partial', value: partialPart, color: '#F59E0B' },
            { label: 'Unpaid', value: unpaidPart, color: '#E11D48' },
          ]}
        />

        <ScrollSection>
          <section className="erp-card" style={{ padding: '14px 16px' }}>
            <div className="erp-card__head" style={{ marginBottom: 6 }}>
              <div>
                <h2>Billing trend</h2>
                <p>Scrub or use arrow keys to inspect invoice totals</p>
              </div>
              <span className="erp-badge erp-badge--info">{dataset.invoices.length - draftCount} issued</span>
            </div>
            <SalesAreaChart
              data={[...dataset.invoices]
                .filter((i) => i.status !== 'Draft')
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((i) => ({ label: formatShortDate(i.date), sales: i.total, expenses: Math.max(0, i.total - i.paidAmount) }))}
              metric="sales"
            />
          </section>
        </ScrollSection>

        <div className="erp-seg-group" role="tablist" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
          {['All', 'Unpaid', 'Partial', 'Overdue', 'Paid', 'Draft', 'Cancelled'].map((tab) => (
            <button key={tab} type="button" role="tab" aria-selected={statusFilter === tab} className={`erp-seg-btn ${statusFilter === tab ? 'erp-seg-btn--active' : ''}`} onClick={() => setStatusFilter(tab)}>
              {tab}
            </button>
          ))}
        </div>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" key={statusFilter} style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'number'} onClick={() => toggleSort('number')}>Invoice{sortArrow('number')}</button></th>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'customer'} onClick={() => toggleSort('customer')}>Customer{sortArrow('customer')}</button></th>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'date'} onClick={() => toggleSort('date')}>Date{sortArrow('date')}</button></th>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'status'} onClick={() => toggleSort('status')}>Status{sortArrow('status')}</button></th>
                    <th className="erp-num"><button type="button" className="erp-sort-btn" data-active={sortKey === 'total'} onClick={() => toggleSort('total')}>Total{sortArrow('total')}</button></th>
                  </tr>
                </thead>
                <tbody>
                  {sortList(invoiceSource, (i) =>
                    sortKey === 'number' ? i.number
                    : sortKey === 'customer' ? i.customerName
                    : sortKey === 'date' ? i.date
                    : sortKey === 'status' ? i.status
                    : i.total
                  ).slice(invoiceSliceStart, invoiceSliceEnd).map((inv) => {
                    const active = previewInv?.id === inv.id;
                    return (
                      <tr
                        key={inv.id}
                        className={`erp-hover-row ${active ? 'erp-hover-row--selected' : ''}`}
                        onMouseEnter={() => setHoverInvId(inv.id)}
                        onClick={() => setHoverInvId(inv.id)}
                      >
                        <td><strong>{inv.number}</strong></td>
                        <td>{inv.customerName}</td>
                        <td>{formatShortDate(inv.date)}</td>
                        <td>
                          <span className={`erp-badge ${badgeClass(inv.isOverdue ? 'Overdue' : inv.status)}`}>
                            {inv.isOverdue ? 'Overdue' : inv.status}
                          </span>
                        </td>
                        <td className="erp-num"><strong>{formatINR(inv.total)}</strong></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} pageSize={pageSize} total={useLiveInvoices ? liveInvoicePage!.total : invoices.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1); }} />
          </section>

          {/* Sticky Live Paper Invoice Preview */}
          <aside className="erp-inspector" aria-label="Invoice live preview">
            {previewInv ? (
              <div key={previewInv.id} className="erp-preview-swap">
                <div className="erp-paper">
                  <div className="erp-paper__top">
                    <div>
                      <strong style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>{dataset.business.name}</strong>
                      <div style={{ fontSize: 11, color: '#64748b' }}>GSTIN {dataset.business.gstin}</div>
                    </div>
                    <span className={`erp-paper__stamp ${stampClass(previewInv.status)}`}>{previewInv.status}</span>
                  </div>

                  <div className="erp-paper__meta">
                    <div><span>Invoice #</span><strong>{previewInv.number}</strong></div>
                    <div><span>Bill to</span><strong>{previewInv.customerName}</strong></div>
                    <div><span>Issue date</span><strong>{formatShortDate(previewInv.date)}</strong></div>
                    <div><span>Due date</span><strong>{formatShortDate(previewInv.dueDate)}</strong></div>
                  </div>

                  <div className="erp-paper__lines">
                    {previewInv.items.map((it, idx) => (
                      <div key={idx} className="erp-paper__line">
                        <div>
                          <strong style={{ fontSize: 12.5 }}>{it.productName}</strong>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{it.qty} × {formatINR(it.unitPrice)} · GST {it.taxRate}%</div>
                        </div>
                        <strong className="erp-tabular">{formatINR(it.qty * it.unitPrice)}</strong>
                      </div>
                    ))}
                  </div>

                  <div className="erp-paper__totals">
                    <div><span style={{ color: '#64748b' }}>Subtotal</span><span className="erp-tabular">{formatINR(previewInv.subtotal)}</span></div>
                    {(previewInv.discount || 0) > 0 && (
                      <div><span style={{ color: '#64748b' }}>Discount</span><span className="erp-tabular" style={{ color: '#047857' }}>-{formatINR(previewInv.discount || 0)}</span></div>
                    )}
                    <div><span style={{ color: '#64748b' }}>Tax ({dataset.business.taxLabel || 'GST'})</span><span className="erp-tabular">{formatINR(previewInv.tax)}</span></div>
                    <div><span style={{ color: '#64748b' }}>Paid</span><span className="erp-tabular" style={{ color: '#047857' }}>{formatINR(previewInv.paidAmount)}</span></div>
                    <div className="erp-paper__grand">
                      <span>Balance due</span>
                      <span className="erp-tabular">{formatINR(Math.max(0, previewInv.total - previewInv.paidAmount))}</span>
                    </div>
                  </div>
                  {previewInv.notes && (
                    <div style={{ marginTop: 8, fontSize: 11.5, color: '#475569' }}>
                      <strong>Notes:</strong> {previewInv.notes}
                    </div>
                  )}
                  {previewInv.cancelReason && (
                    <div style={{ marginTop: 6, fontSize: 11.5, color: '#b91c1c' }}>
                      <strong>Cancelled:</strong> {previewInv.cancelReason}
                    </div>
                  )}
                  {dataset.business.invoiceFooter && (
                    <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed #e2e8f0', fontSize: 11, color: '#64748b', textAlign: 'center' }}>
                      {dataset.business.invoiceFooter}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flexDirection: 'column' }}>
                  {previewInv.status === 'Draft' && warehousesList.length > 1 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <label htmlFor="inv-wh-sel" style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>Dispatch warehouse</label>
                      <select
                        id="inv-wh-sel"
                        className="erp-input"
                        style={{ height: 32, fontSize: 12 }}
                        value={selectedOpWh}
                        onChange={(e) => setSelectedOpWh(e.target.value)}
                      >
                        {warehousesList.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                      </select>
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {previewInv.status === 'Draft' && (
                    <>
                      <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onIssueInvoice(previewInv.id, selectedOpWh || undefined)}>
                        Finalize &amp; issue
                      </button>
                      {onDeleteDraftInvoice && (
                        <button type="button" className="erp-btn erp-btn--sm" style={{ color: '#b91c1c', borderColor: '#fecaca' }} onClick={() => onDeleteDraftInvoice(previewInv.id)}>
                          Delete draft
                        </button>
                      )}
                    </>
                  )}
                  {(previewInv.status === 'Unpaid' || previewInv.status === 'Partial') && (
                    <>
                      {onQuickPayInvoice && (
                        <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onQuickPayInvoice(previewInv.id)}>
                          {DashIcon.check(14)} Mark paid
                        </button>
                      )}
                      {isLive && (
                        <button
                          type="button"
                          className="erp-btn erp-btn--sm"
                          disabled={payLinkBusy}
                          onClick={async () => {
                            setPayLinkBusy(true);
                            setPayLinkInfo(null);
                            try {
                              const res = await workspaceApi.getInvoiceUpiLink(previewInv.id);
                              setUpiModal({
                                inv: previewInv,
                                upiId: res.upiId,
                                provider: res.provider || detectUpiProvider(res.upiId),
                                upiUri: res.upiUri,
                                amount: String(res.amount.toFixed(2)),
                                utr: '',
                                busy: false,
                                error: '',
                              });
                            } catch (err: any) {
                              setPayLinkInfo({ invId: previewInv.id, tone: 'err', message: err?.message || 'Add your PhonePe / UPI ID in Settings → Payments & auto-collection first.' });
                            } finally {
                              setPayLinkBusy(false);
                            }
                          }}
                        >
                          UPI Pay / QR
                        </button>
                      )}
                      {isLive && (
                        <button
                          type="button"
                          className="erp-btn erp-btn--sm"
                          disabled={payLinkBusy}
                          onClick={async () => {
                            setPayLinkBusy(true);
                            try {
                              const link = await workspaceApi.createPaymentLink(previewInv.id);
                              const copied = await navigator.clipboard.writeText(link.url).then(() => true, () => false);
                              setPayLinkInfo({ invId: previewInv.id, tone: 'ok', message: `${copied ? 'Link copied. ' : ''}Send this to the customer to pay ${formatINR(link.amount)}: ${link.url}` });
                            } catch (err: any) {
                              setPayLinkInfo({ invId: previewInv.id, tone: 'err', message: err?.message || 'Could not create the payment link.' });
                            } finally {
                              setPayLinkBusy(false);
                            }
                          }}
                        >
                          Payment link
                        </button>
                      )}
                      {onCancelInvoice && (role === 'owner' || role === 'manager') && (
                        <button type="button" className="erp-btn erp-btn--sm" style={{ color: '#b91c1c', borderColor: '#fecaca' }} onClick={() => onCancelInvoice(previewInv.id, 'Cancelled from Sales & Invoices')}>
                          {DashIcon.x(13)} Cancel
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    className="erp-btn"
                    onClick={() => {
                      if (isLive) {
                        workspaceApi.downloadInvoicePdf(previewInv.id, previewInv.number).catch((e: Error) => window.alert(`Could not create PDF: ${e.message}`));
                        return;
                      }
                      const cust = dataset.customers.find((c) => c.id === previewInv.customerId) || null;
                      const ok = printInvoicePdf(previewInv, dataset.business, cust);
                      if (!ok) setPrintInv(previewInv);
                    }}
                  >
                    {DashIcon.printer(14)} Print / PDF
                  </button>
                  </div>
                  {payLinkInfo && payLinkInfo.invId === previewInv.id && (
                    <div
                      role="status"
                      style={{
                        fontSize: 12,
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: payLinkInfo.tone === 'ok' ? '#f0fdfa' : '#fef2f2',
                        color: payLinkInfo.tone === 'ok' ? '#0f766e' : '#b91c1c',
                        border: `1px solid ${payLinkInfo.tone === 'ok' ? '#99f6e4' : '#fecaca'}`,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>{payLinkInfo.message}</span>
                      {payLinkInfo.upiUri && (
                        <a href={payLinkInfo.upiUri} style={{ fontWeight: 700, color: '#0d9488', textDecoration: 'underline' }}>
                          Open UPI app
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="erp-empty-box"><span>Select or hover an invoice to preview it.</span></div>
            )}
          </aside>
        </div>

        {upiModal && (
          <div className="erp-backdrop" role="dialog" aria-modal="true" onClick={() => setUpiModal(null)}>
            <form
              className="erp-modal"
              style={{ maxWidth: 460 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = Number(upiModal.amount);
                if (!Number.isFinite(amt) || amt <= 0) {
                  setUpiModal((m) => (m ? { ...m, error: 'Enter a valid amount greater than zero.' } : null));
                  return;
                }
                setUpiModal((m) => (m ? { ...m, busy: true, error: '' } : null));
                try {
                  const res = await workspaceApi.confirmInvoiceUpiPayment(upiModal.inv.id, {
                    amount: amt,
                    utr: upiModal.utr.trim() || undefined,
                  });
                  await onRefreshWorkspace?.();
                  setPayLinkInfo({
                    invId: upiModal.inv.id,
                    tone: 'ok',
                    message: `Recorded ${formatINR(res.amount)} via UPI (${res.ref}) · Invoice is now ${res.invoiceStatus}.`,
                  });
                  setUpiModal(null);
                } catch (err: any) {
                  setUpiModal((m) => (m ? { ...m, busy: false, error: err?.message || 'Could not confirm payment.' } : null));
                }
              }}
            >
              <div className="erp-modal__head">
                <div>
                  <h2 style={{ margin: 0 }}>Collect via {upiModal.provider}</h2>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                    {upiModal.inv.number} · {upiModal.inv.customerName}
                  </p>
                </div>
                <button type="button" className="erp-icon-btn" onClick={() => setUpiModal(null)} aria-label="Close">
                  {DashIcon.x(18)}
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '12px 0' }}>
                <UpiQrCode value={upiModal.upiUri} size={172} label={`Scan to pay ${upiModal.inv.number} via ${upiModal.provider}`} />
                <div style={{ textAlign: 'center', fontSize: 12.5 }}>
                  <strong style={{ display: 'block', fontSize: 18, color: '#0f172a' }}>{formatINR(Number(upiModal.amount) || 0)}</strong>
                  <span style={{ color: '#475569' }}>{upiModal.upiId}</span>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Works with PhonePe, Google Pay, Paytm, BHIM &amp; all UPI apps</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <a href={upiModal.upiUri} className="erp-btn erp-btn--sm">Open UPI app</a>
                  <button
                    type="button"
                    className="erp-btn erp-btn--sm"
                    onClick={() => navigator.clipboard?.writeText(upiModal.upiUri).catch(() => {})}
                  >
                    Copy link
                  </button>
                </div>
              </div>
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Confirm received payment (auto-updates ledger)
                </span>
                <div className="erp-form-grid">
                  <div className="erp-field">
                    <label htmlFor="upi-amt">Amount received (₹)</label>
                    <input
                      id="upi-amt"
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="erp-input"
                      value={upiModal.amount}
                      onChange={(e) => setUpiModal((m) => (m ? { ...m, amount: e.target.value } : null))}
                    />
                  </div>
                  <div className="erp-field">
                    <label htmlFor="upi-utr">UTR / Ref # (optional)</label>
                    <input
                      id="upi-utr"
                      className="erp-input"
                      placeholder="12-digit PhonePe/GPay UTR"
                      value={upiModal.utr}
                      onChange={(e) => setUpiModal((m) => (m ? { ...m, utr: e.target.value } : null))}
                    />
                  </div>
                </div>
                {upiModal.error && <span className="erp-form-err" role="alert">{upiModal.error}</span>}
              </div>
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setUpiModal(null)}>Close</button>
                <button type="submit" className="erp-btn erp-btn--primary" disabled={upiModal.busy}>
                  {upiModal.busy ? 'Recording…' : 'Confirm & mark paid'}
                </button>
              </div>
            </form>
          </div>
        )}

        {printInv && (
          <div className="erp-backdrop" role="dialog" aria-modal="true" onClick={() => setPrintInv(null)}>
            <div className="erp-modal" onClick={(e) => e.stopPropagation()}>
              <div className="erp-modal__head">
                <h2>Print · {printInv.number}</h2>
                <button type="button" className="erp-icon-btn" onClick={() => setPrintInv(null)} aria-label="Close">{DashIcon.x(18)}</button>
              </div>
              <div className="erp-paper">
                <div className="erp-paper__top">
                  <div>
                    <strong style={{ fontSize: 16 }}>{dataset.business.name}</strong>
                    {dataset.business.address && <div style={{ fontSize: 11, color: '#64748b' }}>{dataset.business.address}</div>}
                    <div style={{ fontSize: 11, color: '#64748b' }}>
                      {dataset.business.gstin ? `GSTIN ${dataset.business.gstin}` : ''}{dataset.business.phone ? ` · ${dataset.business.phone}` : ''}
                    </div>
                  </div>
                  <span className={`erp-paper__stamp ${stampClass(printInv.status)}`}>{printInv.isOverdue ? 'Overdue' : printInv.status}</span>
                </div>
                <div className="erp-paper__meta">
                  <div><span>Invoice #</span><strong>{printInv.number}</strong></div>
                  <div><span>Customer</span><strong>{printInv.customerName}</strong></div>
                  <div><span>Date</span><strong>{formatShortDate(printInv.date)}</strong></div>
                  <div><span>Due date</span><strong>{formatShortDate(printInv.dueDate)}</strong></div>
                </div>
                <div className="erp-paper__lines">
                  {printInv.items.map((it, idx) => (
                    <div key={idx} className="erp-paper__line">
                      <div>
                        <strong style={{ fontSize: 12.5 }}>{it.productName}</strong>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{it.qty} × {formatINR(it.unitPrice)} · {dataset.business.taxLabel || 'GST'} {it.taxRate}%</div>
                      </div>
                      <strong className="erp-tabular">{formatINR(it.qty * it.unitPrice)}</strong>
                    </div>
                  ))}
                </div>
                <div className="erp-paper__totals">
                  <div><span>Subtotal</span><span className="erp-tabular">{formatINR(printInv.subtotal)}</span></div>
                  {(printInv.discount || 0) > 0 && <div><span>Discount</span><span className="erp-tabular">-{formatINR(printInv.discount || 0)}</span></div>}
                  <div><span>Tax ({dataset.business.taxLabel || 'GST'})</span><span className="erp-tabular">{formatINR(printInv.tax)}</span></div>
                  <div className="erp-paper__grand"><span>Grand total</span><span className="erp-tabular">{formatINR(printInv.total)}</span></div>
                </div>
                {printInv.notes && <div style={{ marginTop: 8, fontSize: 11.5, color: '#475569' }}><strong>Notes:</strong> {printInv.notes}</div>}
                {dataset.business.invoiceFooter && (
                  <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed #e2e8f0', fontSize: 11, color: '#64748b', textAlign: 'center' }}>
                    {dataset.business.invoiceFooter}
                  </div>
                )}
              </div>
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setPrintInv(null)}>Close</button>
                <button
                  type="button"
                  className="erp-btn erp-btn--primary"
                  onClick={() => {
                    if (isLive) {
                      workspaceApi.downloadInvoicePdf(printInv.id, printInv.number).catch((e: Error) => window.alert(`Could not create PDF: ${e.message}`));
                      return;
                    }
                    const cust = dataset.customers.find((c) => c.id === printInv.customerId) || null;
                    printInvoicePdf(printInv, dataset.business, cust);
                  }}
                >
                  {DashIcon.printer(14)} Download / Print PDF
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* =====================================================================
   * 2. CUSTOMERS — Relationship Directory + Live Dossier, Ledger & Credit
   * ===================================================================== */
  if (module === 'customers') {
    const allRows = dataset.customers.map((c) => {
      const custInvoices = dataset.invoices.filter((i) => i.customerId === c.id && i.status !== 'Draft' && i.status !== 'Cancelled');
      const custReceipts = dataset.payments.filter(
        (p) => p.type === 'Incoming' && (p.customerId === c.id || (!p.customerId && p.partyName === c.name))
      );
      const completedReceived = custReceipts
        .filter((p) => p.status === 'Completed')
        .reduce((s, p) => s + p.amount, 0);
      const opening = c.openingBalance || 0;
      const ltv = custInvoices.reduce((s, i) => s + i.total, 0);
      const due = Math.max(0, opening + ltv - completedReceived);
      const utilPct = c.creditLimit > 0 ? Math.min(100, Math.round((due / c.creditLimit) * 100)) : 0;
      return { ...c, custInvoices, custReceipts, completedReceived, opening, ltv, due, utilPct };
    });

    const activeRows = allRows.filter((c) => !c.archived);
    const archivedRows = allRows.filter((c) => c.archived);

    const rows = allRows.filter((c) => {
      const hay = `${c.name} ${c.city} ${c.contact} ${c.phone} ${c.email} ${c.gstin || ''}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (statusFilter === 'Archived') return Boolean(c.archived);
      if (c.archived) return false;
      if (statusFilter === 'Due') return c.due > 0;
      if (statusFilter === 'Settled') return c.due === 0;
      return true;
    });

    // Live workspaces page the table on the server; each row reuses the local ledger when it exists.
    const useLiveCustomers = isLive && liveCustomerPage !== null;
    const customerTableRows = (useLiveCustomers
      ? liveCustomerPage!.items.map((s) => {
          const local = allRows.find((r) => r.id === s.id);
          if (local) return local;
          return {
            ...s,
            due: s.outstandingBalance ?? 0,
            utilPct: s.utilizationPct ?? 0,
            ltv: s.totalBilled ?? 0,
            completedReceived: s.totalReceived ?? 0,
            opening: s.openingBalance ?? 0,
            custInvoices: [],
            custReceipts: [],
          };
        })
      : rows) as typeof allRows;
    const customerSliceStart = useLiveCustomers ? 0 : (page - 1) * pageSize;
    const customerSliceEnd = useLiveCustomers ? undefined : page * pageSize;

    const previewCust = rows.find((c) => c.id === hoverCustId) || rows[0] || null;
    const totalReceivables = activeRows.reduce((s, c) => s + c.due, 0);
    const totalLimit = activeRows.reduce((s, c) => s + c.creditLimit, 0);
    const canArchive = role === 'owner' || role === 'manager';

    // Use live backend ledger when available for the selected customer, else compute locally
    const liveMatch = isLive && previewCust && custProfile?.customer?.id === previewCust.id ? custProfile : null;
    const detailInvoices = liveMatch ? liveMatch.invoices : previewCust?.custInvoices || [];
    const detailReceipts = liveMatch ? liveMatch.receipts : previewCust?.custReceipts || [];
    const detailLedger = (() => {
      if (liveMatch) return liveMatch.transactions;
      if (!previewCust) return [];
      const evs: { id: string; date: string; type: 'OPENING_BALANCE' | 'INVOICE' | 'RECEIPT' | 'REVERSAL'; ref: string; description: string; debit: number; credit: number; status: string }[] = [];
      if (previewCust.opening > 0) {
        evs.push({ id: `op-${previewCust.id}`, date: previewCust.createdAt, type: 'OPENING_BALANCE', ref: 'OPENING', description: 'Opening receivable balance', debit: previewCust.opening, credit: 0, status: 'Posted' });
      }
      for (const inv of previewCust.custInvoices) {
        evs.push({ id: `in-${inv.id}`, date: inv.date, type: 'INVOICE', ref: inv.number, description: `Sales invoice`, debit: inv.total, credit: 0, status: inv.status });
      }
      for (const p of previewCust.custReceipts) {
        evs.push({ id: `rc-${p.id}`, date: p.date, type: p.status === 'Reversed' ? 'REVERSAL' : 'RECEIPT', ref: p.ref, description: `${p.method} · ${p.allocation}`, debit: 0, credit: p.status === 'Completed' ? p.amount : 0, status: p.status });
      }
      evs.sort((a, b) => a.date.localeCompare(b.date));
      let running = 0;
      return evs
        .map((e) => {
          running += e.debit - e.credit;
          return { ...e, runningBalance: running };
        })
        .reverse();
    })();

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div>
            <RiseHeading text="Customers" />
            <p>Manage profiles, opening balances, receipts, and live transaction ledgers.</p>
          </div>
          <div className="erp-actions-row">
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('customer')}>
              {DashIcon.plus(15)} Add customer
            </button>
          </div>
        </div>

        <section className="erp-summary-strip" aria-label="Customer metrics">
          <div className="erp-mini-stat"><span>Active accounts</span><strong className="erp-tabular">{activeRows.length}</strong><small>{archivedRows.length} archived · {new Set(activeRows.map((c) => c.city).filter(Boolean)).size} cities</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '40ms' }}><span>Open receivables</span><strong className="erp-tabular" style={{ color: '#b45309' }}>{formatINR(totalReceivables)}</strong><small>{activeRows.filter((c) => c.due > 0).length} accounts due</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '80ms' }}><span>Credit capacity</span><strong className="erp-tabular">{formatINR(totalLimit)}</strong><small>Combined limit</small></div>
          <div className="erp-mini-stat" style={{ animationDelay: '120ms' }}><span>Utilization</span><strong className="erp-tabular">{totalLimit ? Math.round((totalReceivables / totalLimit) * 100) : 0}%</strong><small>Healthy exposure</small></div>
        </section>

        <div className="erp-seg-group" role="tablist" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
          {[
            { id: 'All', label: `All (${activeRows.length})` },
            { id: 'Due', label: `Balance due (${activeRows.filter((c) => c.due > 0).length})` },
            { id: 'Settled', label: `Settled (${activeRows.filter((c) => c.due === 0).length})` },
            { id: 'Archived', label: `Archived (${archivedRows.length})` },
          ].map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={statusFilter === t.id} className={`erp-seg-btn ${statusFilter === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setStatusFilter(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" key={statusFilter} style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'name'} onClick={() => toggleSort('name')}>Customer{sortArrow('name')}</button></th>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'city'} onClick={() => toggleSort('city')}>City{sortArrow('city')}</button></th>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'util'} onClick={() => toggleSort('util')}>Credit usage{sortArrow('util')}</button></th>
                    <th className="erp-num"><button type="button" className="erp-sort-btn" data-active={sortKey === 'due'} onClick={() => toggleSort('due')}>Balance due{sortArrow('due')}</button></th>
                  </tr>
                </thead>
                <tbody>
                  {sortList(customerTableRows, (c) =>
                    sortKey === 'name' ? c.name
                    : sortKey === 'city' ? c.city || ''
                    : sortKey === 'util' ? c.utilPct
                    : c.due
                  ).slice(customerSliceStart, customerSliceEnd).map((c) => {
                    const active = previewCust?.id === c.id;
                    const barColor = c.utilPct > 65 ? '#EF4444' : c.utilPct > 25 ? '#F59E0B' : '#10B981';
                    return (
                      <tr
                        key={c.id}
                        className={`erp-hover-row ${active ? 'erp-hover-row--selected' : ''}`}
                        onMouseEnter={() => setHoverCustId(c.id)}
                        onClick={() => setHoverCustId(c.id)}
                      >
                        <td>
                          <div className="erp-cust-cell">
                            <span className="erp-cust-avatar">{getInitials(c.name)}</span>
                            <div>
                              <strong>{c.name}</strong>
                              <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                {c.contact}{c.gstin ? ` · ${c.gstin}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>{c.city || '—'}</td>
                        <td style={{ minWidth: 120 }}>
                          <div className="erp-meter-wrap">
                            <div className="erp-meter-track"><div className="erp-meter-fill" style={{ width: `${Math.max(4, c.utilPct)}%`, background: barColor }} /></div>
                            <span style={{ fontSize: 11, color: '#64748b' }}>{c.utilPct}% of {formatINR(c.creditLimit)}</span>
                          </div>
                        </td>
                        <td className="erp-num">
                          <span className={`erp-badge ${c.archived ? 'erp-badge--muted' : c.due > 0 ? 'erp-badge--warn' : 'erp-badge--ok'}`}>
                            {c.archived ? 'Archived' : formatINR(c.due)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {!rows.length && (
                    <tr>
                      <td colSpan={4}>
                        <div className="erp-empty-box"><span>No customers match this filter.</span></div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} pageSize={pageSize} total={useLiveCustomers ? liveCustomerPage!.total : rows.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1); }} />
          </section>

          <aside className="erp-inspector" aria-label="Customer account dossier">
            {previewCust ? (
              <div key={previewCust.id} className="erp-preview-swap">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <span className="erp-cust-avatar erp-cust-avatar--lg">{getInitials(previewCust.name)}</span>
                    <div style={{ minWidth: 0 }}>
                      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {previewCust.name}
                        {previewCust.archived && <span className="erp-badge erp-badge--muted">Archived</span>}
                      </h2>
                      <span style={{ fontSize: 12.5, color: '#64748b' }}>{previewCust.contact}{previewCust.city ? ` · ${previewCust.city}` : ''}</span>
                    </div>
                  </div>
                </div>

                <div className="erp-spec-grid">
                  <div className="erp-spec-box"><span>Opening balance</span><strong className="erp-tabular">{formatINR(previewCust.opening)}</strong></div>
                  <div className="erp-spec-box"><span>Outstanding balance</span><strong className="erp-tabular" style={{ color: previewCust.due > 0 ? '#b45309' : '#047857' }}>{formatINR(liveMatch ? liveMatch.customer.outstandingBalance : previewCust.due)}</strong></div>
                  <div className="erp-spec-box"><span>Lifetime billed</span><strong className="erp-tabular">{formatINR(liveMatch ? liveMatch.customer.totalBilled : previewCust.ltv)}</strong></div>
                  <div className="erp-spec-box"><span>Total received</span><strong className="erp-tabular" style={{ color: '#047857' }}>{formatINR(liveMatch ? liveMatch.customer.totalReceived : previewCust.completedReceived)}</strong></div>
                  <div className="erp-spec-box"><span>Phone</span><strong style={{ fontSize: 12.5 }}>{previewCust.phone || '—'}</strong></div>
                  <div className="erp-spec-box"><span>Email</span><strong style={{ fontSize: 11.5, wordBreak: 'break-all' }}>{previewCust.email || '—'}</strong></div>
                </div>

                {(previewCust.gstin || previewCust.address || previewCust.notes) && (
                  <div className="erp-spec-box" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {previewCust.gstin && <div style={{ fontSize: 12 }}><span style={{ color: '#64748b' }}>GSTIN:</span> <strong>{previewCust.gstin}</strong></div>}
                    {previewCust.address && <div style={{ fontSize: 12 }}><span style={{ color: '#64748b' }}>Address:</span> {previewCust.address}</div>}
                    {previewCust.notes && <div style={{ fontSize: 12, color: '#475569' }}>{previewCust.notes}</div>}
                  </div>
                )}

                <div className="erp-seg-group" role="tablist" style={{ width: '100%' }}>
                  {[
                    { id: 'ledger', label: `Ledger (${detailLedger.length})` },
                    { id: 'invoices', label: `Invoices (${detailInvoices.length})` },
                    { id: 'receipts', label: `Receipts (${detailReceipts.length})` },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={custDetailTab === t.id}
                      className={`erp-seg-btn ${custDetailTab === t.id ? 'erp-seg-btn--active' : ''}`}
                      style={{ flex: 1, fontSize: 11.5 }}
                      onClick={() => setCustDetailTab(t.id as 'ledger' | 'invoices' | 'receipts')}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="erp-list" style={{ maxHeight: 240, overflowY: 'auto' }}>
                  {custProfileLoading && isLive && !liveMatch ? (
                    <div className="erp-empty-box"><span>Loading account ledger...</span></div>
                  ) : custDetailTab === 'ledger' ? (
                    detailLedger.length ? detailLedger.map((tx) => (
                      <div key={tx.id} className="erp-list-row">
                        <div style={{ minWidth: 0 }}>
                          <strong>{tx.ref} · {tx.type.replace('_', ' ')}</strong>
                          <span>{formatShortDate(tx.date)} · {tx.description}</span>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <strong className="erp-tabular" style={{ color: tx.credit > 0 ? '#047857' : tx.debit > 0 ? '#b45309' : '#64748b' }}>
                            {tx.credit > 0 ? `-${formatINR(tx.credit)}` : tx.debit > 0 ? `+${formatINR(tx.debit)}` : '₹0'}
                          </strong>
                          <div style={{ fontSize: 10.5, color: '#64748b' }}>Bal {formatINR(tx.runningBalance)}</div>
                        </div>
                      </div>
                    )) : <div className="erp-empty-box"><span>No transaction history yet.</span></div>
                  ) : custDetailTab === 'invoices' ? (
                    detailInvoices.length ? detailInvoices.map((inv) => (
                      <div key={inv.id} className="erp-list-row">
                        <div><strong>{inv.number}</strong><span>{formatShortDate(inv.date)}</span></div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong className="erp-tabular">{formatINR(inv.total)}</strong>
                          <span className={`erp-badge ${badgeClass(inv.status)}`}>{inv.status}</span>
                        </div>
                      </div>
                    )) : <div className="erp-empty-box"><span>No invoices yet.</span></div>
                  ) : (
                    detailReceipts.length ? detailReceipts.map((rc) => (
                      <div key={rc.id} className="erp-list-row">
                        <div><strong>{rc.ref}</strong><span>{formatShortDate(rc.date)} · {rc.method}</span></div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong className="erp-tabular" style={{ color: rc.status === 'Reversed' ? '#64748b' : '#047857' }}>{formatINR(rc.amount)}</strong>
                          <span className={`erp-badge ${badgeClass(rc.status)}`}>{rc.status}</span>
                        </div>
                      </div>
                    )) : <div className="erp-empty-box"><span>No receipts recorded yet.</span></div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {!previewCust.archived && (
                    <>
                      <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onOpenAction('invoice')}>
                        + Create invoice
                      </button>
                      <button type="button" className="erp-btn" onClick={() => onOpenAction('payment')}>
                        Record payment
                      </button>
                    </>
                  )}
                  {onEditCustomer && (
                    <button type="button" className="erp-btn erp-btn--sm" onClick={() => onEditCustomer(previewCust)}>
                      {DashIcon.edit(13)} Edit
                    </button>
                  )}
                  {canArchive && !previewCust.archived && onArchiveCustomer && (
                    <button
                      type="button"
                      className="erp-btn erp-btn--sm"
                      style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                      onClick={() =>
                        setConfirmAction({
                          title: `Archive ${previewCust.name}?`,
                          message: 'This hides the customer from active lists while keeping all invoices and receipts intact.',
                          confirmLabel: 'Archive customer',
                          tone: 'danger',
                          onConfirm: () => {
                            onArchiveCustomer(previewCust.id);
                            setConfirmAction(null);
                          },
                        })
                      }
                    >
                      {DashIcon.archive(13)} Archive
                    </button>
                  )}
                  {canArchive && previewCust.archived && onRestoreCustomer && (
                    <button type="button" className="erp-btn erp-btn--sm" onClick={() => onRestoreCustomer(previewCust.id)}>
                      {DashIcon.refresh(13)} Restore
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid #f1f5f9' }}>
                  <button
                    type="button"
                    className="erp-btn erp-btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      const cols = ['Date', 'Type', 'Reference', 'Description', 'Debit', 'Credit', 'Balance', 'Status'];
                      const rows = detailLedger.map((tx) => [tx.date, tx.type.replace('_', ' '), tx.ref, tx.description, tx.debit, tx.credit, tx.runningBalance, tx.status]);
                      downloadCSV(`${dataset.business.id}-customer-${previewCust.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-statement.csv`, cols, rows);
                    }}
                  >
                    {DashIcon.download(13)} Statement CSV
                  </button>
                  <button
                    type="button"
                    className="erp-btn erp-btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      const cols = ['Date', 'Type', 'Reference', 'Description', 'Debit', 'Credit', 'Balance', 'Status'];
                      const rows = detailLedger.map((tx) => [tx.date, tx.type.replace('_', ' '), tx.ref, tx.description, formatINR(tx.debit), formatINR(tx.credit), formatINR(tx.runningBalance), tx.status]);
                      printReportPdf({
                        title: `Customer Statement — ${previewCust.name}`,
                        subtitle: `Outstanding: ${formatINR(liveMatch ? liveMatch.customer.outstandingBalance : previewCust.due)}`,
                        business: dataset.business,
                        columns: cols,
                        rows,
                      });
                    }}
                  >
                    {DashIcon.printer(13)} Statement PDF
                  </button>
                </div>
              </div>
            ) : (
              <div className="erp-empty-box"><span>Hover a customer to inspect profile.</span></div>
            )}
          </aside>
        </div>

        {confirmAction && (
          <div className="erp-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="confirm-cust-title" onClick={() => setConfirmAction(null)}>
            <div className="erp-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
              <div className="erp-modal__head">
                <h2 id="confirm-cust-title">{confirmAction.title}</h2>
                <button type="button" className="erp-icon-btn" onClick={() => setConfirmAction(null)} aria-label="Close">{DashIcon.x(18)}</button>
              </div>
              <p style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.5, margin: 0 }}>{confirmAction.message}</p>
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setConfirmAction(null)}>Cancel</button>
                <button type="button" className="erp-btn erp-btn--primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} onClick={confirmAction.onConfirm}>
                  {confirmAction.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* =====================================================================
   * 3. PRODUCTS & INVENTORY — Category Chips + Live SKU Margin & Stock Card
   * ===================================================================== */
  if (module === 'products' || module === 'inventory') {
    const activeProds = dataset.products.filter((p) => p.active !== false);
    const inStock = activeProds.filter((p) => p.stock > p.threshold).length;
    const lowStock = activeProds.filter((p) => p.stock > 0 && p.stock <= p.threshold).length;
    const outStock = activeProds.filter((p) => p.stock <= 0).length;
    const stockValue = activeProds.reduce((s, p) => s + Math.max(0, p.stock) * p.costPrice, 0);
    const previewProd = products.find((p) => p.id === hoverProdId) || products[0] || null;
    const marginRs = previewProd ? previewProd.unitPrice - previewProd.costPrice : 0;
    const marginPct = previewProd && previewProd.unitPrice > 0 ? Math.round((marginRs / previewProd.unitPrice) * 100) : 0;

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div>
            <RiseHeading text={module === 'inventory' ? 'Inventory Control' : 'Products Catalog'} />
            <p>Hover any SKU to inspect profit margin, stock threshold gauge, and adjust quantity live.</p>
          </div>
          <div className="erp-actions-row">
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction(module === 'inventory' ? 'purchase' : 'product')}>
              {DashIcon.plus(15)} {module === 'inventory' ? 'Start purchase' : 'Add product'}
            </button>
          </div>
        </div>

        <section className="erp-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', padding: '14px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <StockRing inStock={inStock} lowStock={lowStock} outOfStock={outStock} />
            <div>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b' }}>Inventory value at cost</span>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700 }} className="erp-tabular">{formatINR(stockValue)}</div>
              <span style={{ fontSize: 12, color: '#64748b' }}>{inStock} healthy · {lowStock} low · {outStock} out of stock</span>
            </div>
          </div>

          <div className="erp-seg-group" role="tablist" style={{ flexWrap: 'wrap' }}>
            {[
              { id: 'All', label: 'All' },
              { id: 'OK', label: 'In stock' },
              { id: 'Low', label: 'Low' },
              { id: 'Out', label: 'Out' },
              { id: 'Inactive', label: 'Inactive' },
              ...(module === 'inventory' ? [{ id: 'Movements', label: `Movements (${movementsTotal || movements.length})` }] : []),
            ].map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={statusFilter === t.id} className={`erp-seg-btn ${statusFilter === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setStatusFilter(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </section>

        {statusFilter === 'Movements' ? (
          <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
            <div className="erp-card__head" style={{ padding: '10px 12px 6px' }}>
              <div>
                <h2>Stock movement history</h2>
                <p>Auditable trail of purchase receipts, sales issues, adjustments, returns, and corrections</p>
              </div>
              <span className={`erp-badge ${dataset.business.allowNegativeStock ? 'erp-badge--warn' : 'erp-badge--ok'}`}>
                {dataset.business.allowNegativeStock ? 'Negative stock allowed' : 'Negative stock blocked'}
              </span>
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Product</th>
                    <th>Warehouse</th>
                    <th>Type</th>
                    <th className="erp-num">Change</th>
                    <th className="erp-num">Balance</th>
                    <th>Reason</th>
                    <th>User</th>
                  </tr>
                </thead>
                <tbody>
                  {movementsLoading ? (
                    <tr><td colSpan={8}><div className="erp-empty-box"><span>Loading movement history...</span></div></td></tr>
                  ) : movements.length ? movements.map((m) => (
                    <tr key={m.id} className="erp-hover-row">
                      <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{new Date(m.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                      <td><strong>{m.productName}</strong><br /><code style={{ fontSize: 11, color: '#64748b' }}>{m.sku}</code></td>
                      <td style={{ fontSize: 12, color: '#475569' }}>{m.warehouseName || '—'}</td>
                      <td>
                        <span className={`erp-badge ${m.type === 'PURCHASE_RECEIPT' || m.type === 'RETURN' ? 'erp-badge--ok' : m.type === 'SALES_ISSUE' ? 'erp-badge--warn' : 'erp-badge--muted'}`}>
                          {m.type.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="erp-num"><strong style={{ color: m.delta >= 0 ? '#047857' : '#b91c1c' }}>{m.delta > 0 ? `+${m.delta}` : m.delta} {m.unit}</strong></td>
                      <td className="erp-num">{m.balanceAfter !== null && m.balanceAfter !== undefined ? `${m.balanceAfter} ${m.unit}` : '—'}</td>
                      <td style={{ fontSize: 12.5 }}>
                        {m.reason}
                        {m.negativeOverride && <span className="erp-badge erp-badge--bad" style={{ marginLeft: 6 }}>Override</span>}
                      </td>
                      <td style={{ fontSize: 12 }}>{m.userName || 'System'}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan={8}><div className="erp-empty-box"><span>No stock movements recorded yet.</span></div></td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} pageSize={pageSize} total={movementsTotal || movements.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1); }} />
          </section>
        ) : (
        <>

        <div className="erp-chip-row">
          {categories.map((cat) => (
            <button key={cat} type="button" className={`erp-chip ${categoryFilter === cat ? 'erp-chip--active' : ''}`} onClick={() => setCategoryFilter(cat)}>
              {cat}
            </button>
          ))}
        </div>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" key={`${categoryFilter}-${statusFilter}`} style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'name'} onClick={() => toggleSort('name')}>SKU / Product{sortArrow('name')}</button></th>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'category'} onClick={() => toggleSort('category')}>Category{sortArrow('category')}</button></th>
                    <th className="erp-num"><button type="button" className="erp-sort-btn" data-active={sortKey === 'price'} onClick={() => toggleSort('price')}>Price{sortArrow('price')}</button></th>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'stock'} onClick={() => toggleSort('stock')}>Stock level{sortArrow('stock')}</button></th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sortList(productSource, (p) =>
                    sortKey === 'name' ? p.name
                    : sortKey === 'category' ? p.category
                    : sortKey === 'price' ? p.unitPrice
                    : p.stock
                  ).slice(productSliceStart, productSliceEnd).map((p) => {
                    const active = previewProd?.id === p.id;
                    const st = p.stock === 0 ? 'Out of stock' : p.stock <= p.threshold ? 'Low stock' : 'In stock';
                    const cls = p.stock === 0 ? 'erp-badge--bad' : p.stock <= p.threshold ? 'erp-badge--warn' : 'erp-badge--ok';
                    const barPct = Math.min(100, Math.round((p.stock / Math.max(p.threshold * 3, 1)) * 100));
                    const barColor = p.stock === 0 ? '#EF4444' : p.stock <= p.threshold ? '#F59E0B' : '#10B981';
                    return (
                      <tr
                        key={p.id}
                        className={`erp-hover-row ${active ? 'erp-hover-row--selected' : ''}`}
                        onMouseEnter={() => setHoverProdId(p.id)}
                        onClick={() => setHoverProdId(p.id)}
                      >
                        <td>
                          <div className="erp-cust-cell">
                            <ProductThumb product={p} size="sm" />
                            <div>
                              <strong>{p.name}</strong>
                              <div><code style={{ fontSize: 11, color: '#64748b' }}>{p.sku}</code></div>
                            </div>
                          </div>
                        </td>
                        <td>{p.category}</td>
                        <td className="erp-num"><strong>{formatINR(p.unitPrice)}</strong></td>
                        <td style={{ minWidth: 115 }}>
                          <div className="erp-meter-wrap">
                            <div className="erp-meter-track"><div className="erp-meter-fill" style={{ width: `${Math.max(4, barPct)}%`, background: barColor }} /></div>
                            <span style={{ fontSize: 11, color: '#64748b' }}>{p.stock} / min {p.threshold} {p.unit}</span>
                          </div>
                        </td>
                        <td><span className={`erp-badge ${cls}`}>{st}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} pageSize={pageSize} total={useLiveProducts ? liveProductPage!.total : products.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1); }} />
          </section>

          <aside className="erp-inspector" aria-label="Product SKU preview">
            {previewProd ? (
              <div key={previewProd.id} className="erp-preview-swap">
                <ProductThumb product={previewProd} size="lg" />
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <code style={{ fontSize: 11.5, background: '#f1f5f9', padding: '2px 7px', borderRadius: 6 }}>{previewProd.sku}</code>
                    <span className="erp-badge erp-badge--info">{previewProd.category}</span>
                  </div>
                  <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 16.5, fontWeight: 700, lineHeight: 1.25 }}>{previewProd.name}</h2>
                </div>

                <div className="erp-qr-card">
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 12.5 }}>QR / Asset Tag</strong>
                    <span style={{ fontSize: 11.5, color: '#64748b' }}>Code: {previewProd.qrCode || previewProd.sku}</span>
                  </div>
                  <QrCodeSvg value={previewProd.qrCode || previewProd.sku} size={62} />
                </div>

                <div className="erp-spec-grid">
                  <div className="erp-spec-box"><span>Selling price</span><strong className="erp-tabular">{formatINR(previewProd.unitPrice)}</strong></div>
                  <div className="erp-spec-box"><span>Cost price</span><strong className="erp-tabular">{formatINR(previewProd.costPrice)}</strong></div>
                  <div className="erp-spec-box"><span>Gross margin</span><strong className="erp-tabular" style={{ color: '#047857' }}>{marginPct}% · {formatINR(marginRs)}</strong></div>
                  <div className="erp-spec-box"><span>GST Tax</span><strong>{previewProd.taxRate}%</strong></div>
                  <div className="erp-spec-box"><span>On hand</span><strong className="erp-tabular">{previewProd.stock} {previewProd.unit}</strong></div>
                  <div className="erp-spec-box"><span>Stock value</span><strong className="erp-tabular">{formatINR(previewProd.stock * previewProd.costPrice)}</strong></div>
                </div>

                {onAdjustStock && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#64748b' }}>
                      Stock adjustment {isLive ? '' : '(preview)'}
                    </span>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      <select className="erp-input" style={{ height: 34, fontSize: 12 }} value={adjustType} onChange={(e) => setAdjustType(e.target.value as InventoryMovementType)} aria-label="Movement type">
                        <option value="MANUAL_ADJUSTMENT">Manual adjustment</option>
                        <option value="RETURN">Return</option>
                        <option value="CORRECTION">Correction</option>
                      </select>
                      <input className="erp-input" style={{ height: 34, fontSize: 12 }} placeholder="Reason (optional)" value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} aria-label="Adjustment reason" />
                    </div>
                    {warehousesList.length > 1 && (
                      <select
                        className="erp-input"
                        style={{ height: 34, fontSize: 12 }}
                        value={selectedOpWh}
                        onChange={(e) => setSelectedOpWh(e.target.value)}
                        aria-label="Target warehouse"
                      >
                        {warehousesList.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                      </select>
                    )}
                    <div className="erp-adjust-row">
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => onAdjustStock(previewProd.id, -5, adjustReason.trim() || undefined, adjustType, selectedOpWh || undefined)}>-5</button>
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => onAdjustStock(previewProd.id, -1, adjustReason.trim() || undefined, adjustType, selectedOpWh || undefined)}>-1</button>
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => onAdjustStock(previewProd.id, 1, adjustReason.trim() || undefined, adjustType, selectedOpWh || undefined)}>+1</button>
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => onAdjustStock(previewProd.id, 5, adjustReason.trim() || undefined, adjustType, selectedOpWh || undefined)}>+5</button>
                      <button type="button" className="erp-btn erp-btn--sm" onClick={() => onAdjustStock(previewProd.id, 10, adjustReason.trim() || undefined, adjustType, selectedOpWh || undefined)}>+10</button>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onOpenAction('purchase')}>
                    Reorder via purchase order
                  </button>
                  {onToggleProductActive && (role === 'owner' || role === 'manager' || role === 'purchasing') && (
                    <button
                      type="button"
                      className="erp-btn erp-btn--sm"
                      onClick={() => onToggleProductActive(previewProd.id, previewProd.active === false)}
                    >
                      {previewProd.active === false ? 'Activate' : 'Deactivate'}
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid #f1f5f9' }}>
                  <button
                    type="button"
                    className="erp-btn erp-btn--sm"
                    style={{ flex: 1 }}
                    onClick={async () => {
                      let list = movements.filter((m) => m.productId === previewProd.id);
                      if (isLive) {
                        try {
                          const res = await workspaceApi.loadMovements({ productId: previewProd.id, page: 1, pageSize: 100 });
                          list = res.movements || list;
                        } catch {}
                      }
                      const cols = ['Date', 'Type', 'Change', 'Balance', 'Reason', 'User'];
                      const rows = list.map((m) => [new Date(m.createdAt).toLocaleString('en-IN'), m.type.replace('_', ' '), m.delta, m.balanceAfter ?? '', m.reason, m.userName || 'System']);
                      downloadCSV(`${dataset.business.id}-${previewProd.sku}-stock-ledger.csv`, cols, rows);
                    }}
                  >
                    {DashIcon.download(13)} Stock CSV
                  </button>
                  <button
                    type="button"
                    className="erp-btn erp-btn--sm"
                    style={{ flex: 1 }}
                    onClick={async () => {
                      let list = movements.filter((m) => m.productId === previewProd.id);
                      if (isLive) {
                        try {
                          const res = await workspaceApi.loadMovements({ productId: previewProd.id, page: 1, pageSize: 100 });
                          list = res.movements || list;
                        } catch {}
                      }
                      const cols = ['Date', 'Type', 'Change', 'Balance', 'Reason', 'User'];
                      const rows = list.map((m) => [new Date(m.createdAt).toLocaleString('en-IN'), m.type.replace('_', ' '), `${m.delta > 0 ? `+${m.delta}` : m.delta} ${m.unit}`, m.balanceAfter ?? '—', m.reason, m.userName || 'System']);
                      printReportPdf({
                        title: `Stock Ledger — ${previewProd.name} (${previewProd.sku})`,
                        subtitle: `Current stock: ${previewProd.stock} ${previewProd.unit} · Min threshold: ${previewProd.threshold}`,
                        business: dataset.business,
                        columns: cols,
                        rows,
                      });
                    }}
                  >
                    {DashIcon.printer(13)} Stock PDF
                  </button>
                </div>
              </div>
            ) : (
              <div className="erp-empty-box"><span>Hover a product to inspect SKU details.</span></div>
            )}
          </aside>
        </div>
        </>
        )}
      </div>
    );
  }

  /* =====================================================================
   * Remaining Modules (Purchases, Suppliers, Payments, Expenses, Reports, Team, Settings)
   * ===================================================================== */
  if (module === 'purchases') {
    const rows = dataset.purchases.filter((po) => match(po.number) || match(po.supplierName) || match(po.summary));
    const totalPo = dataset.purchases.reduce((s, p) => s + p.total, 0);
    const totalPaidPo = dataset.purchases.reduce((s, p) => s + p.paidAmount, 0);
    const pendingQty = dataset.purchases.reduce((s, p) => s + Math.max(0, p.orderedQty - p.receivedQty), 0);
    const previewPo = rows.find((p) => p.id === hoverPoId) || rows[0] || null;
    const recvPct = previewPo ? Math.round((previewPo.receivedQty / Math.max(previewPo.orderedQty, 1)) * 100) : 0;

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div>
            <RiseHeading text="Purchases" />
            <p>Hover any purchase order to track receiving progress and record deliveries.</p>
          </div>
          <div className="erp-actions-row">
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('purchase')}>
              {DashIcon.plus(15)} Create purchase
            </button>
          </div>
        </div>

        <section className="erp-summary-strip">
          <div className="erp-mini-stat"><span>Total POs</span><strong className="erp-tabular">{dataset.purchases.length}</strong><small>Active orders</small></div>
          <div className="erp-mini-stat"><span>Ordered value</span><strong className="erp-tabular">{formatINR(totalPo)}</strong><small>Cumulative spend</small></div>
          <div className="erp-mini-stat"><span>Pending units</span><strong className="erp-tabular" style={{ color: '#b45309' }}>{pendingQty}</strong><small>Awaiting delivery</small></div>
          <div className="erp-mini-stat"><span>Open payables</span><strong className="erp-tabular" style={{ color: '#b91c1c' }}>{formatINR(Math.max(0, totalPo - totalPaidPo))}</strong><small>Due to suppliers</small></div>
        </section>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>PO #</th><th>Supplier</th><th>Received</th><th>Status</th><th className="erp-num">Total</th></tr></thead>
                <tbody>
                  {rows.slice((page - 1) * pageSize, page * pageSize).map((po) => (
                    <tr
                      key={po.id}
                      className={`erp-hover-row ${previewPo?.id === po.id ? 'erp-hover-row--selected' : ''}`}
                      onMouseEnter={() => setHoverPoId(po.id)}
                      onClick={() => setHoverPoId(po.id)}
                    >
                      <td><strong>{po.number}</strong></td>
                      <td>{po.supplierName}</td>
                      <td className="erp-tabular">{po.receivedQty} / {po.orderedQty}</td>
                      <td><span className={`erp-badge ${badgeClass(po.status)}`}>{po.status}</span></td>
                      <td className="erp-num"><strong>{formatINR(po.total)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1); }} />
          </section>

          <aside className="erp-inspector" aria-label="Purchase order inspector">
            {previewPo ? (
              <div key={previewPo.id} className="erp-preview-swap">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <code style={{ fontSize: 12, background: '#f1f5f9', padding: '2px 8px', borderRadius: 6 }}>{previewPo.number}</code>
                  <span className={`erp-badge ${badgeClass(previewPo.status)}`}>{previewPo.status}</span>
                </div>
                <div>
                  <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700 }}>{previewPo.supplierName}</h2>
                  <p style={{ fontSize: 12.5, color: '#64748b' }}>{previewPo.summary}</p>
                </div>
                <div className="erp-meter-wrap">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: '#64748b', fontWeight: 600 }}>Receiving progress</span>
                    <strong className="erp-tabular">{recvPct}% ({previewPo.receivedQty}/{previewPo.orderedQty})</strong>
                  </div>
                  <div className="erp-meter-track" style={{ height: 8 }}>
                    <div className="erp-meter-fill" style={{ width: `${Math.max(4, recvPct)}%`, background: recvPct === 100 ? '#10B981' : '#0284C7' }} />
                  </div>
                </div>
                <div className="erp-spec-grid">
                  <div className="erp-spec-box"><span>Total</span><strong className="erp-tabular">{formatINR(previewPo.total)}</strong></div>
                  <div className="erp-spec-box"><span>Paid</span><strong className="erp-tabular" style={{ color: '#047857' }}>{formatINR(previewPo.paidAmount)}</strong></div>
                  <div className="erp-spec-box"><span>Amount due</span><strong className="erp-tabular" style={{ color: previewPo.total > previewPo.paidAmount ? '#b91c1c' : '#047857' }}>{formatINR(Math.max(0, previewPo.total - previewPo.paidAmount))}</strong></div>
                  <div className="erp-spec-box"><span>Supplier ref</span><strong style={{ fontSize: 12 }}>{previewPo.supplierRef || '—'}</strong></div>
                </div>
                {previewPo.status === 'Draft' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    {onOrderPurchase && (
                      <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onOrderPurchase(previewPo.id)}>
                        {DashIcon.check(14)} Confirm PO
                      </button>
                    )}
                    {onCancelPurchase && (role === 'owner' || role === 'manager') && (
                      <button type="button" className="erp-btn erp-btn--sm" style={{ color: '#b91c1c', borderColor: '#fecaca' }} onClick={() => onCancelPurchase(previewPo.id)}>
                        {DashIcon.x(13)} Cancel
                      </button>
                    )}
                  </div>
                )}
                {(previewPo.status === 'Ordered' || previewPo.status === 'Partial') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {warehousesList.length > 1 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <label htmlFor="po-wh-sel" style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>Receive into</label>
                        <select
                          id="po-wh-sel"
                          className="erp-input"
                          style={{ height: 32, fontSize: 12 }}
                          value={selectedOpWh}
                          onChange={(e) => setSelectedOpWh(e.target.value)}
                        >
                          {warehousesList.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                        </select>
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {previewPo.status === 'Ordered' && (
                        <button type="button" className="erp-btn" style={{ flex: 1 }} onClick={() => onReceivePurchase(previewPo.id, 'partial', selectedOpWh || undefined)}>Receive partial</button>
                      )}
                      <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onReceivePurchase(previewPo.id, 'full', selectedOpWh || undefined)}>Receive full</button>
                      {previewPo.status === 'Ordered' && previewPo.receivedQty === 0 && onCancelPurchase && (role === 'owner' || role === 'manager') && (
                        <button type="button" className="erp-btn erp-btn--sm" style={{ color: '#b91c1c', borderColor: '#fecaca' }} onClick={() => onCancelPurchase(previewPo.id)}>
                          {DashIcon.x(13)} Cancel
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : <div className="erp-empty-box"><span>Hover a purchase order to inspect.</span></div>}
          </aside>
        </div>
      </div>
    );
  }

  if (module === 'suppliers') {
    const allSups = dataset.suppliers.map((s) => {
      const sPos = dataset.purchases.filter((p) => p.supplierId === s.id && p.status !== 'Draft' && p.status !== 'Cancelled');
      const sPays = dataset.payments.filter(
        (p) => p.type === 'Outgoing' && (p.supplierId === s.id || (!p.supplierId && p.partyName === s.name))
      );
      const purchased = sPos.reduce((sum, p) => sum + p.total, 0);
      const paid = sPays.filter((p) => p.status === 'Completed').reduce((sum, p) => sum + p.amount, 0);
      const opening = s.openingBalance || 0;
      const due = Math.max(0, opening + purchased - paid);
      return { ...s, sPos, sPays, purchased, paid, opening, due };
    });

    const activeSups = allSups.filter((s) => !s.archived);
    const archivedSups = allSups.filter((s) => s.archived);

    const rows = allSups.filter((s) => {
      const hay = `${s.name} ${s.contact} ${s.city} ${s.phone} ${s.email} ${s.gstin || ''}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (statusFilter === 'Archived') return Boolean(s.archived);
      if (s.archived) return false;
      if (statusFilter === 'Due') return s.due > 0;
      if (statusFilter === 'Settled') return s.due === 0;
      return true;
    });

    const previewSup = rows.find((s) => s.id === hoverSupId) || rows[0] || null;
    const totalPayables = activeSups.reduce((sum, s) => sum + s.due, 0);
    const canArchive = role === 'owner' || role === 'manager';

    const openSupCreate = () => {
      setEditingSup(null);
      setSupForm({ name: '', contact: '', phone: '', email: '', address: '', city: dataset.business.city || '', gstin: '', paymentTerms: 'Net 30', openingBalance: '0', notes: '' });
      setSupErr('');
      setSupModalOpen(true);
    };

    const openSupEdit = (s: Supplier) => {
      setEditingSup(s);
      setSupForm({
        name: s.name || '',
        contact: s.contact || '',
        phone: s.phone || '',
        email: s.email || '',
        address: s.address || '',
        city: s.city || '',
        gstin: s.gstin || '',
        paymentTerms: s.paymentTerms || 'Net 30',
        openingBalance: String(s.openingBalance ?? 0),
        notes: s.notes || '',
      });
      setSupErr('');
      setSupModalOpen(true);
    };

    const submitSupForm = (e: React.FormEvent) => {
      e.preventDefault();
      setSupErr('');
      const name = supForm.name.trim();
      const contact = supForm.contact.trim();
      const email = supForm.email.trim();
      const gstin = supForm.gstin.trim().toUpperCase();
      const opening = supForm.openingBalance.trim() === '' ? 0 : Number(supForm.openingBalance);
      if (name.length < 2) return setSupErr('Supplier or business name must be at least 2 characters.');
      if (!contact) return setSupErr('Contact person is required.');
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setSupErr('Enter a valid email address.');
      if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) return setSupErr('GSTIN must be exactly 15 alphanumeric characters.');
      if (!Number.isFinite(opening) || opening < 0) return setSupErr('Opening balance must be 0 or greater.');

      const payload: Partial<Supplier> = {
        name,
        contact,
        phone: supForm.phone.trim(),
        email,
        address: supForm.address.trim(),
        city: supForm.city.trim(),
        gstin,
        paymentTerms: supForm.paymentTerms.trim() || 'Net 30',
        openingBalance: Math.round(opening),
        notes: supForm.notes.trim(),
      };
      if (editingSup) onUpdateSupplier?.(editingSup.id, payload);
      else onAddSupplier?.(payload);
      setSupModalOpen(false);
    };

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Suppliers" /><p>Manage vendor profiles, purchases, payments, and payable balances.</p></div>
          <div className="erp-actions-row">
            <button type="button" className="erp-btn" onClick={() => onOpenAction('purchase')}>{DashIcon.plus(14)} Create PO</button>
            <button type="button" className="erp-btn erp-btn--primary" onClick={openSupCreate}>{DashIcon.plus(15)} Add supplier</button>
          </div>
        </div>

        <section className="erp-summary-strip" aria-label="Supplier metrics">
          <div className="erp-mini-stat"><span>Active suppliers</span><strong className="erp-tabular">{activeSups.length}</strong><small>{archivedSups.length} archived</small></div>
          <div className="erp-mini-stat"><span>Total payables</span><strong className="erp-tabular" style={{ color: '#b91c1c' }}>{formatINR(totalPayables)}</strong><small>{activeSups.filter((s) => s.due > 0).length} vendors due</small></div>
          <div className="erp-mini-stat"><span>Total purchased</span><strong className="erp-tabular">{formatINR(activeSups.reduce((s, x) => s + x.purchased, 0))}</strong><small>Cumulative POs</small></div>
          <div className="erp-mini-stat"><span>Total paid</span><strong className="erp-tabular" style={{ color: '#047857' }}>{formatINR(activeSups.reduce((s, x) => s + x.paid, 0))}</strong><small>Completed outgoing</small></div>
        </section>

        <div className="erp-seg-group" role="tablist" style={{ width: 'fit-content', flexWrap: 'wrap' }}>
          {[
            { id: 'All', label: `All (${activeSups.length})` },
            { id: 'Due', label: `Payable due (${activeSups.filter((s) => s.due > 0).length})` },
            { id: 'Settled', label: `Settled (${activeSups.filter((s) => s.due === 0).length})` },
            { id: 'Archived', label: `Archived (${archivedSups.length})` },
          ].map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={statusFilter === t.id} className={`erp-seg-btn ${statusFilter === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setStatusFilter(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'name'} onClick={() => toggleSort('name')}>Supplier{sortArrow('name')}</button></th>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'city'} onClick={() => toggleSort('city')}>City{sortArrow('city')}</button></th>
                    <th><button type="button" className="erp-sort-btn" data-active={sortKey === 'terms'} onClick={() => toggleSort('terms')}>Terms{sortArrow('terms')}</button></th>
                    <th className="erp-num"><button type="button" className="erp-sort-btn" data-active={sortKey === 'due'} onClick={() => toggleSort('due')}>Payable due{sortArrow('due')}</button></th>
                  </tr>
                </thead>
                <tbody>
                  {sortList(rows, (s) =>
                    sortKey === 'name' ? s.name
                    : sortKey === 'city' ? s.city || ''
                    : sortKey === 'terms' ? s.paymentTerms || ''
                    : s.due
                  ).slice((page - 1) * pageSize, page * pageSize).map((s) => (
                    <tr
                      key={s.id}
                      className={`erp-hover-row ${previewSup?.id === s.id ? 'erp-hover-row--selected' : ''}`}
                      onMouseEnter={() => setHoverSupId(s.id)}
                      onClick={() => setHoverSupId(s.id)}
                    >
                      <td>
                        <strong>{s.name}</strong>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{s.contact}{s.gstin ? ` · ${s.gstin}` : ''}</div>
                      </td>
                      <td>{s.city || '—'}</td>
                      <td>{s.paymentTerms}</td>
                      <td className="erp-num">
                        <span className={`erp-badge ${s.archived ? 'erp-badge--muted' : s.due > 0 ? 'erp-badge--warn' : 'erp-badge--ok'}`}>
                          {s.archived ? 'Archived' : formatINR(s.due)}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={4}><div className="erp-empty-box"><span>No suppliers match this filter.</span></div></td></tr>}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1); }} />
          </section>

          <aside className="erp-inspector" aria-label="Supplier dossier">
            {previewSup ? (
              <div key={previewSup.id} className="erp-preview-swap">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="erp-cust-avatar erp-cust-avatar--lg">{getInitials(previewSup.name)}</span>
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {previewSup.name}
                      {previewSup.archived && <span className="erp-badge erp-badge--muted">Archived</span>}
                    </h2>
                    <span style={{ fontSize: 12.5, color: '#64748b' }}>{previewSup.contact}{previewSup.city ? ` · ${previewSup.city}` : ''}</span>
                  </div>
                </div>

                <div className="erp-spec-grid">
                  <div className="erp-spec-box"><span>Opening balance</span><strong className="erp-tabular">{formatINR(previewSup.opening)}</strong></div>
                  <div className="erp-spec-box"><span>Payable balance</span><strong className="erp-tabular" style={{ color: previewSup.due > 0 ? '#b91c1c' : '#047857' }}>{formatINR(previewSup.due)}</strong></div>
                  <div className="erp-spec-box"><span>Purchased</span><strong className="erp-tabular">{formatINR(previewSup.purchased)}</strong></div>
                  <div className="erp-spec-box"><span>Paid</span><strong className="erp-tabular" style={{ color: '#047857' }}>{formatINR(previewSup.paid)}</strong></div>
                  <div className="erp-spec-box"><span>Phone</span><strong style={{ fontSize: 12.5 }}>{previewSup.phone || '—'}</strong></div>
                  <div className="erp-spec-box"><span>Email</span><strong style={{ fontSize: 11.5, wordBreak: 'break-all' }}>{previewSup.email || '—'}</strong></div>
                </div>

                {(previewSup.gstin || previewSup.address || previewSup.notes) && (
                  <div className="erp-spec-box" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {previewSup.gstin && <div style={{ fontSize: 12 }}><span style={{ color: '#64748b' }}>GSTIN:</span> <strong>{previewSup.gstin}</strong></div>}
                    {previewSup.address && <div style={{ fontSize: 12 }}><span style={{ color: '#64748b' }}>Address:</span> {previewSup.address}</div>}
                    {previewSup.notes && <div style={{ fontSize: 12, color: '#475569' }}>{previewSup.notes}</div>}
                  </div>
                )}

                <div className="erp-seg-group" role="tablist" style={{ width: '100%' }}>
                  <button type="button" role="tab" aria-selected={supDetailTab === 'purchases'} className={`erp-seg-btn ${supDetailTab === 'purchases' ? 'erp-seg-btn--active' : ''}`} style={{ flex: 1, fontSize: 11.5 }} onClick={() => setSupDetailTab('purchases')}>
                    Purchases ({previewSup.sPos.length})
                  </button>
                  <button type="button" role="tab" aria-selected={supDetailTab === 'payments'} className={`erp-seg-btn ${supDetailTab === 'payments' ? 'erp-seg-btn--active' : ''}`} style={{ flex: 1, fontSize: 11.5 }} onClick={() => setSupDetailTab('payments')}>
                    Payments ({previewSup.sPays.length})
                  </button>
                </div>

                <div className="erp-list" style={{ maxHeight: 220, overflowY: 'auto' }}>
                  {supDetailTab === 'purchases' ? (
                    previewSup.sPos.length ? previewSup.sPos.map((po) => (
                      <div key={po.id} className="erp-list-row">
                        <div><strong>{po.number}</strong><span>{formatShortDate(po.date)} · {po.summary}</span></div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong className="erp-tabular">{formatINR(po.total)}</strong>
                          <span className={`erp-badge ${badgeClass(po.status)}`}>{po.status}</span>
                        </div>
                      </div>
                    )) : <div className="erp-empty-box"><span>No purchase orders yet.</span></div>
                  ) : (
                    previewSup.sPays.length ? previewSup.sPays.map((p) => (
                      <div key={p.id} className="erp-list-row">
                        <div><strong>{p.ref}</strong><span>{formatShortDate(p.date)} · {p.method}</span></div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong className="erp-tabular">{formatINR(p.amount)}</strong>
                          <span className={`erp-badge ${badgeClass(p.status)}`}>{p.status}</span>
                        </div>
                      </div>
                    )) : <div className="erp-empty-box"><span>No supplier payments yet.</span></div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {!previewSup.archived && (
                    <button type="button" className="erp-btn erp-btn--primary" style={{ flex: 1 }} onClick={() => onOpenAction('purchase')}>
                      + Create purchase
                    </button>
                  )}
                  <button type="button" className="erp-btn erp-btn--sm" onClick={() => openSupEdit(previewSup)}>
                    {DashIcon.edit(13)} Edit
                  </button>
                  {canArchive && !previewSup.archived && onArchiveSupplier && (
                    <button
                      type="button"
                      className="erp-btn erp-btn--sm"
                      style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                      onClick={() =>
                        setConfirmAction({
                          title: `Archive ${previewSup.name}?`,
                          message: 'This hides the supplier from active lists while keeping all purchase orders and payments intact.',
                          confirmLabel: 'Archive supplier',
                          tone: 'danger',
                          onConfirm: () => {
                            onArchiveSupplier(previewSup.id);
                            setConfirmAction(null);
                          },
                        })
                      }
                    >
                      {DashIcon.archive(13)} Archive
                    </button>
                  )}
                  {canArchive && previewSup.archived && onRestoreSupplier && (
                    <button type="button" className="erp-btn erp-btn--sm" onClick={() => onRestoreSupplier(previewSup.id)}>
                      {DashIcon.refresh(13)} Restore
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid #f1f5f9' }}>
                  <button
                    type="button"
                    className="erp-btn erp-btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      const cols = ['Date', 'Type', 'Ref', 'Method / Status', 'Amount'];
                      const rows: (string | number)[][] = [];
                      if (previewSup.opening > 0) rows.push(['Opening', 'OPENING BALANCE', 'OPENING', 'Posted', previewSup.opening]);
                      for (const po of previewSup.sPos) rows.push([po.date, 'PURCHASE ORDER', po.number, po.status, po.total]);
                      for (const p of previewSup.sPays) rows.push([p.date, 'PAYMENT', p.ref, `${p.method} · ${p.status}`, -p.amount]);
                      downloadCSV(`${dataset.business.id}-supplier-${previewSup.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-statement.csv`, cols, rows);
                    }}
                  >
                    {DashIcon.download(13)} Statement CSV
                  </button>
                  <button
                    type="button"
                    className="erp-btn erp-btn--sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      const cols = ['Date', 'Type', 'Ref', 'Method / Status', 'Amount'];
                      const rows: (string | number)[][] = [];
                      if (previewSup.opening > 0) rows.push(['Opening', 'OPENING BALANCE', 'OPENING', 'Posted', formatINR(previewSup.opening)]);
                      for (const po of previewSup.sPos) rows.push([po.date, 'PURCHASE ORDER', po.number, po.status, formatINR(po.total)]);
                      for (const p of previewSup.sPays) rows.push([p.date, 'PAYMENT', p.ref, `${p.method} · ${p.status}`, `-${formatINR(p.amount)}`]);
                      printReportPdf({
                        title: `Supplier Statement — ${previewSup.name}`,
                        subtitle: `Payable balance: ${formatINR(previewSup.due)}`,
                        business: dataset.business,
                        columns: cols,
                        rows,
                      });
                    }}
                  >
                    {DashIcon.printer(13)} Statement PDF
                  </button>
                </div>
              </div>
            ) : <div className="erp-empty-box"><span>Select a supplier to inspect details.</span></div>}
          </aside>
        </div>

        {supModalOpen && (
          <div className="erp-backdrop" role="dialog" aria-modal="true" aria-labelledby="sup-modal-title" onClick={() => setSupModalOpen(false)}>
            <form className="erp-modal" onClick={(e) => e.stopPropagation()} onSubmit={submitSupForm}>
              <div className="erp-modal__head">
                <h2 id="sup-modal-title">{editingSup ? 'Edit supplier' : 'Add supplier'}</h2>
                <button type="button" className="erp-icon-btn" onClick={() => setSupModalOpen(false)} aria-label="Close">{DashIcon.x(18)}</button>
              </div>
              <div className="erp-form-grid">
                <div className="erp-field erp-field--full"><label htmlFor="sp-name">Supplier / business name *</label><input id="sp-name" className="erp-input" value={supForm.name} onChange={(e) => setSupForm((f) => ({ ...f, name: e.target.value }))} placeholder="Apex Wholesale" /></div>
                <div className="erp-field"><label htmlFor="sp-contact">Contact person *</label><input id="sp-contact" className="erp-input" value={supForm.contact} onChange={(e) => setSupForm((f) => ({ ...f, contact: e.target.value }))} placeholder="Kiran Shah" /></div>
                <div className="erp-field"><label htmlFor="sp-city">City</label><input id="sp-city" className="erp-input" value={supForm.city} onChange={(e) => setSupForm((f) => ({ ...f, city: e.target.value }))} /></div>
                <div className="erp-field"><label htmlFor="sp-phone">Phone</label><input id="sp-phone" className="erp-input" value={supForm.phone} onChange={(e) => setSupForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+91 ..." /></div>
                <div className="erp-field"><label htmlFor="sp-email">Email</label><input id="sp-email" type="email" className="erp-input" value={supForm.email} onChange={(e) => setSupForm((f) => ({ ...f, email: e.target.value }))} /></div>
                <div className="erp-field erp-field--full"><label htmlFor="sp-addr">Address</label><input id="sp-addr" className="erp-input" value={supForm.address} onChange={(e) => setSupForm((f) => ({ ...f, address: e.target.value }))} /></div>
                <div className="erp-field"><label htmlFor="sp-gstin">GSTIN (optional)</label><input id="sp-gstin" maxLength={15} className="erp-input" value={supForm.gstin} onChange={(e) => setSupForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} placeholder="24ABCDE1234F1Z5" /></div>
                <div className="erp-field"><label htmlFor="sp-terms">Payment terms</label><input id="sp-terms" className="erp-input" value={supForm.paymentTerms} onChange={(e) => setSupForm((f) => ({ ...f, paymentTerms: e.target.value }))} /></div>
                <div className="erp-field"><label htmlFor="sp-open">Opening balance (₹)</label><input id="sp-open" type="number" min="0" className="erp-input" value={supForm.openingBalance} onChange={(e) => setSupForm((f) => ({ ...f, openingBalance: e.target.value }))} /></div>
                <div className="erp-field erp-field--full"><label htmlFor="sp-notes">Notes (optional)</label><textarea id="sp-notes" rows={2} maxLength={500} className="erp-input" value={supForm.notes} onChange={(e) => setSupForm((f) => ({ ...f, notes: e.target.value }))} style={{ resize: 'vertical', minHeight: 54 }} /></div>
              </div>
              {supErr && <span className="erp-form-err" role="alert">{supErr}</span>}
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setSupModalOpen(false)}>Cancel</button>
                <button type="submit" className="erp-btn erp-btn--primary">{editingSup ? 'Save changes' : 'Save supplier'}</button>
              </div>
            </form>
          </div>
        )}

        {confirmAction && (
          <div className="erp-backdrop" role="alertdialog" aria-modal="true" onClick={() => setConfirmAction(null)}>
            <div className="erp-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
              <div className="erp-modal__head">
                <h2>{confirmAction.title}</h2>
                <button type="button" className="erp-icon-btn" onClick={() => setConfirmAction(null)} aria-label="Close">{DashIcon.x(18)}</button>
              </div>
              <p style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.5, margin: 0 }}>{confirmAction.message}</p>
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setConfirmAction(null)}>Cancel</button>
                <button type="button" className="erp-btn erp-btn--primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} onClick={confirmAction.onConfirm}>{confirmAction.confirmLabel}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (module === 'payments') {
    const rows = dataset.payments.filter((p) => match(p.ref) || match(p.partyName) || match(p.allocation));
    const incoming = dataset.payments.filter((p) => p.status === 'Completed' && p.type === 'Incoming').reduce((s, p) => s + p.amount, 0);
    const outgoing = dataset.payments.filter((p) => p.status === 'Completed' && p.type === 'Outgoing').reduce((s, p) => s + p.amount, 0);
    const previewPay = rows.find((p) => p.id === hoverPayId) || rows[0] || null;

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Payments" /><p>Hover any entry to inspect the receipt voucher and allocation details.</p></div>
          <div className="erp-actions-row">
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('payment')}>{DashIcon.plus(15)} Record payment</button>
          </div>
        </div>

        <section className="erp-summary-strip">
          <div className="erp-mini-stat"><span>Incoming</span><strong className="erp-tabular" style={{ color: '#047857' }}>{formatINR(incoming)}</strong><small>Customer receipts</small></div>
          <div className="erp-mini-stat"><span>Outgoing</span><strong className="erp-tabular" style={{ color: '#7c3aed' }}>{formatINR(outgoing)}</strong><small>Supplier payouts</small></div>
          <div className="erp-mini-stat"><span>Net cashflow</span><strong className="erp-tabular">{formatINR(incoming - outgoing)}</strong><small>Completed entries</small></div>
          <div className="erp-mini-stat"><span>Reversed</span><strong className="erp-tabular">{dataset.payments.filter((p) => p.status === 'Reversed').length}</strong><small>Audited reversals</small></div>
        </section>

        <SplitStatusBar segments={[{ label: 'Incoming', value: incoming, color: '#10B981' }, { label: 'Outgoing', value: outgoing, color: '#7C3AED' }]} />

        <ScrollSection>
          <section className="erp-card" style={{ padding: '14px 16px' }}>
            <div className="erp-card__head" style={{ marginBottom: 6 }}>
              <div>
                <h2>Cashflow trend</h2>
                <p>Incoming customer receipts vs outgoing supplier payouts</p>
              </div>
              <span className="erp-badge erp-badge--ok">Net {formatINR(incoming - outgoing)}</span>
            </div>
            <SalesAreaChart
              data={[...dataset.payments]
                .filter((p) => p.status === 'Completed')
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((p) => ({
                  label: formatShortDate(p.date),
                  sales: p.type === 'Incoming' ? p.amount : 0,
                  expenses: p.type === 'Outgoing' ? p.amount : 0,
                }))}
              metric="both"
            />
          </section>
        </ScrollSection>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>Reference</th><th>Party</th><th>Type</th><th>Status</th><th className="erp-num">Amount</th></tr></thead>
                <tbody>
                  {rows.slice((page - 1) * pageSize, page * pageSize).map((pay) => (
                    <tr
                      key={pay.id}
                      className={`erp-hover-row ${previewPay?.id === pay.id ? 'erp-hover-row--selected' : ''}`}
                      onMouseEnter={() => setHoverPayId(pay.id)}
                      onClick={() => setHoverPayId(pay.id)}
                    >
                      <td><strong>{pay.ref}</strong></td>
                      <td>{pay.partyName}</td>
                      <td><span className={`erp-badge ${pay.type === 'Incoming' ? 'erp-badge--info' : 'erp-badge--violet'}`}>{pay.type}</span></td>
                      <td><span className={`erp-badge ${badgeClass(pay.status)}`}>{pay.status}</span></td>
                      <td className="erp-num"><strong>{formatINR(pay.amount)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1); }} />
          </section>

          <aside className="erp-inspector" aria-label="Payment voucher preview">
            {previewPay ? (
              <div key={previewPay.id} className="erp-preview-swap">
                <div className="erp-paper">
                  <div className="erp-paper__top">
                    <div>
                      <strong style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>{previewPay.ref}</strong>
                      <div style={{ fontSize: 11, color: '#64748b' }}>{formatShortDate(previewPay.date)} · {previewPay.method}</div>
                    </div>
                    <span className={`erp-paper__stamp ${previewPay.status === 'Completed' ? 'erp-paper__stamp--ok' : 'erp-paper__stamp--bad'}`}>{previewPay.status}</span>
                  </div>
                  <div className="erp-paper__meta">
                    <div><span>Party</span><strong>{previewPay.partyName}</strong></div>
                    <div><span>Direction</span><strong>{previewPay.type}</strong></div>
                    <div><span>Allocation</span><strong>{previewPay.allocation}</strong></div>
                    <div><span>Amount</span><strong className="erp-tabular">{formatINR(previewPay.amount)}</strong></div>
                  </div>
                </div>
                {previewPay.status === 'Completed' && (
                  <button
                    type="button"
                    className="erp-btn erp-btn--danger"
                    onClick={() =>
                      setConfirmAction({
                        title: `Reverse ${previewPay.ref}?`,
                        message: `Are you sure you want to reverse this ${previewPay.type.toLowerCase()} payment of ${formatINR(previewPay.amount)} for ${previewPay.partyName}?`,
                        confirmLabel: 'Yes, reverse payment',
                        tone: 'danger',
                        onConfirm: () => onReversePayment(previewPay.id),
                      })
                    }
                  >
                    Reverse payment
                  </button>
                )}
              </div>
            ) : <div className="erp-empty-box"><span>Hover a payment to inspect voucher.</span></div>}
          </aside>
        </div>

        {confirmAction && (
          <div className="erp-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={() => setConfirmAction(null)}>
            <div className="erp-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
              <div className="erp-modal__head">
                <h2 id="confirm-title">{confirmAction.title}</h2>
                <button type="button" className="erp-icon-btn" onClick={() => setConfirmAction(null)} aria-label="Close">{DashIcon.x(18)}</button>
              </div>
              <p style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>{confirmAction.message}</p>
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setConfirmAction(null)}>Cancel</button>
                <button
                  type="button"
                  className={`erp-btn ${confirmAction.tone === 'danger' ? 'erp-btn--danger-solid' : 'erp-btn--warn-solid'}`}
                  onClick={() => {
                    confirmAction.onConfirm();
                    setConfirmAction(null);
                  }}
                >
                  {confirmAction.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (module === 'expenses') {
    const breakdownMap = new Map<string, number>();
    for (const exp of dataset.expenses.filter((e) => e.status === 'Posted')) {
      breakdownMap.set(exp.category, (breakdownMap.get(exp.category) || 0) + exp.amount);
    }
    const breakdown = Array.from(breakdownMap.entries()).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
    const rows = dataset.expenses.filter(
      (e) => (expCatFilter === 'All' || e.category === expCatFilter) && (match(e.vendor) || match(e.category) || match(e.note))
    );
    const totalPosted = dataset.expenses.filter((e) => e.status === 'Posted').reduce((s, e) => s + e.amount, 0);
    const previewExp = rows.find((e) => e.id === hoverExpId) || rows[0] || null;

    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Expenses" /><p>Filter by category chart or hover any voucher to inspect and post drafts.</p></div>
          <div className="erp-actions-row">
            {expCatFilter !== 'All' && <button type="button" className="erp-btn erp-btn--sm" onClick={() => setExpCatFilter('All')}>Clear filter</button>}
            <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('expense')}>{DashIcon.plus(15)} Add expense</button>
          </div>
        </div>

        <section className="erp-card">
          <div className="erp-card__head" style={{ marginBottom: 8 }}>
            <h2>Spend by category</h2>
            <strong className="erp-tabular" style={{ fontFamily: 'var(--font-display)', fontSize: 16 }}>{formatINR(totalPosted)}</strong>
          </div>
          <ExpenseBars items={breakdown} selected={expCatFilter} onSelect={setExpCatFilter} />
        </section>

        <ScrollSection>
          <section className="erp-card" style={{ padding: '14px 16px' }}>
            <div className="erp-card__head" style={{ marginBottom: 6 }}>
              <div>
                <h2>Expense trend</h2>
                <p>Daily posted vouchers over time</p>
              </div>
              <span className="erp-badge erp-badge--violet">{dataset.expenses.filter((e) => e.status === 'Posted').length} posted</span>
            </div>
            <SalesAreaChart
              data={[...dataset.expenses]
                .filter((e) => e.status === 'Posted')
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((e) => ({ label: formatShortDate(e.date), sales: 0, expenses: e.amount }))}
              metric="expenses"
            />
          </section>
        </ScrollSection>

        <div className="erp-split-pane">
          <section className="erp-card erp-row-enter" key={expCatFilter} style={{ padding: 8 }}>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>Voucher</th><th>Category</th><th>Vendor</th><th>Status</th><th className="erp-num">Amount</th></tr></thead>
                <tbody>
                  {rows.slice((page - 1) * pageSize, page * pageSize).map((exp) => (
                    <tr
                      key={exp.id}
                      className={`erp-hover-row ${previewExp?.id === exp.id ? 'erp-hover-row--selected' : ''}`}
                      onMouseEnter={() => setHoverExpId(exp.id)}
                      onClick={() => setHoverExpId(exp.id)}
                    >
                      <td><strong>{exp.number}</strong></td>
                      <td>{exp.category}</td>
                      <td>{exp.vendor}</td>
                      <td><span className={`erp-badge ${badgeClass(exp.status)}`}>{exp.status}</span></td>
                      <td className="erp-num"><strong>{formatINR(exp.amount)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1); }} />
          </section>

          <aside className="erp-inspector" aria-label="Expense voucher preview">
            {previewExp ? (
              <div key={previewExp.id} className="erp-preview-swap">
                <div className="erp-paper">
                  <div className="erp-paper__top">
                    <div>
                      <strong style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}>{previewExp.number}</strong>
                      <div style={{ fontSize: 11, color: '#64748b' }}>{formatShortDate(previewExp.date)} · {previewExp.category}</div>
                    </div>
                    <span className={`erp-paper__stamp ${previewExp.status === 'Posted' ? 'erp-paper__stamp--ok' : 'erp-paper__stamp--muted'}`}>{previewExp.status}</span>
                  </div>
                  <div className="erp-paper__meta">
                    <div><span>Vendor</span><strong>{previewExp.vendor}</strong></div>
                    <div><span>Amount</span><strong className="erp-tabular">{formatINR(previewExp.amount)}</strong></div>
                    <div><span>Method</span><strong>{previewExp.method || 'Bank Transfer'}</strong></div>
                    <div><span>Reference</span><strong>{previewExp.reference || '—'}</strong></div>
                  </div>
                  {previewExp.note && <p style={{ fontSize: 12.5, color: '#475569' }}>{previewExp.note}</p>}
                  {previewExp.attachmentUrl && (
                    <img src={previewExp.attachmentUrl} alt="Expense receipt attachment" style={{ width: '100%', maxHeight: 160, objectFit: 'contain', borderRadius: 8, border: '1px solid #e2e8f0', background: '#f8fafc', marginTop: 8 }} />
                  )}
                </div>
                {previewExp.status === 'Draft' && (
                  <button type="button" className="erp-btn erp-btn--primary" onClick={() => onPostExpense(previewExp.id)}>Post expense</button>
                )}
              </div>
            ) : <div className="erp-empty-box"><span>Hover an expense to inspect voucher.</span></div>}
          </aside>
        </div>
      </div>
    );
  }

  if (module === 'reports') {
    const validSales = dataset.invoices.filter((i) => i.status !== 'Draft' && i.status !== 'Cancelled');
    const validPurchases = dataset.purchases.filter((p) => p.status !== 'Draft' && p.status !== 'Cancelled');

    const getReportData = (): { title: string; columns: string[]; rows: (string | number)[][] } => {
      if (reportTab === 'sales') {
        return {
          title: 'Sales Report',
          columns: ['Invoice', 'Customer', 'Date', 'Status', 'Total', 'Paid', 'Balance'],
          rows: dataset.invoices.map((i) => [i.number, i.customerName, i.date, i.isOverdue ? 'Overdue' : i.status, i.total, i.paidAmount, Math.max(0, i.total - i.paidAmount)]),
        };
      }
      if (reportTab === 'receivables') {
        const list = validSales.filter((i) => i.total > i.paidAmount);
        return {
          title: 'Customer Receivables Report',
          columns: ['Invoice', 'Customer', 'Date', 'Status', 'Total', 'Paid', 'Balance'],
          rows: list.map((i) => [i.number, i.customerName, i.date, i.isOverdue ? 'Overdue' : i.status, i.total, i.paidAmount, Math.max(0, i.total - i.paidAmount)]),
        };
      }
      if (reportTab === 'purchases') {
        return {
          title: 'Purchase Report',
          columns: ['PO #', 'Supplier', 'Supplier Ref', 'Date', 'Status', 'Total', 'Paid', 'Balance'],
          rows: dataset.purchases.map((p) => [p.number, p.supplierName, p.supplierRef || '', p.date, p.status, p.total, p.paidAmount, Math.max(0, p.total - p.paidAmount)]),
        };
      }
      if (reportTab === 'payables') {
        const list = validPurchases.filter((p) => p.total > p.paidAmount);
        return {
          title: 'Supplier Payables Report',
          columns: ['PO #', 'Supplier', 'Supplier Ref', 'Date', 'Status', 'Total', 'Paid', 'Balance'],
          rows: list.map((p) => [p.number, p.supplierName, p.supplierRef || '', p.date, p.status, p.total, p.paidAmount, Math.max(0, p.total - p.paidAmount)]),
        };
      }
      if (reportTab === 'inventory') {
        return {
          title: 'Inventory Report',
          columns: ['SKU', 'Product', 'Category', 'Stock', 'Threshold', 'Status', 'Cost Price', 'Selling Price', 'Stock Value'],
          rows: dataset.products.map((p) => [p.sku, p.name, p.category, p.stock, p.threshold, p.stock <= 0 ? 'Out of stock' : p.stock <= p.threshold ? 'Low stock' : 'In stock', p.costPrice, p.unitPrice, Math.max(0, p.stock) * p.costPrice]),
        };
      }
      return {
        title: 'Expense Summary Report',
        columns: ['Voucher', 'Date', 'Category', 'Vendor', 'Method', 'Reference', 'Status', 'Amount'],
        rows: dataset.expenses.map((e) => [e.number, e.date, e.category, e.vendor, e.method || 'Bank Transfer', e.reference || '', e.status, e.amount]),
      };
    };

    const exportCurrent = () => {
      // Live workspaces export from the server so the CSV matches persisted transaction values.
      if (isLive) {
        workspaceApi.downloadReportCsv(reportTab).catch((e: Error) => window.alert(`Could not export report: ${e.message}`));
        return;
      }
      const r = getReportData();
      downloadCSV(`${dataset.business.id}-${reportTab}.csv`, r.columns, r.rows);
    };
    const exportCurrentPdf = () => {
      const r = getReportData();
      printReportPdf({ title: r.title, business: dataset.business, columns: r.columns, rows: r.rows });
    };
    const tabs: { id: typeof reportTab; label: string }[] = [
      { id: 'sales', label: 'Sales' }, { id: 'purchases', label: 'Purchases' }, { id: 'inventory', label: 'Inventory' },
      { id: 'receivables', label: 'Receivables' }, { id: 'payables', label: 'Payables' }, { id: 'expenses', label: 'Expenses' },
    ];
    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Reports" /><p>Export any of the 6 reports as CSV or printable landscape A4 PDF.</p></div>
          <div className="erp-actions-row">
            <button type="button" className="erp-btn" onClick={exportCurrentPdf}>{DashIcon.printer(15)} Export PDF</button>
            <button type="button" className="erp-btn erp-btn--primary" onClick={exportCurrent}>{DashIcon.download(15)} Export CSV</button>
          </div>
        </div>
        <div className="erp-seg-group" style={{ flexWrap: 'wrap', width: 'fit-content' }}>
          {tabs.map((t) => (
            <button key={t.id} type="button" className={`erp-seg-btn ${reportTab === t.id ? 'erp-seg-btn--active' : ''}`} onClick={() => setReportTab(t.id)}>{t.label}</button>
          ))}
        </div>
        <section className="erp-card erp-row-enter" key={reportTab}>
          <div className="erp-table-wrap">
            {(reportTab === 'sales' || reportTab === 'receivables') && (
              <table className="erp-table">
                <thead><tr><th>Invoice</th><th>Customer</th><th>Status</th><th className="erp-num">Total</th><th className="erp-num">Balance</th></tr></thead>
                <tbody>
                  {(reportTab === 'sales' ? dataset.invoices : validSales.filter((i) => i.total > i.paidAmount)).map((i) => (
                    <tr key={i.id} className="erp-hover-row"><td><strong>{i.number}</strong></td><td>{i.customerName}</td><td><span className={`erp-badge ${badgeClass(i.isOverdue ? 'Overdue' : i.status)}`}>{i.isOverdue ? 'Overdue' : i.status}</span></td><td className="erp-num">{formatINR(i.total)}</td><td className="erp-num"><strong>{formatINR(Math.max(0, i.total - i.paidAmount))}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {(reportTab === 'purchases' || reportTab === 'payables') && (
              <table className="erp-table">
                <thead><tr><th>PO #</th><th>Supplier</th><th>Status</th><th className="erp-num">Total</th><th className="erp-num">Balance</th></tr></thead>
                <tbody>
                  {(reportTab === 'purchases' ? dataset.purchases : validPurchases.filter((p) => p.total > p.paidAmount)).map((p) => (
                    <tr key={p.id} className="erp-hover-row"><td><strong>{p.number}</strong></td><td>{p.supplierName}</td><td><span className={`erp-badge ${badgeClass(p.status)}`}>{p.status}</span></td><td className="erp-num">{formatINR(p.total)}</td><td className="erp-num"><strong>{formatINR(Math.max(0, p.total - p.paidAmount))}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {reportTab === 'inventory' && (
              <table className="erp-table">
                <thead><tr><th>SKU</th><th>Product</th><th className="erp-num">Stock</th><th className="erp-num">Stock Value</th></tr></thead>
                <tbody>
                  {dataset.products.map((p) => (
                    <tr key={p.id}><td><code>{p.sku}</code></td><td><strong>{p.name}</strong></td><td className="erp-num">{p.stock} {p.unit}</td><td className="erp-num"><strong>{formatINR(p.stock * p.costPrice)}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            )}
            {reportTab === 'expenses' && (
              <table className="erp-table">
                <thead><tr><th>Voucher</th><th>Category</th><th>Vendor</th><th>Status</th><th className="erp-num">Amount</th></tr></thead>
                <tbody>
                  {dataset.expenses.map((e) => (
                    <tr key={e.id}><td><strong>{e.number}</strong></td><td>{e.category}</td><td>{e.vendor}</td><td><span className={`erp-badge ${badgeClass(e.status)}`}>{e.status}</span></td><td className="erp-num"><strong>{formatINR(e.amount)}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    );
  }

  if (module === 'team') {
    if (role !== 'owner') {
      return (
        <section className="erp-card">
          <div className="erp-empty-box"><strong>Owner access required</strong><span>Only the Business Owner can add employees or manage permissions.</span></div>
        </section>
      );
    }
    return (
      <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
        <div className="erp-page-head">
          <div><RiseHeading text="Team Members" /><p>Add employees, assign roles and module permissions, and manage invitations.</p></div>
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => onOpenAction('team')}>{DashIcon.plus(15)} Invite employee</button>
        </div>
        {resetNotice && <div className="erp-card" style={{ background: '#f0fdfa', borderColor: '#99f6e4', fontSize: 13, color: '#0f766e', padding: '12px 16px' }}>{resetNotice}</div>}
        <section className="erp-card erp-row-enter">
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>Employee</th><th>Role</th><th>Assigned Modules</th><th>Status</th><th>Last active</th><th className="erp-num">Actions</th></tr></thead>
              <tbody>
                {dataset.team.map((m) => (
                  <tr key={m.id} className="erp-hover-row">
                    <td><strong>{m.name}</strong><br /><span style={{ fontSize: 12, color: '#64748b' }}>{m.email}</span></td>
                    <td>{ROLE_LABEL[m.role]}</td><td>{m.modules.length} modules</td>
                    <td><span className={`erp-badge ${badgeClass(m.status)}`}>{m.status}</span></td><td>{m.lastActive}</td>
                    <td className="erp-num">
                      {m.role !== 'owner' && (
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button type="button" className="erp-btn erp-btn--sm" onClick={() => setResetNotice(`Password recovery link queued for ${m.email}.`)}>Reset pass</button>
                          {m.status === 'Suspended' ? (
                            <button type="button" className="erp-btn erp-btn--sm" onClick={() => onToggleMemberStatus(m.id)}>Reactivate</button>
                          ) : (
                            <button
                              type="button"
                              className="erp-btn erp-btn--sm erp-btn--danger"
                              onClick={() =>
                                setConfirmAction({
                                  title: `Suspend ${m.name}?`,
                                  message: `Are you sure you want to suspend ${m.name} (${m.email})? They will lose workspace access until reactivated.`,
                                  confirmLabel: 'Yes, suspend member',
                                  tone: 'warning',
                                  onConfirm: () => onToggleMemberStatus(m.id),
                                })
                              }
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {confirmAction && (
          <div className="erp-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={() => setConfirmAction(null)}>
            <div className="erp-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
              <div className="erp-modal__head">
                <h2 id="confirm-title">{confirmAction.title}</h2>
                <button type="button" className="erp-icon-btn" onClick={() => setConfirmAction(null)} aria-label="Close">{DashIcon.x(18)}</button>
              </div>
              <p style={{ fontSize: 13.5, color: '#475569', lineHeight: 1.55 }}>{confirmAction.message}</p>
              <div className="erp-modal__foot">
                <button type="button" className="erp-btn" onClick={() => setConfirmAction(null)}>Cancel</button>
                <button
                  type="button"
                  className={`erp-btn ${confirmAction.tone === 'danger' ? 'erp-btn--danger-solid' : 'erp-btn--warn-solid'}`}
                  onClick={() => {
                    confirmAction.onConfirm();
                    setConfirmAction(null);
                  }}
                >
                  {confirmAction.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (role !== 'owner') {
    return (
      <section className="erp-card">
        <div className="erp-empty-box">
          <strong>Owner access required</strong>
          <span>Only the Business Owner can edit business settings, taxes, and master data.</span>
        </div>
      </section>
    );
  }

  return (
    <div className="erp-content erp-page-enter" style={{ padding: 0 }}>
      <div className="erp-page-head">
        <div>
          <RiseHeading text="Settings" />
          <p>Business profile, GST taxes, document numbering, master data, and role permissions for {dataset.business.name}.</p>
        </div>
        {bizSaved && <span className="erp-badge erp-badge--ok">Saved successfully</span>}
      </div>

      <div className="erp-settings-grid">
        {/* 1. Business Profile & Tax */}
        <ScrollSection>
          <section className="erp-card">
            <div className="erp-card__head">
              <div>
                <h2>Business profile & tax</h2>
                <p>Shown on printed invoices and reports</p>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdateBusiness({
                  name: bizNameDraft,
                  city: bizCityDraft,
                  address: bizAddressDraft,
                  phone: bizPhoneDraft,
                  gstin: bizGstinDraft,
                  logoUrl: bizLogoDraft,
                  currency: bizCurrencyDraft,
                  timezone: bizTimezoneDraft,
                  invoicePrefix: bizPrefixDraft,
                  invoiceNextNumber: Math.max(1, Number(bizInvNextDraft) || 1),
                  invoiceFooter: bizInvFooterDraft,
                  poPrefix: poPrefixDraft,
                  paymentTerms: payTermsDraft,
                  taxLabel: bizTaxLabelDraft.trim() || 'GST',
                  defaultTaxRate: Number(bizTaxDraft) || 18,
                  defaultLowStockThreshold: Math.max(0, Number(bizMinStockDraft) || 0),
                  allowNegativeStock: bizAllowNegative,
                });
                setBizSaved(true);
                window.setTimeout(() => setBizSaved(false), 2200);
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div className="erp-form-grid">
                <div className="erp-field erp-field--full">
                  <label htmlFor="s-logo">Business logo (shown on Tax Invoice PDF)</label>
                  <div className="erp-upload-row">
                    {bizLogoDraft ? (
                      <img src={bizLogoDraft} alt="Business logo preview" style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'contain', border: '1px solid #e2e8f0', background: '#fff', padding: 4 }} />
                    ) : (
                      <div style={{ width: 52, height: 52, borderRadius: 10, background: '#0f172a', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 16 }}>
                        {getInitials(bizNameDraft || 'BZ')}
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <label htmlFor="s-logo" className="erp-upload-label">
                          {bizLogoDraft ? 'Change logo' : 'Upload logo (PNG/JPG/WebP)'}
                        </label>
                        {bizLogoDraft && (
                          <button
                            type="button"
                            className="erp-btn erp-btn--sm"
                            onClick={() => {
                              setBizLogoDraft('');
                              setBizLogoErr('');
                              onUpdateBusiness({ logoUrl: '' });
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <span style={{ fontSize: 11.5, color: '#64748b' }}>Auto-resized & saved · Shown in sidebar and Tax Invoice PDFs</span>
                      {bizLogoErr && <span className="erp-form-err">{bizLogoErr}</span>}
                      <input
                        id="s-logo"
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setBizLogoErr('');
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result !== 'string') return;
                            const img = new Image();
                            img.onload = () => {
                              const maxDim = 256;
                              const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                              const canvas = document.createElement('canvas');
                              canvas.width = Math.max(1, Math.round(img.width * scale));
                              canvas.height = Math.max(1, Math.round(img.height * scale));
                              const ctx = canvas.getContext('2d');
                              if (!ctx) return;
                              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                              const dataUrl = canvas.toDataURL('image/png', 0.9);
                              setBizLogoDraft(dataUrl);
                              // Persist immediately so sidebar logo & invoices update right away
                              onUpdateBusiness({ logoUrl: dataUrl });
                            };
                            img.onerror = () => setBizLogoErr('Could not read that image file.');
                            img.src = reader.result;
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </div>
                  </div>
                </div>
                <div className="erp-field"><label htmlFor="s-name">Business name</label><input id="s-name" className="erp-input" value={bizNameDraft} onChange={(e) => setBizNameDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-city">City</label><input id="s-city" className="erp-input" value={bizCityDraft} onChange={(e) => setBizCityDraft(e.target.value)} /></div>
                <div className="erp-field erp-field--full"><label htmlFor="s-addr">Business address</label><input id="s-addr" className="erp-input" placeholder="Enter your business address" value={bizAddressDraft} onChange={(e) => setBizAddressDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-phone">Phone</label><input id="s-phone" className="erp-input" placeholder="+91 ..." value={bizPhoneDraft} onChange={(e) => setBizPhoneDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-gst">GSTIN</label><input id="s-gst" className="erp-input" placeholder="24ABCDE1234F1Z5" value={bizGstinDraft} onChange={(e) => setBizGstinDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-prefix">Invoice prefix</label><input id="s-prefix" className="erp-input" value={bizPrefixDraft} onChange={(e) => setBizPrefixDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-invnext">Next invoice #</label><input id="s-invnext" type="number" min="1" className="erp-input" value={bizInvNextDraft} onChange={(e) => setBizInvNextDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-po">PO prefix</label><input id="s-po" className="erp-input" value={poPrefixDraft} onChange={(e) => setPoPrefixDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-taxlabel">Tax label</label><input id="s-taxlabel" className="erp-input" placeholder="GST / VAT" value={bizTaxLabelDraft} onChange={(e) => setBizTaxLabelDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-tax">Default tax %</label><input id="s-tax" type="number" min="0" max="28" className="erp-input" value={bizTaxDraft} onChange={(e) => setBizTaxDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="s-terms">Default payment terms</label><input id="s-terms" className="erp-input" value={payTermsDraft} onChange={(e) => setPayTermsDraft(e.target.value)} /></div>
                <div className="erp-field">
                  <label htmlFor="s-curr">Currency</label>
                  <select id="s-curr" className="erp-input" value={bizCurrencyDraft} onChange={(e) => setBizCurrencyDraft(e.target.value)}>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
                <div className="erp-field">
                  <label htmlFor="s-tz">Timezone</label>
                  <select id="s-tz" className="erp-input" value={bizTimezoneDraft} onChange={(e) => setBizTimezoneDraft(e.target.value)}>
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                    <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                    <option value="Europe/London">Europe/London</option>
                    <option value="America/New_York">America/New_York</option>
                  </select>
                </div>
                <div className="erp-field">
                  <label htmlFor="s-minstock">Default min stock balance</label>
                  <input id="s-minstock" type="number" min="0" className="erp-input" value={bizMinStockDraft} onChange={(e) => setBizMinStockDraft(e.target.value)} />
                  <span style={{ fontSize: 11, color: '#64748b' }}>Used as reorder alert threshold for new products (default 5)</span>
                </div>
                <div className="erp-field erp-field--full">
                  <label htmlFor="s-footer">Invoice footer note</label>
                  <input id="s-footer" className="erp-input" placeholder="Thank you for your business. Subject to local jurisdiction." value={bizInvFooterDraft} onChange={(e) => setBizInvFooterDraft(e.target.value)} />
                </div>
                <div className="erp-field erp-field--full">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textTransform: 'none', letterSpacing: 0 }}>
                    <input type="checkbox" checked={bizAllowNegative} onChange={(e) => setBizAllowNegative(e.target.checked)} />
                    <span>Allow negative stock (auditable override logged on every stock movement below zero)</span>
                  </label>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="submit" className="erp-btn erp-btn--primary">Save business settings</button>
              </div>
            </form>
          </section>
        </ScrollSection>

        {/* 2. Configurable Master Data */}
        <ScrollSection delay={60}>
          <section className="erp-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="erp-card__head" style={{ marginBottom: 0 }}>
              <div>
                <h2>Master data lists</h2>
                <p>Reusable categories, units, and payment options</p>
              </div>
            </div>

            <div>
              <strong style={{ display: 'block', fontSize: 12, color: '#475569', marginBottom: 8 }}>Product categories ({masterCats.length})</strong>
              <div className="erp-tag-list">
                {masterCats.map((cat) => (
                  <span key={cat.id} className="erp-tag-pill">
                    {cat.value}
                    <button type="button" aria-label={`Remove ${cat.value}`} onClick={() => onDeleteMasterData?.(cat.id)}>×</button>
                  </span>
                ))}
                {!masterCats.length && <span style={{ fontSize: 12, color: '#64748b' }}>No categories saved yet.</span>}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input className="erp-input" style={{ flex: 1, height: 34 }} value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Add category..." />
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 34 }}
                  onClick={() => {
                    const v = newCat.trim();
                    if (!v) return;
                    onAddMasterData?.('CATEGORY', v);
                    setNewCat('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 14 }}>
              <strong style={{ display: 'block', fontSize: 12, color: '#475569', marginBottom: 8 }}>Units of measure ({masterUnits.length})</strong>
              <div className="erp-tag-list">
                {masterUnits.map((u) => (
                  <span key={u.id} className="erp-tag-pill">
                    {u.value}
                    <button type="button" aria-label={`Remove ${u.value}`} onClick={() => onDeleteMasterData?.(u.id)}>×</button>
                  </span>
                ))}
                {!masterUnits.length && <span style={{ fontSize: 12, color: '#64748b' }}>No units saved yet.</span>}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input className="erp-input" style={{ flex: 1, height: 34 }} value={newUnit} onChange={(e) => setNewUnit(e.target.value)} placeholder="Add unit..." />
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 34 }}
                  onClick={() => {
                    const v = newUnit.trim();
                    if (!v) return;
                    onAddMasterData?.('UNIT', v);
                    setNewUnit('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 14 }}>
              <strong style={{ display: 'block', fontSize: 12, color: '#475569', marginBottom: 8 }}>Payment methods ({masterPayMethods.length})</strong>
              <div className="erp-tag-list">
                {masterPayMethods.map((pm) => (
                  <span key={pm.id} className="erp-tag-pill">
                    {pm.value}
                    <button type="button" aria-label={`Remove ${pm.value}`} onClick={() => onDeleteMasterData?.(pm.id)}>×</button>
                  </span>
                ))}
                {!masterPayMethods.length && <span style={{ fontSize: 12, color: '#64748b' }}>Defaults: UPI, Bank Transfer, Cash, Card.</span>}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input className="erp-input" style={{ flex: 1, height: 34 }} value={newPayMethod} onChange={(e) => setNewPayMethod(e.target.value)} placeholder="Add payment method..." />
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 34 }}
                  onClick={() => {
                    const v = newPayMethod.trim();
                    if (!v) return;
                    onAddMasterData?.('PAYMENT_METHOD', v);
                    setNewPayMethod('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 14 }}>
              <strong style={{ display: 'block', fontSize: 12, color: '#475569', marginBottom: 8 }}>Expense categories ({masterExpCats.length})</strong>
              <div className="erp-tag-list">
                {masterExpCats.map((ec) => (
                  <span key={ec.id} className="erp-tag-pill">
                    {ec.value}
                    <button type="button" aria-label={`Remove ${ec.value}`} onClick={() => onDeleteMasterData?.(ec.id)}>×</button>
                  </span>
                ))}
                {!masterExpCats.length && <span style={{ fontSize: 12, color: '#64748b' }}>Defaults: Logistics, Utilities, Rent, Payroll, etc.</span>}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <input className="erp-input" style={{ flex: 1, height: 34 }} value={newExpCat} onChange={(e) => setNewExpCat(e.target.value)} placeholder="Add expense category..." />
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 34 }}
                  onClick={() => {
                    const v = newExpCat.trim();
                    if (!v) return;
                    onAddMasterData?.('EXPENSE_CATEGORY', v);
                    setNewExpCat('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>
          </section>
        </ScrollSection>
      </div>

      {/* 3. Role & Permission Matrix */}
      <ScrollSection delay={90}>
        <section className="erp-card">
          <div className="erp-card__head">
            <div>
              <h2>Role permissions matrix</h2>
              <p>Modules visible to each workspace role</p>
            </div>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Owner</th>
                  <th>Manager</th>
                  <th>Sales Staff</th>
                  <th>Purchasing Staff</th>
                </tr>
              </thead>
              <tbody>
                {ALL_MODULES.map((m) => (
                  <tr key={m.id}>
                    <td><strong>{m.label}</strong></td>
                    {(['owner', 'manager', 'sales', 'purchasing'] as RoleKey[]).map((rk) => (
                      <td key={rk}>
                        <span className={`erp-badge ${ROLE_MODULES[rk].includes(m.id) ? 'erp-badge--ok' : 'erp-badge--muted'}`}>
                          {ROLE_MODULES[rk].includes(m.id) ? 'Allowed' : 'Hidden'}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </ScrollSection>
      {/* 3b. Owner-editable permissions and emailed confirmation */}
      <ScrollSection delay={98}>
        <PermissionsPanel />
      </ScrollSection>
      {/* 4. Payments & Auto-Collection Configuration */}
      <ScrollSection delay={105}>
        <section className="erp-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="erp-card__head" style={{ marginBottom: 0 }}>
            <div>
              <h2>Payments &amp; auto-collection</h2>
              <p>Enter your PhonePe, Google Pay, Paytm, or any UPI ID — auto-saves to your account and updates all invoices &amp; PDFs instantly</p>
            </div>
            {payCfgState === 'saving' && <span className="erp-badge erp-badge--warn">Auto-saving…</span>}
            {payCfgState === 'saved' && <span className="erp-badge erp-badge--ok">{payCfgMsg || 'Saved'}</span>}
            {payCfgState === 'error' && <span className="erp-badge erp-badge--bad">{payCfgMsg || 'Save failed'}</span>}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void savePaymentConfig({
                upiId: payUpiDraft,
                bankName: payBankNameDraft,
                bankAccountName: payBankAcctNameDraft,
                bankAccountNo: payBankAcctNoDraft,
                bankIfsc: payBankIfscDraft,
                razorpayKeyId: payRzpKeyDraft,
                autoPayQrOnInvoice: payAutoQrDraft,
                autoMarkPaidOnWebhook: payAutoSettleDraft,
              });
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <div className={`erp-upi-settings-grid${isValidUpiId(payUpiDraft) ? '' : ' erp-upi-settings-grid--single'}`}>
              <div className="erp-form-grid">
                <div className="erp-field">
                  <label htmlFor="p-upi" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span>Business UPI ID (PhonePe / GPay / Paytm)</span>
                    {payUpiDraft.trim() && isValidUpiId(payUpiDraft) && (
                      <span className="erp-badge erp-badge--info" style={{ fontSize: 10 }}>{detectUpiProvider(payUpiDraft)}</span>
                    )}
                  </label>
                  <input id="p-upi" className="erp-input" placeholder="9876543210@ybl or merchant@okaxis" value={payUpiDraft} onChange={(e) => setPayUpiDraft(e.target.value)} />
                  <small style={{ fontSize: 11, color: '#64748b' }}>Auto-saves as you type · Supports @ybl / @ibl / @axl (PhonePe), @ok* (GPay), @paytm, @upi</small>
                </div>
                <div className="erp-field"><label htmlFor="p-rzp">Razorpay Key ID (publishable)</label><input id="p-rzp" className="erp-input" placeholder="rzp_live_..." value={payRzpKeyDraft} onChange={(e) => setPayRzpKeyDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="p-bname">Bank name</label><input id="p-bname" className="erp-input" placeholder="HDFC Bank" value={payBankNameDraft} onChange={(e) => setPayBankNameDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="p-bacctname">Account holder name</label><input id="p-bacctname" className="erp-input" value={payBankAcctNameDraft} onChange={(e) => setPayBankAcctNameDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="p-bacctno">Account number</label><input id="p-bacctno" className="erp-input" value={payBankAcctNoDraft} onChange={(e) => setPayBankAcctNoDraft(e.target.value)} /></div>
                <div className="erp-field"><label htmlFor="p-ifsc">IFSC code</label><input id="p-ifsc" className="erp-input" maxLength={15} placeholder="HDFC0001234" value={payBankIfscDraft} onChange={(e) => setPayBankIfscDraft(e.target.value.toUpperCase())} /></div>
                <div className="erp-field erp-field--full">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textTransform: 'none', letterSpacing: 0 }}>
                    <input type="checkbox" checked={payAutoQrDraft} onChange={(e) => setPayAutoQrDraft(e.target.checked)} />
                    <span>Embed scannable UPI QR &amp; bank transfer details on unpaid A4 Invoice PDFs</span>
                  </label>
                </div>
                <div className="erp-field erp-field--full">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', textTransform: 'none', letterSpacing: 0 }}>
                    <input type="checkbox" checked={payAutoSettleDraft} onChange={(e) => setPayAutoSettleDraft(e.target.checked)} />
                    <span>Automatically mark invoices as Paid / Partial when a verified payment webhook arrives</span>
                  </label>
                </div>
              </div>
              {isValidUpiId(payUpiDraft) && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 10, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <UpiQrCode
                    value={buildUpiUri({ upiId: payUpiDraft, payeeName: bizNameDraft || dataset.business.name, currency: bizCurrencyDraft || 'INR' })}
                    size={112}
                    label="Live merchant UPI QR preview"
                  />
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#0f172a' }}>{detectUpiProvider(payUpiDraft)} QR</span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>Live scan test</span>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 10px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 12 }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Webhook URL:</span>
                <code style={{ flex: 1, minWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#0f172a' }}>
                  {`${typeof window !== 'undefined' ? window.location.origin : ''}${gwStatus?.webhookPath || '/api/payments/razorpay/webhook'}`}
                </code>
                <button
                  type="button"
                  className="erp-btn erp-btn--sm"
                  style={{ height: 26, fontSize: 11, padding: '0 8px' }}
                  onClick={() => {
                    const url = `${window.location.origin}${gwStatus?.webhookPath || '/api/payments/razorpay/webhook'}`;
                    navigator.clipboard?.writeText(url).catch(() => {});
                    setPayCfgState('saved');
                    setPayCfgMsg('Webhook URL copied.');
                  }}
                >
                  Copy
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                  <span className={`erp-badge ${gwStatus?.razorpayWebhookSecretConfigured ? 'erp-badge--ok' : 'erp-badge--muted'}`}>
                    Webhook: {gwStatus?.razorpayWebhookSecretConfigured ? 'Connected' : 'Pending server key'}
                  </span>
                  <span className={`erp-badge ${gwStatus?.razorpayKeySecretConfigured ? 'erp-badge--ok' : 'erp-badge--muted'}`}>
                    Gateway secret: {gwStatus?.razorpayKeySecretConfigured ? 'Configured' : 'Pending server key'}
                  </span>
                  <span className={`erp-badge ${gwStatus?.emailProviderConfigured ? 'erp-badge--ok' : 'erp-badge--muted'}`}>
                    Email alerts: {gwStatus?.emailProviderConfigured ? 'Connected' : 'Pending server key'}
                  </span>
                </div>
                <button type="submit" className="erp-btn erp-btn--primary" disabled={payCfgState === 'saving'}>
                  {payCfgState === 'saving' ? 'Saving…' : 'Save now'}
                </button>
              </div>
            </div>
          </form>
        </section>
      </ScrollSection>

      <ScrollSection delay={110}>
        <div className="erp-settings-grid">
          {/* Appearance / Theme */}
          <section className="erp-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="erp-card__head" style={{ marginBottom: 0 }}>
              <div>
                <h2>Appearance</h2>
                <p>Choose your preferred workspace theme</p>
              </div>
            </div>
            <div className="erp-seg-group" role="radiogroup" aria-label="Workspace theme" style={{ width: 'fit-content' }}>
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'light'}
                className={`erp-seg-btn ${theme === 'light' ? 'erp-seg-btn--active' : ''}`}
                onClick={() => onThemeChange?.('light')}
              >
                Light mode
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'dark'}
                className={`erp-seg-btn ${theme === 'dark' ? 'erp-seg-btn--active' : ''}`}
                onClick={() => onThemeChange?.('dark')}
              >
                Dark mode
              </button>
            </div>
            <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
              Your preference is remembered automatically on this device.
            </p>
          </section>

          {/* Review / Complaint / Contact Admin */}
          <section className="erp-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="erp-card__head" style={{ marginBottom: 0 }}>
              <div>
                <h2>Feedback &amp; support</h2>
                <p>Share a public review or report an issue to the administrator</p>
              </div>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setFbError('');
                setFbNotice('');
                if (fbMessage.trim().length < 5) {
                  setFbError('Please write at least 5 characters.');
                  return;
                }
                setFbSending(true);
                try {
                  if (isLive) {
                    const res = await workspaceApi.submitFeedback({
                      kind: fbKind,
                      rating: fbKind === 'REVIEW' ? fbRating : undefined,
                      subject: fbSubject.trim() || undefined,
                      message: fbMessage.trim(),
                    });
                    setFbNotice(res?.message || 'Thank you! Your message was sent.');
                  } else {
                    setFbNotice(fbKind === 'REVIEW' ? 'Thank you for your review!' : 'Your support request has been noted.');
                  }
                  setFbSubject('');
                  setFbMessage('');
                } catch {
                  setFbError('Unable to send right now. Please try again shortly.');
                } finally {
                  setFbSending(false);
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <div className="erp-seg-group" role="tablist" style={{ width: 'fit-content' }}>
                <button type="button" role="tab" aria-selected={fbKind === 'REVIEW'} className={`erp-seg-btn ${fbKind === 'REVIEW' ? 'erp-seg-btn--active' : ''}`} onClick={() => setFbKind('REVIEW')}>
                  Public review
                </button>
                <button type="button" role="tab" aria-selected={fbKind === 'COMPLAINT'} className={`erp-seg-btn ${fbKind === 'COMPLAINT' ? 'erp-seg-btn--active' : ''}`} onClick={() => setFbKind('COMPLAINT')}>
                  Report issue
                </button>
              </div>

              {fbKind === 'REVIEW' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginRight: 4 }}>Rating:</span>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`${star} star${star > 1 ? 's' : ''}`}
                      onClick={() => setFbRating(star)}
                      style={{
                        border: 0,
                        background: 'transparent',
                        cursor: 'pointer',
                        fontSize: 20,
                        lineHeight: 1,
                        padding: '2px 3px',
                        color: star <= fbRating ? '#f59e0b' : '#cbd5e1',
                      }}
                    >
                      ★
                    </button>
                  ))}
                </div>
              )}

              {fbKind === 'COMPLAINT' && (
                <input
                  className="erp-input"
                  value={fbSubject}
                  onChange={(e) => setFbSubject(e.target.value)}
                  placeholder="Short subject (e.g. Issue with invoice print)"
                />
              )}

              <textarea
                className="erp-input"
                rows={3}
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                placeholder={fbKind === 'REVIEW' ? 'Tell other businesses what you like about Bizora...' : 'Describe the issue you ran into...'}
                style={{ resize: 'vertical', minHeight: 72 }}
              />
              {fbError && <span className="erp-form-err" role="alert">{fbError}</span>}
              {fbNotice && <span className="erp-badge erp-badge--ok" role="status">{fbNotice}</span>}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="erp-btn erp-btn--primary erp-btn--sm" disabled={fbSending}>
                  {fbSending ? 'Sending...' : fbKind === 'REVIEW' ? 'Submit review' : 'Send to admin'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </ScrollSection>

      {/* 4. Danger Zone — Delete Organization or Account via 6-digit OTP */}
      <ScrollSection delay={120}>
        <DangerZonePanel businessName={dataset.business.name} role={role} />
      </ScrollSection>
    </div>
  );
}
