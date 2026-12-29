import { useState } from 'react';
import { X, Save, Copy, Upload, RotateCcw } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export function SettingsSaveModal() {
  const quality = useGameStore((s) => s.quality);
  const setQuality = useGameStore((s) => s.setQuality);
  const openModal = useGameStore((s) => s.openModal);
  const saveNow = useGameStore((s) => s.saveNow);
  const exportBase64 = useGameStore((s) => s.exportBase64);
  const importBase64 = useGameStore((s) => s.importBase64);
  const resetSave = useGameStore((s) => s.resetSave);
  const showToast = useGameStore((s) => s.showToast);

  const [importText, setImportText] = useState('');
  const [exportedText, setExportedText] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const handleExport = async () => {
    const data = exportBase64();
    setExportedText(data);
    try {
      await navigator.clipboard.writeText(data);
      showToast('Sauvegarde Base64 copiée', 'success');
    } catch {
      showToast('Code généré ci-dessous', 'info');
    }
  };

  const handleImport = () => {
    if (importBase64(importText)) {
      setImportText('');
    } else {
      showToast('Code de sauvegarde invalide', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#05070C]/90 backdrop-blur-md flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="glass-tactical rounded-2xl max-w-md w-full p-4 space-y-3 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-cyan-200">Paramètres & Sauvegarde</h2>
          <button
            type="button"
            onClick={() => openModal(null)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Qualité 3D */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-300">Mode de rendu (DPR iOS)</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setQuality('quality')}
              className={`py-2 rounded-xl text-xs font-semibold border ${
                quality === 'quality'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              Qualité (Bloom HDR)
            </button>
            <button
              type="button"
              onClick={() => setQuality('eco')}
              className={`py-2 rounded-xl text-xs font-semibold border ${
                quality === 'eco'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              Éco (Batterie iPhone)
            </button>
          </div>
        </div>

        {/* Sauvegarde manuelle + Export / Import */}
        <div className="space-y-2 pt-1 border-t border-slate-800">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={saveNow}
              className="py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              Sauvegarder
            </button>
            <button
              type="button"
              onClick={() => void handleExport()}
              className="py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              Exporter Base64
            </button>
          </div>

          {exportedText && (
            <textarea
              readOnly
              value={exportedText}
              className="w-full h-16 bg-slate-950 border border-slate-700 rounded-lg p-2 text-[10px] font-mono text-slate-300"
            />
          )}

          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Collez une sauvegarde Base64 ici..."
            className="w-full h-16 bg-slate-950 border border-slate-700 rounded-lg p-2 text-[10px] font-mono text-slate-200"
          />
          <button
            type="button"
            disabled={!importText.trim()}
            onClick={handleImport}
            className="w-full py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Upload className="w-3.5 h-3.5" />
            Importer Sauvegarde
          </button>
        </div>

        <div className="pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true);
                return;
              }
              setConfirmReset(false);
              resetSave();
            }}
            className={`w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
              confirmReset
                ? 'bg-rose-600 text-white border-rose-300 animate-pulse'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {confirmReset ? 'Confirmer la réinitialisation complète ?' : 'Réinitialiser la Colonie'}
          </button>
        </div>
      </div>
    </div>
  );
}
