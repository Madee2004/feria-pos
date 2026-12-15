import React, { useState } from 'react';
import {
  getCloudProducts,
  type ApiProduct,
} from '../services/api';

export const CloudProductsView: React.FC = () => {
  const [token, setToken] = useState('');
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);

  const loadProducts = async () => {
    setLoading(true);
    setError('');
    setConnected(false);

    try {
      const data = await getCloudProducts(token.trim());
      setProducts(data);
      setConnected(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo conectar al backend.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-5 space-y-4">
      <h2 className="text-xl font-bold">
        Productos en Neon
      </h2>

      <p className="text-sm opacity-70">
        Consulta de prueba a NestJS.
        No modifica el inventario local.
      </p>

      <div className="space-y-2">
        <label className="block text-sm">
          Token JWT de prueba
        </label>

        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Pega aquí el accessToken"
          autoComplete="off"
          className="w-full border rounded-lg p-3"
        />

        <button
          type="button"
          onClick={loadProducts}
          disabled={loading || !token.trim()}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg disabled:opacity-50"
        >
          {loading ? 'Consultando...' : 'Consultar Neon'}
        </button>
      </div>

      {error && (
        <p className="text-red-500 text-sm">{error}</p>
      )}

      {connected && (
        <p className="text-green-600 text-sm">
          Conexión correcta. Productos: {products.length}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b">
              <th className="p-2">SKU</th>
              <th className="p-2">Producto</th>
              <th className="p-2">Categoría</th>
              <th className="p-2">Stock</th>
              <th className="p-2">Precio</th>
            </tr>
          </thead>

          <tbody>
            {products.map((product) => (
              <tr key={product.id} className="border-b">
                <td className="p-2">{product.sku}</td>
                <td className="p-2">{product.name}</td>
                <td className="p-2">{product.category}</td>
                <td className="p-2">{product.stock}</td>
                <td className="p-2">
                  Bs {Number(product.salePrice).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CloudProductsView;
