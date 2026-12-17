import { db } from '../db';
import type { Product } from '../types';

const API_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

export interface ServerProduct {
  id: number;
  userId: number;
  syncId: string | null;
  sku: string;
  name: string;
  category: string;
  costPrice: number | string;
  salePrice: number | string;
  stock: number;
  minStockAlert: number;
  attributes: Product['attributes'];
  productionOrigin: Product['productionOrigin'] | null;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ProductSyncConflict {
  localProductId: number;
  kind: 'edit-vs-edit' | 'delete-vs-update' | 'remote-delete-vs-edit';
  serverProduct: ServerProduct;
  localUpdatedAt?: string;
  localDeletedAt?: string | null;
}

export interface SyncResult {
  uploaded: number;
  failed: number;
  downloaded: number;
  updated: number;
  errors: string[];
  conflicts: ProductSyncConflict[];
}

interface DeleteProductResponse {
  message: string;
  product: ServerProduct;
}

class ProductApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ProductApiError';
    this.status = status;
  }
}

const running = new Set<number>();

function money(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 9999999999.99) {
    throw new Error('Precio o costo inválido.');
  }
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function nonnegativeInt(value: number): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new Error('Stock inválido.');
  }
  return n;
}

function payloadOf(p: Product) {
  return {
    sku: p.sku.trim(),
    name: p.name.trim(),
    category: p.category.trim(),
    costPrice: money(p.costPrice),
    salePrice: money(p.salePrice),
    stock: nonnegativeInt(p.stock),
    minStockAlert: nonnegativeInt(p.minStockAlert),
    attributes: p.attributes ?? [],
    productionOrigin: p.productionOrigin ?? null,
    imageUrl: p.imageUrl?.startsWith('https://') ||
      p.imageUrl?.startsWith('http://')
      ? p.imageUrl
      : null,
  };
}

function payloadFromServer(p: ServerProduct) {
  return {
    sku: p.sku,
    name: p.name,
    category: p.category,
    costPrice: money(Number(p.costPrice)),
    salePrice: money(Number(p.salePrice)),
    stock: p.stock,
    minStockAlert: p.minStockAlert,
    attributes: p.attributes ?? [],
    productionOrigin: p.productionOrigin ?? null,
    imageUrl: p.imageUrl,
  };
}

async function api<T>(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const body = await response.text();
    let message = body.slice(0, 500);
    try {
      const parsed: unknown = JSON.parse(body);
      if (
        parsed &&
        typeof parsed === 'object' &&
        'message' in parsed
      ) {
        const detail = parsed.message;
        message = Array.isArray(detail)
          ? detail.join(', ')
          : String(detail);
      }
    } catch {
      // Keep the response text when it is not JSON.
    }
    throw new ProductApiError(response.status, message);
  }

  return response.json() as Promise<T>;
}

function localFromServer(
  p: ServerProduct,
  ownerId: number,
): Omit<Product, 'id'> {
  return {
    ownerId,
    serverId: p.id,
    syncId: p.syncId ?? crypto.randomUUID(),
    syncStatus: 'synced',
    sku: p.sku,
    name: p.name,
    category: p.category,
    costPrice: Number(p.costPrice),
    salePrice: Number(p.salePrice),
    stock: p.stock,
    minStockAlert: p.minStockAlert,
    attributes: p.attributes ?? [],
    productionOrigin: p.productionOrigin ?? undefined,
    imageUrl: p.imageUrl ?? undefined,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    serverUpdatedAt: p.updatedAt,
    deletedAt: p.deletedAt ?? null,
  };
}

function addConflict(
  result: SyncResult,
  conflict: ProductSyncConflict,
): void {
  const existing = result.conflicts.find(
    item =>
      item.localProductId === conflict.localProductId &&
      item.kind === conflict.kind,
  );
  if (existing) {
    existing.serverProduct = conflict.serverProduct;
    existing.localUpdatedAt = conflict.localUpdatedAt;
    existing.localDeletedAt = conflict.localDeletedAt;
  } else {
    result.conflicts.push(conflict);
  }
}

