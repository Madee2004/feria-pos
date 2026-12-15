import React from 'react';
import type { Product } from '../types';

export type AttributeFilter = { key: string; value: string };

interface Props {
  products: Product[];
  filters: AttributeFilter[];
  onChange: (filters: AttributeFilter[]) => void;
}

const normalize = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim();

export const matchesAttributeFilters = (product: Product, filters: AttributeFilter[]) =>
  filters.every(({ key, value }) =>
    !value || (product.attributes?.some(
      (attribute) => normalize(attribute.name) === normalize(key) &&
        normalize(attribute.value) === normalize(value)
    ) ?? false)
  );

export const ProductAttributeFilters: React.FC<Props> = ({ products, filters, onChange }) => {
  const keys = Array.from(new Set(products.flatMap((p) => (p.attributes ?? []).map((a) => a.name))))
    .filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'));
  const addFilter = () => {
    const key = keys.find((candidate) => !filters.some((filter) => filter.key === candidate));
    if (key) onChange([...filters, { key, value: '' }]);
  };
  const controlClass = 'border rounded-xl px-3 py-2 text-xs outline-none';
  const controlStyle = {
    backgroundColor: 'var(--bg-card)',
    borderColor: 'var(--border-card)',
    color: 'var(--text-primary)',
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>Filtrar propiedades:</span>
      {filters.map((filter, index) => {
        const values = Array.from(new Set(products.flatMap((p) =>
          (p.attributes ?? [])
            .filter((a) => normalize(a.name) === normalize(filter.key))
            .map((a) => a.value)
        ))).filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'));
        return (
          <div key={index} className="flex items-center gap-1">
            <select aria-label="Propiedad" value={filter.key}
              onChange={(e) => onChange(filters.map((f, i) => i === index ? { key: e.target.value, value: '' } : f))}
              className={controlClass} style={controlStyle}>
              {keys.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
            <select aria-label="Valor de propiedad" value={filter.value}
              onChange={(e) => onChange(filters.map((f, i) => i === index ? { ...f, value: e.target.value } : f))}
              className={controlClass} style={controlStyle}>
              <option value="">Todos los valores</option>
              {values.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            <button type="button" aria-label="Quitar filtro" title="Quitar filtro"
              onClick={() => onChange(filters.filter((_, i) => i !== index))}
              className="px-2 py-1 text-sm font-bold" style={{ color: 'var(--text-muted)' }}>×</button>
          </div>
        );
      })}
      <button type="button" onClick={addFilter}
        disabled={keys.length === 0 || filters.length >= keys.length}
        className="border rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-40"
        style={controlStyle}>+ Añadir filtro</button>
      {filters.length > 0 && <button type="button" onClick={() => onChange([])}
        className="text-xs underline" style={{ color: 'var(--text-muted)' }}>Limpiar</button>}
    </div>
  );
};
