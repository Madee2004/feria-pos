import React, { useState, useRef } from 'react';
import { Camera, X, Image as ImageIcon, Sparkles, RefreshCw } from 'lucide-react';
import type { Product } from '../types';
import { compressProductImage } from '../services/productImages';

interface Props {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onClose: () => void;
}

export const VisualSearchModal: React.FC<Props> = ({ products, onSelectProduct, onClose }) => {
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [matches, setMatches] = useState<{ product: Product; score: number }[]>([]);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const imageHash = async (source: string): Promise<number[]> => {
    const image = new Image();
    if (/^https?:\/\//i.test(source)) image.crossOrigin = 'anonymous';
    image.src = source;
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = 9;
    canvas.height = 8;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('El navegador no pudo analizar las imágenes.');

    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const gray: number[] = [];

    for (let i = 0; i < pixels.length; i += 4) {
      gray.push(
        0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2],
      );
    }

    const hash: number[] = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        hash.push(gray[y * 9 + x] > gray[y * 9 + x + 1] ? 1 : 0);
      }
    }
    return hash;
  };

  const analyzeImage = async (imageData: string) => {
    setIsAnalyzing(true);
    setMatches([]);
    setAnalysisError(null);

    try {
      const queryHash = await imageHash(imageData);
      const candidates = products.filter((product) => product.imageUrl);
      const results = await Promise.all(candidates.map(async (product) => {
        try {
          const hash = await imageHash(product.imageUrl!);
          const differences = hash.reduce(
            (total, bit, index) => total + Number(bit !== queryHash[index]),
            0,
          );
          return { product, score: Math.round((1 - differences / hash.length) * 100) };
        } catch (error) {
          return {
            product,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }));

      const scored = results
        .filter(
          (result): result is { product: Product; score: number } => 'score' in result,
        )
        .sort((a, b) => b.score - a.score);
      setMatches(scored.slice(0, 3));

      const failedCount = results.length - scored.length;
      if (failedCount > 0) {
        setAnalysisError(
          `${failedCount} foto(s) no pudieron analizarse. Verifica que sean accesibles y permitan CORS.`,
        );
      }
    } catch (error) {
      setAnalysisError(
        error instanceof Error ? error.message : 'No se pudo analizar la imagen.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const result = await compressProductImage(file);
        setCapturedImage(result);
        void analyzeImage(result);
      } catch (error) {
        setAnalysisError(
          error instanceof Error ? error.message : 'No se pudo procesar la imagen.',
        );
      }
    }
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-main)',
    borderColor: 'var(--border-card)',
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
      <div 
        className="rounded-3xl p-5 sm:p-6 max-w-md w-full relative shadow-2xl border space-y-4 my-auto"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
      >
        <div className="flex justify-between items-center border-b pb-3" style={{ borderColor: 'var(--border-card)' }}>
          <div>
            <h3 className="font-extrabold text-base sm:text-lg flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Camera size={18} style={{ color: 'var(--accent)' }} /> Búsqueda Visual
            </h3>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Apunta o sube una foto si no recuerdas el nombre o SKU.
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded-full hover:opacity-70 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <X size={18} />
          </button>
        </div>

        {/* Zona de Captura / Previsualización */}
        <div className="space-y-3 text-center">
          {!capturedImage ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer hover:opacity-80 transition"
              style={inputStyle}
            >
              <Camera size={36} className="mb-2" style={{ color: 'var(--accent)' }} />
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Tocar para Tomar Foto / Elegir Imagen
              </span>
              <span className="text-[10px] mt-1" style={{ color: 'var(--text-muted)' }}>
                Usa la cámara del dispositivo en la feria
              </span>
            </div>
          ) : (
            <div className="relative rounded-2xl overflow-hidden border max-h-48 flex items-center justify-center bg-black" style={{ borderColor: 'var(--border-card)' }}>
              <img src={capturedImage} alt="Captura" className="object-contain h-48 w-full" />
              <button
                type="button"
                onClick={() => { setCapturedImage(null); setMatches([]); }}
                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black cursor-pointer"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          )}

          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
            accept="image/*" 
            capture="environment" 
            className="hidden" 
          />
        </div>

        {/* Animación de Análisis */}
        {isAnalyzing && (
          <div className="py-6 text-center space-y-2">
            <Sparkles size={24} className="animate-spin mx-auto" style={{ color: 'var(--accent)' }} />
            <p className="text-xs font-bold animate-pulse" style={{ color: 'var(--text-primary)' }}>
              Comparando la forma visual con las fotos del catálogo...
            </p>
          </div>
        )}

        {analysisError && (
          <p role="alert" className="text-xs text-center py-2 text-amber-500">
            {analysisError}
          </p>
        )}

        {/* Coincidencias encontradas */}
        {!isAnalyzing && matches.length > 0 && (
          <div className="space-y-2">
            <span className="text-xs font-bold block" style={{ color: 'var(--text-primary)' }}>
              Coincidencias encontradas:
            </span>

            <div className="space-y-2">
              {matches.map(({ product, score }) => (
                <div
                  key={product.id}
                  onClick={() => {
                    onSelectProduct(product);
                    onClose();
                  }}
                  className="p-2.5 rounded-2xl border flex items-center gap-3 cursor-pointer hover:opacity-90 transition"
                  style={{ backgroundColor: 'var(--bg-main)', borderColor: 'var(--border-card)' }}
                >
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} className="w-12 h-12 rounded-xl object-cover shrink-0" />
                  ) : (
                    <div className="w-12 h-12 rounded-xl border flex items-center justify-center shrink-0" style={inputStyle}>
                      <ImageIcon size={18} style={{ color: 'var(--text-muted)' }} />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>{product.name}</p>
                    <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>{product.sku}</span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full block mb-1" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                      {score}% Coincidencia
                    </span>
                    <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>Bs. {product.salePrice}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!isAnalyzing && capturedImage && matches.length === 0 && (
          <p className="text-xs text-center py-2" style={{ color: 'var(--text-muted)' }}>
            No se encontraron productos similares en tu catálogo.
          </p>
        )}
      </div>
    </div>
  );
};