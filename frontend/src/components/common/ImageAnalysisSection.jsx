import React, { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  FileImage,
  Cpu,
  Trash2,
  Activity,
} from 'lucide-react';
import { analyzeImage, getAiStatus } from '../../services/api/aiApi.js';
import { Button } from '../ui/Button';

export function ImageAnalysisSection({ missions = [], onAnalysisSuccess }) {
  const [analysisState, setAnalysisState] = useState('IDLE');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [selectedMissionId, setSelectedMissionId] = useState('');
  const [analysisResult, setAnalysisResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [ollamaStatus, setOllamaStatus] = useState(null);
  const [checkingOllama, setCheckingOllama] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);

  const checkStatus = async () => {
    setCheckingOllama(true);
    try {
      const status = await getAiStatus();
      setOllamaStatus(status);
      if (status.available && status.model_ready && analysisState === 'OLLAMA_UNAVAILABLE') {
        setErrorMessage('');
        setAnalysisState(selectedFile ? 'READY_TO_UPLOAD' : 'IDLE');
      }
    } catch (err) {
      setOllamaStatus({
        available: false,
        model_ready: false,
        message: err.message || 'Vision service unreachable.',
      });
    } finally {
      setCheckingOllama(false);
    }
  };

  useEffect(() => {
    checkStatus();
  }, []);

  const handleFile = (file) => {
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setErrorMessage(`Unsupported format: ${file.type || 'unknown'}. Upload a JPEG, PNG, or WebP image.`);
      setAnalysisState('FAILED');
      return;
    }

    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      setErrorMessage(`File is ${(file.size / (1024 * 1024)).toFixed(1)}MB. Maximum size is 10MB.`);
      setAnalysisState('FAILED');
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setErrorMessage('');
    setAnalysisResult(null);
    setAnalysisState('READY_TO_UPLOAD');
  };

  const onDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const clearSelection = () => {
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setAnalysisResult(null);
    setErrorMessage('');
    setAnalysisState('IDLE');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;

    if (ollamaStatus && (!ollamaStatus.available || !ollamaStatus.model_ready)) {
      try {
        const fresh = await getAiStatus();
        setOllamaStatus(fresh);
        if (!fresh.available || !fresh.model_ready) {
          setAnalysisState('OLLAMA_UNAVAILABLE');
          setErrorMessage(fresh.message);
          return;
        }
      } catch (err) {
        setAnalysisState('OLLAMA_UNAVAILABLE');
        setErrorMessage(err.message || 'Vision service unreachable.');
        return;
      }
    }

    setAnalysisState('ANALYZING');
    setErrorMessage('');

    try {
      const result = await analyzeImage(selectedFile, selectedMissionId || null);
      setAnalysisResult(result);
      setAnalysisState('COMPLETED');

      if (onAnalysisSuccess) {
        onAnalysisSuccess(result);
      }
    } catch (err) {
      const msg = err.data?.detail || err.message || 'Image analysis failed.';
      if (err.status === 503 || msg.toLowerCase().includes('ollama')) {
        setAnalysisState('OLLAMA_UNAVAILABLE');
      } else {
        setAnalysisState('FAILED');
      }
      setErrorMessage(msg);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="font-semibold text-sm text-slate-900 dark:text-white">
              Analyze Scene Image
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Upload a disaster photo to detect victims, fire, or hazards
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {checkingOllama ? (
            <span className="flex items-center gap-1.5 text-slate-400 text-xs">
              <RefreshCw className="w-3 h-3 animate-spin" /> Checking AI service...
            </span>
          ) : ollamaStatus?.available && ollamaStatus?.model_ready ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 text-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              AI Ready
            </span>
          ) : (
            <button
              onClick={checkStatus}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-xs transition-colors"
            >
              <AlertTriangle className="w-3 h-3" />
              AI Offline (Retry)
            </button>
          )}
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Upload / Preview */}
          <div className="lg:col-span-7">
            {!previewUrl ? (
              <div
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`relative border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-colors min-h-[200px] ${
                  isDragging
                    ? 'border-cyan-400 bg-cyan-500/10'
                    : 'border-slate-300 dark:border-slate-700 hover:border-cyan-500/50 bg-slate-50 dark:bg-slate-950/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleFile(e.target.files[0]);
                    }
                  }}
                />
                <div className="p-3 rounded-full bg-cyan-500/10 text-cyan-500 mb-3">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Drop an image here, or <span className="text-cyan-500 underline">browse</span>
                </div>
                <div className="text-xs text-slate-400">
                  JPEG, PNG, WebP up to 10MB
                </div>
              </div>
            ) : (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 aspect-video flex items-center justify-center">
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="w-full h-full object-contain"
                />
                <button
                  onClick={clearSelection}
                  disabled={analysisState === 'ANALYZING'}
                  className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-900/90 text-rose-400 hover:bg-rose-950/80 border border-slate-700 transition-colors"
                  title="Remove image"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <div className="absolute bottom-3 left-3 bg-slate-900/90 border border-slate-700 px-3 py-1 rounded-md text-xs text-slate-300 flex items-center gap-2">
                  <FileImage className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="truncate max-w-[200px]">{selectedFile?.name}</span>
                </div>
              </div>
            )}
          </div>

          {/* Options & Analyze */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1.5">
                  Assign to Mission (Optional)
                </label>
                <select
                  value={selectedMissionId}
                  onChange={(e) => setSelectedMissionId(e.target.value)}
                  disabled={analysisState === 'ANALYZING'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-cyan-500"
                >
                  <option value="">None (Standalone Upload)</option>
                  {missions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.status})
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Detected findings are added to the queue as pending for operator verification.
              </p>
            </div>

            <Button
              variant="default"
              size="lg"
              onClick={handleAnalyze}
              disabled={!selectedFile || analysisState === 'ANALYZING'}
              className="w-full justify-center gap-2 text-xs"
            >
              {analysisState === 'ANALYZING' ? (
                <>
                  <Cpu className="w-4 h-4 animate-spin" />
                  Analyzing Image...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Analyze Image
                </>
              )}
            </Button>
          </div>
        </div>

        {analysisState === 'ANALYZING' && (
          <div className="p-3.5 rounded-xl border border-cyan-500/30 bg-cyan-500/5 flex items-center gap-3 text-xs text-cyan-600 dark:text-cyan-300">
            <Activity className="w-4 h-4 animate-spin shrink-0" />
            <span>Analyzing uploaded image for victims and hazards...</span>
          </div>
        )}

        {analysisState === 'OLLAMA_UNAVAILABLE' && (
          <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-200 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{errorMessage || 'Vision service is unavailable. Check System Health in Settings.'}</span>
            </div>
            <Button variant="outline" size="sm" onClick={checkStatus} className="text-xs shrink-0">
              Retry
            </Button>
          </div>
        )}

        {analysisState === 'FAILED' && (
          <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-200 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <Button variant="outline" size="sm" onClick={handleAnalyze} className="text-xs shrink-0">
              Retry
            </Button>
          </div>
        )}

        {analysisState === 'COMPLETED' && analysisResult && (
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 space-y-2 text-xs">
            <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Analysis Complete — {analysisResult.detections?.length || 0} detection(s) added</span>
              </div>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              {analysisResult.scene_summary}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
