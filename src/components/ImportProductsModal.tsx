import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import {
    X,
    FileSpreadsheet,
    Upload,
    CheckCircle2,
    AlertTriangle,
    Database,
} from 'lucide-react';
import type { ImportedProductInput } from '../types';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onImportProducts: (items: ImportedProductInput[], sourceFormat: string) => Promise<void> | void;
}

const normalizeNumber = (val: unknown, fallback = 0): number => {
    if (typeof val === 'number' && !Number.isNaN(val)) return val;
    if (typeof val === 'string') {
        const cleaned = val.replace(/[^0-9.-]+/g, '');
        const parsed = parseFloat(cleaned);
        return Number.isNaN(parsed) ? fallback : parsed;
    }
    return fallback;
};

const mapRowToProduct = (raw: Record<string, unknown>): ImportedProductInput | null => {
    const lowerMap: Record<string, unknown> = {};
    Object.keys(raw).forEach((key) => {
        lowerMap[key.trim().toLowerCase()] = raw[key];
    });

    const name = String(
        lowerMap.name ?? lowerMap.nombre ?? lowerMap.producto ?? lowerMap.title ?? ''
    ).trim();

    if (!name) return null;

    const price = normalizeNumber(lowerMap.price ?? lowerMap.precio ?? lowerMap.sale_price ?? 0, 0);
    const stock = Math.max(
        0,
        Math.round(normalizeNumber(lowerMap.stock ?? lowerMap.cantidad ?? lowerMap.qty ?? 0, 0))
    );
    const cost = normalizeNumber(
        lowerMap.cost ?? lowerMap.costo ?? lowerMap.unit_cost ?? 0,
        0
    );
    const category = String(
        lowerMap.category ?? lowerMap.categoria ?? lowerMap.categoría ?? 'General'
    ).trim();
    const skuRaw = lowerMap.sku ?? lowerMap.codigo ?? lowerMap.código;
    const sku = skuRaw ? String(skuRaw).trim() : undefined;
    const imgRaw = lowerMap.imageurl ?? lowerMap.image_url ?? lowerMap.imagen ?? lowerMap.foto;
    const imageUrl = imgRaw ? String(imgRaw).trim() : undefined;

    return {
        name,
        sku,
        category: category || 'General',
        price,
        stock,
        cost,
        imageUrl,
    };
};

