import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InventoryDB, db } from '../src/db';
import type { Product } from '../src/types';
import {
  resolveProductSyncConflict,
  syncPendingProducts,
  type ServerProduct,
} from '../src/services/productSync';

let ownerSequence = 300000;

function nextOwnerId(): number {
  ownerSequence += 1;
  return ownerSequence;
}

function response(
  body: unknown,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installProductApi(remote: ServerProduct[]) {
  let nextId = 100;
  let timestamp = Math.max(
    Date.parse('2026-01-01T00:00:00.000Z'),
    ...remote.map(product => Date.parse(product.updatedAt)),
  );
  const nextTimestamp = () =>
    new Date(++timestamp).toISOString();

  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? 'GET';

      if (url.pathname === '/products/sync' && method === 'GET') {
        return response(remote);
      }

      if (url.pathname === '/products' && method === 'POST') {
        const payload = JSON.parse(String(init?.body)) as
          Record<string, unknown> & { syncId: string };
        const now = nextTimestamp();
        const product = {
          ...payload,
          id: nextId++,
          userId: 0,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        } as unknown as ServerProduct;
        product.userId = Number(url.searchParams.get('ownerId')) || ownerIdFromToken(init);
        remote.push(product);
        return response(product);
      }

      const match = url.pathname.match(/^\/products\/(\d+)$/);
      if (match) {
        const product = remote.find(
          item => item.id === Number(match[1]),
        );
        if (!product) {
          return response({ message: 'Not found' }, 404);
        }

        if (method === 'PATCH') {
          const payload = JSON.parse(String(init?.body)) as
            Record<string, unknown> & { expectedUpdatedAt?: string };
          if (
            product.deletedAt ||
            payload.expectedUpdatedAt !== product.updatedAt
          ) {
            return response({ message: 'Version conflict' }, 409);
          }
          Object.assign(product, payload);
          delete (product as unknown as Record<string, unknown>).expectedUpdatedAt;
          product.updatedAt = nextTimestamp();
          return response(product);
        }

        if (method === 'DELETE') {
          const payload = JSON.parse(String(init?.body)) as {
            expectedUpdatedAt?: string;
          };
          if (product.deletedAt) {
            return response({
              message: 'Already deleted',
              product,
            });
          }
          if (payload.expectedUpdatedAt !== product.updatedAt) {
            return response({ message: 'Version conflict' }, 409);
          }
          product.deletedAt = nextTimestamp();
          product.updatedAt = product.deletedAt;
          return response({ message: 'Deleted', product });
        }
      }

      return response({ message: 'Not found' }, 404);
    },
  );

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function ownerIdFromToken(_init?: RequestInit): number {
  return activeOwnerId;
}

let activeOwnerId = 0;

function localProduct(
  ownerId: number,
  overrides: Partial<Product> = {},
): Omit<Product, 'id'> {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    ownerId,
    syncId: crypto.randomUUID(),
    syncStatus: 'pending',
    updatedAt: now,
    createdAt: now,
    sku: `SKU-${ownerId}`,
    name: 'Test product',
    category: 'Tests',
    costPrice: 1,
    salePrice: 2,
    stock: 5,
    minStockAlert: 1,
    attributes: [],
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Dexie product migrations', () => {
  it('preserves product data and primary keys when upgrading v10 to the current version', async () => {
    const databaseName = `FeriaInventario-v10-${crypto.randomUUID()}`;
    const legacy = new Dexie(databaseName);
    legacy.version(10).stores({
      products:
        '++id, &syncId, serverId, syncStatus, ownerId, &[ownerId+sku], name, category, stock',
      sales: '++id, timestamp, paymentMethod, syncedWithBackend',
      categories: '++id, &name',
      supplies: '++id, name, category, unit',
      machinery: '++id, name, type',
      users: '++id, &email',
    });

    await legacy.open();
    await legacy.table('products').add({
      id: 71,
      ownerId: 82,
      syncId: crypto.randomUUID(),
      syncStatus: 'synced',
      serverId: 19,
      sku: 'KEEP-71',
      name: 'Producto existente',
      category: 'Pines',
      costPrice: 3,
      salePrice: 7,
      stock: 4,
      minStockAlert: 1,
      attributes: [],
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-02-01T00:00:00.000Z',
    });
    legacy.close();

    const upgraded = new InventoryDB(databaseName);
    await upgraded.open();
    const product = await upgraded.products.get(71);

    expect(upgraded.verno).toBe(12);
    expect(product).toMatchObject({
      id: 71,
      ownerId: 82,
      serverId: 19,
      sku: 'KEEP-71',
      name: 'Producto existente',
      stock: 4,
    });

    await upgraded.delete();
  });
});

