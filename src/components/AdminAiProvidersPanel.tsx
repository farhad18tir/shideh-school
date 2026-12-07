import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Cpu, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { QuestionBankModule } from './QuestionBankModule';

interface AiProviderItem {
  id: number;
  providerKey: string;
  displayName: string;
  tier: 'free' | 'paid';
  modelName: string;
  baseUrl: string;
  isActive: boolean;
  isDefault: boolean;
  notes: string;
  configured: boolean;
  envHint: string;
}

export const AdminAiProvidersPanel: React.FC = () => {
  const [providers, setProviders] = useState<AiProviderItem[]>([]);
  const [modelDrafts, setModelDrafts] = useState<Record<string, string>>({});
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadProviders = useCallback(async () => {
    try {
      setLoading(true);
      const list = await apiFetch<AiProviderItem[]>('/api/ai/providers');
      setProviders(list);
      const mDrafts: Record<string, string> = {};
      const uDrafts: Record<string, string> = {};
      for (const p of list) {
        mDrafts[p.providerKey] = p.modelName;
        uDrafts[p.providerKey] = p.baseUrl;
      }
      setModelDrafts(mDrafts);
      setUrlDrafts(uDrafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری سرویس‌های AI');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  const handleUpdateProvider = async (
    providerKey: string,
    payload: { isActive?: boolean; isDefault?: boolean; modelName?: string; baseUrl?: string }
  ) => {
    try {
      setError(null);
      setNotice(null);
      const updatedList = await apiFetch<AiProviderItem[]>(
        `/api/admin/ai-providers/${providerKey}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      setProviders(updatedList);
      setNotice('تنظیمات سرویس هوش مصنوعی بروزرسانی شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات API');
    }
  };

  const freeProviders = providers.filter((p) => p.tier === 'free');
  const paidProviders = providers.filter((p) => p.tier === 'paid');

  const renderProviderCard = (p: AiProviderItem) => (
    <div
      key={p.providerKey}
      className={`rounded-xl border p-4 space-y-3 bg-white ${
        p.isDefault ? 'border-teal-500' : 'border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-900">{p.displayName}</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">{p.notes}</p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <span className={p.configured ? 'text-emerald-700' : 'text-amber-700'}>
            {p.configured ? 'کلید سرور آماده' : `نیازمند ${p.envHint}`}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] text-slate-600 mb-1">نام مدل</label>
          <input
            type="text"
            dir="ltr"
            value={modelDrafts[p.providerKey] ?? p.modelName}
            onChange={(e) =>
              setModelDrafts((prev) => ({ ...prev, [p.providerKey]: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-left font-mono"
          />
        </div>
        {p.providerKey !== 'local_offline' && !p.providerKey.startsWith('gemini') && (
          <div>
            <label className="block text-[11px] text-slate-600 mb-1">آدرس درگاه HTTPS</label>
            <input
              type="text"
              dir="ltr"
              placeholder="https://..."
              value={urlDrafts[p.providerKey] ?? p.baseUrl}
              onChange={(e) =>
                setUrlDrafts((prev) => ({ ...prev, [p.providerKey]: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-left font-mono"
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
        <div className="flex items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={p.isActive}
              onChange={(e) => handleUpdateProvider(p.providerKey, { isActive: e.target.checked })}
              className="h-4 w-4 accent-teal-600"
            />
            <span>فعال</span>
          </label>
          {p.isDefault ? (
            <span className="inline-flex items-center gap-1 text-teal-700 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" /> پیش‌فرض سامانه
            </span>
          ) : (
            <button
              type="button"
              onClick={() => handleUpdateProvider(p.providerKey, { isDefault: true, isActive: true })}
              className="text-indigo-700 hover:underline cursor-pointer"
            >
              تنظیم به عنوان پیش‌فرض
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            handleUpdateProvider(p.providerKey, {
              modelName: modelDrafts[p.providerKey],
              baseUrl: urlDrafts[p.providerKey],
            })
          }
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
        >
          ذخیره تغییرات مدل
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-indigo-600" />
            مدیریت اتصال APIهای رایگان و پولی (طراحی سوال و ارزیابی عملکرد)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            انتخاب و پیکربندی موتورهای هوش مصنوعی رایگان و سازمانی؛ تمامی کلیدهای محرمانه با امنیت کامل در متغیرهای محیطی سرور (Secrets) نگهداری می‌شوند.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
          <ShieldCheck className="w-4 h-4" />
          کلیدهای API هرگز در مرورگر ذخیره یا نمایش داده نمی‌شوند
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-teal-200 bg-teal-50 text-xs text-teal-900">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="p-6 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">
          در حال بررسی وضعیت سرویس‌های AI...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-800">سرویس‌های رایگان و آفلاین (Free Tier)</h3>
            {freeProviders.map(renderProviderCard)}
          </div>
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-800">سرویس‌های حرفه‌ای و پولی (Paid Tier)</h3>
            {paidProviders.map(renderProviderCard)}
          </div>
        </div>
      )}

      <QuestionBankModule canDesign={true} />
    </div>
  );
};
