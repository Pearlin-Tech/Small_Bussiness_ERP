import express from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireFirebaseAuth } from '../middleware/auth.js';
import { requireActiveMembership, requireRole } from '../middleware/rbac.js';

export const warehouseRouter = express.Router();

warehouseRouter.use(requireFirebaseAuth, requireActiveMembership);

// Auto-bootstrap "Main Warehouse" on first visit and backfill any unallocated Product.stock
async function ensureDefaultWarehouse(businessId, businessCity) {
  let wh = await prisma.warehouse.findFirst({ where: { businessId, isDefault: true } });
  if (!wh) {
    wh = await prisma.warehouse.findFirst({ where: { businessId }, orderBy: { createdAt: 'asc' } });
  }
  if (!wh) {
    wh = await prisma.warehouse.create({
      data: {
        businessId,
        code: 'MAIN',
        name: 'Main Warehouse',
        city: businessCity || null,
        isDefault: true,
        active: true,
      },
    });
  }
  // Ensure every existing product has at least one WarehouseStock row reflecting its current total
  const products = await prisma.product.findMany({ where: { businessId }, select: { id: true, stock: true } });
  const existingStocks = await prisma.warehouseStock.findMany({ where: { businessId }, select: { productId: true } });
  const hasStockSet = new Set(existingStocks.map((s) => s.productId));
  for (const p of products) {
    if (!hasStockSet.has(p.id)) {
      await prisma.warehouseStock.create({
        data: { businessId, warehouseId: wh.id, productId: p.id, quantity: p.stock },
      }).catch(() => {});
    }
  }
  return wh;
}

// GET /api/warehouses/overview — warehouses, per-warehouse stock, batches & BOM recipes
warehouseRouter.get('/overview', requireRole('OWNER', 'MANAGER', 'SALES', 'PURCHASING'), async (req, res) => {
  const businessId = req.auth.businessId;
  try {
    await ensureDefaultWarehouse(businessId, req.auth.membership.business.city);
    const [warehouses, stocks, products, batches, recipes] = await Promise.all([
      prisma.warehouse.findMany({ where: { businessId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] }),
      prisma.warehouseStock.findMany({ where: { businessId } }),
      prisma.product.findMany({ where: { businessId }, select: { id: true, sku: true, name: true, unit: true, stock: true, threshold: true, active: true } }),
      prisma.productBatch.findMany({ where: { businessId }, orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }] }),
      prisma.bomRecipe.findMany({ where: { businessId }, include: { items: true }, orderBy: { createdAt: 'desc' } }),
    ]);

    const prodMap = new Map(products.map((p) => [p.id, p]));
    const whMap = new Map(warehouses.map((w) => [w.id, w]));

    const now = Date.now();
    const soonMs = 30 * 86400000;

    return res.json({
      warehouses: warehouses.map((w) => {
        const myStocks = stocks.filter((s) => s.warehouseId === w.id);
        return {
          id: w.id,
          code: w.code,
          name: w.name,
          city: w.city || '',
          address: w.address || '',
          isDefault: w.isDefault,
          active: w.active,
          totalUnits: myStocks.reduce((sum, s) => sum + s.quantity, 0),
          skuCount: myStocks.filter((s) => s.quantity > 0).length,
        };
      }),
      stocks: stocks.map((s) => {
        const p = prodMap.get(s.productId);
        const w = whMap.get(s.warehouseId);
        return {
          id: s.id,
          warehouseId: s.warehouseId,
          warehouseName: w?.name || 'Warehouse',
          productId: s.productId,
          sku: p?.sku || '',
          productName: p?.name || 'Product',
          unit: p?.unit || 'Pcs',
          quantity: s.quantity,
          threshold: p?.threshold ?? 5,
        };
      }),
      batches: batches.map((b) => {
        const p = prodMap.get(b.productId);
        const w = whMap.get(b.warehouseId);
        const expMs = b.expiryDate ? new Date(b.expiryDate).getTime() : null;
        return {
          id: b.id,
          warehouseId: b.warehouseId,
          warehouseName: w?.name || 'Warehouse',
          productId: b.productId,
          sku: p?.sku || '',
          productName: p?.name || 'Product',
          batchNo: b.batchNo,
          expiryDate: b.expiryDate ? new Date(b.expiryDate).toISOString().slice(0, 10) : null,
          quantity: b.quantity,
          expiringSoon: expMs !== null && expMs >= now && expMs - now <= soonMs,
          expired: expMs !== null && expMs < now,
        };
      }),
      recipes: recipes.map((r) => ({
        id: r.id,
        name: r.name,
        finishedProductId: r.finishedProductId,
        finishedProductName: prodMap.get(r.finishedProductId)?.name || 'Finished product',
        yieldQty: r.yieldQty,
        items: r.items.map((it) => ({
          rawProductId: it.rawProductId,
          rawProductName: prodMap.get(it.rawProductId)?.name || 'Raw material',
          qtyRequired: it.qtyRequired,
        })),
      })),
    });
  } catch (err) {
    console.error('Warehouse overview error:', err?.message);
    return res.status(500).json({ error: 'LOAD_FAILED', message: 'Could not load warehouses.' });
  }
});

