import React, { useState } from 'react';
import { X, Calculator, Check, Truck, Home, Sparkles } from 'lucide-react';

interface Props {
  categoryName: string;
  onApplyCost: (cost: number, suggestedPrice: number) => void;
  onClose: () => void;
}

export const CostCalculatorModal: React.FC<Props> = ({ categoryName, onApplyCost, onClose }) => {
  // Modos: 'sheet' (Pedido por pliego), 'unit' (Pedido por pieza), 'custom' (Manual/Casa)
  const [calcMode, setCalcMode] = useState<'sheet' | 'unit' | 'custom'>('sheet');

  // Modo 1: Pliego / Hoja (Stickers, Prints)
  const [sheetCost, setSheetCost] = useState('6.0');
  const [sheetYield, setSheetYield] = useState('24');

  // Modo 2: Pieza Directa Taller (Pines, Parches)
  const [directUnitCost, setDirectUnitCost] = useState('2.50');

  // Modo 3: Hecho en Casa / Amigurumis
  const [materialCost, setMaterialCost] = useState('5.0');
  const [laborMinutes, setLaborMinutes] = useState('30');
  const [hourlyWage, setHourlyWage] = useState('20');

  // Empaque extra y Margen
  const [packagingExtra, setPackagingExtra] = useState('0.20');
  const [profitMargin, setProfitMargin] = useState('50');

  // ------------------------------------------
  // CÁLCULO
  // ------------------------------------------
  let unitCostCalculated = 0;

  if (calcMode === 'sheet') {
    const cost = Number(sheetCost) || 0;
    const pieces = Number(sheetYield) || 1;
    unitCostCalculated = (cost / pieces) + (Number(packagingExtra) || 0);
  } else if (calcMode === 'unit') {
    unitCostCalculated = (Number(directUnitCost) || 0) + (Number(packagingExtra) || 0);
  } else {
    const mat = Number(materialCost) || 0;
    const mins = Number(laborMinutes) || 0;
    const wage = Number(hourlyWage) || 0;
    const labor = (mins / 60) * wage;
    unitCostCalculated = mat + labor + (Number(packagingExtra) || 0);
  }

  const marginNum = Number(profitMargin) || 0;
  const suggestedSalePrice = Math.max(1, Math.ceil(unitCostCalculated * (1 + marginNum / 100)));

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-main)',
    borderColor: 'var(--border-card)',
    color: 'var(--text-primary)',
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
      <div 
        className="rounded-3xl p-5 sm:p-6 max-w-md w-full relative shadow-2xl border space-y-4 my-auto"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
      >
        {/* Header */}
        <div className="flex justify-between items-center border-b pb-3" style={{ borderColor: 'var(--border-card)' }}>
          <div>
            <h3 className="font-extrabold text-base sm:text-lg flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Calculator size={18} style={{ color: 'var(--accent)' }} /> Calculadora: {categoryName}
            </h3>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Calcula cuánto te cuesta producir cada unidad.
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded-full hover:opacity-70 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <X size={18} />
          </button>
        </div>

        {/* Pestañas de modo */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border text-[11px]" style={{ backgroundColor: 'var(--bg-main)', borderColor: 'var(--border-card)' }}>
          <button
            type="button"
            onClick={() => setCalcMode('sheet')}
            className="py-2 rounded-xl font-bold flex flex-col items-center gap-1 transition cursor-pointer"
            style={{
              backgroundColor: calcMode === 'sheet' ? 'var(--accent)' : 'transparent',
              color: calcMode === 'sheet' ? '#ffffff' : 'var(--text-muted)',
            }}
          >
            <Truck size={14} /> Por Pliego
          </button>

          <button
            type="button"
            onClick={() => setCalcMode('unit')}
            className="py-2 rounded-xl font-bold flex flex-col items-center gap-1 transition cursor-pointer"
            style={{
              backgroundColor: calcMode === 'unit' ? 'var(--accent)' : 'transparent',
              color: calcMode === 'unit' ? '#ffffff' : 'var(--text-muted)',
            }}
          >
            <Sparkles size={14} /> Por Pieza
          </button>

          <button
            type="button"
            onClick={() => setCalcMode('custom')}
            className="py-2 rounded-xl font-bold flex flex-col items-center gap-1 transition cursor-pointer"
            style={{
              backgroundColor: calcMode === 'custom' ? 'var(--accent)' : 'transparent',
              color: calcMode === 'custom' ? '#ffffff' : 'var(--text-muted)',
            }}
          >
            <Home size={14} /> En Casa
          </button>
        </div>

        {/* Campos según modo */}
        <div className="p-4 rounded-2xl border space-y-3" style={{ backgroundColor: 'var(--bg-main)', borderColor: 'var(--border-card)' }}>
          {calcMode === 'sheet' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>
                    Costo del Pliego / Hoja:
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={sheetCost}
                    onChange={(e) => setSheetCost(e.target.value)}
                    placeholder="Ej: 6.00"
                    className="w-full border rounded-xl p-2 text-xs font-bold text-center outline-none"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>
                    Piezas que entran:
                  </label>
                  <input
                    type="number"
                    value={sheetYield}
                    onChange={(e) => setSheetYield(e.target.value)}
                    placeholder="Ej: 24"
                    className="w-full border rounded-xl p-2 text-xs font-bold text-center outline-none"
                    style={inputStyle}
                  />
                </div>
              </div>
              <p className="text-[11px] text-center" style={{ color: 'var(--text-muted)' }}>
                Costo base: <strong>Bs. {((Number(sheetCost) || 0) / (Number(sheetYield) || 1)).toFixed(2)}</strong> por unidad
              </p>
            </div>
          )}

          {calcMode === 'unit' && (
            <div>
              <label className="text-[10px] font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>
                Costo directo por pieza cobrado por el taller:
              </label>
              <input
                type="number"
                step="0.1"
                value={directUnitCost}
                onChange={(e) => setDirectUnitCost(e.target.value)}
                placeholder="Ej: 2.50"
                className="w-full border rounded-xl p-2 text-xs font-bold text-center outline-none"
                style={inputStyle}
              />
            </div>
          )}

          {calcMode === 'custom' && (
            <div className="space-y-2">
              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>
                  Costo de materiales usados (hilo, masa, etc.):
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={materialCost}
                  onChange={(e) => setMaterialCost(e.target.value)}
                  className="w-full border rounded-xl p-2 text-xs font-bold text-center outline-none"
                  style={inputStyle}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>
                    Minutos de trabajo:
                  </label>
                  <input
                    type="number"
                    value={laborMinutes}
                    onChange={(e) => setLaborMinutes(e.target.value)}
                    className="w-full border rounded-xl p-2 text-xs font-bold text-center outline-none"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>
                    Tarifa por hora (Bs.):
                  </label>
                  <input
                    type="number"
                    value={hourlyWage}
                    onChange={(e) => setHourlyWage(e.target.value)}
                    className="w-full border rounded-xl p-2 text-xs font-bold text-center outline-none"
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 border-t flex justify-between items-center" style={{ borderColor: 'var(--border-card)' }}>
            <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>Empaque / Bolsita extra:</span>
            <input
              type="number"
              step="0.05"
              value={packagingExtra}
              onChange={(e) => setPackagingExtra(e.target.value)}
              className="w-20 border rounded-xl p-1 text-xs text-center font-bold outline-none"
              style={inputStyle}
            />
          </div>
        </div>

        {/* Margen */}
        <div className="flex justify-between items-center text-xs px-1">
          <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>Margen de Ganancia:</span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={profitMargin}
              onChange={(e) => setProfitMargin(e.target.value)}
              className="w-16 border rounded-xl p-1 text-xs font-bold text-center outline-none"
              style={inputStyle}
            />
            <span className="font-bold text-xs" style={{ color: 'var(--text-muted)' }}>%</span>
          </div>
        </div>

        {/* Resumen */}
        <div className="p-3.5 rounded-2xl space-y-1 border" style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--border-card)' }}>
          <div className="flex justify-between text-xs">
            <span style={{ color: 'var(--text-muted)' }}>Costo Unitario Real:</span>
            <strong className="font-bold" style={{ color: 'var(--text-primary)' }}>Bs. {unitCostCalculated.toFixed(2)}</strong>
          </div>
          <div className="flex justify-between text-sm">
            <span className="font-bold" style={{ color: 'var(--text-primary)' }}>Precio Venta Sugerido:</span>
            <strong className="font-extrabold text-base" style={{ color: 'var(--accent)' }}>Bs. {suggestedSalePrice.toFixed(2)}</strong>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onApplyCost(Number(unitCostCalculated.toFixed(2)), suggestedSalePrice);
            onClose();
          }}
          className="w-full py-3 text-white font-bold rounded-2xl transition flex items-center justify-center gap-2 cursor-pointer"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          <Check size={18} /> Aplicar Valores
        </button>
      </div>
    </div>
  );
};