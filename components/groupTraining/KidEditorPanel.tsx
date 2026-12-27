import React, { useMemo, useState } from 'react';
import { Upload, RefreshCw } from 'lucide-react';
import { GroupKid, ManualZone } from '../../types/groupTraining';
import { GroupKidInput } from '../../services/groupTrainingService';
import { buildZonesForKid, zonesToManual } from '../../utils/groupZones';
import { extractGroupTestMetricsFromFit } from '../../utils/parsers/groupTestFitParser';
import { athleteLoginFromName } from '../../utils/athleteLogin';

interface KidEditorPanelProps {
  initial?: Partial<GroupKid>;
  onSave: (input: GroupKidInput) => Promise<void>;
  onCancelEdit?: () => void;
}

export const KidEditorPanel: React.FC<KidEditorPanelProps> = ({ initial, onSave, onCancelEdit }) => {
  const [form, setForm] = useState<GroupKidInput>({
    id: initial?.id,
    name: initial?.name || '',
    weightKg: initial?.weightKg ?? null,
    heightCm: initial?.heightCm ?? null,
    test10minWatt: initial?.test10minWatt ?? null,
    test1minWatt: initial?.test1minWatt ?? null,
    thresholdHr: initial?.thresholdHr ?? null,
    maxHr: initial?.maxHr ?? null,
    ftp: initial?.ftp ?? null,
    powerZones: initial?.powerZones ?? null,
    hrZones: initial?.hrZones ?? null,
    lastTestFileName: initial?.lastTestFileName ?? null,
    lastTestAt: initial?.lastTestAt ?? null,
    email: initial?.userId ? '' : athleteLoginFromName(initial?.name || '').email,
    password: initial?.userId ? '' : athleteLoginFromName(initial?.name || '').password,
  });
  const [loginTouched, setLoginTouched] = useState(false);
  const needsLogin = !initial?.userId;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [showZones, setShowZones] = useState(false);

  const previewKid = useMemo(() => ({
    id: form.id || 'preview',
    name: form.name || 'Preview',
    weightKg: form.weightKg,
    heightCm: form.heightCm,
    test10minWatt: form.test10minWatt,
    test1minWatt: form.test1minWatt,
    thresholdHr: form.thresholdHr,
    maxHr: form.maxHr,
    ftp: form.ftp,
    powerZones: form.powerZones,
    hrZones: form.hrZones,
    createdAt: '',
    updatedAt: '',
  }) as GroupKid, [form]);

  const zones = useMemo(() => buildZonesForKid(previewKid), [previewKid]);

  const setNum = (key: keyof GroupKidInput, value: string) => {
    const n = value === '' ? null : Number(value);
    setForm((f) => ({ ...f, [key]: Number.isFinite(n as number) ? n : null }));
  };

  const handleFitUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setBusy(true);
      setMsg(null);
      const buffer = await file.arrayBuffer();
      const metrics = await extractGroupTestMetricsFromFit(buffer, file.name);
      setForm((f) => ({
        ...f,
        test10minWatt: metrics.test10minWatt ?? f.test10minWatt,
        test1minWatt: metrics.test1minWatt ?? f.test1minWatt,
        thresholdHr: metrics.thresholdHr ?? f.thresholdHr,
        maxHr: metrics.maxHr ?? f.maxHr,
        ftp: metrics.ftp ?? f.ftp,
        weightKg: metrics.weightKg ?? f.weightKg,
        heightCm: metrics.heightCm ?? f.heightCm,
        lastTestFileName: file.name,
        lastTestAt: new Date().toISOString(),
        // új teszteredménynél töröljük a kézi zóna-felülírást → újraszámolás
        powerZones: null,
        hrZones: null,
      }));
      setMsg(`Beolvasva: 10p ${metrics.test10minWatt ?? '—'} W · 1p ${metrics.test1minWatt ?? '—'} W · küszöb HR ${metrics.thresholdHr ?? '—'} · max HR ${metrics.maxHr ?? '—'}`);
    } catch (err: any) {
      setMsg(err?.message || 'FIT beolvasási hiba');
    } finally {
      setBusy(false);
    }
  };

  const recalculateZones = () => {
    const auto = buildZonesForKid({ ...previewKid, powerZones: null, hrZones: null });
    const manual = zonesToManual(auto);
    setForm((f) => ({ ...f, powerZones: manual.power, hrZones: manual.hr }));
    setShowZones(true);
    setMsg('Zónák újraszámolva – most kézzel is módosíthatod.');
  };

  const updateZone = (kind: 'power' | 'hr', index: number, field: 'min' | 'max', value: string) => {
    const listKey = kind === 'power' ? 'powerZones' : 'hrZones';
    const base = (form[listKey] as ManualZone[] | null) || zonesToManual(zones)[kind];
    const next = base.map((z, i) => (i === index ? { ...z, [field]: Number(value) || 0 } : z));
    setForm((f) => ({ ...f, [listKey]: next }));
  };

  const save = async () => {
    if (!form.name.trim()) return;
    setBusy(true);
    try {
      await onSave(form);
      setMsg('Mentve.');
    } finally {
      setBusy(false);
    }
  };

  const powerZones = form.powerZones || zonesToManual(zones).power;
  const hrZones = form.hrZones || zonesToManual(zones).hr;

  return (
    <div className="nb-card space-y-4 p-4 sm:p-5">
      <h3 className="nb-title text-2xl">
        Bringás {form.id ? 'szerkesztése' : 'hozzáadása'}
      </h3>

      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-xs text-slate-400 sm:col-span-2">
          Név
          <input className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
            value={form.name} onChange={(e) => {
              const name = e.target.value;
              const login = athleteLoginFromName(name);
              setForm((f) => ({
                ...f,
                name,
                email: !initial?.userId && !loginTouched ? login.email : f.email,
                password: !initial?.userId && !loginTouched ? login.password : f.password,
              }));
            }} />
        </label>
        {needsLogin && (
          <>
            <label className="text-xs text-slate-400">
              E-mail
              <input className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
                value={form.email || ''} onChange={(e) => {
                  setLoginTouched(true);
                  setForm((f) => ({ ...f, email: e.target.value }));
                }} />
            </label>
            <label className="text-xs text-slate-400">
              Jelszó
              <input className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
                value={form.password || ''} onChange={(e) => {
                  setLoginTouched(true);
                  setForm((f) => ({ ...f, password: e.target.value }));
                }} />
            </label>
          </>
        )}
        <label className="text-xs text-slate-400">
          Súly (kg)
          <input type="number" className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
            value={form.weightKg ?? ''} onChange={(e) => setNum('weightKg', e.target.value)} />
        </label>
        <label className="text-xs text-slate-400">
          Magasság (cm)
          <input type="number" className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
            value={form.heightCm ?? ''} onChange={(e) => setNum('heightCm', e.target.value)} />
        </label>
        <label className="text-xs text-slate-400">
          10 perces teszt (W)
          <input type="number" className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
            value={form.test10minWatt ?? ''} onChange={(e) => setNum('test10minWatt', e.target.value)} />
        </label>
        <label className="text-xs text-slate-400">
          1 perces teszt (W)
          <input type="number" className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
            value={form.test1minWatt ?? ''} onChange={(e) => setNum('test1minWatt', e.target.value)} />
        </label>
        <label className="text-xs text-slate-400">
          Küszöb pulzus
          <input type="number" className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
            value={form.thresholdHr ?? ''} onChange={(e) => setNum('thresholdHr', e.target.value)} />
        </label>
        <label className="text-xs text-slate-400">
          Max pulzus
          <input type="number" className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
            value={form.maxHr ?? ''} onChange={(e) => setNum('maxHr', e.target.value)} />
        </label>
        <label className="text-xs text-slate-400">
          FTP (W)
          <input type="number" className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100"
            value={form.ftp ?? ''} onChange={(e) => setNum('ftp', e.target.value)} />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <label className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm cursor-pointer flex items-center gap-2">
          <Upload className="w-4 h-4" />
          Teszt FIT feltöltés
          <input type="file" accept=".fit" className="hidden" onChange={handleFitUpload} disabled={busy} />
        </label>
        <button type="button" onClick={recalculateZones}
          className="px-3 py-2 rounded-lg bg-slate-800 text-slate-200 text-sm flex items-center gap-2">
          <RefreshCw className="w-4 h-4" /> Zónák számolása
        </button>
        <button type="button" onClick={() => setShowZones((v) => !v)}
          className="px-3 py-2 rounded-lg bg-slate-800 text-slate-200 text-sm">
          {showZones ? 'Zónák elrejtése' : 'Zónák kézi szerkesztése'}
        </button>
      </div>

      {form.lastTestFileName && (
        <p className="text-[11px] text-slate-500">Utolsó fájl: {form.lastTestFileName}</p>
      )}
      {msg && <p className="text-xs text-emerald-400">{msg}</p>}

      {showZones && (
        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div>
            <div className="font-medium text-slate-300 mb-2">Watt zónák</div>
            {powerZones.map((z, i) => (
              <div key={z.id} className="flex items-center gap-2 mb-1">
                <span className="w-10 text-slate-500">{z.id}</span>
                <input type="number" className="w-20 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100"
                  value={z.min} onChange={(e) => updateZone('power', i, 'min', e.target.value)} />
                <span className="text-slate-600">–</span>
                <input type="number" className="w-20 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100"
                  value={z.max} onChange={(e) => updateZone('power', i, 'max', e.target.value)} />
              </div>
            ))}
          </div>
          <div>
            <div className="font-medium text-slate-300 mb-2">Pulzus zónák</div>
            {hrZones.map((z, i) => (
              <div key={z.id} className="flex items-center gap-2 mb-1">
                <span className="w-10 text-slate-500">{z.id}</span>
                <input type="number" className="w-20 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100"
                  value={z.min} onChange={(e) => updateZone('hr', i, 'min', e.target.value)} />
                <span className="text-slate-600">–</span>
                <input type="number" className="w-20 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100"
                  value={z.max} onChange={(e) => updateZone('hr', i, 'max', e.target.value)} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <button onClick={save} disabled={busy}
          className="nb-btn">
          Mentés
        </button>
        {onCancelEdit && (
          <button onClick={onCancelEdit} className="nb-btn nb-btn-ghost">
            Bezárás
          </button>
        )}
      </div>
    </div>
  );
};
