'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Images, Layers3, LoaderCircle, RotateCcw, Upload, X } from 'lucide-react';

import { LiveModelViewer } from '@/components/live-model-viewer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  buildHolderModel,
  depthForStickerCapacity,
  disposeHolderModel,
  DEFAULT_LID_TOLERANCE,
  hasFilledSvgShape,
  INSIDE_WIDTH,
  isComplexSvgForPrint,
  LID_PLUG_HEIGHT,
  MAX_LID_TOLERANCE,
  MIN_LID_TOLERANCE,
  makePrintableExportModel,
  makeLogoModifierExportModel,
  STICKER_CAPACITIES,
  stickerStackHeight,
  type HolderConfig,
  type HolderPart,
  type StickerCapacity,
} from '@/lib/holder-model';

type AppConfig = Omit<HolderConfig, 'depth'> & { stickerCapacity: StickerCapacity; assembled: boolean };
type HexStickerLogo = { name: string; url: string };
type GitHubDirectoryItem = { name: string; type: string; download_url: string | null };
type ModelContextDocument = Document & {
  modelContext?: {
    registerTool: (
      tool: {
        name: string;
        title: string;
        description: string;
        inputSchema: object;
        annotations: object;
        execute: (input: unknown) => unknown;
      },
      options: { signal: AbortSignal },
    ) => void | Promise<void>;
  };
};

