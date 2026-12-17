
import React, { useEffect, useState } from 'react';
import { db } from '../db';
import type {
  MaterialSupply,
  SupplyUnitType
} from '../types';
import { validateSupplyForm } from '../utils/formValidation';

type UnitOption = {
  value: string;
  label: string;
  type: SupplyUnitType;
};

const UNIT_OPTIONS: UnitOption[] = [
  { value: 'hoja A4', label: 'Hoja A4', type: 'sheet_bundle' },
  { value: 'hoja A3', label: 'Hoja A3', type: 'sheet_bundle' },
  { value: 'hoja Carta', label: 'Hoja Carta', type: 'sheet_bundle' },
  { value: 'pliego', label: 'Pliego', type: 'sheet_bundle' },
  { value: 'g', label: 'Gramos (g)', type: 'weight' },
  { value: 'kg', label: 'Kilogramos (kg)', type: 'weight' },
  { value: 'ml', label: 'Mililitros (ml)', type: 'volume' },
  { value: 'L', label: 'Litros (L)', type: 'volume' },
  { value: 'cm', label: 'Centímetros (cm)', type: 'length' },
  { value: 'm', label: 'Metros (m)', type: 'length' },
  { value: 'cm²', label: 'Centímetros cuadrados (cm²)', type: 'area' },
  { value: 'm²', label: 'Metros cuadrados (m²)', type: 'area' },
  { value: 'unidad', label: 'Pieza / Unidad', type: 'unit' }
];

const INITIAL_CATEGORIES = [
  'Lana', 'Tela', 'Hilos', 'Papelería', 'Laminado',
  'Bisutería', 'Relleno', 'Empaque', 'Imprenta',
  'Accesorios', 'Otros'
];

const emptyForm = () => ({
  name: '',
  category: 'Lana',
  color: '',
  unit: 'g',
  purchaseCost: '',
  capacity: '',
  properties: {} as Record<string, string>
});

const money = (value: number) =>
  `Bs ${value.toFixed(2)}`;

const fieldClass =
  'w-full rounded-xl border p-2.5 text-sm outline-none';

const fieldStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-main)',
  color: 'var(--text-primary)',
  borderColor: 'var(--border-card)'
};