function preserveLocalImage(
  data: Omit<Product, 'id'>,
  existing: Product,
): Omit<Product, 'id'> {
  if (!data.imageUrl && existing.imageUrl?.startsWith('data:')) {
    data.imageUrl = existing.imageUrl;
  }
  return data;
}

async function mergeRemoteProducts(
  remote: ServerProduct[],
  ownerId: number,
  result: SyncResult,
): Promise<Set<number>> {
  const conflicted = new Set<number>();

  for (const server of remote) {
    if (
      server.userId !== ownerId ||
      !Number.isSafeInteger(server.id) ||
      typeof server.updatedAt !== 'string'
    ) {
      throw new Error('Producto remoto inválido.');
    }

    await db.transaction('rw', db.products, async () => {
      const local = await db.products
        .where('ownerId')
        .equals(ownerId)
        .toArray();
      const existing =
        local.find(p => p.serverId === server.id) ??
        (server.syncId
          ? local.find(p => p.syncId === server.syncId)
          : undefined);

      if (!existing) {
        await db.products.add(
          localFromServer(server, ownerId) as Product,
        );
        result.downloaded++;
        return;
      }

      if (server.deletedAt) {
        if (
          existing.syncStatus === 'pending' &&
          !existing.deletedAt
        ) {
          await db.products.update(existing.id!, {
            serverId: server.id,
            serverUpdatedAt: server.updatedAt,
            deletedAt: server.deletedAt,
            syncStatus: 'error',
          });
          conflicted.add(existing.id!);
          addConflict(result, {
            localProductId: existing.id!,
            kind: 'remote-delete-vs-edit',
            serverProduct: server,
            localUpdatedAt: existing.updatedAt,
            localDeletedAt: existing.deletedAt ?? null,
          });
          return;
        }

        if (
          existing.syncStatus === 'error' &&
          existing.deletedAt
        ) {
          conflicted.add(existing.id!);
          addConflict(result, {
            localProductId: existing.id!,
            kind: 'remote-delete-vs-edit',
            serverProduct: server,
            localUpdatedAt: existing.updatedAt,
            localDeletedAt: existing.deletedAt ?? null,
          });
          await db.products.update(existing.id!, {
            serverId: server.id,
            serverUpdatedAt: server.updatedAt,
            deletedAt: server.deletedAt,
          });
          return;
        }

        if (existing.deletedAt) {
          await db.products.update(existing.id!, {
            serverId: server.id,
            serverUpdatedAt: server.updatedAt,
            deletedAt: server.deletedAt,
            syncStatus: 'synced',
          });
          return;
        }
      }

      if (existing.deletedAt) {
        if (
          !existing.serverUpdatedAt ||
          existing.serverUpdatedAt !== server.updatedAt
        ) {
          conflicted.add(existing.id!);
          addConflict(result, {
            localProductId: existing.id!,
            kind: 'delete-vs-update',
            serverProduct: server,
            localUpdatedAt: existing.updatedAt,
            localDeletedAt: existing.deletedAt,
          });
          if (existing.serverId == null) {
            await db.products.update(existing.id!, {
              serverId: server.id,
            });
          }
          return;
        }

        await db.products.update(existing.id!, {
          serverId: server.id,
        });
        return;
      }

      if (existing.syncStatus === 'pending') {
        if (
          JSON.stringify(payloadOf(existing)) ===
          JSON.stringify(payloadFromServer(server))
        ) {
          const data = preserveLocalImage(
            localFromServer(server, ownerId),
            existing,
          );
          await db.products.update(existing.id!, data);
          result.updated++;
          return;
        }

        if (
          !existing.serverUpdatedAt ||
          existing.serverUpdatedAt !== server.updatedAt
        ) {
          conflicted.add(existing.id!);
          addConflict(result, {
            localProductId: existing.id!,
            kind: 'edit-vs-edit',
            serverProduct: server,
            localUpdatedAt: existing.updatedAt,
            localDeletedAt: existing.deletedAt ?? null,
          });
          if (existing.serverId == null) {
            await db.products.update(existing.id!, {
              serverId: server.id,
            });
          }
        }
        return;
      }

      const data = preserveLocalImage(
        localFromServer(server, ownerId),
        existing,
      );
      await db.products.update(existing.id!, data);
      result.updated++;
    });
  }

  return conflicted;
}

