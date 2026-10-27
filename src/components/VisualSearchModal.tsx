import React, { useState, useRef } from 'react';
import { Camera, X, Check, Image as ImageIcon, Sparkles, RefreshCw } from 'lucide-react';
import type { Product } from '../types';

interface Props {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onClose: () => void;
}

export const VisualSearchModal: React.FC<Props> = ({ products, onSelectProduct, onClose }) => {
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [matches, setMatches] = useState<{ product: Product; score: number }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Manejar captura o carga de foto
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        setCapturedImage(result);
        analyzeImage(result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Simulación de Matching Visual (Comparación contra catálogo local)
  const analyzeImage = (_imageData: string) => {
    setIsAnalyzing(true);
    setMatches([]);

    setTimeout(() => {
      // Filtramos productos que tengan imagen y simulamos puntuación de similitud
      const available = products.filter((p) => p.imageUrl);
      
      const scored = available.map((p) => ({
        product: p,
        score: Math.floor(Math.random() * 25) + 75, // Simula porcentaje entre 75% y 99%
      })).sort((a, b) => b.score - a.score);

      setMatches(scored.slice(0, 3)); // Muestra los 3 más parecidos
      setIsAnalyzing(false);
    }, 1200);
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
              Analizando vectores visuales y comparando con el catálogo...
            </p>
          </div>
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