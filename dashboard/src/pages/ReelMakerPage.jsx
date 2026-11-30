import React, { useState, useEffect } from 'react';
import {
  Image as ImageIcon, Link2, Upload, Sparkles, Play, Download,
  X, GripVertical, Check, ArrowLeft, ArrowRight, Loader2, Film
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function ReelMakerPage() {
  const { authFetch, authToken, showToast, fetchVideos } = useApp();

  const [airbnbUrl, setAirbnbUrl] = useState('');
  const [scraping, setScraping] = useState(false);
  const [scrapedTitle, setScrapedTitle] = useState('');
  const [scrapedUrls, setScrapedUrls] = useState([]);
  const [selectedScraped, setSelectedScraped] = useState(new Set());

  // Reel items: { id, src (preview url), itemValue (muscache url or stored filename), label }
  const [reelItems, setReelItems] = useState([]);
  const [uploadingImgs, setUploadingImgs] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [dragIdx, setDragIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);

  const [title, setTitle] = useState('Property Reel');
  const [aspect, setAspect] = useState('9:16');
  const [fitMode, setFitMode] = useState('gimbal_pan');
  const [secPerPhoto, setSecPerPhoto] = useState(2.8);
  const [demoWatermark, setDemoWatermark] = useState(false);
  const [hookPacing, setHookPacing] = useState(false);
  const [introLocation, setIntroLocation] = useState('');
  const [introHeadline, setIntroHeadline] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [scrapedSpecs, setScrapedSpecs] = useState('');
  const [outroCta, setOutroCta] = useState('');
  const [musicTrack, setMusicTrack] = useState(null); // { path, name }
  const [uploadingMusic, setUploadingMusic] = useState(false);

  const [rendering, setRendering] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [taskId, setTaskId] = useState(null);
  const [taskState, setTaskState] = useState(null);
  const [finishedVideoId, setFinishedVideoId] = useState(null);

  useEffect(() => {
    if (!taskId || !rendering) return;
    const timer = setInterval(async () => {
      try {
        const res = await authFetch(`/api/produce/status/${taskId}`);
        if (!res.ok) return;
        const data = await res.json();
        setTaskState(data);
        if (data.status === 'completed') {
          setRendering(false);
          setFinishedVideoId(data.video_id);
          showToast('Photo video rendered!', 'success');
          fetchVideos?.();
        } else if (data.status === 'failed') {
          setRendering(false);
          showToast(`Render failed: ${data.error || 'Unknown error'}`, 'error');
        }
      } catch {
        // ignore transient poll error
      }
    }, 1200);
    return () => clearInterval(timer);
  }, [taskId, rendering, authFetch, showToast, fetchVideos]);

  const handleScrapeAirbnb = async (e) => {
    e?.preventDefault();
    if (!airbnbUrl.trim()) return;
    setScraping(true);
    try {
      const res = await authFetch('/api/reel/scrape-airbnb', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: airbnbUrl.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      setScrapedUrls(data.images || []);
      setScrapedTitle(data.title || 'Airbnb Listing');
      setScrapedSpecs(data.specs || '');
      if (data.title) setTitle(data.title);
      if (data.intro_location) setIntroLocation(data.intro_location);
      if (data.intro_headline) setIntroHeadline(data.intro_headline);
      if (Array.isArray(data.highlights)) setHighlightsText(data.highlights.join('\n'));
      if (data.outro_cta) setOutroCta(data.outro_cta);
      const initial = new Set((data.images || []).slice(0, 12));
      setSelectedScraped(initial);
      showToast(`Scraped ${data.images.length} photos + luxury property highlights!`, 'success');
    } catch (err) {
      showToast(`Scrape failed: ${err.message}`, 'error');
    } finally {
      setScraping(false);
    }
  };

  const toggleScrapedUrl = (u) => {
    setSelectedScraped((prev) => {
      const next = new Set(prev);
      if (next.has(u)) next.delete(u);
      else next.add(u);
      return next;
    });
  };

  const addSelectedToReel = () => {
    const picked = scrapedUrls.filter((u) => selectedScraped.has(u));
    if (!picked.length) return;
    setReelItems((prev) => {
      const existing = new Set(prev.map((x) => x.itemValue));
      const added = picked
        .filter((u) => !existing.has(u))
        .map((u, i) => ({
          id: `${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          src: u,
          itemValue: u,
          label: `Photo ${prev.length + i + 1}`
        }));
      return [...prev, ...added].slice(0, 30);
    });
    showToast(`Added ${picked.length} photo(s) to reel.`, 'success');
  };

  const handleUploadPhotos = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name || '')).slice(0, 30);
    if (!files.length) {
      if ((fileList || []).length) showToast('Only .jpg, .png, .webp photos supported.', 'error');
      return;
    }
    setUploadingImgs(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const res = await authFetch('/api/reel/upload-image', {
          method: 'POST',
          headers: { 'X-Filename': file.name },
          body: file
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
        uploaded.push({
          id: `${Date.now()}_${data.image_path}`,
          src: URL.createObjectURL(file),
          itemValue: data.image_path,
          label: data.filename
        });
      }
      setReelItems((prev) => [...prev, ...uploaded].slice(0, 30));
      showToast(`Uploaded ${uploaded.length} photo(s)!`, 'success');
    } catch (err) {
      showToast(`Upload error: ${err.message}`, 'error');
    } finally {
      setUploadingImgs(false);
    }
  };

  const reorderReel = (fromIdx, toIdx) => {
    setReelItems((prev) => {
      if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  };

  const handleUploadMusic = async (file) => {
    if (!file) return;
    setUploadingMusic(true);
    try {
      const res = await authFetch('/api/reel/upload-music', {
        method: 'POST',
        headers: { 'X-Filename': file.name },
        body: file
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      setMusicTrack({ path: data.music_path, name: data.filename });
      showToast(`Music loaded: ${data.filename}`, 'success');
    } catch (err) {
      showToast(`Music upload failed: ${err.message}`, 'error');
    } finally {
      setUploadingMusic(false);
    }
  };

  const handleRender = async () => {
    if (!reelItems.length) {
      showToast('Add at least 1 photo first.', 'error');
      return;
    }
    setRendering(true);
    setFinishedVideoId(null);
    setTaskState({ status: 'queued', progress: 5, log: ['Starting silent photo reel render...'] });
    try {
      const res = await authFetch('/api/reel/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          items: reelItems.map((x) => x.itemValue),
          sec_per_photo: secPerPhoto,
          aspect,
          fit_mode: fitMode,
          demo_watermark: demoWatermark,
          music_path: musicTrack?.path || null,
          hook_pacing: hookPacing,
          intro_location: introLocation.trim(),
          intro_headline: introHeadline.trim(),
          highlights: highlightsText.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 5),
          outro_cta: outroCta.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      setTaskId(data.task_id);
    } catch (err) {
      setRendering(false);
      showToast(`Render error: ${err.message}`, 'error');
    }
  };

  const handleDownloadPhotosZip = async (itemsToZip, zipTitle) => {
    if (!itemsToZip?.length) return;
    setDownloadingZip(true);
    try {
      const res = await authFetch('/api/reel/download-zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsToZip, title: zipTitle || title || 'photos' })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(zipTitle || title || 'photos').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'photos'}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${itemsToZip.length} photo(s) as ZIP!`, 'success');
    } catch (err) {
      showToast(`ZIP download failed: ${err.message}`, 'error');
    } finally {
      setDownloadingZip(false);
    }
  };

  const totalSec = (reelItems.length * secPerPhoto).toFixed(1);
  const videoStreamUrl = finishedVideoId ? `/api/videos/${finishedVideoId}/stream?token=${encodeURIComponent(authToken || '')}` : null;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center space-x-2.5">
            <ImageIcon className="w-6 h-6 text-cyan-400" />
            <span>Photo Reel Maker</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Scrape Airbnb listing photos or upload your own — silent smooth motion video (no voiceover, no captions).
          </p>
        </div>
      </div>

      {/* 1. Scrape Airbnb URL */}
      <form onSubmit={handleScrapeAirbnb} className="p-5 rounded-2xl bg-[#11111a] border border-slate-800/80 space-y-3">
        <label className="text-xs font-mono uppercase text-slate-400 flex items-center space-x-1.5">
          <Link2 className="w-3.5 h-3.5 text-cyan-400" />
          <span>Import from Airbnb Listing URL</span>
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={airbnbUrl}
            onChange={(e) => setAirbnbUrl(e.target.value)}
            placeholder="https://www.airbnb.com/rooms/1813153847626706341..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 focus:border-cyan-500 outline-none text-sm text-white font-mono"
          />
          <button
            type="submit"
            disabled={scraping || !airbnbUrl.trim()}
            className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center space-x-2 transition shrink-0"
          >
            {scraping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{scraping ? 'Scraping...' : 'Scrape Photos'}</span>
          </button>
        </div>

        {scrapedUrls.length > 0 && (
          <div className="pt-3 space-y-3 border-t border-slate-800/70">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs text-slate-300 font-semibold">
                {scrapedTitle} — {scrapedUrls.length} photos ({selectedScraped.size} selected)
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setSelectedScraped(new Set(scrapedUrls.slice(0, 16)))}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                >
                  Select First 16
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedScraped(new Set(scrapedUrls))}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedScraped(new Set())}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-400"
                >
                  None
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPhotosZip(scrapedUrls.filter((u) => selectedScraped.has(u)), scrapedTitle)}
                  disabled={!selectedScraped.size || downloadingZip}
                  className="px-3 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 disabled:opacity-40 text-cyan-200 text-xs font-bold inline-flex items-center space-x-1"
                >
                  <Download className="w-3 h-3" />
                  <span>{downloadingZip ? 'Zipping...' : 'Download ZIP'}</span>
                </button>
                <button
                  type="button"
                  onClick={addSelectedToReel}
                  disabled={!selectedScraped.size}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold"
                >
                  + Add {selectedScraped.size} to Reel
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-2 max-h-64 overflow-y-auto pr-1">
              {scrapedUrls.map((u, i) => {
                const isSel = selectedScraped.has(u);
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => toggleScrapedUrl(u)}
                    className={`relative aspect-square rounded-lg overflow-hidden border-2 transition ${
                      isSel ? 'border-cyan-400 ring-2 ring-cyan-500/30' : 'border-slate-800 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={u} alt={`Listing ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
                    {isSel && (
                      <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-cyan-500 text-white flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </form>

      {/* 2. Upload / Sequence Builder */}
      <div
        onDragOver={(e) => {
          if (e.dataTransfer?.types?.includes('Files')) {
            e.preventDefault();
            setDropActive(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDropActive(false);
        }}
        onDrop={(e) => {
          if (e.dataTransfer?.files?.length) {
            e.preventDefault();
            setDropActive(false);
            if (!uploadingImgs && !rendering) handleUploadPhotos(e.dataTransfer.files);
          }
        }}
        className={`p-5 rounded-2xl border transition space-y-4 ${
          dropActive ? 'bg-cyan-950/30 border-cyan-400 ring-2 ring-cyan-500/30' : 'bg-[#11111a] border-slate-800/80'
        }`}
      >
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-sm font-bold text-white">
              Reel Sequence ({reelItems.length} photos • {totalSec}s)
            </h2>
            <p className="text-[11px] text-slate-400">
              Drag photos to reorder (#01 plays first), or drop local .jpg/.png/.webp files here.
            </p>
          </div>
          <div className="flex items-center space-x-2">
            {reelItems.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={downloadingZip}
                  onClick={() => handleDownloadPhotosZip(reelItems.map((x) => x.itemValue), title)}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 disabled:opacity-40 text-cyan-200 text-xs font-bold inline-flex items-center space-x-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloadingZip ? 'Zipping...' : `Download Photos (${reelItems.length})`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReelItems([])}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-950/50 border border-slate-700 text-xs text-slate-300 hover:text-red-300"
                >
                  Clear
                </button>
              </>
            )}
            <label className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/40 text-violet-200 text-xs font-bold cursor-pointer transition">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingImgs ? 'Uploading...' : '+ Upload Photos'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={uploadingImgs || rendering}
                onChange={(e) => {
                  handleUploadPhotos(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {reelItems.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-800 rounded-xl text-slate-500 text-xs">
            Scrape an Airbnb link above or drop/upload photos here to build your video.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {reelItems.map((item, idx) => (
              <div
                key={item.id}
                draggable={!rendering}
                onDragStart={(e) => {
                  setDragIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (dragIdx === null) return;
                  e.preventDefault();
                  if (dragOverIdx !== idx) setDragOverIdx(idx);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== idx) reorderReel(dragIdx, idx);
                  setDragIdx(null);
                  setDragOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setDragOverIdx(null);
                }}
                className={`group relative rounded-xl overflow-hidden border bg-slate-950 cursor-grab active:cursor-grabbing transition ${
                  dragOverIdx === idx && dragIdx !== null && dragIdx !== idx
                    ? 'border-cyan-400 ring-2 ring-cyan-400/40'
                    : dragIdx === idx
                    ? 'opacity-50 border-cyan-500/40'
                    : 'border-slate-800 hover:border-cyan-500/40'
                }`}
              >
                <div className="aspect-[4/3] bg-slate-900 overflow-hidden">
                  <img src={item.src} alt={item.label} className="w-full h-full object-cover" />
                </div>
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-cyan-300 font-mono text-[10px] font-bold flex items-center space-x-1">
                  <GripVertical className="w-3 h-3" />
                  <span>#{String(idx + 1).padStart(2, '0')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setReelItems((prev) => prev.filter((x) => x.id !== item.id))}
                  className="absolute top-1.5 right-1.5 p-1 rounded bg-black/75 text-slate-300 hover:text-red-400"
                  title="Remove"
                >
                  <X className="w-3 h-3" />
                </button>
                <div className="px-2 py-1 flex items-center justify-between text-[10px] text-slate-400">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => reorderReel(idx, idx - 1)}
                    className="p-0.5 hover:text-cyan-300 disabled:opacity-25"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <span className="truncate max-w-[70px]">{item.label}</span>
                  <button
                    type="button"
                    disabled={idx === reelItems.length - 1}
                    onClick={() => reorderReel(idx, idx + 1)}
                    className="p-0.5 hover:text-cyan-300 disabled:opacity-25"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Settings Bar */}
        <div className="pt-3 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-[11px] font-mono uppercase text-slate-400">Video Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-mono uppercase text-slate-400">Format</label>
            <select
              value={aspect}
              onChange={(e) => setAspect(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            >
              <option value="9:16">9:16 Vertical (Reels/Shorts)</option>
              <option value="16:9">16:9 Landscape</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-mono uppercase text-slate-400">Framing</label>
            <select
              value={fitMode}
              onChange={(e) => setFitMode(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            >
              <option value="gimbal_pan">Full-Bleed Gimbal Pan (Best)</option>
              <option value="blur_fit">Blur-Fit (Framed Card)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-mono uppercase text-slate-400">Sec / Photo</label>
            <select
              value={secPerPhoto}
              onChange={(e) => setSecPerPhoto(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            >
              <option value={2.2}>2.2s (Crisp)</option>
              <option value={2.8}>2.8s (Luxury Slow)</option>
              <option value={3.5}>3.5s (Cinematic)</option>
              <option value={4.2}>4.2s (Ultra Slow)</option>
            </select>
          </div>

          <label className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer text-xs text-slate-300">
            <input
              type="checkbox"
              checked={demoWatermark}
              onChange={(e) => setDemoWatermark(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Add "DEMO" tag</span>
          </label>
        </div>

        {/* Luxury Editorial Overlays & Pacing */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <label className="text-[11px] font-mono uppercase text-slate-400">Intro Location (Optional, 2.5s)</label>
            <input
              type="text"
              value={introLocation}
              onChange={(e) => setIntroLocation(e.target.value)}
              placeholder="e.g. MARRAKECH, MOROCCO"
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-mono uppercase text-slate-400">Intro Headline (Optional, 2.5s)</label>
            <input
              type="text"
              value={introHeadline}
              onChange={(e) => setIntroHeadline(e.target.value)}
              placeholder="e.g. Private Luxury Villa"
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-mono uppercase text-slate-400">End CTA Pill (Optional, last 2.2s)</label>
            <input
              type="text"
              value={outroCta}
              onChange={(e) => setOutroCta(e.target.value)}
              placeholder="e.g. Book Your Stay • Link in Bio"
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            />
          </div>
          <label className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer text-xs text-slate-300">
            <input
              type="checkbox"
              checked={hookPacing}
              onChange={(e) => setHookPacing(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Gentle 2.0s opener -&gt; slow pans</span>
          </label>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="text-[11px] font-mono uppercase text-slate-400">
              Floating Highlight Pills (1 per line — auto-filled from Airbnb space info)
            </label>
            {scrapedSpecs && (
              <span className="text-[10px] font-mono text-cyan-300/80 truncate max-w-md">{scrapedSpecs}</span>
            )}
          </div>
          <textarea
            rows={2}
            value={highlightsText}
            onChange={(e) => setHighlightsText(e.target.value)}
            placeholder={'10 Guests • 5 Private Suites\nPrivate Heated Pool & Hot Tub\nTraditional Hammam & Garden\nOptional Private Chef'}
            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white font-mono leading-relaxed"
          />
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3 pt-2">
          <div className="flex items-center flex-wrap gap-2">
            <label className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5 text-cyan-400" />
              <span>{uploadingMusic ? 'Uploading...' : musicTrack ? `🎵 ${musicTrack.name}` : '+ Add Music (.mp3, optional)'}</span>
              <input
                type="file"
                accept="audio/mpeg,audio/mp4,audio/wav,.mp3,.m4a,.wav"
                disabled={uploadingMusic || rendering}
                onChange={(e) => {
                  handleUploadMusic(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
            {musicTrack && (
              <button
                type="button"
                onClick={() => setMusicTrack(null)}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-red-400"
                title="Remove music"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={rendering || !reelItems.length}
            onClick={handleRender}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 hover:from-cyan-500 hover:to-violet-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center space-x-2 shadow-lg transition"
          >
            {rendering ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>{rendering ? `Rendering (${taskState?.progress || 0}%)...` : 'Render Photo Video'}</span>
          </button>
        </div>

        {taskState && rendering && (
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
            <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
              <div
                style={{ width: `${taskState.progress || 10}%` }}
                className="h-full bg-gradient-to-r from-cyan-500 to-violet-500 transition-all duration-300"
              />
            </div>
            <p className="text-[11px] font-mono text-slate-400">{taskState.log?.[taskState.log.length - 1]}</p>
          </div>
        )}
      </div>

      {/* 3. Preview & Download */}
      {videoStreamUrl && (
        <div className="p-5 rounded-2xl bg-[#11111a] border border-emerald-500/30 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-2 text-emerald-300 font-bold text-sm">
              <Film className="w-4 h-4" />
              <span>Ready: {finishedVideoId}</span>
            </div>
            <a
              href={videoStreamUrl}
              download={`${finishedVideoId}.mp4`}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center space-x-1.5 transition"
            >
              <Download className="w-4 h-4" />
              <span>Download MP4</span>
            </a>
          </div>
          <video controls autoPlay loop className="w-full max-h-[460px] rounded-xl bg-black mx-auto" src={videoStreamUrl} />
        </div>
      )}
    </div>
  );
}
