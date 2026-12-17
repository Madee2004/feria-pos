import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { Product, CartItem } from '../types';
import { isActiveProduct } from '../utils/productVisibility';
import { ScannerModal } from './ScannerModal';
import { VisualSearchModal } from './VisualSearchModal';
import { ProductAttributeFilters, matchesAttributeFilters } from './ProductAttributeFilters';
import type { AttributeFilter } from './ProductAttributeFilters';
import { useAuth } from '../context/AuthContext';
import {
  Camera,
  Trash2,
  CheckCircle2,
  Search,
  Plus,
  Minus,
  CreditCard,
  Banknote,
  Sparkles
} from 'lucide-react';

export const QuickPOS: React.FC = () => {
  const { user } = useAuth();
  const ownerId = user?.id;
  const saleInProgress = useRef(false);
  const currentOwnerId = useRef(ownerId);
  currentOwnerId.current = ownerId;
  const [isProcessingSale, setIsProcessingSale] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isVisualSearchOpen, setIsVisualSearchOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'efectivo' | 'qr'>('efectivo');
  const [searchTerm, setSearchTerm] = useState('');
  const [attributeFilters, setAttributeFilters] = useState<AttributeFilter[]>([]);
  const [cashGiven, setCashGiven] = useState('');

  const products = useLiveQuery(
    () =>
      ownerId === undefined
        ? []
        : db.products
            .where('ownerId')
            .equals(ownerId)
            .filter(isActiveProduct)
            .toArray(),
    [ownerId]
  ) ?? [];

  // useEffect que limpia el campo de efectivo si el usuario cambia a pago QR
  useEffect(() => {
    if (paymentMethod === 'qr') {
      setCashGiven('');
    }
  }, [paymentMethod]);

  useEffect(() => {
    setCart([]);
    setCashGiven('');
    setIsScannerOpen(false);
    setIsVisualSearchOpen(false);
  }, [ownerId]);

  const addToCart = (product: Product) => {
    if (
      ownerId === undefined ||
      product.ownerId !== ownerId ||
      !isActiveProduct(product)
    ) {
      alert('Este producto no pertenece a la cuenta activa.');
      return;
    }
    if (product.stock <= 0) {
      alert(`¡${product.name} no tiene stock disponible!`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          alert(`Solo quedan ${product.stock} unidades en inventario.`);
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1, subtotal: (item.quantity + 1) * item.product.salePrice }
            : item
        );
      }
      return [...prev, { product, quantity: 1, subtotal: product.salePrice }];
    });
  };

  const updateCartQuantity = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            if (newQty > item.product.stock) {
              alert(`Solo hay ${item.product.stock} unidades disponibles.`);
              return item;
            }
            return newQty > 0
              ? { ...item, quantity: newQty, subtotal: newQty * item.product.salePrice }
              : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };


  const handleScannedSku = async (sku: string) => {
    setIsScannerOpen(false);

    if (ownerId === undefined) {
      alert('Debes iniciar sesión para buscar productos.');
      return;
    }

    const product = await db.products
      .where('[ownerId+sku]')
      .equals([ownerId, sku.trim()])
      .filter(isActiveProduct)
      .first();

    if (product) {
      addToCart(product);
    } else {
      alert(`Producto con SKU "${sku}" no encontrado.`);
    }
  };


  const removeFromCart = (productId: number) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const total = cart.reduce((acc, item) => acc + item.subtotal, 0);
  const cashNum = Number(cashGiven) || 0;
  const changeDue = cashNum > total ? cashNum - total : 0;



  const handleFinalizeSale = async () => {
    if (saleInProgress.current) return;
    if (ownerId === undefined || cart.length === 0) return;

    const saleOwnerId = ownerId;
    const saleItems = [...cart];
    const salePaymentMethod = paymentMethod;
    const saleCashGiven = cashGiven;

    saleInProgress.current = true;
    setIsProcessingSale(true);

    try {
      await db.transaction('rw', db.products, db.sales, async () => {
        if (currentOwnerId.current !== saleOwnerId) {
          throw new Error('La sesión cambió. Venta cancelada.');
        }

        const now = new Date().toISOString();
        const confirmedItems: CartItem[] = [];

        const productIds = saleItems.map(item => item.product.id);

        if (
          productIds.some(id => id === undefined) ||
          new Set(productIds).size !== productIds.length
        ) {
          throw new Error('El carrito contiene productos inválidos o duplicados.');
        }

        for (const item of saleItems) {
          const productId = item.product.id!;

          const product = await db.products.get(productId);

          if (
            !product ||
            product.ownerId !== saleOwnerId ||
            !isActiveProduct(product)
          ) {
            throw new Error(
              `Producto "${item.product.name}" no autorizado para esta cuenta.`
            );
          }

          if (
            !Number.isInteger(item.quantity) ||
            item.quantity <= 0 ||
            product.stock < item.quantity
          ) {
            throw new Error(
              `Stock insuficiente para "${product.name}".`
            );
          }

          if (
            !Number.isFinite(product.salePrice) ||
            product.salePrice <= 0
          ) {
            throw new Error(
              `Precio inválido para "${product.name}".`
            );
          }

          const subtotal = Math.round(
            product.salePrice * item.quantity * 100
          ) / 100;

          confirmedItems.push({
            product: { ...product },
            quantity: item.quantity,
            subtotal,
          });

          await db.products.update(productId, {
            stock: product.stock - item.quantity,
            syncStatus: 'pending',
            updatedAt: now,
          });
        }

        const confirmedTotal = Math.round(
          confirmedItems.reduce(
            (sum, item) => sum + item.subtotal,
            0
          ) * 100
        ) / 100;

        if (
          salePaymentMethod === 'efectivo' &&
          saleCashGiven.trim() !== '' &&
          (
            !Number.isFinite(Number(saleCashGiven)) ||
            Number(saleCashGiven) < confirmedTotal
          )
        ) {
          throw new Error('El efectivo recibido es insuficiente.');
        }

        if (currentOwnerId.current !== saleOwnerId) {
          throw new Error('La sesión cambió. Venta cancelada.');
        }

        await db.sales.add({
          ownerId: saleOwnerId,
          syncId: crypto.randomUUID(),
          items: confirmedItems,
          total: confirmedTotal,
          paymentMethod: salePaymentMethod,
          timestamp: now,
          syncedWithBackend: false,
        });
      });

      setCart([]);
      setCashGiven('');
      alert('Venta registrada correctamente.');
    } catch (error) {
      console.error('Error registrando venta:', error);

      alert(
        error instanceof Error
          ? error.message
          : 'No se pudo registrar la venta.'
      );
    } finally {
      saleInProgress.current = false;
      setIsProcessingSale(false);
    }
  };



  const filteredProducts = products.filter((p) => {
    const term = searchTerm.toLowerCase();

    const matchesSearch =
      p.name.toLowerCase().includes(term) ||
      p.sku.toLowerCase().includes(term) ||
      p.category.toLowerCase().includes(term);

    return matchesSearch &&
      matchesAttributeFilters(p, attributeFilters);
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Columna Izquierda: Botones de Escaneo + Buscador + Catálogo Táctil con Fotos */}
      <div className="lg:col-span-2 space-y-4">
        <div className="flex flex-col sm:flex-row gap-2.5">
          {/* Botón Escáner Código / SKU */}
          <button
            onClick={() => setIsScannerOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl font-bold text-white shadow-sm transition cursor-pointer"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <Camera size={18} />
            Escanear SKU
          </button>

          {/* Botón Búsqueda Visual por Foto */}
          <button
            type="button"
            onClick={() => setIsVisualSearchOpen(true)}
            className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl font-bold border transition cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            <Sparkles size={18} />
            Búsqueda Visual
          </button>

          {/* Buscador por Texto */}
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-3.5" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Buscar por nombre, SKU o categoría..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-3 text-xs sm:text-sm rounded-2xl border outline-none transition"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)', color: 'var(--text-primary)' }}
            />
          </div>
        </div>

        <ProductAttributeFilters products={products} filters={attributeFilters} onChange={setAttributeFilters} />

        {/* Grilla de Productos con Fotos */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {filteredProducts.length === 0 ? (
            <div
              className="col-span-full p-8 text-center rounded-3xl border border-dashed"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)', color: 'var(--text-muted)' }}
            >
              No hay productos para mostrar con ese criterio.
            </div>
          ) : (
            filteredProducts.map((p) => {
              const outOfStock = p.stock <= 0;
              return (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  disabled={outOfStock}
                  className="p-3 rounded-2xl border text-left flex flex-col justify-between h-36 transition cursor-pointer relative overflow-hidden shadow-2xs hover:border-gray-400"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-card)',
                    opacity: outOfStock ? 0.45 : 1,
                  }}
                >
                  <div className="flex gap-2 items-start w-full">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="w-11 h-11 rounded-xl object-cover shrink-0 border"
                        style={{ borderColor: 'var(--border-card)' }}
                      />
                    ) : (
                      <div
                        className="w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 text-base"
                        style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-main)', color: 'var(--text-muted)' }}
                      >
                        🎨
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-xs sm:text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                        {p.name}
                      </p>
                      <span className="text-[10px] font-semibold block truncate" style={{ color: 'var(--text-muted)' }}>
                        {p.category}
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-between items-end w-full mt-2">
                    <span className="font-extrabold text-sm sm:text-base" style={{ color: 'var(--accent)' }}>
                      Bs. {p.salePrice.toFixed(2)}
                    </span>
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-md font-bold"
                      style={{
                        backgroundColor: p.stock <= p.minStockAlert ? '#fee2e2' : 'var(--accent-soft)',
                        color: p.stock <= p.minStockAlert ? '#b91c1c' : 'var(--accent)'
                      }}
                    >
                      {outOfStock ? 'Agotado' : `Stock: ${p.stock}`}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Columna Derecha: Orden Actual */}
      <div
        className="p-5 rounded-3xl border shadow-sm flex flex-col justify-between h-fit sticky top-20"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
      >
        <div>
          <div className="flex justify-between items-center mb-3">
            <h2 className="font-extrabold text-base sm:text-lg" style={{ color: 'var(--text-primary)' }}>
              Orden Actual
            </h2>
            {cart.length > 0 && (
              <button
                onClick={() => setCart([])}
                className="text-[11px] font-semibold text-red-500 hover:text-red-700 cursor-pointer"
              >
                Vaciar
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <p className="text-xs text-center py-10" style={{ color: 'var(--text-muted)' }}>
              Escanea un código, toma una foto o toca un producto para agregarlo a la cuenta.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div
                  key={item.product.id}
                  className="flex justify-between items-center text-xs border-b pb-2"
                  style={{ borderColor: 'var(--border-card)' }}
                >
                  <div className="flex-1 pr-2">
                    <p className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {item.product.name}
                    </p>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Bs. {item.product.salePrice.toFixed(2)} c/u
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateCartQuantity(item.product.id!, -1)}
                      className="w-6 h-6 rounded-md border flex items-center justify-center font-bold hover:bg-black/5 cursor-pointer"
                      style={{ borderColor: 'var(--border-card)', color: 'var(--text-primary)' }}
                    >
                      <Minus size={11} />
                    </button>
                    <span className="font-extrabold text-xs w-5 text-center" style={{ color: 'var(--text-primary)' }}>
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateCartQuantity(item.product.id!, 1)}
                      className="w-6 h-6 rounded-md border flex items-center justify-center font-bold hover:bg-black/5 cursor-pointer"
                      style={{ borderColor: 'var(--border-card)', color: 'var(--text-primary)' }}
                    >
                      <Plus size={11} />
                    </button>
                  </div>

                  <span className="font-extrabold text-xs w-16 text-right" style={{ color: 'var(--text-primary)' }}>
                    Bs. {item.subtotal.toFixed(2)}
                  </span>

                  <button
                    onClick={() => removeFromCart(item.product.id!)}
                    className="text-gray-400 hover:text-red-500 pl-2 cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Zona de Cobro */}
        <div className="pt-4 border-t mt-4 space-y-3.5" style={{ borderColor: 'var(--border-card)' }}>
          <div className="flex justify-between items-baseline">
            <span className="font-semibold text-xs" style={{ color: 'var(--text-muted)' }}>Total a cobrar:</span>
            <span className="text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
              Bs. {total.toFixed(2)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPaymentMethod('efectivo')}
              className="py-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: paymentMethod === 'efectivo' ? 'var(--accent-soft)' : 'transparent',
                borderColor: paymentMethod === 'efectivo' ? 'var(--accent)' : 'var(--border-card)',
                color: paymentMethod === 'efectivo' ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              <Banknote size={15} /> Efectivo
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('qr')}
              className="py-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: paymentMethod === 'qr' ? 'var(--accent-soft)' : 'transparent',
                borderColor: paymentMethod === 'qr' ? 'var(--accent)' : 'var(--border-card)',
                color: paymentMethod === 'qr' ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              <CreditCard size={15} /> QR / Transfer
            </button>
          </div>

          {paymentMethod === 'efectivo' && total > 0 && (
            <div className="p-2.5 rounded-xl border space-y-1.5" style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-main)' }}>
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--text-muted)' }}>Paga con (Bs.):</span>
                <input
                  type="number"
                  placeholder={String(total)}
                  value={cashGiven}
                  onChange={(e) => setCashGiven(e.target.value)}
                  className="w-24 border rounded-lg p-1 text-right font-bold text-xs outline-none"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)', color: 'var(--text-primary)' }}
                />
              </div>
              {cashNum > 0 && (
                <div className="flex justify-between text-xs font-bold pt-1 border-t" style={{ borderColor: 'var(--border-card)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Cambio / Vuelto:</span>
                  <span style={{ color: changeDue >= 0 ? '#16a34a' : '#dc2626' }}>
                    Bs. {changeDue.toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleFinalizeSale}
            disabled={!user || cart.length === 0 || isProcessingSale}
            className="w-full py-3.5 text-white font-bold rounded-2xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <CheckCircle2 size={18} />
            {isProcessingSale ? 'Procesando venta...' : 'Confirmar Venta'}
          </button>
        </div>
      </div>

      {/* Modal de Escaneo de Código SKU / QR */}
      {isScannerOpen && (
        <ScannerModal
          onScanSuccess={handleScannedSku}
          onClose={() => setIsScannerOpen(false)}
        />
      )}

      {/* Modal de Búsqueda Visual por Foto */}
      {isVisualSearchOpen && (
        <VisualSearchModal
          products={products}
          onSelectProduct={(product) => addToCart(product)}
          onClose={() => setIsVisualSearchOpen(false)}
        />
      )}
    </div>
  );
};