export const SuppliesManager: React.FC = () => {
  const [supplies, setSupplies] = useState<MaterialSupply[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [newProperty, setNewProperty] = useState('');
  const [newPropertyValue, setNewPropertyValue] = useState('');

  const load = async () => {
    const items = await db.supplies.toArray();
    setSupplies(items.sort((a, b) =>
      a.name.localeCompare(b.name, 'es')
    ));
  };

  useEffect(() => {
    void load();
  }, []);

  const unitOption = UNIT_OPTIONS.find(
    option => option.value === form.unit
  );

  const cost = Number(form.purchaseCost);
  const capacity = Number(form.capacity);

  const unitCost =
    Number.isFinite(cost) &&
    Number.isFinite(capacity) &&
    capacity > 0
      ? cost / capacity
      : 0;

  const categories = Array.from(new Set([
    ...INITIAL_CATEGORIES,
    ...supplies.map(s => s.category),
    form.category
  ])).filter(Boolean);

  const filtered = supplies.filter(s => {
    const text = [
      s.name, s.category, s.color || '', s.unit,
      ...Object.values(s.properties || {})
    ].join(' ').toLowerCase();

    return text.includes(search.toLowerCase());
  });

  const reset = () => {
    setForm(emptyForm());
    setEditingId(null);
    setError('');
    setNewProperty('');
    setNewPropertyValue('');
  };

  const edit = (supply: MaterialSupply) => {
    setEditingId(supply.id ?? null);
    setForm({
      name: supply.name,
      category: supply.category,
      color: supply.color || '',
      unit: supply.unit,
      purchaseCost: String(
        supply.containerCost ??
        supply.costPerUnit * (supply.containerCapacity || 1)
      ),
      capacity: String(supply.containerCapacity || 1),
      properties: { ...(supply.properties || {}) }
    });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    const validationError = validateSupplyForm(form);
    if (validationError) {
      setError(validationError);
      return;
    }

    const duplicate = supplies.find(supply =>
      supply.id !== editingId &&
      supply.name.trim().toLocaleLowerCase() ===
        form.name.trim().toLocaleLowerCase() &&
      supply.category.trim().toLocaleLowerCase() ===
        form.category.trim().toLocaleLowerCase()
    );
    if (duplicate) {
      setError('Ya existe un insumo con ese nombre en la categoría seleccionada.');
      return;
    }

    const unitType = unitOption?.type || 'unit';

    const data: MaterialSupply = {
      name: form.name.trim(),
      category: form.category.trim(),
      color: form.color.trim() || undefined,
      unit: form.unit,
      unitType,
      costPerUnit: cost / capacity,
      containerCost: cost,
      containerCapacity: capacity,
      sheetFormat:
        unitType === 'sheet_bundle' ? form.unit : undefined,
      properties: form.properties
    };

    try {
      setSaving(true);

      if (editingId !== null) {
        await db.supplies.put({ ...data, id: editingId });
      } else {
        await db.supplies.add(data);
      }

      await load();
      reset();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Error al guardar el insumo.'
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async (supply: MaterialSupply) => {
    if (supply.id === undefined) return;

    if (!window.confirm(
      `¿Eliminar "${supply.name}" del catálogo de insumos?`
    )) return;

    try {
      await db.supplies.delete(supply.id);
      await load();
      if (editingId === supply.id) reset();
    } catch {
      setError('No se pudo eliminar el insumo.');
    }
  };

  const addProperty = () => {
    const key = newProperty.trim();
    if (!key) return;

    setForm(prev => ({
      ...prev,
      properties: {
        ...prev.properties,
        [key]: newPropertyValue.trim()
      }
    }));

    setNewProperty('');
    setNewPropertyValue('');
  };

  return (
    <div
      className="space-y-5 p-3 sm:p-5"
      style={{ color: 'var(--text-primary)' }}
    >
      <form
        onSubmit={save}
        className="rounded-2xl border p-4 space-y-4"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)'
        }}
      >
        <h2 className="font-bold">
          {editingId !== null
            ? 'Editar insumo o servicio'
            : '+ Agregar insumo o servicio de imprenta'}
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            ['sheet_bundle', 'Por hoja'],
            ['weight', 'Peso'],
            ['volume', 'Volumen'],
            ['length', 'Longitud'],
            ['area', 'Superficie'],
            ['unit', 'Por unidad']
          ].map(([type, label]) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                const selected = UNIT_OPTIONS.find(
                  u => u.type === type
                );
                if (selected) {
                  setForm(prev => ({
                    ...prev,
                    unit: selected.value
                  }));
                }
              }}
              className="rounded-xl border p-2 text-xs font-bold"
              style={{
                backgroundColor: unitOption?.type === type
                  ? 'var(--accent)'
                  : 'var(--bg-main)',
                color: unitOption?.type === type
                  ? '#fff'
                  : 'var(--text-primary)',
                borderColor: 'var(--border-card)'
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs space-y-1">
            <span>Nombre del insumo o servicio</span>
            <input
              required
              className={fieldClass}
              style={fieldStyle}
              value={form.name}
              onChange={e => setForm({
                ...form, name: e.target.value
              })}
              placeholder="Ej.: Chenille Gloria"
            />
          </label>

          <label className="text-xs space-y-1">
            <span>Categoría</span>
            <input
              required
              list="supply-categories"
              className={fieldClass}
              style={fieldStyle}
              value={form.category}
              onChange={e => setForm({
                ...form, category: e.target.value
              })}
            />
            <datalist id="supply-categories">
              {categories.map(c => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>

          <label className="text-xs space-y-1">
            <span>Color / variante (opcional)</span>
            <input
              className={fieldClass}
              style={fieldStyle}
              value={form.color}
              onChange={e => setForm({
                ...form, color: e.target.value
              })}
              placeholder="Ej.: Rosa pastel"
            />
          </label>

          <label className="text-xs space-y-1">
            <span>Unidad de medida</span>
            <select
              className={fieldClass}
              style={fieldStyle}
              value={form.unit}
              onChange={e => setForm({
                ...form, unit: e.target.value
              })}
            >
              {UNIT_OPTIONS.map(u => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
              {!UNIT_OPTIONS.some(u => u.value === form.unit) && (
                <option value={form.unit}>{form.unit}</option>
              )}
            </select>
          </label>

          <label className="text-xs space-y-1">
            <span>Costo total de compra (Bs)</span>
            <input
              required
              type="number"
              min="0"
              step="any"
              className={fieldClass}
              style={fieldStyle}
              value={form.purchaseCost}
              onChange={e => setForm({
                ...form, purchaseCost: e.target.value
              })}
              placeholder="20"
            />
          </label>

          <label className="text-xs space-y-1">
            <span>Cantidad neta comprada ({form.unit})</span>
            <input
              required
              type="number"
              min="0.000001"
              step="any"
              className={fieldClass}
              style={fieldStyle}
              value={form.capacity}
              onChange={e => setForm({
                ...form, capacity: e.target.value
              })}
              placeholder="100"
            />
          </label>
        </div>

        <div
          className="rounded-xl border p-3 space-y-3"
          style={{ borderColor: 'var(--border-card)' }}
        >
          <h3 className="text-sm font-bold">
            Propiedades adicionales
          </h3>
          <p className="text-xs opacity-70">
            Puedes registrar grosor, material, marca,
            composición, estampado u otras características.
          </p>

          {Object.entries(form.properties).map(([key, value]) => (
            <div key={key} className="flex gap-2 items-center text-xs">
              <span className="font-bold flex-1">
                {key}: {value}
              </span>
              <button
                type="button"
                onClick={() => {
                  const updated = { ...form.properties };
                  delete updated[key];
                  setForm(prev => ({
                    ...prev, properties: updated
                  }));
                }}
                className="text-red-500"
              >
                Quitar
              </button>
            </div>
          ))}

          <div className="grid sm:grid-cols-2 gap-2">
            <input
              className={fieldClass}
              style={fieldStyle}
              value={newProperty}
              onChange={e => setNewProperty(e.target.value)}
              placeholder="Propiedad: grosor"
            />
            <input
              className={fieldClass}
              style={fieldStyle}
              value={newPropertyValue}
              onChange={e => setNewPropertyValue(e.target.value)}
              placeholder="Valor: 3 mm"
            />
          </div>

          <button
            type="button"
            onClick={addProperty}
            className="text-xs font-bold"
            style={{ color: 'var(--accent)' }}
          >
            + Añadir propiedad
          </button>
        </div>

        <div className="flex flex-wrap justify-between gap-3 items-center">
          <p className="text-sm">
            Costo unitario: <strong style={{
              color: 'var(--accent)'
            }}>
              {money(unitCost)}
            </strong> por {form.unit}
          </p>

          <div className="flex gap-2">
            {editingId !== null && (
              <button
                type="button"
                onClick={reset}
                className="border rounded-xl px-4 py-2"
                style={{ borderColor: 'var(--border-card)' }}
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl px-4 py-2 text-white font-bold disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {saving ? 'Guardando...' : 'Guardar insumo'}
            </button>
          </div>
        </div>

        {error && (
          <p className="text-red-500 text-xs">{error}</p>
        )}
      </form>

      <div className="space-y-3">
        <h2 className="font-bold">
          Insumos registrados ({supplies.length})
        </h2>
        <input
          className={fieldClass}
          style={fieldStyle}
          placeholder="Buscar insumo, categoría o color..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map(supply => (
            <div
              key={supply.id}
              className="rounded-2xl border p-4 space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-card)'
              }}
            >
              <div className="font-bold">{supply.name}</div>
              <div className="text-xs opacity-70">
                {supply.category}
                {supply.color ? ` · ${supply.color}` : ''}
              </div>
              <div className="text-sm">
                <strong>{money(supply.costPerUnit)}</strong>
                {' / '}{supply.unit}
              </div>
              <div className="text-xs opacity-70">
                Compra: {money(supply.containerCost || 0)}
                {' / '}
                {supply.containerCapacity || 1} {supply.unit}
              </div>
              {Object.entries(supply.properties || {}).map(
                ([key, value]) => (
                  <div key={key} className="text-xs opacity-70">
                    {key}: {value}
                  </div>
                )
              )}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => edit(supply)}
                  className="text-xs font-bold"
                  style={{ color: 'var(--accent)' }}
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => void remove(supply)}
                  className="text-xs text-red-500"
                >
                  Eliminar
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SuppliesManager;
