import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InventoryDB, db } from '../src/db';
import type { Product } from '../src/types';
import { isActiveProduct } from '../src/utils/productVisibility';
import {
  startAutomaticProductSync,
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

type ProductWriteMethod = 'POST' | 'PATCH' | 'DELETE';
type AfterProductWrite = (
  method: ProductWriteMethod,
  product: ServerProduct,
) => Promise<void>;

function installProductApi(
  remote: ServerProduct[],
  afterWrite?: AfterProductWrite,
) {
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
        const existing = remote.find(
          product =>
            product.userId === activeOwnerId &&
            product.syncId === payload.syncId,
        );
        if (existing) return response(existing);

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
        await afterWrite?.('POST', product);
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
          await afterWrite?.('PATCH', product);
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
          await afterWrite?.('DELETE', product);
          return response({ message: 'Deleted', product });
        }
      }

      return response({ message: 'Not found' }, 404);
    },
  );

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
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
  async function verifyUpgradeFrom(version: 10 | 11) {
    const databaseName =
      `FeriaInventario-v${version}-${crypto.randomUUID()}`;
    const legacy = new Dexie(databaseName);
    legacy.version(version).stores({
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
    await legacy.table('products').add({
      id: 72,
      ownerId: 82,
      syncId: crypto.randomUUID(),
      syncStatus: 'synced',
      serverId: 20,
      sku: 'KEEP-72',
      name: 'Producto eliminado',
      category: 'Pines',
      costPrice: 3,
      salePrice: 7,
      stock: 0,
      minStockAlert: 1,
      attributes: [],
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-03-01T00:00:00.000Z',
      deletedAt: '2025-03-01T00:00:00.000Z',
    });
    legacy.close();

    const upgraded = new InventoryDB(databaseName);
    await upgraded.open();
    const products = await upgraded.products.toArray();
    const product = await upgraded.products.get(71);
    const tombstone = await upgraded.products.get(72);

    expect(upgraded.verno).toBe(12);
    expect(products).toHaveLength(2);
    expect(product).toMatchObject({
      id: 71,
      ownerId: 82,
      serverId: 19,
      sku: 'KEEP-71',
      name: 'Producto existente',
      stock: 4,
    });
    expect(tombstone).toMatchObject({
      id: 72,
      serverId: 20,
      sku: 'KEEP-72',
      deletedAt: '2025-03-01T00:00:00.000Z',
    });

    await upgraded.delete();
  }

  it('preserves products, identifiers, and tombstones when upgrading v10 to v12', async () => {
    await verifyUpgradeFrom(10);
  });

  it('preserves products, identifiers, and tombstones when upgrading v11 to v12', async () => {
    await verifyUpgradeFrom(11);
  });
});

