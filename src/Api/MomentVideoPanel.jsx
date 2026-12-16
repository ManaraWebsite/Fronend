import React, { useEffect, useState } from 'react';
import { FiFilm, FiTrash2, FiUploadCloud } from 'react-icons/fi';
import axiosClient from './axiosClient';
import { getApiErrorMessage } from '../lib/apiError';
import { uploadPercent } from '../lib/images';
import { formatDuration } from '../lib/duration.js';

const primaryButton = 'px-4 py-2 bg-[#ff7a00] text-white rounded-xl text-sm font-semibold hover:bg-[#e06c00] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-default';
const dangerButton = 'px-4 py-2 bg-[#161b22] border border-red-500/40 text-red-400 rounded-xl text-sm font-semibold hover:bg-red-500/10 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50';
const inputClass = 'w-24 px-3 py-2 bg-[#0d1117] text-white border border-gray-800 rounded-xl focus:outline-none focus:border-[#ff7a00] focus:ring-1 focus:ring-[#ff7a00] text-sm';

// أي صيغة فيديو يقرؤها الخادم (ffmpeg)، حتى 100 ميغابايت (StoreMomentVideoRequest)
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const VIDEO_ACCEPT = 'video/*,.mkv,.avi,.wmv,.flv,.mts,.m2ts,.3gp';
const POLL_MS = 4000;

const PLACEMENTS = [
  ['strip', 'In the strip', 'Its 6-second Clip plays in the strip after the title. Clicking it plays the full video.'],
  ['films', 'In Short films', 'The full video is listed in the Short films section, in the order set on the groups page.'],
  ['none', 'Not shown', 'Kept here, but not shown on the website.'],
];

