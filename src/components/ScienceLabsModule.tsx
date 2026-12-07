import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Beaker, Play, RotateCcw, ShieldCheck, Sparkles, Sun, Droplets, Zap, Magnet, Globe } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';

export interface ScienceLabItem {
  id: number;
  gradeNumber: number;
  title: string;
  chapterTitle: string;
  summary: string;
  experimentType: string;
  objectivesJson: string;
  safetyTip: string;
}

interface ScienceLabsModuleProps {
  initialGrade?: number | null;
}

export const ScienceLabsModule: React.FC<ScienceLabsModuleProps> = ({ initialGrade = null }) => {
  const [labs, setLabs] = useState<ScienceLabItem[]>([]);
  const [selectedGrade, setSelectedGrade] = useState<number | 'all'>(initialGrade || 'all');
  const [activeLabId, setActiveLabId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Interactive simulation states
  const [seedWater, setSeedWater] = useState(65);
  const [seedSun, setSeedSun] = useState(75);
  const [waterTemp, setWaterTemp] = useState(32);
  const [prismLightOn, setPrismLightOn] = useState(true);
  const [prismAngle, setPrismAngle] = useState(35);
  const [circuitClosed, setCircuitClosed] = useState(true);
  const [circuitMaterial, setCircuitMaterial] = useState<'copper' | 'iron' | 'wood' | 'plastic'>('copper');
  const [magnetOpposite, setMagnetOpposite] = useState(true);
  const [magnetDistance, setMagnetDistance] = useState(40);
  const [solarSpeed, setSolarSpeed] = useState(1);
  const [solarRunning, setSolarRunning] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const data = await apiFetch<ScienceLabItem[]>('/api/science-labs');
        setLabs(data);
        if (data.length > 0) {
          const preferred = initialGrade ? data.find((l) => l.gradeNumber === initialGrade) : data[0];
          setActiveLabId(preferred?.id || data[0].id);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'خطا در بارگذاری آزمایشگاه علوم');
      } finally {
        setLoading(false);
      }
    })();
  }, [initialGrade]);

  const filteredLabs =
    selectedGrade === 'all' ? labs : labs.filter((l) => l.gradeNumber === selectedGrade);
  const activeLab = filteredLabs.find((l) => l.id === activeLabId) || filteredLabs[0] || null;

  const parsedObjectives: string[] = activeLab
    ? (() => {
        try {
          return JSON.parse(activeLab.objectivesJson || '[]');
        } catch {
          return [];
        }
      })()
    : [];

  const renderSimulation = (type: string) => {
    switch (type) {
      case 'seed_germination': {
        const growthRatio = Math.min(1, Math.max(0.1, (seedWater * 0.55 + seedSun * 0.45) / 100));
        const stageText =
          seedWater < 20
            ? 'خاک خشک است؛ دانه برای جوانه زدن به آب نیاز دارد.'
            : seedSun < 20
              ? 'نور خورشید کم است؛ برگ‌ها رنگ‌پریده می‌مانند.'
              : growthRatio > 0.7
                ? 'عالی! با آب و نور متعادل، گیاه با برگ‌های سبز و ریشه قوی رشد می‌کند.'
                : 'دانه در حال ریشه دواندن و جوانه‌زدن است.';

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 bg-gradient-to-b from-sky-50 to-amber-50/50 border border-slate-200 rounded-xl p-4">
              <svg viewBox="0 0 420 260" className="w-full h-60">
                {/* Sun */}
                <motion.g
                  animate={{ scale: 0.8 + (seedSun / 100) * 0.35, opacity: 0.3 + (seedSun / 100) * 0.7 }}
                  transition={{ duration: 0.4 }}
                  style={{ originX: '350px', originY: '52px' }}
                >
                  <circle cx="350" cy="52" r="24" fill="#f59e0b" />
                  <circle cx="350" cy="52" r="34" fill="#fbbf24" opacity="0.25" />
                </motion.g>
                {/* Water drops */}
                {seedWater > 20 && (
                  <motion.g
                    animate={{ y: [0, 38, 0], opacity: [0.2, 0.9, 0.2] }}
                    transition={{ duration: 2.2, repeat: Infinity }}
                  >
                    <circle cx="170" cy="80" r="4" fill="#0ea5e9" />
                    <circle cx="205" cy="95" r="4" fill="#0ea5e9" />
                    <circle cx="240" cy="75" r="4" fill="#0ea5e9" />
                  </motion.g>
                )}
                {/* Soil */}
                <rect x="60" y="185" width="300" height="55" rx="10" fill="#78350f" />
                <rect x="60" y="185" width="300" height="12" rx="4" fill="#92400e" />
                {/* Roots */}
                <motion.path
                  d={`M 210 198 Q ${210 - 25 * growthRatio} 215 ${210 - 38 * growthRatio} 230 M 210 198 Q ${210 + 25 * growthRatio} 218 ${210 + 35 * growthRatio} 232`}
                  stroke="#fde68a"
                  strokeWidth="3"
                  fill="none"
                  animate={{ pathLength: growthRatio }}
                  transition={{ duration: 0.5 }}
                />
                {/* Seed */}
                <ellipse cx="210" cy="195" rx="12" ry="8" fill="#d97706" />
                {/* Growing Stem */}
                <motion.line
                  x1="210"
                  y1="190"
                  x2="210"
                  animate={{ y2: 190 - 115 * growthRatio }}
                  transition={{ duration: 0.5 }}
                  stroke="#16a34a"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                {/* Leaves */}
                <motion.ellipse
                  cx="190"
                  rx="18"
                  ry="9"
                  fill="#22c55e"
                  animate={{
                    cy: 190 - 85 * growthRatio,
                    scale: growthRatio > 0.35 ? growthRatio : 0.01,
                    rotate: -22,
                  }}
                  transition={{ duration: 0.5 }}
                />
                <motion.ellipse
                  cx="230"
                  rx="18"
                  ry="9"
                  fill="#16a34a"
                  animate={{
                    cy: 190 - 98 * growthRatio,
                    scale: growthRatio > 0.5 ? growthRatio : 0.01,
                    rotate: 22,
                  }}
                  transition={{ duration: 0.5 }}
                />
                {/* Flower bud at high growth */}
                {growthRatio > 0.78 && (
                  <motion.circle
                    cx="210"
                    cy={190 - 118 * growthRatio}
                    r="11"
                    fill="#ec4899"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                  />
                )}
              </svg>
            </div>
            <div className="lg:col-span-5 space-y-4">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span className="flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5 text-sky-600" /> میزان آب‌دهی
                  </span>
                  <span className="tabular-nums">{seedWater}٪</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={seedWater}
                  onChange={(e) => setSeedWater(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span className="flex items-center gap-1">
                    <Sun className="w-3.5 h-3.5 text-amber-500" /> شدت نور خورشید
                  </span>
                  <span className="tabular-nums">{seedSun}٪</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={seedSun}
                  onChange={(e) => setSeedSun(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 leading-relaxed">
                <strong>مشاهده علمی:</strong> {stageText}
              </div>
            </div>
          </div>
        );
      }

      case 'water_cycle': {
        const evapSpeed = Math.max(0.8, 3.2 - waterTemp / 20);
        const raining = waterTemp >= 22;
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 bg-gradient-to-b from-sky-100 via-sky-50 to-blue-100 border border-slate-200 rounded-xl p-4">
              <svg viewBox="0 0 420 260" className="w-full h-60">
                <circle cx="62" cy="52" r={18 + waterTemp * 0.25} fill="#f59e0b" />
                {/* Cloud */}
                <motion.g
                  animate={{ x: [0, 14, 0] }}
                  transition={{ duration: 4, repeat: Infinity }}
                >
                  <ellipse cx="270" cy="60" rx="52" ry="22" fill={raining ? '#64748b' : '#ffffff'} />
                  <circle cx="245" cy="52" r="22" fill={raining ? '#64748b' : '#ffffff'} />
                  <circle cx="290" cy="52" r="24" fill={raining ? '#94a3b8' : '#ffffff'} />
                </motion.g>
                {/* Evaporation */}
                {waterTemp >= 15 && (
                  <motion.g
                    animate={{ y: [0, -55], opacity: [0.9, 0] }}
                    transition={{ duration: evapSpeed, repeat: Infinity }}
                  >
                    <path d="M 105 185 Q 112 165 105 145" stroke="#0284c7" strokeWidth="3" fill="none" />
                    <path d="M 140 185 Q 147 165 140 145" stroke="#0284c7" strokeWidth="3" fill="none" />
                    <path d="M 175 185 Q 182 165 175 145" stroke="#0284c7" strokeWidth="3" fill="none" />
                  </motion.g>
                )}
                {/* Rain */}
                {raining && (
                  <motion.g
                    animate={{ y: [0, 95], opacity: [0.95, 0.1] }}
                    transition={{ duration: 1.2, repeat: Infinity }}
                  >
                    <line x1="245" y1="88" x2="240" y2="104" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
                    <line x1="270" y1="92" x2="265" y2="108" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
                    <line x1="295" y1="86" x2="290" y2="102" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
                  </motion.g>
                )}
                {/* Mountain & Sea */}
                <polygon points="240,210 330,115 410,210" fill="#a8a29e" />
                <rect x="20" y="198" width="240" height="45" rx="8" fill="#0284c7" />
                <text x="115" y="225" fill="#ffffff" fontSize="13" fontWeight="bold">دریا و اقیانوس</text>
              </svg>
            </div>
            <div className="lg:col-span-5 space-y-4">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>دمای تابش خورشید</span>
                  <span className="tabular-nums">{waterTemp} درجه سانتی‌گراد</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={45}
                  value={waterTemp}
                  onChange={(e) => setWaterTemp(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </div>
              <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg text-xs text-sky-900 leading-relaxed">
                <strong>وضعیت چرخه:</strong>{' '}
                {waterTemp < 15
                  ? 'در دمای پایین سرعت تبخیر بسیار آهسته است.'
                  : waterTemp < 22
                    ? 'بخار آب به آرامی به آسمان صعود می‌کند و ابر سفید می‌سازد.'
                    : 'تبخیر سریع، تراکم ابرها و بارش باران روی کوه و بازگشت آب به دریا فعال است!'}
              </div>
            </div>
          </div>
        );
      }

      case 'light_prism': {
        const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6'];
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 bg-slate-900 border border-slate-700 rounded-xl p-4">
              <svg viewBox="0 0 420 250" className="w-full h-56">
                {/* Flashlight */}
                <rect x="24" y="108" width="52" height="28" rx="6" fill="#475569" />
                <rect x="72" y="104" width="10" height="36" rx="2" fill="#cbd5e1" />
                {/* Glass Prism */}
                <polygon
                  points="210,55 155,185 265,185"
                  fill="rgba(186, 230, 253, 0.28)"
                  stroke="#7dd3fc"
                  strokeWidth="3"
                />
                {/* Incoming white light */}
                {prismLightOn && (
                  <motion.line
                    x1="82"
                    y1="122"
                    x2="182"
                    y2="122"
                    stroke="#ffffff"
                    strokeWidth="6"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.4 }}
                  />
                )}
                {/* Dispersed rainbow */}
                {prismLightOn &&
                  colors.map((c, idx) => (
                    <motion.line
                      key={c}
                      x1="236"
                      y1={115 + idx * 3}
                      x2="395"
                      y2={70 + idx * 18 + (prismAngle - 35) * 0.7}
                      stroke={c}
                      strokeWidth="4.5"
                      initial={{ opacity: 0, x2: 245 }}
                      animate={{ opacity: 0.95, x2: 395 }}
                      transition={{ duration: 0.45, delay: idx * 0.04 }}
                    />
                  ))}
              </svg>
            </div>
            <div className="lg:col-span-5 space-y-4">
              <button
                type="button"
                onClick={() => setPrismLightOn((v) => !v)}
                className={`w-full py-2.5 px-4 rounded-lg text-sm font-medium border ${
                  prismLightOn
                    ? 'bg-amber-500 text-white border-amber-600'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {prismLightOn ? 'خاموش کردن چراغ قوه' : 'روشن کردن چراغ قوه'}
              </button>
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>زاویه تابش به منشور</span>
                  <span className="tabular-nums">{prismAngle} درجه</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={60}
                  value={prismAngle}
                  onChange={(e) => setPrismAngle(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-xs text-indigo-900 leading-relaxed">
                <strong>نتیجه آزمایش:</strong> نور سفید ترکیبی از ۷ رنگ رنگین‌کمان است. هنگام عبور از منشور شیشه‌ای، هر رنگ با زاویه متفاوتی می‌شکند و از هم جدا می‌شوند.
              </div>
            </div>
          </div>
        );
      }

      case 'simple_circuit': {
        const isConductor = circuitMaterial === 'copper' || circuitMaterial === 'iron';
        const bulbLit = circuitClosed && isConductor;
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <svg viewBox="0 0 420 250" className="w-full h-56">
                {/* Circuit Loop */}
                <rect
                  x="70"
                  y="60"
                  width="280"
                  height="135"
                  rx="14"
                  fill="none"
                  stroke={bulbLit ? '#0d9488' : '#94a3b8'}
                  strokeWidth="5"
                />
                {/* Battery */}
                <rect x="50" y="102" width="40" height="52" rx="6" fill="#0f172a" />
                <text x="59" y="132" fill="#facc15" fontSize="12" fontWeight="bold">+ 1.5V</text>
                {/* Test Material Bridge on top */}
                <rect
                  x="170"
                  y="49"
                  width="80"
                  height="22"
                  rx="4"
                  fill={
                    circuitMaterial === 'copper'
                      ? '#d97706'
                      : circuitMaterial === 'iron'
                        ? '#64748b'
                        : circuitMaterial === 'wood'
                          ? '#92400e'
                          : '#38bdf8'
                  }
                />
                {/* Switch on bottom */}
                <rect x="165" y="182" width="90" height="24" fill="#f8fafc" />
                <line
                  x1="175"
                  y1="195"
                  x2="242"
                  y2={circuitClosed ? 195 : 168}
                  stroke="#334155"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                {/* Light Bulb */}
                {bulbLit && (
                  <motion.circle
                    cx="350"
                    cy="125"
                    r="34"
                    fill="#fef08a"
                    animate={{ opacity: [0.5, 0.9, 0.5] }}
                    transition={{ duration: 1.5, repeat: Infinity }}
                  />
                )}
                <circle
                  cx="350"
                  cy="125"
                  r="20"
                  fill={bulbLit ? '#facc15' : '#e2e8f0'}
                  stroke="#475569"
                  strokeWidth="3"
                />
                {/* Moving electrons when lit */}
                {bulbLit && (
                  <motion.circle
                    r="5"
                    fill="#0f766e"
                    animate={{
                      cx: [70, 350, 350, 70, 70],
                      cy: [60, 60, 195, 195, 60],
                    }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: 'linear' }}
                  />
                )}
              </svg>
            </div>
            <div className="lg:col-span-5 space-y-3">
              <button
                type="button"
                onClick={() => setCircuitClosed((v) => !v)}
                className={`w-full py-2.5 px-4 rounded-lg text-sm font-medium border ${
                  circuitClosed
                    ? 'bg-teal-600 text-white border-teal-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {circuitClosed ? 'کلید مدار: بسته (متصل)' : 'کلید مدار: باز (قطع)'}
              </button>
              <div>
                <p className="text-xs font-medium text-slate-700 mb-1.5">انتخاب جنس قطعه آزمون در مدار:</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: 'copper', label: 'سیم مسی (رسانا)' },
                    { key: 'iron', label: 'میخ آهنی (رسانا)' },
                    { key: 'wood', label: 'چوب خشک (نارسانا)' },
                    { key: 'plastic', label: 'نی پلاستیکی (نارسانا)' },
                  ].map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setCircuitMaterial(m.key as typeof circuitMaterial)}
                      className={`py-2 px-2.5 rounded-lg text-xs border ${
                        circuitMaterial === m.key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
                {bulbLit
                  ? 'لامپ روشن شد! مدار بسته است و جنس انتخابی رسانای جریان برق است.'
                  : !circuitClosed
                    ? 'مدار باز است؛ برای عبور جریان برق باید کلید را ببندید.'
                    : 'جنس انتخابی نارسانا (عایق) است و جریان برق از آن عبور نمی‌کند.'}
              </div>
            </div>
          </div>
        );
      }

      case 'magnet_forces': {
        const shift = magnetOpposite ? Math.max(0, 50 - magnetDistance) * 0.45 : -Math.max(0, 50 - magnetDistance) * 0.45;
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <svg viewBox="0 0 420 220" className="w-full h-52">
                {/* Left Magnet */}
                <motion.g animate={{ x: shift }}>
                  <rect x="65" y="88" width="55" height="44" fill="#2563eb" rx="4" />
                  <rect x="120" y="88" width="55" height="44" fill="#dc2626" rx="4" />
                  <text x="86" y="115" fill="#fff" fontWeight="bold" fontSize="14">S</text>
                  <text x="142" y="115" fill="#fff" fontWeight="bold" fontSize="14">N</text>
                </motion.g>
                {/* Right Magnet */}
                <motion.g animate={{ x: -shift }}>
                  <rect
                    x="245"
                    y="88"
                    width="55"
                    height="44"
                    fill={magnetOpposite ? '#2563eb' : '#dc2626'}
                    rx="4"
                  />
                  <rect
                    x="300"
                    y="88"
                    width="55"
                    height="44"
                    fill={magnetOpposite ? '#dc2626' : '#2563eb'}
                    rx="4"
                  />
                  <text x="266" y="115" fill="#fff" fontWeight="bold" fontSize="14">
                    {magnetOpposite ? 'S' : 'N'}
                  </text>
                  <text x="322" y="115" fill="#fff" fontWeight="bold" fontSize="14">
                    {magnetOpposite ? 'N' : 'S'}
                  </text>
                </motion.g>
                <text x="150" y="45" fill="#334155" fontSize="14" fontWeight="bold">
                  {magnetOpposite ? 'نیروی ربایش (جذب قطب‌های ناهم‌نام)' : 'نیروی رانش (دفع قطب‌های هم‌نام)'}
                </text>
              </svg>
            </div>
            <div className="lg:col-span-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMagnetOpposite(true)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border ${
                    magnetOpposite
                      ? 'bg-teal-600 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  قطب ناهم‌نام (N و S)
                </button>
                <button
                  type="button"
                  onClick={() => setMagnetOpposite(false)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border ${
                    !magnetOpposite
                      ? 'bg-rose-600 text-white border-rose-700'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  قطب هم‌نام (N و N)
                </button>
              </div>
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>فاصله نزدیک‌کردن آهنرباها</span>
                  <span className="tabular-nums">{magnetDistance} میلی‌متر</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={80}
                  value={magnetDistance}
                  onChange={(e) => setMagnetDistance(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </div>
              <div className="p-3 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed">
                هرچه فاصله دو آهنربا کمتر شود، شدت نیروی مغناطیسی بیشتر می‌شود؛ قطب‌های هم‌نام یکدیگر را دفع و ناهم‌نام یکدیگر را جذب می‌کنند.
              </div>
            </div>
          </div>
        );
      }

      case 'solar_system': {
        const planets = [
          { name: 'عطارد', r: 44, size: 5, color: '#a8a29e', dur: 4 },
          { name: 'زهره', r: 66, size: 7, color: '#fbbf24', dur: 6.5 },
          { name: 'زمین', r: 90, size: 8, color: '#3b82f6', dur: 9 },
          { name: 'مریخ', r: 114, size: 6.5, color: '#ef4444', dur: 12 },
        ];
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-xl p-4">
              <svg viewBox="0 0 360 260" className="w-full h-60">
                <circle cx="180" cy="130" r="22" fill="#f59e0b" />
                <circle cx="180" cy="130" r="30" fill="#fbbf24" opacity="0.22" />
                {planets.map((p) => (
                  <g key={p.name}>
                    <circle
                      cx="180"
                      cy="130"
                      r={p.r}
                      fill="none"
                      stroke="#334155"
                      strokeDasharray="3 3"
                    />
                    <motion.g
                      animate={solarRunning ? { rotate: 360 } : undefined}
                      transition={{
                        duration: p.dur / Math.max(0.4, solarSpeed),
                        repeat: Infinity,
                        ease: 'linear',
                      }}
                      style={{ originX: '180px', originY: '130px' }}
                    >
                      <circle cx={180 + p.r} cy="130" r={p.size} fill={p.color} />
                    </motion.g>
                  </g>
                ))}
              </svg>
            </div>
            <div className="lg:col-span-5 space-y-4">
              <button
                type="button"
                onClick={() => setSolarRunning((r) => !r)}
                className="w-full py-2.5 px-4 rounded-lg text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700"
              >
                {solarRunning ? 'توقف موقت حرکت مداری' : 'ادامه چرخش سیارات'}
              </button>
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <span>سرعت شبیه‌سازی زمان</span>
                  <span className="tabular-nums">{solarSpeed}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3}
                  step={0.5}
                  value={solarSpeed}
                  onChange={(e) => setSolarSpeed(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-xs text-indigo-900 leading-relaxed">
                سیاره‌های نزدیک‌تر به خورشید مانند عطارد مدار کوتاه‌تر و سرعت چرخش بیشتری دارند، در حالی که زمین و مریخ مسیر طولانی‌تری را طی می‌کنند.
              </div>
            </div>
          </div>
        );
      }

      default:
        return (
          <div className="p-6 text-center text-sm text-slate-500">
            شبیه‌سازی انیمیشنی برای این آزمایش فعال است.
          </div>
        );
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Beaker className="w-5 h-5 text-teal-600" />
            آزمایشگاه‌های انیمیشنی علوم تجربی (پایه‌های اول تا ششم)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            شبیه‌سازی تعاملی مفاهیم کتاب درسی علوم برای یادگیری عمیق و پژوهش دانش‌آموزی
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedGrade('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              selectedGrade === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            همه پایه‌ها
          </button>
          {[1, 2, 3, 4, 5, 6].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGrade(g)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                selectedGrade === g
                  ? 'bg-teal-600 text-white border-teal-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              پایه {g}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          در حال آماده‌سازی آزمایشگاه علوم...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Lab List */}
          <div className="lg:col-span-4 space-y-2.5">
            {filteredLabs.map((lab) => {
              const isSelected = activeLab?.id === lab.id;
              return (
                <button
                  key={lab.id}
                  type="button"
                  onClick={() => setActiveLabId(lab.id)}
                  className={`w-full text-right p-4 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-teal-50/70 border-teal-500'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-teal-700">
                      علوم پایه {lab.gradeNumber}
                    </span>
                    <span className="text-[11px] text-slate-500">{lab.chapterTitle}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{lab.title}</p>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{lab.summary}</p>
                </button>
              );
            })}
          </div>

          {/* Active Simulation Stage */}
          <div className="lg:col-span-8">
            {activeLab ? (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-teal-700 font-semibold">
                      <Sparkles className="w-4 h-4" />
                      پایه {activeLab.gradeNumber} — {activeLab.chapterTitle}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{activeLab.title}</h3>
                    <p className="text-xs text-slate-600 mt-1">{activeLab.summary}</p>
                  </div>
                </div>

                {renderSimulation(activeLab.experimentType)}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <h4 className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                      <Play className="w-3.5 h-3.5 text-teal-600" />
                      اهداف یادگیری این آزمایش
                    </h4>
                    <ul className="space-y-1 text-xs text-slate-600 list-disc list-inside">
                      {parsedObjectives.map((obj, idx) => (
                        <li key={idx}>{obj}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-lg">
                    <h4 className="text-xs font-bold text-emerald-900 mb-2 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      نکته ایمنی و مشاهده عملی
                    </h4>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      {activeLab.safetyTip || 'در اجرای آزمایش عملی همراه با آموزگار یا والدین خود نکات ایمنی را رعایت کنید.'}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