// POST /api/warehouses — create new warehouse
const whSchema = z.object({
  code: z.string().trim().min(1, 'Warehouse code is required.').max(20).transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, 'Warehouse name is required.').max(100),
  city: z.string().trim().max(80).optional(),
  address: z.string().trim().max(240).optional(),
  isDefault: z.boolean().optional(),
});

warehouseRouter.post('/', requireRole('OWNER', 'MANAGER'), async (req, res) => {
  const parsed = whSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid warehouse.' });
  try {
    const wh = await prisma.$transaction(async (tx) => {
      if (parsed.data.isDefault) {
        await tx.warehouse.updateMany({ where: { businessId: req.auth.businessId }, data: { isDefault: false } });
      }
      return tx.warehouse.create({
        data: {
          businessId: req.auth.businessId,
          code: parsed.data.code,
          name: parsed.data.name,
          city: parsed.data.city || null,
          address: parsed.data.address || null,
          isDefault: Boolean(parsed.data.isDefault),
        },
      });
    });
    return res.status(201).json({ id: wh.id });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'DUPLICATE_CODE', message: 'A warehouse with this code already exists.' });
    console.error(err?.message);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create warehouse.' });
  }
});

// POST /api/warehouses/transfer — atomic transfer between two warehouses (total Product.stock stays unchanged)
const transferSchema = z.object({
  productId: z.string().min(1),
  fromWarehouseId: z.string().min(1),
  toWarehouseId: z.string().min(1),
  quantity: z.number().int().positive('Transfer quantity must be at least 1.'),
  note: z.string().trim().max(180).optional(),
});

warehouseRouter.post('/transfer', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid transfer.' });
  const { productId, fromWarehouseId, toWarehouseId, quantity, note } = parsed.data;
  if (fromWarehouseId === toWarehouseId) {
    return res.status(400).json({ error: 'SAME_WAREHOUSE', message: 'Choose two different warehouses for a transfer.' });
  }
  const businessId = req.auth.businessId;
  const allowNeg = Boolean(req.auth.membership.business.allowNegativeStock);

  try {
    await prisma.$transaction(async (tx) => {
      const [fromWh, toWh, prod] = await Promise.all([
        tx.warehouse.findFirst({ where: { id: fromWarehouseId, businessId } }),
        tx.warehouse.findFirst({ where: { id: toWarehouseId, businessId } }),
        tx.product.findFirst({ where: { id: productId, businessId } }),
      ]);
      if (!fromWh || !toWh || !prod) throw Object.assign(new Error('Warehouse or product not found.'), { status: 404 });

      const dec = await tx.warehouseStock.updateMany({
        where: {
          businessId,
          warehouseId: fromWh.id,
          productId: prod.id,
          ...(!allowNeg ? { quantity: { gte: quantity } } : {}),
        },
        data: { quantity: { decrement: quantity } },
      });
      if (dec.count === 0) {
        throw Object.assign(new Error(`Insufficient stock in ${fromWh.name} for ${prod.name}.`), { status: 409 });
      }

      await tx.warehouseStock.upsert({
        where: { warehouseId_productId: { warehouseId: toWh.id, productId: prod.id } },
        update: { quantity: { increment: quantity } },
        create: { businessId, warehouseId: toWh.id, productId: prod.id, quantity },
      });

      const reasonBase = note ? `${note} · ` : '';
      await tx.inventoryMovement.createMany({
        data: [
          {
            businessId,
            productId: prod.id,
            warehouseId: fromWh.id,
            warehouseName: fromWh.name,
            type: 'CORRECTION',
            delta: -quantity,
            balanceAfter: prod.stock,
            reason: `${reasonBase}Transfer out → ${toWh.name}`,
            refType: 'TRANSFER',
            userId: req.auth.user.id,
            userName: req.auth.user.name,
          },
          {
            businessId,
            productId: prod.id,
            warehouseId: toWh.id,
            warehouseName: toWh.name,
            type: 'CORRECTION',
            delta: quantity,
            balanceAfter: prod.stock,
            reason: `${reasonBase}Transfer in ← ${fromWh.name}`,
            refType: 'TRANSFER',
            userId: req.auth.user.id,
            userName: req.auth.user.name,
          },
        ],
      });
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'TRANSFER_FAILED', message: err.message || 'Transfer failed.' });
  }
});

// POST /api/warehouses/batches — record batch/serial/expiry lot
const batchSchema = z.object({
  warehouseId: z.string().min(1),
  productId: z.string().min(1),
  batchNo: z.string().trim().min(1, 'Batch or serial number is required.').max(60),
  expiryDate: z.string().optional(),
  quantity: z.number().int().min(0),
});