function validateSavedProduct(
  saved: ServerProduct,
  ownerId: number,
  syncId: string,
): void {
  if (
    !Number.isSafeInteger(saved.id) ||
    saved.userId !== ownerId ||
    (saved.syncId != null && saved.syncId !== syncId)
  ) {
    throw new Error('Respuesta del servidor inconsistente.');
  }
}

export async function resolveProductSyncConflict(
  ownerId: number,
  accessToken: string,
  conflict: ProductSyncConflict,
  resolution: 'local' | 'server',
): Promise<void> {
  const local = await db.products.get(conflict.localProductId);
  if (
    !local ||
    local.ownerId !== ownerId ||
    !local.syncId ||
    conflict.serverProduct.userId !== ownerId ||
    (local.serverId !== conflict.serverProduct.id &&
      local.syncId !== conflict.serverProduct.syncId) ||
    (conflict.localUpdatedAt !== undefined &&
      local.updatedAt !== conflict.localUpdatedAt) ||
    (conflict.localDeletedAt !== undefined &&
      (local.deletedAt ?? null) !== conflict.localDeletedAt)
  ) {
    throw new Error('El conflicto ya no corresponde a la cuenta activa.');
  }

  if (conflict.serverProduct.deletedAt) {
    throw new Error(
      'El servidor eliminó este producto. Los cambios locales se conservan como tombstone para recuperación futura.',
    );
  }

  if (resolution === 'server') {
    const data = preserveLocalImage(
      localFromServer(conflict.serverProduct, ownerId),
      local,
    );
    await db.products.update(local.id!, data);
    return;
  }

  const expectedUpdatedAt = conflict.serverProduct.updatedAt;
  let saved: ServerProduct;

  if (local.deletedAt) {
    const response = await api<DeleteProductResponse>(
      `/products/${conflict.serverProduct.id}`,
      accessToken,
      {
        method: 'DELETE',
        body: JSON.stringify({ expectedUpdatedAt }),
      },
    );
    saved = response.product;
    if (!saved.deletedAt) {
      throw new Error('El servidor no confirmó el borrado lógico.');
    }
  } else {
    saved = await api<ServerProduct>(
      `/products/${conflict.serverProduct.id}`,
      accessToken,
      {
        method: 'PATCH',
        body: JSON.stringify({
          ...payloadOf(local),
          expectedUpdatedAt,
        }),
      },
    );
  }

  validateSavedProduct(saved, ownerId, local.syncId);
  await db.products.update(local.id!, {
    serverId: saved.id,
    serverUpdatedAt: saved.updatedAt,
    deletedAt: saved.deletedAt ?? null,
    syncStatus: 'synced',
  });
}

