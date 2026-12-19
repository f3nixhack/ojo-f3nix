import { useState } from 'react';
import { Check, Copy, KeyRound, Lock, RefreshCw, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { PhishingCheckResult } from '../types/geoeye';
import { checkPasswordPwnedLocal, checkPhishingUrl } from '../lib/api';

interface SecurityCheckModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuditTarget: (target: string) => void;
}

function generateStrongPassword(length = 18): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_=+';
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += charset[buf[i] % charset.length];
  }
  return out;
}

export function SecurityCheckModal({ isOpen, onClose, onAuditTarget }: SecurityCheckModalProps) {
  const [pwd, setPwd] = useState('');
  const [checkingPwd, setCheckingPwd] = useState(false);
  const [pwdResult, setPwdResult] = useState<{ pwned: boolean; count: number } | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);

  const [genLength, setGenLength] = useState(18);
  const [generatedPwd, setGeneratedPwd] = useState(() => generateStrongPassword(18));
  const [copiedGen, setCopiedGen] = useState(false);

  const [urlInput, setUrlInput] = useState('');
  const [checkingUrl, setCheckingUrl] = useState(false);
  const [urlResult, setUrlResult] = useState<PhishingCheckResult | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleCheckPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!pwd) return;
    setCheckingPwd(true);
    setPwdError(null);
    setPwdResult(null);
    try {
      const r = await checkPasswordPwnedLocal(pwd);
      setPwdResult(r);
    } catch (err) {
      setPwdError((err as Error).message);
    } finally {
      setCheckingPwd(false);
    }
  }

  async function handleCheckLink(e: React.FormEvent) {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setCheckingUrl(true);
    setUrlError(null);
    setUrlResult(null);
    try {
      const r = await checkPhishingUrl(urlInput);
      setUrlResult(r);
    } catch (err) {
      setUrlError((err as Error).message);
    } finally {
      setCheckingUrl(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl max-h-[90vh] rounded-2xl border border-emerald-500/40 bg-[#070d1b]/96 shadow-2xl overflow-hidden flex flex-col text-xs">
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">CENTRO &quot;¿ESTOY SEGURO?&quot; (100% PRIVADO · $0)</h2>
              <p className="text-[11px] text-slate-400">
                Verificá contraseñas filtradas, enlaces sospechosos y generá claves seguras
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* 1. HaveIBeenPwned k-Anonymity */}
          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                <Lock className="w-4 h-4" />
                ¿Se filtró mi contraseña en hackeos?
              </div>
              <span className="font-mono text-[9.5px] text-emerald-300 bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.5 rounded">
                k-Anonymity Local
              </span>
            </div>
            <p className="text-[10.5px] text-slate-400 leading-relaxed">
              Tu contraseña <strong>nunca se envía por Internet</strong>: tu navegador calcula su código SHA-1 y consulta
              solo las primeras 5 letras en HaveIBeenPwned.
            </p>
            <form onSubmit={handleCheckPassword} className="flex gap-2">
              <input
                type="password"
                value={pwd}
                onChange={(e) => {
                  setPwd(e.target.value);
                  setPwdResult(null);
                }}
                placeholder="Escribí una contraseña para comprobar..."
                className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
              />
              <button
                type="submit"
                disabled={checkingPwd || !pwd}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 font-semibold cursor-pointer disabled:opacity-50"
              >
                {checkingPwd ? 'Verificando...' : 'Comprobar'}
              </button>
            </form>
            {pwdError && <div className="text-[11px] text-rose-300">{pwdError}</div>}
            {pwdResult && (
              <div
                className={`p-2.5 rounded-lg border text-[11px] ${
                  pwdResult.pwned
                    ? 'bg-rose-950/55 border-rose-500/50 text-rose-200'
                    : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                }`}
              >
                {pwdResult.pwned ? (
                  <>
                    <strong>🚨 ¡CONTRASEÑA FILTRADA!</strong> Apareció{' '}
                    <strong>{pwdResult.count.toLocaleString('es-AR')} veces</strong> en bases de datos hackeadas. Cambiala
                    cuanto antes usando el generador de abajo.
                  </>
                ) : (
                  <>
                    <strong>✓ Excelente:</strong> esta contraseña no aparece en las filtraciones públicas de HaveIBeenPwned.
                  </>
                )}
              </div>
            )}
          </div>

          {/* 2. Generador de Contraseñas */}
          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-bold text-cyan-300">
                <KeyRound className="w-4 h-4" />
                Generador de Contraseñas Seguras
              </span>
              <span className="font-mono text-[10px] text-slate-400">{genLength} caracteres</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-mono text-xs text-emerald-300 select-all truncate">
                {generatedPwd}
              </div>
              <button
                type="button"
                onClick={() => {
                  setGeneratedPwd(generateStrongPassword(genLength));
                  setCopiedGen(false);
                }}
                className="p-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                title="Generar otra"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(generatedPwd).catch(() => {});
                  setCopiedGen(true);
                  setTimeout(() => setCopiedGen(false), 2000);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 font-semibold cursor-pointer"
              >
                {copiedGen ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedGen ? 'Copiada' : 'Copiar'}
              </button>
            </div>
            <input
              type="range"
              min={12}
              max={28}
              value={genLength}
              onChange={(e) => {
                const n = Number(e.target.value);
                setGenLength(n);
                setGeneratedPwd(generateStrongPassword(n));
              }}
              className="w-full accent-cyan-400"
            />
          </div>

          {/* 3. Verificador de Phishing / Malware */}
          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 font-bold text-rose-300">
              <ShieldAlert className="w-4 h-4" />
              ¿Este link de WhatsApp / mail es phishing o malware?
            </div>
            <form onSubmit={handleCheckLink} className="flex gap-2">
              <input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Pegá el enlace o dominio (ej: sitio-sospechoso.xyz)"
                className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
              />
              <button
                type="submit"
                disabled={checkingUrl || !urlInput.trim()}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 font-semibold cursor-pointer disabled:opacity-50"
              >
                {checkingUrl ? 'Analizando...' : 'Analizar'}
              </button>
            </form>
            {urlError && <div className="text-[11px] text-rose-300">{urlError}</div>}
            {urlResult && (
              <div
                className={`p-2.5 rounded-lg border text-[11px] space-y-1.5 ${
                  urlResult.verdict === 'malicious'
                    ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                    : urlResult.verdict === 'suspicious'
                      ? 'bg-amber-950/50 border-amber-500/50 text-amber-200'
                      : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                }`}
              >
                <div className="font-bold">{urlResult.verdictEs}</div>
                <div className="font-mono text-[10px] text-slate-300">
                  Dominio: {urlResult.domain}
                  {urlResult.ip ? ` · IP ${urlResult.ip}` : ''}
                  {urlResult.isTorExit ? ' · 🧅 Nodo de Salida Tor' : ''}
                </div>
                {urlResult.sources.length > 0 && (
                  <div className="text-[10px]">{urlResult.sources.join(' · ')}</div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onAuditTarget(urlResult.domain);
                    onClose();
                  }}
                  className="mt-1 px-2.5 py-1 rounded bg-slate-950 border border-slate-700 text-cyan-300 hover:border-cyan-400 font-semibold cursor-pointer"
                >
                  Ver auditoría técnica completa en el Globo 3D →
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onAuditTarget('mi-ip');
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/30 font-semibold cursor-pointer"
            >
              Auditar también Mi IP pública ahora
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
