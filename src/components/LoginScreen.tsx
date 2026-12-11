import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  User,
} from 'lucide-react';
import { UserAccount } from '../types';
import { loginWithCredentials } from '../services/authClient';
import studioBackdrop from '../assets/images/hokben_rnd_studio_1796967139676.jpg';

interface LoginScreenProps {
  onLoginSuccess: (user: UserAccount) => void;
}

const HOKBEN_LOGO_SRC = '/assets/aistudio/image_98837b8e.png';

function HokBenCorporateEmblem({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const sizeClass = size === 'sm' ? 'w-9 h-9' : 'w-12 h-12';
  const fallbackBoxClass = size === 'sm' ? 'w-9 h-9 rounded-full text-xs' : 'w-12 h-12 rounded-full text-sm';

  if (logoFailed) {
    return (
      <div
        aria-hidden="true"
        className={`${fallbackBoxClass} bg-[#FDB913] text-[#181614] font-extrabold tracking-tight flex items-center justify-center relative overflow-hidden shrink-0 shadow-xs`}
      >
        <span className="relative z-10 leading-none">HB</span>
        <span className="absolute bottom-0 inset-x-0 h-1.5 bg-[#D9232E]" />
      </div>
    );
  }

  return (
    <img
      src={HOKBEN_LOGO_SRC}
      alt="Logo HokBen"
      onError={() => setLogoFailed(true)}
      className={`${sizeClass} rounded-full object-contain shrink-0 select-none ${
        size === 'md' ? 'ring-2 ring-white/20 shadow-md' : 'shadow-xs'
      }`}
    />
  );
}

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser) {
      setErrorMessage('Masukkan username terlebih dahulu.');
      return;
    }
    if (!password) {
      setErrorMessage('Masukkan kata sandi terlebih dahulu.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const response = await loginWithCredentials(cleanUser, password);
      onLoginSuccess(response.user);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Username atau kata sandi salah.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white text-[#1A1D20] grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] items-stretch">
      {/* Left Corporate Brand Showcase (Desktop) */}
      <aside
        aria-label="Identitas Portal Korporat HokBen R&D"
        className="hidden lg:flex relative flex-col justify-between overflow-hidden bg-[#181614] text-white p-10 xl:p-14"
      >
        {/* Background Editorial Studio Photography with Graceful Fallback */}
        {!imageFailed ? (
          <img
            src={studioBackdrop}
            alt="Ruang riset dan pengembangan kuliner korporat"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(253,185,19,0.22),transparent_55%),radial-gradient(circle_at_80%_85%,rgba(217,35,46,0.18),transparent_50%),linear-gradient(160deg,#1E1B18_0%,#121110_100%)]"
          />
        )}

        {/* Measured Contrast Scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#141210]/95 via-[#141210]/65 to-[#141210]/50"
        />

        {/* Top Corporate Wordmark */}
        <div className="relative z-10 flex items-center gap-3.5">
          <HokBenCorporateEmblem size="md" />
          <div className="leading-tight">
            <p className="text-base font-bold tracking-tight text-white">
              HokBen Corporate
            </p>
            <p className="text-xs text-stone-300">
              R&amp;D Synergy · Portal Internal
            </p>
          </div>
        </div>

        {/* Bottom Editorial Statement */}
        <div className="relative z-10 max-w-lg space-y-5">
          <div className="w-11 h-1 rounded-full bg-[#FDB913]" aria-hidden="true" />
          <h1 className="text-3xl xl:text-[2.35rem] font-bold tracking-tight text-white leading-[1.18] text-balance">
            Satu Portal Terpadu untuk Inovasi &amp; Kinerja R&amp;D
          </h1>
          <p className="text-sm xl:text-[15px] text-stone-200/90 leading-relaxed max-w-md">
            Pantau progres proyek pengembangan produk, kepatuhan SLA, serta capaian KPI
            departemen secara terstruktur sesuai peran dan section Anda.
          </p>

          <div className="pt-5 border-t border-white/15 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-300/90">
            <span className="font-semibold text-[#FDB913]">6 Section R&amp;D</span>
            <span aria-hidden="true" className="text-white/30">
              ·
            </span>
            <span>NPL</span>
            <span aria-hidden="true" className="text-white/30">
              /
            </span>
            <span>RTL</span>
            <span aria-hidden="true" className="text-white/30">
              /
            </span>
            <span>IMP</span>
            <span aria-hidden="true" className="text-white/30">
              /
            </span>
            <span>MTPP</span>
            <span aria-hidden="true" className="text-white/30">
              /
            </span>
            <span>LAB</span>
            <span aria-hidden="true" className="text-white/30">
              /
            </span>
            <span>ADM</span>
          </div>
        </div>
      </aside>

      {/* Right Corporate Authentication Column */}
      <main className="relative flex flex-col justify-between bg-white min-h-screen">
        {/* Signature HokBen Dual-Tone Top Accent Bar */}
        <div className="w-full h-1 flex shrink-0" aria-hidden="true">
          <div className="w-[68%] bg-[#FDB913]" />
          <div className="w-[32%] bg-[#D9232E]" />
        </div>

        {/* Compact Brand Header on Mobile / Tablet */}
        <header className="lg:hidden px-6 pt-5 pb-4 border-b border-stone-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <HokBenCorporateEmblem size="sm" />
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight text-[#1A1D20]">
                HokBen Corporate
              </p>
              <p className="text-[11px] text-stone-500">
                R&amp;D Synergy · Portal Internal
              </p>
            </div>
          </div>
        </header>

        {/* Centered Login Form Container */}
        <div className="flex-1 flex items-center justify-center px-6 sm:px-10 lg:px-14 xl:px-20 py-10">
          <div className="w-full max-w-[400px] space-y-7">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#B45309] tracking-wide">
                Departemen Research &amp; Development
              </p>
              <h2 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-[#1A1D20] text-balance">
                Masuk ke Akun Anda
              </h2>
              <p className="text-sm text-[#5C6470] leading-relaxed">
                Masukkan username dan kata sandi yang terdaftar untuk membuka ruang kerja
                sesuai hak akses Anda.
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                data-testid="login-error-alert"
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50/90 px-3.5 py-3 text-xs sm:text-[13px] text-[#991B1B]"
              >
                <AlertCircle className="w-4 h-4 text-[#D9232E] shrink-0 mt-0.5" />
                <span className="font-medium leading-snug">{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {/* Username Field */}
              <div className="space-y-1.5">
                <label
                  htmlFor="login-username"
                  className="block text-[13px] font-semibold text-[#1A1D20]"
                >
                  Username
                </label>
                <div className="relative">
                  <User
                    aria-hidden="true"
                    className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Contoh: dyah, melia, yudi"
                    className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-stone-300 bg-[#FAF9F7] text-sm text-[#1A1D20] placeholder:text-stone-400 transition-colors focus:bg-white focus:border-[#D9232E] focus:outline-none focus:ring-2 focus:ring-[#FDB913]/45"
                  />
                </div>
                <p className="text-xs text-[#5C6470] leading-relaxed">
                  Gunakan 1 kata pertama dari nama Anda tanpa spasi (tidak peka huruf
                  besar/kecil).
                </p>
              </div>

              {/* Password Field */}
              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-[13px] font-semibold text-[#1A1D20]"
                >
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock
                    aria-hidden="true"
                    className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Masukkan kata sandi"
                    className="w-full h-11 pl-10 pr-11 rounded-lg border border-stone-300 bg-[#FAF9F7] text-sm text-[#1A1D20] placeholder:text-stone-400 transition-colors focus:bg-white focus:border-[#D9232E] focus:outline-none focus:ring-2 focus:ring-[#FDB913]/45"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-stone-500 hover:text-[#1A1D20] hover:bg-stone-200/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Primary CTA Button (HokBen Corporate Red) */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-11 px-5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] active:bg-[#991B1B] disabled:opacity-65 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB913] focus-visible:ring-offset-2 whitespace-nowrap cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk ke Portal</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* Quiet Access Help Disclosure */}
            <div className="pt-4 border-t border-stone-200/80">
              <button
                type="button"
                aria-expanded={isHelpOpen}
                onClick={() => setIsHelpOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 text-xs font-medium text-[#5C6470] hover:text-[#1A1D20] transition-colors py-1 cursor-pointer"
              >
                <span>Kendala masuk atau lupa kata sandi?</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-stone-400 transition-transform duration-150 ${
                    isHelpOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isHelpOpen && (
                <div className="mt-2.5 text-xs text-[#5C6470] leading-relaxed space-y-1.5 bg-[#FAF9F7] border border-stone-200/80 rounded-lg p-3.5">
                  <p>
                    <strong className="font-semibold text-[#1A1D20]">Format Username:</strong>{' '}
                    ambil 1 kata pertama dari nama terdaftar (misalnya{' '}
                    <span className="font-mono text-[#1A1D20]">Dyah Tantri Fridahni</span>{' '}
                    menjadi <span className="font-mono text-[#1A1D20]">dyah</span>).
                  </p>
                  <p>
                    <strong className="font-semibold text-[#1A1D20]">Reset Kata Sandi:</strong>{' '}
                    hubungi Manager R&amp;D melalui menu Tim &amp; Akun untuk mengatur ulang
                    akses akun Anda.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Quiet Corporate Footer */}
        <footer className="px-6 sm:px-10 lg:px-14 py-4 border-t border-stone-200/75 flex flex-col sm:flex-row items-center justify-between gap-1.5 text-[11px] text-stone-500">
          <span>© {new Date().getFullYear()} PT Eka Bogainti (HokBen) · R&amp;D Department</span>
          <span>Akses internal terbatas</span>
        </footer>
      </main>
    </div>
  );
}
