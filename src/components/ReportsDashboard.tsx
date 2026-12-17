import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { useAuth } from '../context/AuthContext';
import type { Sale } from '../types';
import { isActiveProduct } from '../utils/productVisibility';
import { BarChart3, FileDown, CalendarDays, TrendingUp, ShoppingBag, Package } from 'lucide-react';

const money = (value: number) => `Bs ${value.toFixed(2)}`;
const dateKey = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const today = () => dateKey(new Date().toISOString());
const monthStart = () => `${today().slice(0, 7)}-01`;

type DailyTotal = { date: string; amount: number; count: number };
type ProductTotal = { key: string; name: string; quantity: number; amount: number };

export function ReportsDashboard() {
  const { user } = useAuth();
  const ownerId = user?.id;
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [exporting, setExporting] = useState(false);

  const sales = useLiveQuery(
    async () => {
      if (ownerId === undefined) return [] as Sale[];

      const allSales = await db.sales.toArray();

      return allSales.filter(
        (sale) => sale.ownerId === ownerId
      );
    },
    [ownerId],
  );
  const products = useLiveQuery(
    () => ownerId === undefined
      ? db.products.limit(0).toArray()
      : db.products
        .where('ownerId')
        .equals(ownerId)
        .filter(isActiveProduct)
        .toArray(),
    [ownerId],
  );

  const report = useMemo(() => {
    const selected = (sales ?? []).filter((sale) => {
      const day = dateKey(sale.timestamp);
      return day !== '' && day >= from && day <= to;
    });
    const daily = new Map<string, DailyTotal>();
    const ranked = new Map<string, ProductTotal>();
    let revenue = 0;
    let units = 0;
    for (const sale of selected) {
      const total = Number(sale.total) || 0;
      revenue += total;
      const day = dateKey(sale.timestamp);
      const dayEntry = daily.get(day) ?? { date: day, amount: 0, count: 0 };
      dayEntry.amount += total;
      dayEntry.count += 1;
      daily.set(day, dayEntry);
      for (const item of sale.items ?? []) {
        const quantity = Number(item.quantity) || 0;
        const amount = Number(item.subtotal) || 0;
        units += quantity;
        const key = item.product.syncId ?? `${item.product.sku}-${item.product.name}`;
        const entry = ranked.get(key) ?? { key, name: item.product.name, quantity: 0, amount: 0 };
        entry.quantity += quantity;
        entry.amount += amount;
        ranked.set(key, entry);
      }
    }
    return {
      selected,
      revenue,
      units,
      daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
      top: [...ranked.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 10),
    };
  }, [sales, from, to]);

  const exportPdf = async () => {
    if (!user || from > to || exporting) return;
    setExporting(true);
    try {
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF();
      const margin = 15;
      let y = 20;
      const pageWidth = pdf.internal.pageSize.getWidth();
      const nextPage = (height = 8) => {
        if (y + height > 278) {
          pdf.addPage();
          y = 20;
        }
      };
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
      pdf.text('Feria POS - Reporte de ventas', margin, y);
      y += 10;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.text(`Periodo: ${from} al ${to}`, margin, y); y += 7;
      pdf.text(`Usuario: ${user.email}`, margin, y); y += 7;
      pdf.text(`Generado: ${new Date().toLocaleString('es-BO')}`, margin, y); y += 12;
      pdf.setFont('helvetica', 'bold');
      pdf.text(`Ventas: ${report.selected.length}`, margin, y); y += 7;
      pdf.text(`Ingresos: ${money(report.revenue)}`, margin, y); y += 7;
      pdf.text(`Unidades vendidas: ${report.units}`, margin, y); y += 12;
      pdf.text('Ventas por fecha', margin, y); y += 8;
      pdf.setFont('helvetica', 'normal');
      if (report.daily.length === 0) { pdf.text('Sin ventas en el periodo seleccionado.', margin, y); y += 8; }
      for (const day of report.daily) {
        nextPage();
        pdf.text(`${day.date}   |   ${day.count} ventas   |   ${money(day.amount)}`, margin, y);
        y += 7;
      }
      y += 6; nextPage(15);
      pdf.setFont('helvetica', 'bold'); pdf.text('Productos mas vendidos', margin, y); y += 8;
      pdf.setFont('helvetica', 'normal');
      for (const product of report.top) {
        nextPage();
        const title = product.name.length > 52 ? `${product.name.slice(0, 49)}...` : product.name;
        pdf.text(title, margin, y);
        pdf.text(`${product.quantity} uds.`, pageWidth - margin - 48, y);
        pdf.text(money(product.amount), pageWidth - margin, y, { align: 'right' });
        y += 7;
      }
      y += 6; nextPage(15);
      pdf.setFont('helvetica', 'bold'); pdf.text('Inventario actual (este dispositivo)', margin, y); y += 8;
      pdf.setFont('helvetica', 'normal');
      for (const product of products ?? []) {
        nextPage();
        const name = product.name.length > 55 ? `${product.name.slice(0, 52)}...` : product.name;
        pdf.text(name, margin, y);
        pdf.text(`Stock: ${product.stock}`, pageWidth - margin, y, { align: 'right' });
        y += 7;
      }
      const pages = pdf.getNumberOfPages();
      for (let page = 1; page <= pages; page++) {
        pdf.setPage(page);
        pdf.setFontSize(9);
        pdf.text(`Pagina ${page} de ${pages}`, pageWidth - margin, 289, { align: 'right' });
      }
      pdf.save(`feria-pos-reporte-${from}-a-${to}.pdf`);
    } catch (error) {
      console.error('Error al generar PDF:', error);
      alert('No se pudo generar el PDF.');
    } finally {
      setExporting(false);
    }
  };

  const maxAmount = Math.max(1, ...report.daily.map((day) => day.amount));
  const cardStyle = { backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)', color: 'var(--text-primary)' };
  if (!user) return <p className="p-6">Inicia sesion para consultar tus reportes.</p>;
  return (
    <section className="space-y-6" style={{ color: 'var(--text-primary)' }}>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2"><BarChart3 size={26} /> Reportes y Estadisticas</h1>
          <p className="text-sm opacity-70">Ventas locales del usuario activo. Importes expresados en bolivianos.</p>
        </div>
        <button type="button" onClick={exportPdf} disabled={exporting || from > to || sales === undefined} className="rounded-xl px-4 py-3 font-bold text-white disabled:opacity-50 flex items-center justify-center gap-2" style={{ backgroundColor: 'var(--accent)' }}>
          <FileDown size={18} /> {exporting ? 'Generando...' : 'Exportar PDF'}
        </button>
      </header>
      <div className="rounded-2xl border p-4 flex flex-wrap gap-4 items-end" style={cardStyle}>
        <CalendarDays size={22} />
        <label className="text-sm font-semibold flex flex-col gap-1">Desde<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className="rounded-lg border p-2 text-black" /></label>
        <label className="text-sm font-semibold flex flex-col gap-1">Hasta<input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} className="rounded-lg border p-2 text-black" /></label>
        {from > to && <span className="text-red-600 text-sm">El rango de fechas es invalido.</span>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border p-5" style={cardStyle}><p className="text-sm opacity-70 flex gap-2 items-center"><TrendingUp size={18} /> Ingresos</p><p className="text-2xl font-extrabold mt-2">{money(report.revenue)}</p></div>
        <div className="rounded-2xl border p-5" style={cardStyle}><p className="text-sm opacity-70 flex gap-2 items-center"><ShoppingBag size={18} /> Ventas</p><p className="text-2xl font-extrabold mt-2">{report.selected.length}</p></div>
        <div className="rounded-2xl border p-5" style={cardStyle}><p className="text-sm opacity-70 flex gap-2 items-center"><Package size={18} /> Unidades vendidas</p><p className="text-2xl font-extrabold mt-2">{report.units}</p></div>
      </div>
      <div className="rounded-2xl border p-5" style={cardStyle}>
        <h2 className="font-bold text-lg mb-5">Ingresos por dia</h2>
        {report.daily.length === 0 ? <p className="text-sm opacity-70">No hay ventas registradas en el periodo.</p> : (
          <div className="overflow-x-auto">
            <div className="flex items-end gap-3 h-60 pb-7 border-b" style={{ minWidth: Math.max(450, report.daily.length * 54) }} role="img" aria-label="Grafico de barras de ingresos diarios">
              {report.daily.map((day) => (
                <div key={day.date} className="flex-1 min-w-10 h-full flex flex-col justify-end items-center gap-1" title={`${day.date}: ${money(day.amount)}`}>
                  <span className="text-xs font-semibold">{day.amount.toFixed(0)}</span>
                  <div className="w-full max-w-12 rounded-t-lg" style={{ height: `${Math.max(2, (day.amount / maxAmount) * 175)}px`, backgroundColor: 'var(--accent)' }} />
                  <span className="text-[10px] whitespace-nowrap">{day.date.slice(5)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="rounded-2xl border p-5" style={cardStyle}>
        <h2 className="font-bold text-lg mb-4">Top 10 productos mas vendidos</h2>
        {report.top.length === 0 ? <p className="text-sm opacity-70">No hay productos vendidos en el periodo.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr className="border-b"><th className="py-3">Producto</th><th className="py-3 text-right">Unidades</th><th className="py-3 text-right">Ingresos</th></tr></thead><tbody>{report.top.map((product) => <tr key={product.key} className="border-b"><td className="py-3 pr-4">{product.name}</td><td className="py-3 text-right">{product.quantity}</td><td className="py-3 text-right whitespace-nowrap">{money(product.amount)}</td></tr>)}</tbody></table></div>
        )}
      </div>
      <p className="text-xs opacity-70">Fuente: ventas e inventario de IndexedDB (Dexie) en este navegador. No representa todavia un consolidado de Neon.</p>
    </section>
  );
}