function isStickerCapacity(value: unknown): value is StickerCapacity {
  return typeof value === 'number' && STICKER_CAPACITIES.includes(value as StickerCapacity);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export default function Home() {
  const [stickerCapacity, setStickerCapacity] = useState<StickerCapacity>(50);
  const [cellWidth, setCellWidth] = useState(3.9);
  const [embossed, setEmbossed] = useState(false);
  const [texture, setTexture] = useState(true);
  const [fingerNotch, setFingerNotch] = useState(true);
  const [lidTolerance, setLidTolerance] = useState(DEFAULT_LID_TOLERANCE);
  const [part, setPart] = useState<HolderPart>('both');
  const [logoSvg, setLogoSvg] = useState<string | null>(null);
  const [logoScale, setLogoScale] = useState(1);
  const [logoX, setLogoX] = useState(0);
  const [logoZ, setLogoZ] = useState(0);
  const [logoRotation, setLogoRotation] = useState(0);
  const [logoForegroundOnly, setLogoForegroundOnly] = useState(false);
  const [logoName, setLogoName] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogLogos, setCatalogLogos] = useState<HexStickerLogo[]>([]);
  const [catalogState, setCatalogState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [assembled, setAssembled] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [status, setStatus] = useState('');
  const configRef = useRef<AppConfig>({ stickerCapacity, cellWidth, embossed, texture, fingerNotch, lidTolerance, part, logoSvg, logoScale, logoX, logoZ, logoRotation, logoForegroundOnly, assembled });

  const depth = depthForStickerCapacity(stickerCapacity);
  const config: HolderConfig = { depth, cellWidth, embossed, texture, fingerNotch, lidTolerance, part, logoSvg, logoScale, logoX, logoZ, logoRotation, logoForegroundOnly };

  useEffect(() => {
    configRef.current = { stickerCapacity, cellWidth, embossed, texture, fingerNotch, lidTolerance, part, logoSvg, logoScale, logoX, logoZ, logoRotation, logoForegroundOnly, assembled };
  }, [stickerCapacity, cellWidth, embossed, texture, fingerNotch, lidTolerance, part, logoSvg, logoScale, logoX, logoZ, logoRotation, logoForegroundOnly, assembled]);

  async function loadCatalog(force = false) {
    if (!force && (catalogState === 'ready' || catalogState === 'loading')) return;
    setCatalogState('loading');
    try {
      const response = await fetch('https://api.github.com/repos/rstudio/hex-stickers/contents/SVG?ref=main', {
      headers: { Accept: 'application/vnd.github+json' },
      });
      if (!response.ok) throw new Error('The collection could not be loaded.');
      const items = await response.json() as unknown;
      if (!Array.isArray(items)) throw new Error('The collection response was not valid.');
      const logos = items
        .filter((item): item is GitHubDirectoryItem => Boolean(item) && typeof item === 'object'
          && typeof (item as GitHubDirectoryItem).name === 'string'
          && typeof (item as GitHubDirectoryItem).download_url === 'string'
          && (item as GitHubDirectoryItem).type === 'file'
          && (item as GitHubDirectoryItem).name.toLowerCase().endsWith('.svg'))
        .map((item) => ({ name: item.name, url: item.download_url! }))
        .sort((a, b) => a.name.localeCompare(b.name));
      setCatalogLogos(logos);
      setCatalogState('ready');
    } catch (error) {
      console.error(error);
      setCatalogState('error');
    }
  }

  function openCatalog() {
    setCatalogOpen(true);
    void loadCatalog();
  }

  useEffect(() => {
    const context = (document as ModelContextDocument).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
    const isPart = (value: unknown): value is HolderPart => value === 'body' || value === 'lid' || value === 'both';

    void Promise.resolve(context.registerTool({
      name: 'configure_sticker_holder',
      title: 'Configure hex sticker holder',
      description: 'Set the sticker capacity, honeycomb finish, lid fit adjustment, output parts, and visible arrangement. The inside width is fixed at 46 mm.',
      inputSchema: {
        type: 'object',
        properties: {
          stickerCapacity: { type: 'number', enum: [...STICKER_CAPACITIES], description: 'Number of stickers the holder should fit.' },
          cellWidth: { type: 'number', minimum: 1.8, maximum: 8, description: 'Honeycomb flat-to-flat width in millimetres.' },
          embossed: { type: 'boolean', description: 'Raise the honeycomb cells instead of engraving them.' },
          texture: { type: 'boolean', description: 'Show and export the honeycomb texture.' },
          fingerNotch: { type: 'boolean', description: 'Add a thumb-width recess under one lid edge.' },
          lidTolerance: { type: 'number', minimum: MIN_LID_TOLERANCE, maximum: MAX_LID_TOLERANCE, description: 'Lid fit adjustment in millimetres on each side of the plug. Negative values tighten the fit; positive values loosen it.' },
          part: { type: 'string', enum: ['body', 'lid', 'both'] },
          assembled: { type: 'boolean', description: 'Show the lid seated on the holder. This does not affect the print layout.' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      execute(input) {
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuration must be an object.');
        const next = { ...configRef.current, ...(input as Partial<AppConfig>) };
        next.lidTolerance ??= DEFAULT_LID_TOLERANCE;
        if (!isStickerCapacity(next.stickerCapacity)) throw new Error('stickerCapacity must be 25, 50, 75, or 100.');
        if (!isNumber(next.cellWidth) || next.cellWidth < 1.8 || next.cellWidth > 8) throw new Error('cellWidth must be between 1.8 and 8 mm.');
        if (!isNumber(next.lidTolerance) || next.lidTolerance < MIN_LID_TOLERANCE || next.lidTolerance > MAX_LID_TOLERANCE) throw new Error(`lidTolerance must be between ${MIN_LID_TOLERANCE} and ${MAX_LID_TOLERANCE} mm.`);
        if (typeof next.texture !== 'boolean' || typeof next.embossed !== 'boolean' || typeof next.fingerNotch !== 'boolean' || typeof next.assembled !== 'boolean' || !isPart(next.part)) {
          throw new Error('The supplied finish or output selection is invalid.');
        }
        if (!next.texture) next.embossed = false;
        if (next.part !== 'both') next.assembled = false;
        setStickerCapacity(next.stickerCapacity);
        setCellWidth(next.cellWidth);
        setLidTolerance(next.lidTolerance);
        setEmbossed(next.embossed);
        setTexture(next.texture);
        setFingerNotch(next.fingerNotch);
        setPart(next.part);
        setAssembled(next.assembled);
        setStatus('');
        const nextDepth = depthForStickerCapacity(next.stickerCapacity);
        return {
          ...next,
          stickerStackHeight: stickerStackHeight(next.stickerCapacity),
          lidIntrusion: LID_PLUG_HEIGHT,
          interiorDepth: nextDepth,
          insideWidth: INSIDE_WIDTH,
        };
      },
    }, { signal: lifecycle.signal })).catch(console.error);
    return () => lifecycle.abort();
  }, []);

  function choosePart(nextPart: HolderPart) {
    setPart(nextPart);
    if (nextPart !== 'both') setAssembled(false);
    setStatus('');
  }

  function toggleTexture(enabled: boolean) {
    setTexture(enabled);
    if (!enabled) setEmbossed(false);
    setStatus('');
  }

  function setLidArtwork(svg: string, name: string, foregroundOnly = false) {
    if (!/<svg[\s>]/i.test(svg)) {
      setStatus('That file is not a valid SVG.');
      return false;
    }
    const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml');
    if (parsed.querySelector('parsererror')) {
      setStatus('That SVG could not be read.');
      return false;
    }
    if (!hasFilledSvgShape(svg)) {
      setStatus('Use an SVG with at least one filled shape.');
      return false;
    }
    setLogoSvg(svg);
    setLogoName(name);
    setLogoScale(1);
    setLogoX(0);
    setLogoZ(0);
    setLogoRotation(0);
    setLogoForegroundOnly(foregroundOnly);
    if (part === 'both') setAssembled(true);
    const detailNotice = foregroundOnly && isComplexSvgForPrint(svg)
      ? ' Its smallest details were simplified for a reliable 0.2 mm print modifier.'
      : '';
    setStatus(foregroundOnly
      ? `Catalog logo added with its badge background removed.${detailNotice} Use its frame in the assembled preview to position it.`
      : `Logo added.${detailNotice} Use its frame in the assembled preview to position it.`);
    return true;
  }

  function uploadLogo(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.svg') || file.size > 500_000) {
      setStatus('Choose an SVG logo smaller than 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const svg = typeof reader.result === 'string' ? reader.result : '';
      setLidArtwork(svg, file.name);
    };
    reader.readAsText(file);
  }

  async function chooseCatalogLogo(logo: HexStickerLogo) {
    setStatus(`Loading ${logo.name}…`);
    try {
      const response = await fetch(logo.url);
      if (!response.ok) throw new Error('The selected SVG could not be loaded.');
      const svg = await response.text();
      if (setLidArtwork(svg, logo.name, true)) setCatalogOpen(false);
    } catch (error) {
      console.error(error);
      setStatus('The selected SVG could not be loaded.');
    }
  }

  function removeLogo() {
    setLogoSvg(null);
    setLogoName(null);
    setLogoScale(1);
    setLogoX(0);
    setLogoZ(0);
    setLogoRotation(0);
    setLogoForegroundOnly(false);
    setStatus('');
  }

  async function downloadStl() {
    if (isExporting) return;
    setIsExporting(true);
    setStatus('Preparing your STL…');
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    let model: ReturnType<typeof buildHolderModel> | null = null;
    let printableModel: Awaited<ReturnType<typeof makePrintableExportModel>> | null = null;
    let logoModel: ReturnType<typeof buildHolderModel> | null = null;
    try {
      // Keep the holder and lid as one mesh each. The color modifier remains
      // a separate, aligned file for slicers that support multi-color prints.
      model = buildHolderModel({ ...config, logoSvg: null }, { arrangement: 'print', preview: false });
      printableModel = await makePrintableExportModel(model);
      if (!printableModel.children.length) throw new Error('The printable model is empty.');
      // Three.js is Y-up; STL/slicer convention is Z-up.
      printableModel.rotation.x = Math.PI / 2;
      printableModel.updateMatrixWorld(true);
      const { STLExporter } = await import('three/examples/jsm/exporters/STLExporter.js');
      const exporter = new STLExporter();
      const data = exporter.parse(printableModel, { binary: true });
      const triangleCount = data.getUint32(80, true);
      if (triangleCount === 0 || data.byteLength !== 84 + triangleCount * 50) throw new Error('The exported STL is incomplete.');

      const blob = new Blob([data.buffer], { type: 'model/stl' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `hex-sticker-holder-${part}-${stickerCapacity}-stickers.stl`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      let modifierTriangleCount = 0;
      if (config.logoSvg && part !== 'body') {
        // Match the selected print layout. In a body + lid export the lid is
        // deliberately offset from the body, so the modifier must keep that
        // same world transform for slicers to import it in the right place.
        logoModel = buildHolderModel({ ...config, part }, { arrangement: 'print', preview: false });
        const modifierModel = makeLogoModifierExportModel(logoModel);
        if (!modifierModel) throw new Error('The SVG does not contain a filled shape that can be exported.');
        modifierModel.rotation.x = Math.PI / 2;
        modifierModel.updateMatrixWorld(true);

        const modifierData = exporter.parse(modifierModel, { binary: true });
        modifierTriangleCount = modifierData.getUint32(80, true);
        if (modifierTriangleCount === 0 || modifierData.byteLength !== 84 + modifierTriangleCount * 50) {
          throw new Error('The logo modifier STL is incomplete.');
        }
        const modifierBlob = new Blob([modifierData.buffer], { type: 'model/stl' });
        const modifierUrl = URL.createObjectURL(modifierBlob);
        const modifierLink = document.createElement('a');
        modifierLink.href = modifierUrl;
        modifierLink.download = 'hex-sticker-holder-lid-logo-modifier.stl';
        document.body.appendChild(modifierLink);
        modifierLink.click();
        modifierLink.remove();
        window.setTimeout(() => URL.revokeObjectURL(modifierUrl), 1000);
      }

      const modifierSummary = modifierTriangleCount ? ` + ${modifierTriangleCount.toLocaleString()} logo modifier triangles` : '';
      setStatus(`Downloaded ${triangleCount.toLocaleString()} holder triangles${modifierSummary}`);
    } catch (error) {
      console.error(error);
      setStatus(error instanceof Error ? error.message : 'The STL could not be created.');
    } finally {
      if (printableModel) disposeHolderModel(printableModel);
      if (model) disposeHolderModel(model);
      if (logoModel) disposeHolderModel(logoModel);
      setIsExporting(false);
    }
  }

  const visibleCatalogLogos = catalogLogos.filter((logo) => logo.name.toLowerCase().includes(catalogQuery.trim().toLowerCase()));

  return (
    <main className="min-h-screen bg-jb-paper text-jb-ink">
      <header className="mx-auto flex w-[min(1280px,90%)] items-center justify-between gap-6 py-6">
        <a href="https://jamesblair.me/" className="text-[28px] leading-tight font-bold tracking-[-0.035em] whitespace-nowrap hover:no-underline">James Blair.</a>
        <nav aria-label="Main navigation" className="flex items-center gap-6 text-[13px] font-medium">
          <a href="https://jamesblair.me/projects/" className="inline-flex min-h-11 items-center underline decoration-2 underline-offset-[0.25em]">Projects</a>
          <a href="https://jamesblair.me/talks/" className="hidden min-h-11 items-center hover:underline sm:inline-flex">Talks</a>
          <a href="https://jamesblair.me/stat-121/" className="hidden min-h-11 items-center hover:underline sm:inline-flex">Teaching</a>
        </nav>
      </header>

      <div className="mx-auto w-[min(1280px,90%)]">
        <section className="-mx-[1.5%] mt-2 mb-9 bg-jb-citron px-[5%] pt-9 pb-8 text-[#24251f]">
          <p className="mb-[18px] text-xs font-medium"><a href="https://jamesblair.me/projects/" className="underline underline-offset-[0.25em]">Projects</a> / Tool</p>
          <h1 className="text-[clamp(40px,5.2vw,72px)] leading-[1.02] font-semibold tracking-[-0.04em]">
            Hex Sticker Holder.<br /><span className="text-jb-citron-ink">Print your stack.</span>
          </h1>
          <p className="mt-[22px] max-w-[560px] text-[15px] leading-[1.7]">Pick how many stickers you want to keep, choose a finish, add artwork to the lid if you like, and download an STL that’s ready for your slicer.</p>
        </section>

        <div className="grid items-start gap-7 md:grid-cols-[minmax(290px,340px)_minmax(0,1fr)]">
          <section className="border-t-2 border-jb-ink pt-[18px]" aria-labelledby="customize-title">
            <h2 id="customize-title" className="mb-1.5 text-[30px] leading-tight font-medium tracking-[-0.035em]">Customize</h2>

            <Group legend="Capacity">
              <ChoiceGroup
                label="Capacity"
                hideLabel
                columns={4}
                value={String(stickerCapacity)}
                options={STICKER_CAPACITIES.map((capacity) => [String(capacity), String(capacity)])}
                onChange={(value) => { setStickerCapacity(Number(value) as StickerCapacity); setStatus(''); }}
              />
              <p className="text-xs leading-[1.55] text-jb-muted">Number of stickers. The inside is 46 mm across.</p>
            </Group>

            <Group legend="Surface">
              <ToggleRow id="honeycomb-texture" label="Honeycomb pattern" checked={texture} onCheckedChange={toggleTexture} />
              {texture && (
                <>
                  <DimensionControl
                    label="Honeycomb size"
                    value={cellWidth}
                    min={1.8}
                    max={8}
                    step={0.1}
                    displayPrecision={1}
                    onChange={(value) => { setCellWidth(value); setStatus(''); }}
                  />
                  <ChoiceGroup
                    label="Style"
                    value={embossed ? 'raised' : 'engraved'}
                    options={[['engraved', 'Engraved'], ['raised', 'Raised']]}
                    onChange={(value) => { setEmbossed(value === 'raised'); setStatus(''); }}
                  />
                </>
              )}
            </Group>

            <Group legend="Lid fit">
              <DimensionControl
                label="Fit tolerance"
                value={lidTolerance}
                min={MIN_LID_TOLERANCE}
                max={MAX_LID_TOLERANCE}
                step={0.1}
                displayPrecision={1}
                rangeLabels={['Tight', 'Loose']}
                onChange={(value) => { setLidTolerance(value); setStatus(''); }}
              />
              <ToggleRow
                id="finger-notch"
                label="Lid notch"
                description="Half-hex openings on opposite walls expose the lid edge so it’s easy to lift."
                checked={fingerNotch}
                onCheckedChange={(enabled) => { setFingerNotch(enabled); setStatus(''); }}
              />
            </Group>

            <Group legend="Lid artwork">
              <div className="grid grid-cols-2 gap-2">
                <label className={`${outlineButton} cursor-pointer focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-jb-focus`}>
                  <Upload className="size-4" /> {logoSvg ? 'Replace SVG' : 'Upload SVG'}
                  <input type="file" accept=".svg,image/svg+xml" className="sr-only" onChange={(event) => uploadLogo(event.currentTarget.files?.[0])} />
                </label>
                <button type="button" onClick={openCatalog} className={outlineButton}>
                  <Images className="size-4" /> Browse logos
                </button>
              </div>
              {logoSvg && (
                <>
                  <div className="flex items-center justify-between gap-2 bg-jb-surface py-1.5 pr-1.5 pl-3 text-sm font-medium">
                    <span className="truncate">{logoName ?? 'SVG logo'}</span>
                    <button type="button" onClick={removeLogo} className="grid size-10 shrink-0 place-items-center border border-transparent transition hover:border-jb-line hover:bg-jb-paper" aria-label="Remove SVG logo"><X className="size-5" strokeWidth={1.5} /></button>
                  </div>
                  <p className="text-xs leading-[1.55] text-jb-muted">Select the artwork in the assembled preview to show its frame. Drag inside to move it, use a corner to scale, the round handle to rotate, and Delete or Backspace to remove it.</p>
                </>
              )}
            </Group>

            <Group legend="Export">
              <ChoiceGroup
                label="STL contents"
                hideLabel
                firstFullWidth
                value={part}
                options={[['both', 'Body + lid'], ['body', 'Body only'], ['lid', 'Lid only']]}
                onChange={(value) => choosePart(value as HolderPart)}
              />
            </Group>

            <button
              type="button"
              disabled={isExporting}
              aria-busy={isExporting}
              onClick={() => void downloadStl()}
              className="mt-6 flex min-h-14 w-full items-center justify-between border border-[#8f953d] bg-jb-citron px-[18px] py-3.5 text-base font-semibold text-[#24251f] transition hover:bg-[#d5db50] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isExporting ? 'Preparing STL…' : 'Download STL'}
              {isExporting ? <LoaderCircle className="size-5 animate-spin" strokeWidth={1.5} /> : <Download className="size-5" strokeWidth={1.5} />}
            </button>
            <output aria-live="polite" className="mt-2.5 block min-h-[1.6em] text-[13px] leading-[1.55] text-jb-muted">{status}</output>
          </section>

          <section className="flex h-[460px] flex-col border-t-2 border-jb-ink bg-jb-stage text-[#f3f3e9] max-md:order-first md:sticky md:top-5 md:h-[min(78vh,760px)] md:min-h-[600px]" aria-labelledby="preview-title">
            <div className="flex items-center justify-between gap-3 border-b border-[#3c3e33] py-3 pr-3.5 pl-5">
              <h2 id="preview-title" className="text-lg font-semibold tracking-[-0.02em]">Preview</h2>
              <div className="flex items-center gap-2">
                {part === 'both' && (
                  <button type="button" aria-pressed={assembled} onClick={() => setAssembled((value) => !value)} className={`inline-flex min-h-10 items-center gap-2 border px-3.5 text-[13px] font-medium transition focus-visible:outline-[#e8ed62] ${assembled ? 'border-[#e8ed62] text-[#e8ed62]' : 'border-[#515446] hover:border-[#babbac]'}`}>
                    <Layers3 className="size-4" strokeWidth={1.5} /> {assembled ? 'Take apart' : 'Assemble'}
                  </button>
                )}
                <button type="button" onClick={() => setResetToken((value) => value + 1)} aria-label="Reset 3D view" className="grid size-10 place-items-center border border-[#515446] transition hover:border-[#babbac] focus-visible:outline-[#e8ed62]">
                  <RotateCcw className="size-[18px]" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1">
              <LiveModelViewer
                {...config}
                assembled={assembled}
                resetToken={resetToken}
                onLogoTransformChange={({ x, z, scale, rotation }) => {
                  setLogoX(x);
                  setLogoZ(z);
                  setLogoScale(scale);
                  setLogoRotation(rotation);
                  setStatus('');
                }}
                onLogoRemove={() => {
                  removeLogo();
                  setStatus('Logo removed.');
                }}
              />
            </div>
          </section>
        </div>

        <section className="my-20 border-t border-jb-line pt-[30px]">
          <h2 className="mb-[26px] text-[clamp(30px,3.2vw,42px)] leading-tight font-medium tracking-[-0.035em]">Printing notes.</h2>
          <div className="grid gap-[18px] text-sm leading-[1.65] md:grid-cols-3 md:gap-9">
            <p className="max-w-[46ch]">The download lays the body and lid out side by side, ready to print. The lid plug sits 4.4 mm into the body, and each capacity already leaves room for it.</p>
            <p className="max-w-[46ch]">If your printer runs tight or loose, nudge the fit tolerance a tenth of a millimetre at a time. Negative tightens the lid, positive loosens it.</p>
            <p className="max-w-[46ch]">With artwork on the lid, you get a second STL: a 0.2 mm modifier aligned to the lid. Import both together and assign the modifier a second filament.</p>
          </div>
          <p className="mt-[30px] text-xs text-jb-muted">Logos come from the <a href="https://github.com/rstudio/hex-stickers" className="underline underline-offset-[0.25em]">rstudio/hex-stickers</a> collection. The source for this tool is on <a href="https://github.com/blairj09/hex-holder" className="underline underline-offset-[0.25em]">GitHub</a>.</p>
        </section>
      </div>

      <footer className="mx-auto flex w-[min(1280px,90%)] flex-col items-start justify-between gap-3 border-t border-jb-line py-8 text-xs sm:flex-row sm:items-center">
        <p>James Blair © 2026 <span className="ml-3 text-jb-muted">Based in Utah. Curious everywhere.</span></p>
        <nav aria-label="Social links" className="flex gap-5"><a href="https://www.linkedin.com/in/blairjm" className="hover:underline">LinkedIn</a><a href="https://github.com/blairj09" className="hover:underline">GitHub</a><a href="https://www.strava.com/athletes/114569653" className="hover:underline">Strava</a><a href="mailto:james@jamesblair.me" className="hover:underline">Email</a></nav>
      </footer>

      <Dialog open={catalogOpen} onOpenChange={setCatalogOpen}>
        <DialogContent className="h-[min(720px,calc(100vh-2rem))] min-h-0 max-w-[calc(100%-2rem)] grid-rows-[auto_auto_minmax(0,1fr)] gap-3.5 overflow-hidden rounded-none border border-jb-ink bg-jb-paper p-[22px] ring-0 sm:max-w-[820px]" aria-describedby="hex-logo-catalog-description">
          <DialogHeader className="pr-10">
            <DialogTitle className="text-[28px] leading-tight font-medium tracking-[-0.035em]">Browse hex logos</DialogTitle>
            <DialogDescription id="hex-logo-catalog-description" className="text-[13px] text-jb-muted">Pick a logo from the rstudio/hex-stickers collection. Its badge background is removed for the lid.</DialogDescription>
          </DialogHeader>
          <Input value={catalogQuery} onChange={(event) => setCatalogQuery(event.currentTarget.value)} placeholder="Search logos" aria-label="Search hex logo collection" className="h-11 rounded-none border-jb-line bg-jb-card px-3 text-sm" />
          <div className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
            {catalogState === 'loading' || catalogState === 'idle' ? (
              <div className="grid min-h-48 place-items-center text-sm text-jb-muted"><LoaderCircle className="size-5 animate-spin" aria-label="Loading logos" /></div>
            ) : catalogState === 'error' ? (
              <div className="grid min-h-48 place-items-center gap-3 text-center text-sm text-jb-muted">
                <span>The collection could not be loaded.</span>
                <button type="button" onClick={() => void loadCatalog(true)} className={outlineButton}>Try again</button>
              </div>
            ) : visibleCatalogLogos.length ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2.5">
                {visibleCatalogLogos.map((logo) => (
                  <button key={logo.name} type="button" onClick={() => void chooseCatalogLogo(logo)} className="block overflow-hidden border border-jb-line bg-jb-card text-left transition hover:border-jb-ink">
                    <span className="grid aspect-square place-items-center bg-[#f3f3ec] p-2.5">{/* oxlint-disable-next-line next/no-img-element -- remote public SVG thumbnails must keep their original view boxes. */}<img src={logo.url} alt="" loading="lazy" decoding="async" className="size-full object-contain" /></span>
                    <span className="block truncate border-t border-jb-line px-2.5 py-[7px] text-xs font-medium">{logo.name.replace(/\.svg$/i, '')}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid min-h-48 place-items-center text-sm text-jb-muted">No matching logos.</div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}

const outlineButton = 'inline-flex min-h-11 items-center justify-center gap-2 border border-jb-ink bg-transparent px-3.5 py-2.5 text-sm font-medium transition hover:bg-jb-surface';

function Group({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid min-w-0 gap-3.5 border-b border-jb-line py-5">
      <legend className="float-left mb-3.5 w-full text-xs font-semibold tracking-[0.08em] text-jb-muted uppercase">{legend}</legend>
      <div className="clear-both grid gap-3.5">{children}</div>
    </fieldset>
  );
}

function DimensionControl({ label, detail, value, min, max, step, unit = 'mm', displayPrecision, rangeLabels, onChange, disabled = false }: { label: string; detail?: string; value: number; min: number; max: number; step: number; unit?: string; displayPrecision?: number; rangeLabels?: [string, string]; onChange: (value: number) => void; disabled?: boolean }) {
  const id = label.toLowerCase().replaceAll(' ', '-');

  return (
    <div className={disabled ? 'opacity-45' : ''}>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0"><Label htmlFor={id} className="text-sm font-semibold">{label}</Label>{detail && <p className="mt-0.5 text-xs text-jb-muted">{detail}</p>}</div>
        <div className="relative w-[104px] shrink-0">
          <Input id={id} type="number" inputMode="decimal" value={displayPrecision === undefined ? value : value.toFixed(displayPrecision)} min={min} max={max} step={step} disabled={disabled} onChange={(event) => { const next = event.currentTarget.valueAsNumber; if (Number.isFinite(next)) onChange(clamp(next, min, max)); }} onBlur={(event) => { event.currentTarget.value = displayPrecision === undefined ? String(value) : value.toFixed(displayPrecision); }} className="h-[38px] rounded-none border-jb-line bg-jb-card pr-[38px] text-right text-sm tabular-nums" />
          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-jb-muted">{unit}</span>
        </div>
      </div>
      <Slider value={[value]} min={min} max={max} step={step} disabled={disabled} onValueChange={(values) => { const next = typeof values === 'number' ? values : values[0]; if (Number.isFinite(next)) onChange(next); }} className="py-2" />
      {rangeLabels && <div className="mt-0.5 flex justify-between text-xs text-jb-muted"><span>{rangeLabels[0]}</span><span>{rangeLabels[1]}</span></div>}
    </div>
  );
}

function ToggleRow({ id, label, description, checked, onCheckedChange }: { id: string; label: string; description?: string; checked: boolean; onCheckedChange: (value: boolean) => void }) {
  return <div className="flex min-h-11 items-center justify-between gap-4"><div><Label htmlFor={id} className="cursor-pointer text-sm font-semibold">{label}</Label>{description && <p className="mt-0.5 text-xs leading-[1.55] text-jb-muted">{description}</p>}</div><Switch id={id} checked={checked} onCheckedChange={onCheckedChange} /></div>;
}

function ChoiceGroup({ label, hideLabel = false, detail, value, options, onChange, disabled = false, columns = 2, firstFullWidth = false }: { label: string; hideLabel?: boolean; detail?: string; value: string; options: Array<[string, string]>; onChange: (value: string) => void; disabled?: boolean; columns?: 2 | 4; firstFullWidth?: boolean }) {
  const name = label.toLowerCase().replaceAll(' ', '-');
  return (
    <div role="radiogroup" aria-label={label} className={disabled ? 'opacity-45' : ''}>
      {!hideLabel && <div className="mb-2"><p className="text-sm font-semibold">{label}</p>{detail && <p className="mt-0.5 text-xs text-jb-muted">{detail}</p>}</div>}
      <div className={`grid gap-2 ${columns === 4 ? 'grid-cols-4' : 'grid-cols-2'}`}>
        {options.map(([option, text], index) => (
          <label key={option} className={`relative ${firstFullWidth && index === 0 ? 'col-span-2' : ''}`}>
            <input type="radio" name={name} value={option} checked={value === option} disabled={disabled} onChange={() => onChange(option)} className="peer sr-only" />
            <span className={`flex min-h-11 cursor-pointer items-center justify-center border px-2.5 py-2 text-center text-sm transition peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-jb-focus peer-disabled:cursor-not-allowed ${value === option ? 'border-[#8f953d] bg-jb-citron font-semibold text-[#24251f]' : 'border-jb-line bg-jb-card font-medium hover:border-jb-ink'}`}>{text}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