// فيديو المجموعة الواحد (GLOSSARY.md): رفع، معالجة في الخادم، مكان ظهوره (الشريط، الأفلام القصيرة، أو لا يظهر)، ثانية بدء
// المقطع القصير (Clip)، وحذفه. لا استبدال: يُحذف الفيديو أولاً ثم يُرفع غيره.
// كل تغيير يعيد المجموعة كاملة (onGroup) لأن مكان الفيديو يغيّر اختيار الشريط أيضاً.
export default function MomentVideoPanel({ group, onGroup, onNotice }) {
  const video = group.moment_video;
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState('');
  const [start, setStart] = useState(String(video?.clip_start ?? 0));

  useEffect(() => { setStart(String(video?.clip_start ?? 0)); }, [video?.id, video?.clip_start]);

  // المعالجة وقصّ المقطع يجريان في الخلفية: نعيد قراءة المجموعة حتى ينتهيا
  const waiting = video?.status === 'processing' || video?.clip_status === 'processing';
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setInterval(async () => {
      try {
        const response = await axiosClient.get(`/admin/moment-groups/${group.id}`);
        onGroup(response.data.data);
      } catch {
        // المحاولة التالية تكفي
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, group.id, onGroup]);

  const request = async (action, success, failure) => {
    setBusy(true);
    try {
      const response = await action();
      onGroup(response.data.data);
      onNotice({ type: 'success', text: success });
    } catch (error) {
      onNotice({ type: 'error', text: getApiErrorMessage(error, failure) });
    } finally {
      setBusy(false);
    }
  };

  // POST /admin/moment-groups/{id}/video
  const upload = async (file) => {
    if (!file) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setFileError(`"${file.name}" is larger than 100 MB.`);
      return;
    }
    setFileError('');
    const formData = new FormData();
    formData.append('video', file);
    setProgress(0);
    await request(
      () => axiosClient.post(`/admin/moment-groups/${group.id}/video`, formData, { onUploadProgress: (event) => setProgress(uploadPercent(event)) }),
      'Video uploaded. It is being processed and is not shown on the website until you choose where.',
      'Failed to upload the video.',
    );
    setProgress(null);
  };

  // PATCH /admin/moment-groups/{id}/video
  const update = (changes, success) => request(
    () => axiosClient.patch(`/admin/moment-groups/${group.id}/video`, changes),
    success,
    'Failed to save the video.',
  );

  // DELETE /admin/moment-groups/{id}/video
  const remove = () => {
    const inStrip = video.placement === 'strip' ? ' The strip will show this group’s first visible photo instead.' : '';
    if (!window.confirm(`Delete this video and its files? This cannot be undone.${inStrip}`)) return;
    request(() => axiosClient.delete(`/admin/moment-groups/${group.id}/video`), 'Video deleted.', 'Failed to delete the video.');
  };

  const startValue = Number(start);
  const startInvalid = !/^\d+$/.test(start) || (video?.duration != null && startValue >= video.duration);

  return (
    <section aria-labelledby="video-title" className="mb-8 bg-[#161b22] border border-gray-800 rounded-2xl p-4 md:p-6 space-y-4">
      <div>
        <h2 id="video-title" className="text-sm font-semibold text-white flex items-center gap-2"><FiFilm size={16} aria-hidden="true" />Video</h2>
        <p id="video-hint" className="text-xs text-gray-500 mt-1">One video per group, in any format, up to 100 MB. The server makes a web copy, a silent 6-second Clip for the strip and a cover image.</p>
      </div>

      {!video && (
        <label className={`flex flex-col items-center justify-center gap-2 py-8 rounded-xl border-2 border-dashed text-sm text-center transition focus-within:border-[#ff7a00] ${busy ? 'border-gray-800 text-gray-500' : 'cursor-pointer border-gray-700 text-gray-400 hover:border-[#ff7a00] hover:text-[#ff7a00]'}`}>
          <FiUploadCloud size={28} aria-hidden="true" />
          <span>{progress !== null ? `Uploading… ${progress ?? 0}%` : <><strong>Choose a video</strong> to upload</>}</span>
          <input type="file" accept={VIDEO_ACCEPT} disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} aria-describedby="video-hint" className="sr-only" />
        </label>
      )}
      {fileError && <p role="alert" className="text-xs text-red-400">{fileError}</p>}

      {video?.status === 'processing' && (
        <p role="status" className="text-sm text-[#ffb366] flex items-center gap-2">
          <span className="w-3 h-3 rounded-full border-2 border-[#ff7a00] border-t-transparent animate-spin" aria-hidden="true" />
          Processing… this can take a few minutes. You can leave this page.
        </p>
      )}

      {video?.status === 'failed' && (
        <p role="alert" className="text-sm text-red-400">This video could not be processed{video.error ? `: ${video.error}` : '.'} Delete it and upload it again.</p>
      )}

      {video?.status === 'ready' && (
        <>
          <div className="flex flex-wrap gap-4 items-start">
            <figure className="space-y-1">
              <video src={video.url} poster={video.cover_url} controls preload="metadata" className="h-48 max-w-full rounded-xl border border-gray-800 bg-black" />
              <figcaption className="text-xs text-gray-500">Full video · {formatDuration(video.duration)}</figcaption>
            </figure>
            <figure className="space-y-1">
              <video key={video.clip_url} src={video.clip_url} poster={video.cover_url} muted loop autoPlay playsInline className="h-48 max-w-full rounded-xl border border-gray-800 bg-black" aria-label="The Clip" />
              <figcaption className="text-xs text-gray-500">Clip from {video.clip_start}s</figcaption>
            </figure>
          </div>

          <fieldset>
            <legend className="text-xs font-semibold text-gray-400 mb-2">Where it appears</legend>
            <div className="flex flex-wrap gap-3">
              {PLACEMENTS.map(([value, label, hint]) => (
                <label key={value} className={`flex-1 min-w-[11rem] flex items-start gap-2 p-3 rounded-xl border cursor-pointer transition ${video.placement === value ? 'border-[#ff7a00] bg-[#ff7a00]/10' : 'border-gray-800 hover:border-gray-600'}`}>
                  <input
                    type="radio"
                    name="video-placement"
                    value={value}
                    checked={video.placement === value}
                    disabled={busy}
                    onChange={() => update({ placement: value }, {
                      strip: 'The strip will show this video’s Clip.',
                      films: 'The video is now a Short film. Its place in the list is set on the groups page.',
                      none: 'The video is no longer shown on the website.',
                    }[value])}
                    className="accent-[#ff7a00] mt-0.5"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-white">{label}</span>
                    <span className="block text-xs text-gray-500">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!startInvalid) update({ clip_start: startValue }, 'The Clip is being cut again. The website keeps the current one until the new one is ready.');
            }}
          >
            <div>
              <label htmlFor="clip-start" className="block text-xs font-semibold text-gray-400 mb-1.5">Clip starts at (seconds)</label>
              <input id="clip-start" type="number" min="0" max={Math.max(0, Math.ceil(video.duration) - 1)} step="1" value={start} onChange={(e) => setStart(e.target.value)} disabled={busy} aria-describedby="clip-start-hint" className={inputClass} />
            </div>
            <button type="submit" disabled={busy || startInvalid || (startValue === video.clip_start && video.clip_status !== 'failed')} className={primaryButton}>Cut the Clip from here</button>
            <p id="clip-start-hint" className="basis-full text-xs text-gray-500">
              The Clip is up to 6 seconds from this second, and must start before the end of the video ({formatDuration(video.duration)}).
            </p>
            {video.clip_status === 'processing' && <p role="status" className="basis-full text-xs text-[#ffb366]">Cutting the new Clip… the website keeps showing the current one until it is ready.</p>}
            {video.clip_status === 'failed' && <p role="alert" className="basis-full text-xs text-red-400">The new Clip could not be cut. Try again, or choose another second.</p>}
          </form>
        </>
      )}

      {video && <p className="text-xs text-gray-500">To upload a different video, delete this one first.</p>}
      {video && (
        <button type="button" onClick={remove} disabled={busy} className={dangerButton}>
          <FiTrash2 size={16} aria-hidden="true" />
          <span>Delete video</span>
        </button>
      )}
    </section>
  );
}
