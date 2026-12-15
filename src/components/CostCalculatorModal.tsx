
import React, { useEffect, useMemo, useState } from 'react';
import {
  X, Calculator, Check, Plus, Trash2
} from 'lucide-react';
import { db } from '../db';
import type {
  CategoryConfig,
  CostingMethod,
  MaterialSupply
} from '../types';

interface Props {
  categoryName: string;
  onApplyCost: (cost: number, suggestedPrice: number) => void;
  onClose: () => void;
}

interface UsedSupply {
  key: number;
  supplyId: number;
  quantity: string;
}

const SHEET_PRICES = [
  { label: 'Fotográfico adhesivo A4', price: 4 },
  { label: 'Holográfico adhesivo A4', price: 10 },
  { label: 'Transparente adhesivo A4', price: 10 },
  { label: 'Vinil impermeable A4', price: 12 },
  { label: 'Laminado especial A4', price: 12 },
  { label: 'Personalizado', price: 0 }
];

const PIN_PRICES = [
  { label: '32 mm', price: 2.2 },
  { label: '44 mm', price: 2.5 },
  { label: '58 mm', price: 2.8 },
  { label: 'Personalizado', price: 0 }
];

const normalize = (value: string) =>
  value.trim().toLocaleLowerCase('es');

const defaultMethod = (category: string): CostingMethod => {
  const name = normalize(category);

  if (
    name.includes('sticker') ||
    name.includes('photocard') ||
    name.includes('print') ||
    name.includes('lámina') ||
    name.includes('lamina')
  ) return 'sheet';

  if (name.includes('pin') || name.includes('parche')) {
    return 'unit';
  }

  return 'materials';
};

const nonNegative = (value: string | number) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : 0;
};

const money = (value: number) =>
  `Bs ${value.toFixed(2)}`;

const inputClass =
  'w-full border rounded-xl p-2 text-xs outline-none';

const inputStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-main)',
  borderColor: 'var(--border-card)',
  color: 'var(--text-primary)'
};

const METHODS: { id: CostingMethod; label: string }[] = [
  { id: 'sheet', label: 'Por hoja' },
  { id: 'unit', label: 'Por pieza' },
  { id: 'materials', label: 'Materiales' },
  { id: 'batch', label: 'Por lote' }
];