// Parser seguro para sentencias INSERT INTO ... VALUES (...) en archivos .sql
const parseSqlInserts = (sqlText: string): ImportedProductInput[] => {
    const results: ImportedProductInput[] = [];
    const insertRegex = /insert\s+into\s+[\w."`]+\s*\(([^)]+)\)\s*values\s*([\s\S]*?);/gi;

    let match: RegExpExecArray | null;
    while ((match = insertRegex.exec(sqlText)) !== null) {
        const columns = match[1]
            .split(',')
            .map((col) => col.replace(/[`"'\s]/g, '').toLowerCase());
        const valuesBlock = match[2];

        const tupleRegex = /\(([^()]+)\)/g;
        let tupleMatch: RegExpExecArray | null;
        while ((tupleMatch = tupleRegex.exec(valuesBlock)) !== null) {
            const rawValues = tupleMatch[1]
                .split(/,(?=(?:[^']*'[^']*')*[^']*$)/)
                .map((v) => v.trim().replace(/^'|'$/g, '').replace(/''/g, "'"));

            const rowObj: Record<string, unknown> = {};
            columns.forEach((col, idx) => {
                if (idx < rawValues.length) {
                    rowObj[col] = rawValues[idx];
                }
            });

            const mapped = mapRowToProduct(rowObj);
            if (mapped) results.push(mapped);
        }
    }

    return results;
};

export const ImportProductsModal: React.FC<Props> = ({
    isOpen,
    onClose,
    onImportProducts,
}) => {
    const [previewItems, setPreviewItems] = useState<ImportedProductInput[]>([]);
    const [fileName, setFileName] = useState<string>('');
    const [fileFormat, setFileFormat] = useState<string>('');
    const [errorMsg, setErrorMsg] = useState<string>('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    if (!isOpen) return null;

    const resetState = () => {
        setPreviewItems([]);
        setFileName('');
        setFileFormat('');
        setErrorMsg('');
        setIsSubmitting(false);
    };

    const handleClose = () => {
        resetState();
        onClose();
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setErrorMsg('');
        setPreviewItems([]);
        setFileName(file.name);

        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        setFileFormat(ext);

        try {
            if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
                const buffer = await file.arrayBuffer();
                const workbook = XLSX.read(buffer, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
                    defval: '',
                });

                const parsed = rows
                    .map(mapRowToProduct)
                    .filter((item): item is ImportedProductInput => item !== null);

                if (parsed.length === 0) {
                    setErrorMsg(
                        'No se encontraron filas válidas. Asegúrate de tener al menos una columna "name" o "nombre".'
                    );
                    return;
                }
                setPreviewItems(parsed);
            } else if (ext === 'json') {
                const text = await file.text();
                const jsonData = JSON.parse(text);
                const rawArray = Array.isArray(jsonData)
                    ? jsonData
                    : Array.isArray(jsonData?.products)
                        ? jsonData.products
                        : [];

                const parsed = rawArray
                    .filter((r: unknown): r is Record<string, unknown> => typeof r === 'object' && r !== null)
                    .map(mapRowToProduct)
                    .filter((item: ImportedProductInput | null): item is ImportedProductInput => item !== null);


                if (parsed.length === 0) {
                    setErrorMsg('El JSON no contiene un arreglo de productos válido.');
                    return;
                }
                setPreviewItems(parsed);
            } else if (ext === 'sql') {
                const text = await file.text();
                const parsed = parseSqlInserts(text);
                if (parsed.length === 0) {
                    setErrorMsg(
                        'No se detectaron sentencias INSERT INTO compatibles con columnas de productos (ej. name/nombre, price/precio, stock/cantidad).'
                    );
                    return;
                }
                setPreviewItems(parsed);
            } else {
                setErrorMsg('Formato no soportado. Usa .xlsx, .xls, .csv, .json o .sql.');
            }
        } catch (err) {
            setErrorMsg(
                err instanceof Error ? `Error al leer el archivo: ${err.message}` : 'Error al procesar el archivo.'
            );
        }
    };

    const handleConfirmImport = async () => {
        if (previewItems.length === 0) return;
        setIsSubmitting(true);
        setErrorMsg('');
        try {
            await onImportProducts(previewItems, fileFormat);
            handleClose();
        } catch (err) {
            setErrorMsg(
                err instanceof Error ? err.message : 'Ocurrió un error al importar los productos.'
            );
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
            <div
                className="rounded-3xl p-6 max-w-2xl w-full relative shadow-2xl border space-y-4 my-auto"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
            >
                {/* Encabezado */}
                <div
                    className="flex justify-between items-center border-b pb-3"
                    style={{ borderColor: 'var(--border-card)' }}
                >
                    <div>
                        <h3
                            className="font-extrabold text-lg flex items-center gap-2"
                            style={{ color: 'var(--text-primary)' }}
                        >
                            <Database size={20} style={{ color: 'var(--accent)' }} />
                            Importar Catálogo de Productos
                        </h3>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            Soporta Excel (.xlsx, .xls), CSV (.csv), JSON (.json) y sentencias INSERT en SQL (.sql)
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        className="p-1.5 rounded-full hover:opacity-70 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Zona de carga */}
                <label
                    className="flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-6 cursor-pointer transition hover:opacity-90"
                    style={{
                        borderColor: 'var(--border-card)',
                        backgroundColor: 'var(--bg-main)',
                    }}
                >
                    <FileSpreadsheet size={28} className="mb-2" style={{ color: 'var(--accent)' }} />
                    <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        {fileName ? `Archivo seleccionado: ${fileName}` : 'Haz clic para elegir un archivo'}
                    </span>
                    <span className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                        Columnas sugeridas: name/nombre, price/precio, stock/cantidad, cost/costo, category/categoria, sku
                    </span>
                    <input
                        type="file"
                        accept=".xlsx,.xls,.csv,.json,.sql"
                        onChange={handleFileChange}
                        className="hidden"
                    />
                </label>

                {/* Mensajes de error */}
                {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-bold flex items-center gap-2">
                        <AlertTriangle size={16} className="shrink-0" />
                        <span>{errorMsg}</span>
                    </div>
                )}

                {/* Vista previa */}
                {previewItems.length > 0 && (
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span
                                className="font-bold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400"
                            >
                                <CheckCircle2 size={15} />
                                {previewItems.length} producto(s) listos para importar
                            </span>
                            <span
                                className="uppercase font-mono text-[10px] px-2 py-0.5 rounded-md font-bold"
                                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                            >
                                .{fileFormat}
                            </span>
                        </div>

                        <div
                            className="max-h-52 overflow-y-auto rounded-2xl border text-xs"
                            style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-main)' }}
                        >
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr
                                        className="border-b text-[11px]"
                                        style={{ borderColor: 'var(--border-card)', color: 'var(--text-muted)' }}
                                    >
                                        <th className="p-2.5">Nombre</th>
                                        <th className="p-2.5">Categoría</th>
                                        <th className="p-2.5">Precio</th>
                                        <th className="p-2.5">Stock</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {previewItems.slice(0, 25).map((item, idx) => (
                                        <tr
                                            key={`${item.name}-${idx}`}
                                            className="border-b last:border-b-0"
                                            style={{ borderColor: 'var(--border-card)', color: 'var(--text-primary)' }}
                                        >
                                            <td className="p-2.5 font-bold">{item.name}</td>
                                            <td className="p-2.5" style={{ color: 'var(--text-muted)' }}>
                                                {item.category || 'General'}
                                            </td>
                                            <td className="p-2.5 font-mono">{item.price}</td>
                                            <td className="p-2.5 font-mono">{item.stock}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {previewItems.length > 25 && (
                                <p
                                    className="text-[11px] text-center py-2"
                                    style={{ color: 'var(--text-muted)' }}
                                >
                                    Mostrando los primeros 25 de {previewItems.length} registros...
                                </p>
                            )}
                        </div>
                    </div>
                )}

                {/* Acciones */}
                <div className="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        onClick={handleClose}
                        className="px-4 py-2.5 rounded-xl text-xs font-bold border cursor-pointer"
                        style={{
                            borderColor: 'var(--border-card)',
                            color: 'var(--text-muted)',
                            backgroundColor: 'var(--bg-main)',
                        }}
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        disabled={previewItems.length === 0 || isSubmitting}
                        onClick={handleConfirmImport}
                        className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        style={{ backgroundColor: 'var(--accent)' }}
                    >
                        <Upload size={15} />
                        {isSubmitting ? 'Importando...' : `Importar (${previewItems.length})`}
                    </button>
                </div>
            </div>
        </div>
    );
};
