'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import * as tf from '@tensorflow/tfjs';
import '@tensorflow/tfjs-backend-webgl';
import '@tensorflow/tfjs-backend-wasm';
import { enhancePipeline } from '../../lib/imageEnhance';
import { createUgcMp4 } from '../../lib/videoUgc';

type DetectedItem = { label: string; score: number };

const CLOTHING_LIKE = new Set([
  'person', 'backpack', 'handbag', 'tie', 'suitcase', 'umbrella', 'sports ball', 'skateboard'
]);

export default function EnhanceAndDetect() {
  const [files, setFiles] = useState<File[]>([]);
  const [upscale, setUpscale] = useState<1|2|4>(2);
  const [denoise, setDenoise] = useState(true);
  const [autoLight, setAutoLight] = useState(true);
  const [colorBoost, setColorBoost] = useState(true);
  const [busy, setBusy] = useState(false);
  const [enhancedUrls, setEnhancedUrls] = useState<string[]>([]);
  const [detected, setDetected] = useState<DetectedItem[][]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const modelRef = useRef<cocoSsd.ObjectDetection | null>(null);

  useEffect(() => {
    (async () => {
      if (tf.getBackend() === 'cpu') {
        try { await tf.setBackend('webgl'); } catch {}
        if (tf.getBackend() === 'cpu') {
          // @ts-ignore
          await tf.setBackend('wasm');
        }
      }
      await tf.ready();
      modelRef.current = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
    })();
  }, []);

  const onFiles = useCallback((f: FileList | null) => {
    if (!f) return;
    const arr = Array.from(f).filter(x => x.type.startsWith('image/'));
    setFiles(arr);
    setEnhancedUrls([]);
    setDetected([]);
    setVideoUrl(null);
  }, []);

  const process = useCallback(async () => {
    if (!files.length) return;
    setBusy(true);
    try {
      const urls: string[] = [];
      const detAll: DetectedItem[][] = [];
      for (const file of files) {
        const arrayBuf = await file.arrayBuffer();
        const blobUrl = URL.createObjectURL(new Blob([arrayBuf]));
        const img = await createImageBitmap(await (await fetch(blobUrl)).blob());
        const enhanced = await enhancePipeline(img, { upscale, denoise, autoLight, colorBoost });
        urls.push(enhanced.toDataURL('image/jpeg', 0.95));

        // detection on enhanced canvas
        if (modelRef.current) {
          const det = await modelRef.current.detect(enhanced as unknown as HTMLImageElement);
          const mapped: DetectedItem[] = det
            .filter(d => CLOTHING_LIKE.has(d.class))
            .map(d => ({ label: d.class, score: d.score }))
            .sort((a,b) => b.score - a.score)
            .slice(0, 6);
          detAll.push(mapped);
        } else {
          detAll.push([]);
        }
      }
      setEnhancedUrls(urls);
      setDetected(detAll);
    } finally {
      setBusy(false);
    }
  }, [files, upscale, denoise, autoLight, colorBoost]);

  const makeVideo = useCallback(async () => {
    if (!enhancedUrls.length) return;
    setBusy(true);
    try {
      const caption = buildCaption(detected.flat());
      const url = await createUgcMp4(enhancedUrls, caption);
      setVideoUrl(url);
    } finally {
      setBusy(false);
    }
  }, [enhancedUrls, detected]);

  return (
    <div className="grid">
      <section className="card">
        <h2>Téléversement</h2>
        <input className="input" type="file" accept="image/*" multiple onChange={e => onFiles(e.target.files)} />
        <div className="controls">
          <label>Upscale
            <select className="input" value={upscale} onChange={e => setUpscale(Number(e.target.value) as 1|2|4)}>
              <option value={1}>x1</option>
              <option value={2}>x2</option>
              <option value={4}>x4</option>
            </select>
          </label>
          <label><input type="checkbox" checked={denoise} onChange={e => setDenoise(e.target.checked)} /> Dénuitage</label>
          <label><input type="checkbox" checked={autoLight} onChange={e => setAutoLight(e.target.checked)} /> Auto-luminosité</label>
          <label><input type="checkbox" checked={colorBoost} onChange={e => setColorBoost(e.target.checked)} /> Couleurs naturelles</label>
        </div>
        <div className="controls">
          <button className="btn" onClick={process} disabled={busy || !files.length}>{busy ? 'Traitement…' : 'Améliorer & Analyser'}</button>
          <button className="btn secondary" onClick={makeVideo} disabled={busy || !enhancedUrls.length}>Générer la vidéo UGC</button>
        </div>
        <p className="small">Règles: aucune génération ni modification de visages ou de corps. Respect total du style d’origine.</p>
      </section>
      <section className="card">
        <h2>Résultats</h2>
        {!enhancedUrls.length && <p className="small">Les images optimisées et l’identification apparaîtront ici.</p>}
        {enhancedUrls.map((url, i) => (
          <div key={i} style={{marginBottom:12}}>
            <div className="preview">
              <img src={files[i] ? URL.createObjectURL(files[i] as Blob) : ''} style={{width:'100%',borderRadius:8}} alt="original"/>
              <img src={url} style={{width:'100%',borderRadius:8}} alt="optimisée"/>
            </div>
            {!!detected[i]?.length && (
              <div style={{marginTop:8}}>
                <div className="small">Vêtements & accessoires identifiés:</div>
                <div>{detected[i].map((d,idx) => (
                  <span key={idx} className="badge">{d.label} {(d.score*100).toFixed(0)}%</span>
                ))}</div>
              </div>
            )}
            <hr/>
          </div>
        ))}
        {videoUrl && (
          <div>
            <h3>Vidéo UGC</h3>
            <video src={videoUrl} controls style={{width:'100%',borderRadius:10,background:'#000'}} />
            <div className="controls"><a className="btn secondary" href={videoUrl} download={`ugc-mode.mp4`}>Télécharger MP4</a></div>
          </div>
        )}
      </section>
    </div>
  );
}

function buildCaption(items: DetectedItem[]): string {
  const top = items.slice(0, 3).map(i => i.label).join(' · ');
  return top ? `Style, confort et esthétique — ${top}` : 'Style, confort et esthétique — Mode authentique';
}