export const CostCalculatorModal: React.FC<Props> = ({
  categoryName,
  onApplyCost,
  onClose
}) => {
  const [supplies, setSupplies] = useState<MaterialSupply[]>([]);
  const [category, setCategory] = useState<CategoryConfig | null>(null);

  const [method, setMethod] = useState<CostingMethod>(
    defaultMethod(categoryName)
  );

  const [sheetType, setSheetType] = useState(
    'Fotográfico adhesivo A4'
  );
  const [sheetCost, setSheetCost] = useState('4');
  const [sheetYield, setSheetYield] = useState('27');
  const [sheetWaste, setSheetWaste] = useState('0');

  const [pinSize, setPinSize] = useState('44 mm');
  const [directCost, setDirectCost] = useState('2.5');

  const [batchCost, setBatchCost] = useState('0');
  const [batchQuantity, setBatchQuantity] = useState('1');

  const [usedSupplies, setUsedSupplies] = useState<UsedSupply[]>([]);
  const [nextKey, setNextKey] = useState(1);

  const [laborMinutes, setLaborMinutes] = useState(
    defaultMethod(categoryName) === 'sheet' ? '0.75' : '0'
  );
  const [hourlyWage, setHourlyWage] = useState('15');
  const [packaging, setPackaging] = useState('0');
  const [otherCosts, setOtherCosts] = useState('0');
  const [margin, setMargin] = useState('50');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const isPins = normalize(categoryName).includes('pin');

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const [items, categories] = await Promise.all([
          db.supplies.toArray(),
          db.categories.toArray()
        ]);

        if (!active) return;

        const matched = categories.find(
          c => normalize(c.name) === normalize(categoryName)
        ) || null;

        setSupplies(items);
        setCategory(matched);
        setMethod(matched?.costingMethod ||
          defaultMethod(categoryName));
        setError('');
      } catch {
        if (active) {
          setError('No se pudieron cargar los datos de Dexie.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [categoryName]);

  const supplyRows = useMemo(() => {
    return usedSupplies.map(row => {
      const supply = supplies.find(s => s.id === row.supplyId);
      const quantity = nonNegative(row.quantity);
      const cost = supply
        ? supply.costPerUnit * quantity
        : 0;

      return { ...row, supply, quantity, cost };
    });
  }, [usedSupplies, supplies]);

  const materialsCost = supplyRows.reduce(
    (total, row) => total + row.cost, 0
  );

  const sheetPieces = Math.max(
    1, Math.floor(nonNegative(sheetYield))
  );
  const waste = Math.floor(nonNegative(sheetWaste));
  const goodPieces = Math.max(0, sheetPieces - waste);

  const batchPieces = Math.max(
    1, Math.floor(nonNegative(batchQuantity))
  );

  // Todos los tiempos corresponden a una unidad,
  // excepto en modo lote, donde son por lote.
  const laborCost =
    (nonNegative(laborMinutes) / 60) *
    nonNegative(hourlyWage);

  const baseCost = (() => {
    if (method === 'sheet') {
      if (goodPieces <= 0) return 0;

      // La hoja de imprenta ya incluye impresión.
      return nonNegative(sheetCost) / goodPieces;
    }

    if (method === 'unit') {
      return nonNegative(directCost);
    }

    if (method === 'batch') {
      return nonNegative(batchCost) / batchPieces;
    }

    return 0;
  })();

  // En hoja, pieza y materiales: cantidades por unidad.
  // En lote: cantidades por lote.
  const divisor = method === 'batch' ? batchPieces : 1;

  const unitMaterialsCost = materialsCost / divisor;
  const unitLaborCost = laborCost / divisor;
  const unitOtherCosts = nonNegative(otherCosts) / divisor;

  const unitCost =
    baseCost +
    unitMaterialsCost +
    unitLaborCost +
    unitOtherCosts +
    nonNegative(packaging);

  const marginNumber = Math.min(
    99, nonNegative(margin)
  );

  const suggestedPrice =
    unitCost / (1 - marginNumber / 100);

  const addSupply = () => {
    if (supplies.length === 0) {
      setError('Primero registra insumos en la pestaña Insumos.');
      return;
    }

    setUsedSupplies(prev => [
      ...prev,
      {
        key: nextKey,
        supplyId: supplies[0].id!,
        quantity: '1'
      }
    ]);
    setNextKey(prev => prev + 1);
    setError('');
  };

  const updateSupply = (
    key: number,
    changes: Partial<UsedSupply>
  ) => {
    setUsedSupplies(prev => prev.map(row =>
      row.key === key ? { ...row, ...changes } : row
    ));
  };

  const saveCategoryMethod = async () => {
    if (!category?.id) return;

    try {
      await db.categories.update(category.id, {
        costingMethod: method
      });
      setCategory({ ...category, costingMethod: method });
      setError('');
    } catch {
      setError('No se pudo guardar el método de la categoría.');
    }
  };

  const apply = () => {
    if (
      method === 'sheet' &&
      (goodPieces <= 0 || nonNegative(sheetCost) <= 0)
    ) {
      setError('Verifica el costo y el rendimiento de la hoja.');
      return;
    }

    if (unitCost <= 0 || !Number.isFinite(suggestedPrice)) {
      setError('El costo calculado debe ser mayor a cero.');
      return;
    }

    onApplyCost(
      Number(unitCost.toFixed(2)),
      Number(suggestedPrice.toFixed(2))
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 overflow-y-auto">
      <div
        className="rounded-3xl p-5 max-w-xl w-full border space-y-4 my-auto max-h-[95vh] overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)',
          color: 'var(--text-primary)'
        }}
      >
        <div
          className="flex justify-between items-center border-b pb-3"
          style={{ borderColor: 'var(--border-card)' }}
        >
          <div>
            <h3 className="font-bold flex items-center gap-2">
              <Calculator size={19} />
              Calculadora: {categoryName}
            </h3>
            <p className="text-xs opacity-70">
              Costo de fabricación y precio sugerido
            </p>
          </div>
          <button type="button" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold">
            Método de costeo
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {METHODS.map(option => (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  setMethod(option.id);
                  setError('');
                  if (option.id === 'sheet') {
                    setLaborMinutes('0.75');
                  } else {
                    setLaborMinutes('0');
                  }
                }}
                className="rounded-xl border p-2 text-xs font-bold"
                style={{
                  backgroundColor: method === option.id
                    ? 'var(--accent)'
                    : 'var(--bg-main)',
                  color: method === option.id
                    ? '#fff'
                    : 'var(--text-primary)',
                  borderColor: 'var(--border-card)'
                }}
              >
                {option.label}
              </button>
            ))}
          </div>

          {category?.id && category.costingMethod !== method && (
            <button
              type="button"
              onClick={() => void saveCategoryMethod()}
              className="text-xs underline"
              style={{ color: 'var(--accent)' }}
            >
              Guardar este método como predeterminado
              para {category.name}
            </button>
          )}
        </div>

        {method === 'sheet' && (
          <section className="space-y-3 border rounded-xl p-3"
            style={{ borderColor: 'var(--border-card)' }}
          >
            <h4 className="font-bold text-sm">
              Producción por hoja
            </h4>

            <label className="block text-xs space-y-1">
              <span>Impresión / acabado</span>
              <select
                value={sheetType}
                className={inputClass}
                style={inputStyle}
                onChange={e => {
                  const selected = SHEET_PRICES.find(
                    x => x.label === e.target.value
                  );
                  setSheetType(e.target.value);
                  setSheetCost(String(selected?.price ?? 0));
                }}
              >
                {SHEET_PRICES.map(x => (
                  <option key={x.label} value={x.label}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs space-y-1">
                <span>Costo hoja (Bs)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={inputClass}
                  style={inputStyle}
                  value={sheetCost}
                  onChange={e => setSheetCost(e.target.value)}
                />
              </label>

              <label className="text-xs space-y-1">
                <span>Unidades por hoja</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  className={inputClass}
                  style={inputStyle}
                  value={sheetYield}
                  onChange={e => setSheetYield(e.target.value)}
                />
              </label>

              <label className="text-xs space-y-1">
                <span>Unidades defectuosas</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  className={inputClass}
                  style={inputStyle}
                  value={sheetWaste}
                  onChange={e => setSheetWaste(e.target.value)}
                />
              </label>

              <div className="text-xs flex items-end pb-2">
                Aprovechables: <strong className="ml-1">
                  {goodPieces}
                </strong>
              </div>
            </div>

            <p className="text-xs opacity-70">
              La hoja se considera ya impresa. No se suma
              otro costo de impresión automáticamente.
            </p>
          </section>
        )}

        {method === 'unit' && (
          <section className="space-y-3 border rounded-xl p-3"
            style={{ borderColor: 'var(--border-card)' }}
          >
            <h4 className="font-bold text-sm">
              Compra por pieza
            </h4>

            {isPins && (
              <label className="block text-xs space-y-1">
                <span>Tamaño del pin</span>
                <select
                  className={inputClass}
                  style={inputStyle}
                  value={pinSize}
                  onChange={e => {
                    const selected = PIN_PRICES.find(
                      x => x.label === e.target.value
                    );
                    setPinSize(e.target.value);
                    setDirectCost(String(selected?.price ?? 0));
                  }}
                >
                  {PIN_PRICES.map(x => (
                    <option key={x.label} value={x.label}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block text-xs space-y-1">
              <span>Costo por pieza (Bs)</span>
              <input
                type="number"
                min="0"
                step="any"
                className={inputClass}
                style={inputStyle}
                value={directCost}
                onChange={e => setDirectCost(e.target.value)}
              />
            </label>

            {isPins && (
              <p className="text-xs opacity-70">
                Tarifas de referencia del proveedor:
                32 mm Bs 2,20; 44 mm Bs 2,50;
                58 mm Bs 2,80. Pedido mínimo habitual:
                50 unidades.
              </p>
            )}
          </section>
        )}

        {method === 'batch' && (
          <section className="space-y-3 border rounded-xl p-3"
            style={{ borderColor: 'var(--border-card)' }}
          >
            <h4 className="font-bold text-sm">
              Producción por lote
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs space-y-1">
                <span>Costo fijo del lote (Bs)</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={inputClass}
                  style={inputStyle}
                  value={batchCost}
                  onChange={e => setBatchCost(e.target.value)}
                />
              </label>
              <label className="text-xs space-y-1">
                <span>Unidades producidas</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  className={inputClass}
                  style={inputStyle}
                  value={batchQuantity}
                  onChange={e => setBatchQuantity(e.target.value)}
                />
              </label>
            </div>
            <p className="text-xs opacity-70">
              Los materiales y el tiempo indicados
              abajo corresponden al lote completo.
            </p>
          </section>
        )}

        {method === 'materials' && (
          <section className="border rounded-xl p-3"
            style={{ borderColor: 'var(--border-card)' }}
          >
            <h4 className="font-bold text-sm">
              Fabricación por materiales
            </h4>
            <p className="text-xs opacity-70 mt-1">
              Selecciona los insumos y las cantidades
              utilizadas para fabricar una unidad.
            </p>
          </section>
        )}

        <section className="border rounded-xl p-3 space-y-3"
          style={{ borderColor: 'var(--border-card)' }}
        >
          <div className="flex justify-between items-center gap-2">
            <h4 className="font-bold text-sm">
              Insumos utilizados
            </h4>
            <button
              type="button"
              onClick={addSupply}
              disabled={loading || supplies.length === 0}
              className="flex items-center gap-1 text-xs font-bold disabled:opacity-40"
              style={{ color: 'var(--accent)' }}
            >
              <Plus size={15} /> Agregar
            </button>
          </div>

          {supplies.length === 0 && (
            <p className="text-xs opacity-70">
              No hay insumos registrados. Puedes agregarlos
              desde el gestor de insumos.
            </p>
          )}

          {supplyRows.map(row => (
            <div key={row.key}
              className="border rounded-xl p-2 space-y-2"
              style={{ borderColor: 'var(--border-card)' }}
            >
              <div className="flex gap-2">
                <select
                  className={`${inputClass} flex-1`}
                  style={inputStyle}
                  value={row.supplyId}
                  onChange={e => updateSupply(row.key, {
                    supplyId: Number(e.target.value)
                  })}
                >
                  {supplies.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.color ? ` (${s.color})` : ''}
                      {' · '}{s.category}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setUsedSupplies(prev =>
                    prev.filter(x => x.key !== row.key)
                  )}
                  className="text-red-500"
                  aria-label="Quitar insumo"
                >
                  <Trash2 size={17} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 items-end">
                <label className="text-xs space-y-1">
                  <span>
                    Cantidad ({row.supply?.unit || 'unidad'})
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={inputClass}
                    style={inputStyle}
                    value={row.quantity}
                    onChange={e => updateSupply(row.key, {
                      quantity: e.target.value
                    })}
                  />
                </label>

                <div className="text-xs pb-2">
                  Costo: <strong>{money(row.cost)}</strong>
                </div>
              </div>

              {row.supply && (
                <p className="text-xs opacity-70">
                  Precio registrado: {money(row.supply.costPerUnit)}
                  {' / '}{row.supply.unit}
                </p>
              )}
            </div>
          ))}

          <div className="flex justify-between text-xs font-bold">
            <span>
              Materiales {method === 'batch' ? 'del lote' : 'por unidad'}
            </span>
            <span>{money(materialsCost)}</span>
          </div>
        </section>

        <section className="border rounded-xl p-3 space-y-3"
          style={{ borderColor: 'var(--border-card)' }}
        >
          <h4 className="font-bold text-sm">
            Mano de obra y otros costos
          </h4>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs space-y-1">
              <span>
                Minutos de trabajo
                {method === 'batch' ? ' del lote' : ' por unidad'}
              </span>
              <input
                type="number"
                min="0"
                step="any"
                className={inputClass}
                style={inputStyle}
                value={laborMinutes}
                onChange={e => setLaborMinutes(e.target.value)}
              />
            </label>

            <label className="text-xs space-y-1">
              <span>Tarifa por hora (Bs)</span>
              <input
                type="number"
                min="0"
                step="any"
                className={inputClass}
                style={inputStyle}
                value={hourlyWage}
                onChange={e => setHourlyWage(e.target.value)}
              />
            </label>

            <label className="text-xs space-y-1">
              <span>Empaque por unidad (Bs)</span>
              <input
                type="number"
                min="0"
                step="any"
                className={inputClass}
                style={inputStyle}
                value={packaging}
                onChange={e => setPackaging(e.target.value)}
              />
            </label>

            <label className="text-xs space-y-1">
              <span>
                Otros costos
                {method === 'batch' ? ' del lote' : ' por unidad'}
              </span>
              <input
                type="number"
                min="0"
                step="any"
                className={inputClass}
                style={inputStyle}
                value={otherCosts}
                onChange={e => setOtherCosts(e.target.value)}
              />
            </label>
          </div>
        </section>

        <div className="flex justify-between items-center text-xs">
          <span className="font-bold">
            Margen bruto objetivo (%)
          </span>
          <input
            type="number"
            min="0"
            max="99"
            step="any"
            value={margin}
            onChange={e => setMargin(e.target.value)}
            className={`${inputClass} w-24 text-center`}
            style={inputStyle}
          />
        </div>

        <section className="rounded-xl border p-4 space-y-2"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--border-card)'
          }}
        >
          <h4 className="font-bold text-sm">
            Desglose del costo por unidad
          </h4>

          {[
            ['Costo base', baseCost],
            ['Insumos', unitMaterialsCost],
            ['Mano de obra', unitLaborCost],
            ['Otros costos', unitOtherCosts],
            ['Empaque', nonNegative(packaging)]
          ].map(([label, value]) => (
            <div key={String(label)}
              className="flex justify-between text-xs"
            >
              <span>{label}</span>
              <strong>{money(Number(value))}</strong>
            </div>
          ))}

          <div className="border-t pt-2 flex justify-between"
            style={{ borderColor: 'var(--border-card)' }}
          >
            <strong>Costo unitario</strong>
            <strong>{money(unitCost)}</strong>
          </div>

          <div className="flex justify-between items-center">
            <strong>Precio sugerido</strong>
            <strong
              className="text-xl"
              style={{ color: 'var(--accent)' }}
            >
              {money(suggestedPrice)}
            </strong>
          </div>
        </section>

        {error && (
          <p className="text-xs text-red-500">{error}</p>
        )}

        <button
          type="button"
          onClick={apply}
          disabled={loading}
          className="w-full rounded-2xl p-3 text-white font-bold flex justify-center items-center gap-2 disabled:opacity-50"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          <Check size={18} />
          Aplicar valores
        </button>
      </div>
    </div>
  );
};

export default CostCalculatorModal;
