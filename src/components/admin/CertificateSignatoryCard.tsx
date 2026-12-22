'use client';

import { useRef, useState } from 'react';
import { useAuthedJson } from '@/hooks/use-loader';
import { FileText, Loader2, PenLine, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { authedFetch } from '@/lib/auth/authed-fetch';

type Source = 'admin' | 'environment' | 'default' | 'none';
interface SignatoryView {
  name: string;
  title: string;
  signature: string | null;
  sources: { name: Source; title: Source; signature: Source };
}

const SOURCE_LABEL: Record<Source, string> = {
  admin: 'set here',
  environment: 'from deploy settings',
  default: 'default',
  none: 'none',
};

const MAX_BYTES = 300 * 1024;

/** Who signs certificates: name, title and signature image, with a sample PDF to check the result. */
export function CertificateSignatoryCard() {
  const { data: loaded, reload: load } = useAuthedJson<SignatoryView>('/api/admin/certificates/signatory');
  const view = loaded ?? null;
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Each fresh load (first open, after a save) resets the fields to what is stored.
  const [shownView, setShownView] = useState<SignatoryView | undefined>(undefined);
  if (loaded !== shownView) {
    setShownView(loaded);
    if (loaded) {
      setName(loaded.name);
      setTitle(loaded.title);
    }
  }

  async function save(body: Record<string, unknown>, done: string) {
    setBusy(true);
    const res = await authedFetch('/api/admin/certificates/signatory', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (res.ok) {
      toast.success(done);
      load();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error ?? (res.status === 403 ? 'You need certificates manage permission' : 'Save failed'));
    }
  }

  // Admin API calls carry a bearer token, so the PDF is fetched and opened as a blob, not linked.
  async function preview() {
    const tab = window.open('', '_blank');
    const res = await authedFetch('/api/admin/certificates/signatory?preview=1');
    if (!res.ok) {
      tab?.close();
      return toast.error('Could not build the preview');
    }
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  function onFile(file: File | undefined) {
    if (!file) return;
    if (file.type !== 'image/png') return toast.error('Upload a PNG with a transparent background');
    if (file.size > MAX_BYTES) return toast.error('The signature image must be under 300 KB');
    const reader = new FileReader();
    reader.onload = () => save({ signature: reader.result }, 'Signature updated');
    reader.readAsDataURL(file);
  }

  if (!view) return null;
  const changed = name.trim() !== view.name || title.trim() !== view.title;

  return (
    <section className="mb-6 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <PenLine className="h-4 w-4 text-primary" /> Certificate signatory
        </p>
        <button
          type="button"
          onClick={preview}
          className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-primary hover:bg-primary/10"
        >
          <FileText className="h-3.5 w-3.5" /> Preview a sample certificate
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] items-start">
        <label className="text-xs text-muted-foreground space-y-1">
          <span>Name · {SOURCE_LABEL[view.sources.name]}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" />
        </label>
        <label className="text-xs text-muted-foreground space-y-1">
          <span>Title · {SOURCE_LABEL[view.sources.title]}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" />
        </label>
        <div className="text-xs text-muted-foreground space-y-1">
          <span>Signature · {SOURCE_LABEL[view.sources.signature]}</span>
          <div className="flex items-center gap-2">
            <div className="h-12 w-32 rounded-lg border border-dashed border-border bg-white flex items-center justify-center overflow-hidden">
              {view.signature ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={view.signature} alt="Current signature" className="max-h-11 max-w-30 object-contain" />
              ) : (
                <span className="text-[11px]">No signature</span>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/png" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
            >
              <Upload className="h-3 w-3" /> Replace
            </button>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || !changed || !name.trim() || !title.trim()}
          onClick={() => save({ name: name.trim(), title: title.trim() }, 'Signatory saved')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy && <Loader2 className="h-3 w-3 animate-spin" />} Save
        </button>
        {(view.sources.name === 'admin' || view.sources.title === 'admin' || view.sources.signature === 'admin') && (
          <button
            type="button"
            disabled={busy}
            onClick={() => save({ name: '', title: '', signature: null, hideSignature: false }, 'Back to the defaults')}
            className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
          >
            Reset to defaults
          </button>
        )}
        {view.signature ? (
          <button type="button" disabled={busy} onClick={() => save({ hideSignature: true }, 'Signature hidden')} className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50">
            Print without signature
          </button>
        ) : view.sources.signature === 'none' ? (
          <button type="button" disabled={busy} onClick={() => save({ hideSignature: false }, 'Signature shown')} className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50">
            Show signature
          </button>
        ) : null}
        <span className="text-[11px] text-muted-foreground">Applies to every certificate PDF from now on, including ones already issued when downloaded again.</span>
      </div>
    </section>
  );
}
