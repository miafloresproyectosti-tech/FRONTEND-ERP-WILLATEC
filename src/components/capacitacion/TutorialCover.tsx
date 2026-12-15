import { useEffect, useRef, useState } from "react";
import { capacitacionService } from "../../services/capacitacion.service";

export function TutorialCover({ id }: { id: number }) {
  const container = useRef<HTMLSpanElement>(null);
  const [frame, setFrame] = useState("");

  useEffect(() => {
    const target = container.current;
    if (!target) return;
    const controller = new AbortController();
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    let url: string | undefined;
    const release = () => {
      video.removeAttribute("src");
      video.load();
      if (url) URL.revokeObjectURL(url);
      url = undefined;
    };
    video.onloadeddata = () => {
      try {
        if (!video.videoWidth || !video.videoHeight) return;
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) return;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        setFrame(canvas.toDataURL("image/jpeg", 0.75));
      } finally {
        release();
      }
    };
    video.onerror = release;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const token = localStorage.getItem("token");
      void fetch(capacitacionService.streamUrl(id), {
        credentials: "include",
        signal: controller.signal,
        headers: {
          Range: "bytes=0-1048575",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      }).then(async (response) => {
        if (response.status !== 206) {
          await response.body?.cancel();
          return;
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        video.src = url;
      }).catch(() => {});
    });
    observer.observe(target);
    return () => {
      observer.disconnect();
      controller.abort();
      video.onloadeddata = null;
      video.onerror = null;
      release();
    };
  }, [id]);

  return (
    <span ref={container} aria-hidden="true" className="pointer-events-none absolute inset-0">
      {frame && <img src={frame} alt="" className="h-full w-full scale-105 object-cover blur-sm" />}
    </span>
  );
}
