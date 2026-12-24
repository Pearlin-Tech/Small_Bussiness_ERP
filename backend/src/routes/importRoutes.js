import express from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';
import { fail, handle, parse } from '../lib/http.js';
import { checkRows, IMPORT_FIELDS, MAX_ROWS, toRecord } from '../lib/importer.js';

export const importRouter = express.Router();
importRouter.use(requireFirebaseAuth, requireActiveMembership, requireRole('OWNER', 'MANAGER'));

const bodySchema = z.object({
  rows: z.array(z.record(z.string(), z.string().max(1000))).min(1, 'The file has no rows.').max(MAX_ROWS, `Import up to ${MAX_ROWS} rows at a time.`),
  mode: z.enum(['skip', 'update']).default('skip'),
  fileName: z.string().max(160).optional(),
});
const MODEL = { customers: 'customer', suppliers: 'supplier', products: 'product' };
const existing = async (db, kind, businessId) => {
  const rows = await db[MODEL[kind]].findMany({ where: { businessId }, select: { id: true, ...(kind === 'products' ? { sku: true } : { name: true }) } });
  return new Map(rows.map((r) => [(r.sku ?? r.name).trim().toLowerCase(), r.id]));
};
const kindOf = (req) => {
  if (!Object.hasOwn(IMPORT_FIELDS, req.params.kind)) throw fail(404, 'Unknown import type.');
  return req.params.kind;
};
const tally = (checked) => checked.reduce((a, r) => ({ ...a, [r.action]: (a[r.action] || 0) + 1 }), { create: 0, update: 0, skip: 0, error: 0 });

importRouter.get('/history', handle(async (req, res) => {
  const jobs = await prisma.importJob.findMany({ where: { businessId: req.auth.businessId }, orderBy: { createdAt: 'desc' }, take: 15 });
  res.json({ jobs });
}));

importRouter.post('/:kind/preview', handle(async (req, res) => {
  const kind = kindOf(req);
  const { rows, mode } = parse(bodySchema, req.body);
  const checked = checkRows(kind, rows, await existing(prisma, kind, req.auth.businessId), mode);
  res.json({ counts: tally(checked), rows: checked.map(({ line, data, errors, action }) => ({ line, data, errors, action })) });
}));

importRouter.post('/:kind/commit', handle(async (req, res) => {
  const kind = kindOf(req);
  const { rows, mode, fileName } = parse(bodySchema, req.body);
  const { businessId, user, membership } = req.auth;
  const counts = await prisma.$transaction(async (tx) => {
    await tx.business.update({ where: { id: businessId }, data: { updatedAt: new Date() }, select: { id: true } });
    const known = await existing(tx, kind, businessId);
    const checked = checkRows(kind, rows, known, mode);
    const c = tally(checked);
    if (c.error) throw fail(422, `${c.error} rows still have errors. Nothing was imported.`, 'ROWS_INVALID');

    for (const r of checked.filter((x) => x.action === 'update')) await tx[MODEL[kind]].update({ where: { id: known.get(r.key) }, data: toRecord(kind, r.data) });
    const fresh = checked.filter((x) => x.action === 'create');
    if (kind === 'products' && fresh.length) {
      const biz = membership.business;
      await tx.product.createMany({
        data: fresh.map(({ data: d }) => ({
          category: 'General', taxRate: biz.defaultTaxRate, threshold: biz.defaultLowStockThreshold, ...toRecord(kind, d), costPriceP: Math.round((d.costPrice ?? 0) * 100), qrCode: d.barcode || d.sku, stock: d.stock || 0, businessId,
        })),
      });
      const stocked = new Map(fresh.filter((r) => r.data.stock > 0).map((r) => [r.data.sku, r.data.stock]));
      if (stocked.size) {
        const wh = (await tx.warehouse.findFirst({ where: { businessId, isDefault: true } })) || (await tx.warehouse.create({ data: { businessId, code: 'MAIN', name: 'Main Warehouse', city: biz.city || null, isDefault: true } }));
        const saved = await tx.product.findMany({ where: { businessId, sku: { in: [...stocked.keys()] } }, select: { id: true, sku: true } });
        await tx.warehouseStock.createMany({ data: saved.map((p) => ({ businessId, warehouseId: wh.id, productId: p.id, quantity: stocked.get(p.sku) })) });
        await tx.inventoryMovement.createMany({
          data: saved.map((p) => ({ businessId, productId: p.id, warehouseId: wh.id, warehouseName: wh.name, type: 'MANUAL_ADJUSTMENT', delta: stocked.get(p.sku), balanceAfter: stocked.get(p.sku), reason: 'Opening stock from CSV import', refType: 'ADJUSTMENT', refId: p.id, userId: user.id, userName: user.name })),
        });
      }
    } else if (fresh.length) {
      await tx[MODEL[kind]].createMany({ data: fresh.map(({ data: d }) => ({ contact: d.contact || d.name, ...toRecord(kind, d), businessId })) });
    }
    await tx.importJob.create({ data: { businessId, kind, fileName, created: c.create, updated: c.update, skipped: c.skip, createdByName: user.name } });
    return c;
  }, { timeout: 60_000, maxWait: 10_000 });
  res.status(201).json({ counts });
}));
