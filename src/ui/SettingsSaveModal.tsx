import { useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { CloseIcon, CopyIcon, ResetIcon, SaveIcon, UploadIcon } from './Icons';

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
    if (importBase64(importText)) setImportText('');
    else showToast('Code de sauvegarde invalide', 'error');
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#090C10]/94 flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="hud-bar-crisp aero-reticle max-w-md w-full p-4 space-y-3 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-2 border-b border-[#EAE4D3]/12">
          <div>
            <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[#F2A65A]">
              Console Système // Archives
            </div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#EAE4D3]">Paramètres & Sauvegarde</h2>
          </div>
          <button
            type="button"
            onClick={() => openModal(null)}
            className="w-8 h-8 aero-btn flex items-center justify-center text-[#EAE4D3] hover:bg-white/5"
            aria-label="Fermer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="text-[10px] font-telemetry uppercase tracking-wider text-[#8C96A4]">
            Mode de rendu (DPR iOS)
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setQuality('quality')}
              className={`py-2 aero-btn text-[11px] font-telemetry uppercase font-bold border ${
                quality === 'quality'
                  ? 'bg-[#F2A65A]/18 border-[#F2A65A] text-[#F2A65A]'
                  : 'bg-[#090C10] border-[#EAE4D3]/15 text-[#8C96A4]'
              }`}
            >
              Qualité (HDR)
            </button>
            <button
              type="button"
              onClick={() => setQuality('eco')}
              className={`py-2 aero-btn text-[11px] font-telemetry uppercase font-bold border ${
                quality === 'eco'
                  ? 'bg-[#34D399]/18 border-[#34D399] text-[#34D399]'
                  : 'bg-[#090C10] border-[#EAE4D3]/15 text-[#8C96A4]'
              }`}
            >
              Éco (Batterie)
            </button>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#EAE4D3]/12">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={saveNow}
              className="py-2 aero-btn bg-[#34D399]/16 border border-[#34D399]/45 text-[#34D399] text-[10.5px] font-telemetry uppercase font-bold flex items-center justify-center gap-1.5"
            >
              <SaveIcon className="w-3.5 h-3.5" />
              Sauvegarder
            </button>
            <button
              type="button"
              onClick={() => void handleExport()}
              className="py-2 aero-btn bg-[#F2A65A]/16 border border-[#F2A65A]/45 text-[#F2A65A] text-[10.5px] font-telemetry uppercase font-bold flex items-center justify-center gap-1.5"
            >
              <CopyIcon className="w-3.5 h-3.5" />
              Exporter B64
            </button>
          </div>

          {exportedText && (
            <textarea
              readOnly
              value={exportedText}
              className="w-full h-16 bg-[#090C10] border border-[#EAE4D3]/15 p-2 text-[10px] font-telemetry text-[#EAE4D3]"
            />
          )}

          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Collez une sauvegarde Base64..."
            className="w-full h-16 bg-[#090C10] border border-[#EAE4D3]/15 p-2 text-[10px] font-telemetry text-[#EAE4D3]"
          />
          <button
            type="button"
            disabled={!importText.trim()}
            onClick={handleImport}
            className="w-full py-2 aero-btn bg-[#F2A65A]/20 border border-[#F2A65A]/50 text-[#F2A65A] text-[10.5px] font-telemetry uppercase font-bold flex items-center justify-center gap-1.5 disabled:opacity-35"
          >
            <UploadIcon className="w-3.5 h-3.5" />
            Importer Sauvegarde
          </button>
        </div>

        <div className="pt-2 border-t border-[#EAE4D3]/12">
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
            className={`w-full py-2 aero-btn text-[10.5px] font-telemetry uppercase font-bold flex items-center justify-center gap-1.5 border transition ${
              confirmReset
                ? 'bg-[#FF3B30] text-[#090C10] border-[#FF3B30] animate-pulse'
                : 'bg-[#FF3B30]/12 border-[#FF3B30]/45 text-[#FF3B30]'
            }`}
          >
            <ResetIcon className="w-3.5 h-3.5" />
            {confirmReset ? 'Confirmer l’effacement total ?' : 'Réinitialiser la Colonie'}
          </button>
        </div>
      </div>
    </div>
  );
}