describe('product synchronization and deletion tombstones', () => {
  it('automatically syncs active-account product writes and ignores another account', async () => {
    const ownerId = nextOwnerId();
    const otherOwnerId = nextOwnerId();
    activeOwnerId = ownerId;
    const network = { onLine: true };
    const browserWindow = new EventTarget();
    const browserDocument = Object.assign(new EventTarget(), {
      visibilityState: 'visible',
    });
    vi.stubGlobal('navigator', network);
    vi.stubGlobal('window', browserWindow);
    vi.stubGlobal('document', browserDocument);
    const remote: ServerProduct[] = [];
    const fetchMock = installProductApi(remote);
    const statuses: string[] = [];
    const controller = startAutomaticProductSync(
      ownerId,
      'token',
      status => statuses.push(status.state),
    );
    const waitForSyncCycle = async (startingAt: number) => {
      await vi.waitFor(() => {
        const cycleStatuses = statuses.slice(startingAt);
        expect(cycleStatuses).toContain('syncing');
        expect(cycleStatuses.at(-1)).toBe('synced');
      }, { timeout: 4000 });
    };

    try {
      await waitForSyncCycle(0);
      expect(
        fetchMock.mock.calls.filter(
          ([input]) => String(input).endsWith('/products/sync'),
        ),
      ).toHaveLength(2);

      const createCycleStart = statuses.length;
      await db.products.add(localProduct(ownerId));
      await db.products.add(localProduct(ownerId, {
        sku: `SECOND-${ownerId}`,
      }));

      await waitForSyncCycle(createCycleStart);
      expect(remote).toHaveLength(2);
      expect(
        fetchMock.mock.calls.filter(
          ([input]) =>
            String(input).endsWith('/products') &&
            !String(input).endsWith('/products/sync'),
        ),
      ).toHaveLength(2);

      expect(
        fetchMock.mock.calls.filter(
          ([input]) => String(input).endsWith('/products/sync'),
        ),
      ).toHaveLength(4);

      const locallyEdited = await db.products
        .where('[ownerId+sku]')
        .equals([ownerId, `SKU-${ownerId}`])
        .first();
      expect(locallyEdited?.id).toBeDefined();
      const editCycleStart = statuses.length;
      await db.products.update(locallyEdited!.id!, {
        name: 'Edited automatically',
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending',
      });
      await waitForSyncCycle(editCycleStart);
      expect(
        remote.find(product => product.sku === `SKU-${ownerId}`)?.name,
      ).toBe('Edited automatically');
      expect(
        (await db.products.get(locallyEdited!.id!))?.syncStatus,
      ).toBe('synced');

      const locallyDeleted = await db.products
        .where('[ownerId+sku]')
        .equals([ownerId, `SECOND-${ownerId}`])
        .first();
      expect(locallyDeleted?.id).toBeDefined();
      const deletedAt = new Date().toISOString();
      const deleteCycleStart = statuses.length;
      await db.products.update(locallyDeleted!.id!, {
        deletedAt,
        updatedAt: deletedAt,
        syncStatus: 'pending',
      });
      await waitForSyncCycle(deleteCycleStart);
      expect(
        remote.find(product => product.sku === `SECOND-${ownerId}`)
          ?.deletedAt,
      ).toBeTruthy();
      expect(
        (await db.products.get(locallyDeleted!.id!))?.syncStatus,
      ).toBe('synced');

      await new Promise(resolve => setTimeout(resolve, 850));
      const requestCount = fetchMock.mock.calls.length;
      await db.products.add(localProduct(otherOwnerId));
      await new Promise(resolve => setTimeout(resolve, 850));

      expect(fetchMock).toHaveBeenCalledTimes(requestCount);
      expect(statuses).toContain('syncing');
      expect(statuses).toContain('synced');

      network.onLine = false;
      controller.syncNow();
      await vi.waitFor(() => expect(statuses).toContain('offline'));
      expect(fetchMock).toHaveBeenCalledTimes(requestCount);

      const remotelyCreated = localProduct(ownerId, {
        sku: `REMOTE-${ownerId}`,
        syncStatus: 'synced',
      });
      remote.push({
        ...remotelyCreated,
        id: 1000,
        userId: ownerId,
        createdAt: remotelyCreated.createdAt,
        updatedAt: '2026-01-03T00:00:00.000Z',
        deletedAt: null,
        costPrice: String(remotelyCreated.costPrice),
        salePrice: String(remotelyCreated.salePrice),
        imageUrl: null,
      } as ServerProduct);

      network.onLine = true;
      const onlineCycleStart = statuses.length;
      browserWindow.dispatchEvent(new Event('online'));
      await waitForSyncCycle(onlineCycleStart);
      await vi.waitFor(async () => {
        expect(
          await db.products
            .where('ownerId')
            .equals(ownerId)
            .filter(product => product.sku === remotelyCreated.sku)
            .count(),
        ).toBe(1);
      }, { timeout: 4000 });

      const returnedProduct = localProduct(ownerId, {
        sku: `FOCUS-${ownerId}`,
        syncStatus: 'synced',
      });
      remote.push({
        ...returnedProduct,
        id: 1001,
        userId: ownerId,
        createdAt: returnedProduct.createdAt,
        updatedAt: '2026-01-03T00:00:00.001Z',
        deletedAt: null,
        costPrice: String(returnedProduct.costPrice),
        salePrice: String(returnedProduct.salePrice),
        imageUrl: null,
      } as ServerProduct);

      const focusCycleStart = statuses.length;
      browserWindow.dispatchEvent(new Event('focus'));
      await waitForSyncCycle(focusCycleStart);
      await vi.waitFor(async () => {
        expect(
          await db.products
            .where('ownerId')
            .equals(ownerId)
            .filter(product => product.sku === returnedProduct.sku)
            .count(),
        ).toBe(1);
      }, { timeout: 4000 });
    } finally {
      controller.stop();
    }
  });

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

    it('keeps a local deletion pending when its POST response arrives late', async () => {
      const ownerId = nextOwnerId();
      activeOwnerId = ownerId;
      const remote: ServerProduct[] = [];
      const requestEntered = deferred();
      const releaseResponse = deferred();
      installProductApi(remote, async method => {
        if (method === 'POST') {
          requestEntered.resolve();
          await releaseResponse.promise;
        }
      });
      const localId = await db.products.add(localProduct(ownerId));
      const sync = syncPendingProducts(ownerId, 'token');

      await requestEntered.promise;
      const deletedAt = new Date().toISOString();
      await db.products.update(localId, {
        deletedAt,
        updatedAt: deletedAt,
        syncStatus: 'pending',
      });
      releaseResponse.resolve();
      await sync;

      let local = await db.products.get(localId);
      expect(remote).toHaveLength(1);
      expect(remote[0].deletedAt).toBeNull();
      expect(local).toMatchObject({
        serverId: remote[0].id,
        syncId: remote[0].syncId,
        serverUpdatedAt: remote[0].updatedAt,
        deletedAt,
        syncStatus: 'pending',
      });

      await syncPendingProducts(ownerId, 'token');
      local = await db.products.get(localId);
      expect(remote).toHaveLength(1);
      expect(remote[0].deletedAt).toBeTruthy();
      expect(local?.deletedAt).toBe(remote[0].deletedAt);
      expect(local?.syncStatus).toBe('synced');
    });

    it('keeps a local deletion pending when a stale PATCH response arrives', async () => {
      const ownerId = nextOwnerId();
      activeOwnerId = ownerId;
      const remoteLocal = localProduct(ownerId, {
        syncStatus: 'synced',
        serverId: 220,
        serverUpdatedAt: '2026-01-01T00:00:00.000Z',
      });
      const remote: ServerProduct[] = [{
        ...remoteLocal,
        id: 220,
        userId: ownerId,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        deletedAt: null,
        costPrice: '1',
        salePrice: '2',
        imageUrl: null,
      } as ServerProduct];
      const requestEntered = deferred();
      const releaseResponse = deferred();
      installProductApi(remote, async method => {
        if (method === 'PATCH') {
          requestEntered.resolve();
          await releaseResponse.promise;
        }
      });
      const localId = await db.products.add(
        localProduct(ownerId, {
          syncStatus: 'pending',
          serverId: 220,
          syncId: remoteLocal.syncId,
          serverUpdatedAt: remote[0].updatedAt,
          name: 'Edited locally',
        }),
      );
      const sync = syncPendingProducts(ownerId, 'token');

      await requestEntered.promise;
      const deletedAt = new Date().toISOString();
      await db.products.update(localId, {
        deletedAt,
        updatedAt: deletedAt,
        syncStatus: 'pending',
        name: 'Edited again while PATCH was pending',
      });
      releaseResponse.resolve();
      await sync;

      let local = await db.products.get(localId);
      expect(remote[0].deletedAt).toBeNull();
      expect(remote[0].name).toBe('Edited locally');
      expect(local).toMatchObject({
        serverId: 220,
        serverUpdatedAt: remote[0].updatedAt,
        deletedAt,
        name: 'Edited again while PATCH was pending',
        syncStatus: 'pending',
      });

      await syncPendingProducts(ownerId, 'token');
      local = await db.products.get(localId);
      expect(remote[0].deletedAt).toBeTruthy();
      expect(local?.deletedAt).toBe(remote[0].deletedAt);
      expect(local?.syncStatus).toBe('synced');
    });

    it('recovers a committed POST with a lost response without creating duplicates', async () => {
      const ownerId = nextOwnerId();
      activeOwnerId = ownerId;
      const remote: ServerProduct[] = [];
      let loseResponse = true;
      const fetchMock = installProductApi(remote, async method => {
        if (method === 'POST' && loseResponse) {
          loseResponse = false;
          throw new Error('network response lost');
        }
      });
      const localId = await db.products.add(localProduct(ownerId));

      await syncPendingProducts(ownerId, 'token');
      await syncPendingProducts(ownerId, 'token');

      expect(remote).toHaveLength(1);
      expect(
        fetchMock.mock.calls.filter(
          ([input, init]) =>
            String(input).endsWith('/products') &&
            init?.method === 'POST',
        ),
      ).toHaveLength(1);
      expect(await db.products.get(localId)).toMatchObject({
        serverId: remote[0].id,
        syncId: remote[0].syncId,
        syncStatus: 'synced',
      });
    });

    it('reconciles a successful PATCH whose response was lost', async () => {
      const ownerId = nextOwnerId();
      activeOwnerId = ownerId;
      const local = localProduct(ownerId, {
        syncStatus: 'pending',
        serverId: 221,
        serverUpdatedAt: '2026-01-01T00:00:00.000Z',
        name: 'Updated before sync',
      });
      const remoteProduct = {
        ...local,
        id: 221,
        userId: ownerId,
        name: 'Before edit',
        updatedAt: '2026-01-01T00:00:00.000Z',
        deletedAt: null,
        costPrice: '1',
        salePrice: '2',
        imageUrl: null,
      } as ServerProduct;
      const remote = [remoteProduct];
      let loseResponse = true;
      const fetchMock = installProductApi(remote, async method => {
        if (method === 'PATCH' && loseResponse) {
          loseResponse = false;
          throw new Error('network response lost');
        }
      });
      const localId = await db.products.add(local);

      await syncPendingProducts(ownerId, 'token');
      const product = await db.products.get(localId);
      await syncPendingProducts(ownerId, 'token');

      expect(remote).toHaveLength(1);
      expect(
        fetchMock.mock.calls.filter(
          ([input, init]) =>
            String(input).endsWith('/221') &&
            init?.method === 'PATCH',
        ),
      ).toHaveLength(1);
      expect(product).toMatchObject({
        name: 'Updated before sync',
        serverUpdatedAt: remote[0].updatedAt,
        syncStatus: 'synced',
      });
    });

    it('preserves pending products when the sync request loses network connectivity', async () => {
      const ownerId = nextOwnerId();
      const localId = await db.products.add(localProduct(ownerId));
      vi.stubGlobal(
        'fetch',
        vi.fn().mockRejectedValue(new Error('offline')),
      );

      await expect(
        syncPendingProducts(ownerId, 'token'),
      ).rejects.toThrow('offline');
      const local = await db.products.get(localId);
      expect(local).toMatchObject({
        ownerId,
        syncStatus: 'pending',
      });
      expect(local?.serverId).toBeUndefined();
    });

    it('does not expose tombstones to active inventory, POS, or report product queries', async () => {
      const ownerId = nextOwnerId();
      const activeId = await db.products.add(localProduct(ownerId));
      const deletedId = await db.products.add(
        localProduct(ownerId, {
          sku: `DELETED-${ownerId}`,
          deletedAt: '2026-01-02T00:00:00.000Z',
        }),
      );

      const active = await db.products
        .where('ownerId')
        .equals(ownerId)
        .filter(isActiveProduct)
        .toArray();

      expect(active.map(product => product.id)).toEqual([activeId]);
      expect(active.some(product => product.id === deletedId)).toBe(false);
      expect(await db.products.get(deletedId)).toMatchObject({
        deletedAt: '2026-01-02T00:00:00.000Z',
      });
    });

    it('does not sync another account’s local product or accept its remote product', async () => {
      const ownerId = nextOwnerId();
      const otherOwnerId = nextOwnerId();
      activeOwnerId = ownerId;
      const otherLocalId = await db.products.add(
        localProduct(otherOwnerId, { sku: `SKU-${otherOwnerId}` }),
      );
      const remoteProduct = {
        ...localProduct(otherOwnerId),
        id: 808,
        userId: otherOwnerId,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        deletedAt: null,
        costPrice: '1',
        salePrice: '2',
        imageUrl: null,
      } as ServerProduct;
      const fetchMock = installProductApi([remoteProduct]);

      await expect(
        syncPendingProducts(ownerId, 'token'),
      ).rejects.toThrow('Producto remoto inválido.');
      expect(await db.products.get(otherLocalId)).toMatchObject({
        ownerId: otherOwnerId,
        syncStatus: 'pending',
      });
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) =>
            String(input).endsWith('/products') &&
            init?.method === 'POST',
        ),
      ).toBe(false);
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