warehouseRouter.post('/batches', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = batchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid batch.' });
  try {
    const b = await prisma.productBatch.create({
      data: {
        businessId: req.auth.businessId,
        warehouseId: parsed.data.warehouseId,
        productId: parsed.data.productId,
        batchNo: parsed.data.batchNo,
        expiryDate: parsed.data.expiryDate && !Number.isNaN(Date.parse(parsed.data.expiryDate)) ? new Date(parsed.data.expiryDate) : null,
        quantity: parsed.data.quantity,
      },
    });
    return res.status(201).json({ id: b.id });
  } catch (err) {
    console.error(err?.message);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not save batch.' });
  }
});

// POST /api/warehouses/bom — create BOM recipe
const bomSchema = z.object({
  name: z.string().trim().min(2).max(120),
  finishedProductId: z.string().min(1),
  yieldQty: z.number().int().positive().default(1),
  items: z.array(z.object({ rawProductId: z.string().min(1), qtyRequired: z.number().int().positive() })).min(1),
});

warehouseRouter.post('/bom', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const parsed = bomSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid BOM recipe.' });
  try {
    const r = await prisma.bomRecipe.create({
      data: {
        businessId: req.auth.businessId,
        name: parsed.data.name,
        finishedProductId: parsed.data.finishedProductId,
        yieldQty: parsed.data.yieldQty,
        items: { create: parsed.data.items },
      },
    });
    return res.status(201).json({ id: r.id });
  } catch (err) {
    console.error(err?.message);
    return res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create recipe.' });
  }
});

// POST /api/warehouses/bom/:id/produce — atomically deduct raw materials & add finished goods in chosen warehouse
warehouseRouter.post('/bom/:id/produce', requireRole('OWNER', 'MANAGER', 'PURCHASING'), async (req, res) => {
  const businessId = req.auth.businessId;
  const batchesToRun = Math.max(1, parseInt(String(req.body?.batches || '1'), 10) || 1);
  const warehouseId = req.body?.warehouseId ? String(req.body.warehouseId) : null;
  const allowNeg = Boolean(req.auth.membership.business.allowNegativeStock);

  try {
    await prisma.$transaction(async (tx) => {
      const recipe = await tx.bomRecipe.findFirst({ where: { id: req.params.id, businessId }, include: { items: true } });
      if (!recipe) throw Object.assign(new Error('Recipe not found.'), { status: 404 });

      const wh = warehouseId
        ? await tx.warehouse.findFirst({ where: { id: warehouseId, businessId } })
        : await tx.warehouse.findFirst({ where: { businessId, isDefault: true } });
      if (!wh) throw Object.assign(new Error('Warehouse not found.'), { status: 404 });

      for (const it of recipe.items) {
        const need = it.qtyRequired * batchesToRun;
        const dec = await tx.product.updateMany({
          where: { id: it.rawProductId, businessId, ...(!allowNeg ? { stock: { gte: need } } : {}) },
          data: { stock: { decrement: need } },
        });
        if (dec.count === 0) throw Object.assign(new Error('Insufficient raw material stock to produce this batch.'), { status: 409 });

        await tx.warehouseStock.upsert({
          where: { warehouseId_productId: { warehouseId: wh.id, productId: it.rawProductId } },
          update: { quantity: { decrement: need } },
          create: { businessId, warehouseId: wh.id, productId: it.rawProductId, quantity: -need },
        });

        await tx.inventoryMovement.create({
          data: {
            businessId,
            productId: it.rawProductId,
            warehouseId: wh.id,
            warehouseName: wh.name,
            type: 'MANUAL_ADJUSTMENT',
            delta: -need,
            reason: `BOM consumption: ${recipe.name} (×${batchesToRun})`,
            refType: 'BOM',
            refId: recipe.id,
            userId: req.auth.user.id,
            userName: req.auth.user.name,
          },
        });
      }

      const produced = recipe.yieldQty * batchesToRun;
      await tx.product.update({ where: { id: recipe.finishedProductId }, data: { stock: { increment: produced } } });
      await tx.warehouseStock.upsert({
        where: { warehouseId_productId: { warehouseId: wh.id, productId: recipe.finishedProductId } },
        update: { quantity: { increment: produced } },
        create: { businessId, warehouseId: wh.id, productId: recipe.finishedProductId, quantity: produced },
      });
      await tx.inventoryMovement.create({
        data: {
          businessId,
          productId: recipe.finishedProductId,
          warehouseId: wh.id,
          warehouseName: wh.name,
          type: 'PURCHASE_RECEIPT',
          delta: produced,
          reason: `BOM produced: ${recipe.name} (×${batchesToRun})`,
          refType: 'BOM',
          refId: recipe.id,
          userId: req.auth.user.id,
          userName: req.auth.user.name,
        },
      });
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: 'PRODUCE_FAILED', message: err.message || 'Could not produce batch.' });
  }
});