export async function syncPendingProducts(
  ownerId: number,
  accessToken: string,
): Promise<SyncResult> {
  if (!Number.isSafeInteger(ownerId) || !accessToken) {
    throw new Error('Sesión inválida.');
  }

  if (running.has(ownerId)) {
    throw new Error('Ya existe una sincronización en curso.');
  }

  running.add(ownerId);

  const result: SyncResult = {
    uploaded: 0,
    failed: 0,
    downloaded: 0,
    updated: 0,
    errors: [],
    conflicts: [],
  };

  try {
    const initialRemote = await api<ServerProduct[]>(
      '/products/sync',
      accessToken,
    );
    if (!Array.isArray(initialRemote)) {
      throw new Error('El servidor no devolvió una lista.');
    }
    const conflicted = await mergeRemoteProducts(
      initialRemote,
      ownerId,
      result,
    );

    const pending = await db.products
      .where('ownerId')
      .equals(ownerId)
      .filter(p => p.syncStatus === 'pending')
      .toArray();

    for (const item of pending) {
      try {
        if (item.id === undefined || !item.syncId) {
          throw new Error('Producto sin identificador.');
        }
        if (conflicted.has(item.id)) continue;
        const syncId = item.syncId;

        const current = await db.products.get(item.id);
        if (
          !current ||
          current.ownerId !== ownerId ||
          current.syncStatus !== 'pending' ||
          current.syncId !== syncId
        ) continue;

        if (current.deletedAt && current.serverId == null) {
          await db.products.update(item.id, {
            syncStatus: 'synced',
          });
          continue;
        }

        if (current.serverId != null && !current.serverUpdatedAt) {
          const server = initialRemote.find(
            p => p.id === current.serverId,
          );
          if (server) {
            addConflict(result, {
              localProductId: item.id,
              kind: current.deletedAt
                ? 'delete-vs-update'
                : 'edit-vs-edit',
              serverProduct: server,
              localUpdatedAt: current.updatedAt,
              localDeletedAt: current.deletedAt ?? null,
            });
            conflicted.add(item.id);
            continue;
          }
          throw new Error(
            'No se pudo confirmar la versión remota del producto.',
          );
        }

        let saved: ServerProduct;
        if (current.deletedAt) {
          const response = await api<DeleteProductResponse>(
            `/products/${current.serverId}`,
            accessToken,
            {
              method: 'DELETE',
              body: JSON.stringify({
                expectedUpdatedAt: current.serverUpdatedAt,
              }),
            },
          );
          saved = response.product;
          if (!saved.deletedAt) {
            throw new Error(
              'El servidor no confirmó el borrado lógico.',
            );
          }
        } else {
          const payload = payloadOf(current);
          saved = current.serverId != null
            ? await api<ServerProduct>(
                `/products/${current.serverId}`,
                accessToken,
                {
                  method: 'PATCH',
                  body: JSON.stringify({
                    ...payload,
                    expectedUpdatedAt: current.serverUpdatedAt,
                  }),
                },
              )
            : await api<ServerProduct>(
                '/products',
                accessToken,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    ...payload,
                    syncId,
                  }),
                },
              );
        }

        validateSavedProduct(saved, ownerId, syncId);

        await db.transaction('rw', db.products, async () => {
          const latest = await db.products.get(item.id!);
          if (
            !latest ||
            latest.ownerId !== ownerId ||
            latest.syncId !== syncId
          ) return;

          if (
            latest.serverId != null &&
            latest.serverId !== saved.id
          ) {
            throw new Error(
              'El producto quedó asociado a otro registro remoto durante la sincronización.',
            );
          }

          const localStateUnchanged =
            JSON.stringify(payloadOf(latest)) ===
              JSON.stringify(payloadOf(current)) &&
            latest.updatedAt === current.updatedAt &&
            (latest.deletedAt ?? null) ===
              (current.deletedAt ?? null);
          const remoteVersionUnchanged =
            latest.serverUpdatedAt === current.serverUpdatedAt ||
            latest.serverUpdatedAt === saved.updatedAt;

          if (!remoteVersionUnchanged) {
            throw new Error(
              'Otra sincronización actualizó este producto. Vuelve a sincronizar para resolver el conflicto.',
            );
          }

          const preservePending =
            !localStateUnchanged ||
            latest.syncStatus === 'error';

          await db.products.update(item.id!, {
            serverId: saved.id,
            serverUpdatedAt: saved.updatedAt,
            ...(current.deletedAt && saved.deletedAt
              ? { deletedAt: saved.deletedAt }
              : {}),
            ...(!preservePending
              ? { updatedAt: saved.updatedAt }
              : {}),
            syncStatus: preservePending
              ? latest.syncStatus === 'error'
                ? 'error'
                : 'pending'
              : 'synced',
          });
        });

        result.uploaded++;
      } catch (error) {
        const message = `${item.sku}: ${
          error instanceof Error ? error.message : String(error)
        }`;
        console.error('Error sincronizando:', message);
        result.failed++;
        result.errors.push(message);
      }
    }

    const latestRemote = await api<ServerProduct[]>(
      '/products/sync',
      accessToken,
    );
    if (!Array.isArray(latestRemote)) {
      throw new Error('El servidor no devolvió una lista.');
    }
    await mergeRemoteProducts(latestRemote, ownerId, result);

    return result;
  } finally {
    running.delete(ownerId);
  }
}
