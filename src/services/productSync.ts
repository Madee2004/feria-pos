
import { db } from '../db';
import type { Product } from '../types';

const API_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

export interface SyncResult {
  uploaded: number;
  failed: number;
  downloaded: number;
  updated: number;
  errors: string[];
}

interface ServerProduct {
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

async function api<T>(
  path: string,
  token: string,
  options: RequestInit = {}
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
    throw new Error(`HTTP ${response.status}: ${body.slice(0, 500)}`);
  }

  return response.json() as Promise<T>;
}

function localFromServer(
  p: ServerProduct,
  ownerId: number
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
  };
}

export async function syncPendingProducts(
  ownerId: number,
  accessToken: string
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
  };

  try {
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

        const current = await db.products.get(item.id);
        if (
          !current ||
          current.ownerId !== ownerId ||
          current.syncStatus !== 'pending'
        ) continue;

        const payload = payloadOf(current);
        const snapshot = JSON.stringify(payload);

        const saved = current.serverId != null
          ? await api<ServerProduct>(
              `/products/${current.serverId}`,
              accessToken,
              {
                method: 'PATCH',
                body: JSON.stringify(payload),
              }
            )
          : await api<ServerProduct>(
              '/products',
              accessToken,
              {
                method: 'POST',
                body: JSON.stringify({
                  ...payload,
                  syncId: current.syncId,
                }),
              }
            );

        if (
          !Number.isSafeInteger(saved.id) ||
          saved.userId !== ownerId ||
          (saved.syncId != null &&
            saved.syncId !== current.syncId)
        ) {
          throw new Error('Respuesta del servidor inconsistente.');
        }

        await db.transaction('rw', db.products, async () => {
          const latest = await db.products.get(item.id!);

          if (
            !latest ||
            latest.ownerId !== ownerId ||
            latest.syncId !== current.syncId
          ) return;

          const unchanged =
            JSON.stringify(payloadOf(latest)) === snapshot;

          await db.products.update(item.id!, {
            serverId: saved.id,
            syncStatus: unchanged ? 'synced' : 'pending',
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

    const remote = await api<ServerProduct[]>(
      '/products',
      accessToken
    );

    if (!Array.isArray(remote)) {
      throw new Error('El servidor no devolvió una lista.');
    }

    for (const server of remote) {
      try {
        if (
          server.userId !== ownerId ||
          !Number.isSafeInteger(server.id)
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
            (
              server.syncId
                ? local.find(p => p.syncId === server.syncId)
                : undefined
            );

          if (existing) {
            if (existing.syncStatus !== 'synced') return;

            const data = localFromServer(server, ownerId);

            if (
              !data.imageUrl &&
              existing.imageUrl?.startsWith('data:')
            ) {
              data.imageUrl = existing.imageUrl;
            }

            await db.products.update(existing.id!, data);
            result.updated++;
            return;
          }

          if (local.some(p => p.sku === server.sku)) {
            throw new Error(
              `SKU ${server.sku} ya existe localmente.`
            );
          }

          await db.products.add(
            localFromServer(server, ownerId) as Product
          );

          result.downloaded++;
        });
      } catch (error) {
        const message = `${server.sku}: ${
          error instanceof Error ? error.message : String(error)
        }`;

        console.error('Error descargando:', message);
        result.failed++;
        result.errors.push(message);
      }
    }

    return result;
  } finally {
    running.delete(ownerId);
  }
}