describe('product synchronization and deletion tombstones', () => {
  it('creates, edits, and logically deletes a product without physically removing its local record', async () => {
    const ownerId = nextOwnerId();
    activeOwnerId = ownerId;
    const remote: ServerProduct[] = [];
    installProductApi(remote);
    const localId = await db.products.add(localProduct(ownerId));

    const created = await syncPendingProducts(ownerId, 'token');
    let local = await db.products.get(localId);
    expect(created.uploaded).toBe(1);
    expect(remote[0]).toMatchObject({
      userId: ownerId,
      syncId: local?.syncId,
      name: 'Test product',
      deletedAt: null,
    });
    expect(local).toMatchObject({
      serverId: remote[0].id,
      syncStatus: 'synced',
      serverUpdatedAt: remote[0].updatedAt,
    });

    await db.products.update(localId, {
      name: 'Edited product',
      updatedAt: new Date().toISOString(),
      syncStatus: 'pending',
    });
    const edited = await syncPendingProducts(ownerId, 'token');
    local = await db.products.get(localId);
    expect(edited.uploaded).toBe(1);
    expect(remote[0].name).toBe('Edited product');
    expect(local?.syncStatus).toBe('synced');

    await db.products.update(localId, {
      deletedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      syncStatus: 'pending',
    });
    const deleted = await syncPendingProducts(ownerId, 'token');
    local = await db.products.get(localId);

    expect(deleted.uploaded).toBe(1);
    expect(remote[0].deletedAt).toBeTruthy();
    expect(local?.deletedAt).toBe(remote[0].deletedAt);
    expect(local?.syncStatus).toBe('synced');
    expect(
      await db.products
        .where('ownerId')
        .equals(ownerId)
        .filter(product => !product.deletedAt)
        .count(),
    ).toBe(0);
  });

  it('applies a remote tombstone without recreating the product', async () => {
    const ownerId = nextOwnerId();
    activeOwnerId = ownerId;
    const product = {
      ...localProduct(ownerId, {
        syncStatus: 'synced',
        serverId: 212,
        serverUpdatedAt: '2026-01-01T00:00:00.001Z',
      }),
    };
    const remoteProduct = {
      ...product,
      id: 212,
      userId: ownerId,
      createdAt: product.createdAt,
      updatedAt: '2026-01-01T00:00:00.002Z',
      deletedAt: '2026-01-01T00:00:00.002Z',
      costPrice: String(product.costPrice),
      salePrice: String(product.salePrice),
      imageUrl: null,
    } as ServerProduct;
    installProductApi([remoteProduct]);
    const localId = await db.products.add(product);

    await syncPendingProducts(ownerId, 'token');

    const local = await db.products.get(localId);
    expect(local?.deletedAt).toBe(remoteProduct.deletedAt);
    expect(local?.serverId).toBe(remoteProduct.id);
    expect(
      await db.products
        .where('ownerId')
        .equals(ownerId)
        .filter(item => !item.deletedAt)
        .count(),
    ).toBe(0);
  });

  it('does not upload a locally deleted product that never reached the server', async () => {
    const ownerId = nextOwnerId();
    activeOwnerId = ownerId;
    const fetchMock = installProductApi([]);
    const localId = await db.products.add(
      localProduct(ownerId, {
        deletedAt: new Date().toISOString(),
      }),
    );

    await syncPendingProducts(ownerId, 'token');

    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input).endsWith('/products') &&
          init?.method === 'POST',
      ),
    ).toBe(false);
    expect(await db.products.get(localId)).toMatchObject({
      deletedAt: expect.any(String),
      syncStatus: 'synced',
    });
  });

  it('surfaces concurrent edits and does not silently overwrite the server version', async () => {
    const ownerId = nextOwnerId();
    activeOwnerId = ownerId;
    const local = localProduct(ownerId, {
      syncStatus: 'synced',
      serverId: 313,
      serverUpdatedAt: '2026-01-01T00:00:00.001Z',
    });
    const remoteProduct = {
      ...local,
      id: 313,
      userId: ownerId,
      name: 'Changed on another device',
      updatedAt: '2026-01-01T00:00:00.002Z',
      deletedAt: null,
      costPrice: String(local.costPrice),
      salePrice: String(local.salePrice),
      imageUrl: null,
    } as ServerProduct;
    installProductApi([remoteProduct]);
    const localId = await db.products.add(local);
    await db.products.update(localId, {
      name: 'Changed on this device',
      syncStatus: 'pending',
      updatedAt: '2026-01-01T00:00:00.003Z',
    });

    const result = await syncPendingProducts(ownerId, 'token');

    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0].kind).toBe('edit-vs-edit');
    expect(remoteProduct.name).toBe('Changed on another device');
    expect(await db.products.get(localId)).toMatchObject({
      name: 'Changed on this device',
      syncStatus: 'pending',
    });

    await resolveProductSyncConflict(
      ownerId,
      'token',
      result.conflicts[0],
      'server',
    );
    expect(await db.products.get(localId)).toMatchObject({
      name: 'Changed on another device',
      syncStatus: 'synced',
    });
  });

  it('requires an explicit choice when a local delete races with a remote edit', async () => {
    const ownerId = nextOwnerId();
    activeOwnerId = ownerId;
    const local = localProduct(ownerId, {
      syncStatus: 'pending',
      serverId: 414,
      serverUpdatedAt: '2026-01-01T00:00:00.001Z',
      deletedAt: '2026-01-01T00:00:00.003Z',
    });
    const remoteProduct = {
      ...local,
      id: 414,
      userId: ownerId,
      name: 'Edited remotely',
      updatedAt: '2026-01-01T00:00:00.002Z',
      deletedAt: null,
      costPrice: String(local.costPrice),
      salePrice: String(local.salePrice),
      imageUrl: null,
    } as ServerProduct;
    const fetchMock = installProductApi([remoteProduct]);
    const localId = await db.products.add(local);

    const result = await syncPendingProducts(ownerId, 'token');

    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0].kind).toBe('delete-vs-update');
    expect(remoteProduct.deletedAt).toBeNull();
    expect(
      fetchMock.mock.calls.some(
        ([, init]) => init?.method === 'DELETE',
      ),
    ).toBe(false);

    await resolveProductSyncConflict(
      ownerId,
      'token',
      result.conflicts[0],
      'local',
    );

    expect(remoteProduct.deletedAt).toBeTruthy();
    expect(await db.products.get(localId)).toMatchObject({
      deletedAt: remoteProduct.deletedAt,
      syncStatus: 'synced',
    });
  });

  it('keeps offline edits as a hidden local tombstone if another device deleted the product', async () => {
    const ownerId = nextOwnerId();
    activeOwnerId = ownerId;
    const local = localProduct(ownerId, {
      syncStatus: 'pending',
      serverId: 515,
      serverUpdatedAt: '2026-01-01T00:00:00.001Z',
      name: 'Offline edit to preserve',
    });
    const remoteProduct = {
      ...local,
      id: 515,
      userId: ownerId,
      name: 'Original server value',
      updatedAt: '2026-01-01T00:00:00.002Z',
      deletedAt: '2026-01-01T00:00:00.003Z',
      costPrice: String(local.costPrice),
      salePrice: String(local.salePrice),
      imageUrl: null,
    } as ServerProduct;
    installProductApi([remoteProduct]);
    const localId = await db.products.add(local);

    const result = await syncPendingProducts(ownerId, 'token');

    expect(result.conflicts).toHaveLength(1);
    expect(result.conflicts[0].kind).toBe('remote-delete-vs-edit');
    expect(await db.products.get(localId)).toMatchObject({
      name: 'Offline edit to preserve',
      deletedAt: remoteProduct.deletedAt,
      syncStatus: 'error',
    });
  });
});
